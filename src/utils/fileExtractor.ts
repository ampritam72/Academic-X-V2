/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

let pdfjsModulePromise: Promise<typeof import('pdfjs-dist')> | null = null;

async function getPdfJs() {
  if (!pdfjsModulePromise) {
    pdfjsModulePromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([pdfjsLib, workerMod]) => {
      if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
        pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;
      }
      return pdfjsLib;
    });
  }
  return pdfjsModulePromise;
}

export const MAX_EXTRACTED_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_EXTRACTED_TEXT_CHARS = 12000;

export interface ExtractedDocumentResult {
  text: string;
  pageCount: number;
  isLikelyScanned: boolean;
  error?: string;
}

const TEXT_EXTENSIONS = ['.txt', '.md', '.json', '.csv', '.js', '.ts', '.tsx', '.jsx', '.py', '.c', '.cpp', '.java', '.html', '.css'];

export async function extractDocumentContent(file: File): Promise<ExtractedDocumentResult> {
  if (!file) {
    return { text: '', pageCount: 0, isLikelyScanned: false, error: 'No file provided.' };
  }

  if (file.size === 0) {
    return { text: '', pageCount: 0, isLikelyScanned: false, error: 'The selected file is empty (0 bytes).' };
  }

  if (file.size > MAX_EXTRACTED_FILE_BYTES) {
    return {
      text: '',
      pageCount: 0,
      isLikelyScanned: false,
      error: `File "${file.name}" exceeds the 15 MB processing limit.`,
    };
  }

  const lowerName = file.name.toLowerCase();

  // 1. Plain text / source code / markdown files
  if (file.type.startsWith('text/') || TEXT_EXTENSIONS.some((ext) => lowerName.endsWith(ext))) {
    try {
      const content = await file.text();
      const trimmed = content.trim();
      if (!trimmed) {
        return { text: '', pageCount: 1, isLikelyScanned: false, error: 'Text file contains no readable content.' };
      }
      return {
        text: trimmed.slice(0, MAX_EXTRACTED_TEXT_CHARS),
        pageCount: 1,
        isLikelyScanned: false,
      };
    } catch {
      return { text: '', pageCount: 0, isLikelyScanned: false, error: `Could not read text file "${file.name}".` };
    }
  }

  // 2. Real PDF text extraction via PDF.js (loaded on demand)
  if (lowerName.endsWith('.pdf') || file.type === 'application/pdf') {
    try {
      const pdfjsLib = await getPdfJs();
      const buffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
      const pdfDoc = await loadingTask.promise;
      const numPages = pdfDoc.numPages || 0;

      if (numPages === 0) {
        return { text: '', pageCount: 0, isLikelyScanned: false, error: 'PDF contains 0 pages.' };
      }

      const pageTexts: string[] = [];
      for (let pageNo = 1; pageNo <= numPages; pageNo++) {
        const page = await pdfDoc.getPage(pageNo);
        const textContent = await page.getTextContent();
        const lines: string[] = [];
        let currentLine = '';
        let lastY: number | null = null;

        for (const item of textContent.items as any[]) {
          const str = typeof item?.str === 'string' ? item.str : '';
          if (!str) continue;
          const y = Array.isArray(item?.transform) ? Math.round(item.transform[5]) : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
            if (currentLine.trim()) lines.push(currentLine.trim());
            currentLine = str;
          } else {
            currentLine += (currentLine && !currentLine.endsWith(' ') && !str.startsWith(' ') ? ' ' : '') + str;
          }
          if (y !== null) lastY = y;
        }
        if (currentLine.trim()) lines.push(currentLine.trim());

        const pageBody = lines.join('\n').trim();
        if (pageBody) {
          pageTexts.push(`[Page ${pageNo}]\n${pageBody}`);
        }
      }

      const combined = pageTexts.join('\n\n').trim();
      if (combined.length < 25) {
        return {
          text: combined,
          pageCount: numPages,
          isLikelyScanned: true,
          error: `PDF "${file.name}" (${numPages} pages) appears to contain scanned images or non-selectable text. Upload page screenshots as images or a text-based PDF.`,
        };
      }

      return {
        text: combined.slice(0, MAX_EXTRACTED_TEXT_CHARS),
        pageCount: numPages,
        isLikelyScanned: false,
      };
    } catch (err: any) {
      return {
        text: '',
        pageCount: 0,
        isLikelyScanned: false,
        error: `Malformed or unreadable PDF "${file.name}": ${err?.message || 'parse failed'}.`,
      };
    }
  }

  // 3. Unsupported binary format
  return {
    text: '',
    pageCount: 0,
    isLikelyScanned: false,
    error: `Unsupported text extraction format for "${file.name}". Please upload PDF, TXT, MD, or an image file.`,
  };
}

/**
 * Backward-compatible wrapper returning extracted plain text only.
 */
export async function extractTextFromFile(file: File): Promise<string> {
  const res = await extractDocumentContent(file);
  return res.text || '';
}
