/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import DOMPurify from 'dompurify';
import { diff_match_patch, DIFF_DELETE, DIFF_EQUAL, DIFF_INSERT } from 'diff-match-patch';
import { extractDocumentContent } from './fileExtractor';
import { escapeHtmlBasic, stripHtmlToText } from './writingUtils';
import type { GrammarSuggestion } from '../types/writing';

export interface WritingFileImportResult {
  title: string;
  fileName: string;
  plainText: string;
  richHtml: string;
  format: 'pdf' | 'docx' | 'txt' | 'md';
  pageCount?: number;
  error?: string;
}

const MAX_DOCX_BYTES = 15 * 1024 * 1024; // 15 MB

function sanitizeRichHtml(rawHtml: string): string {
  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
      'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li',
      'blockquote', 'code', 'pre', 'a',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
    ],
    ALLOWED_ATTR: ['href', 'target', 'rel', 'colspan', 'rowspan'],
  });
}

/**
 * Extracts text and safe rich HTML from TXT, MD, PDF (via pdfjs-dist), and DOCX (via mammoth).
 * Runs 100% client-side with zero Firestore or third-party uploads.
 */
export async function extractWritingFile(file: File): Promise<WritingFileImportResult> {
  const lower = file.name.toLowerCase();
  const baseTitle = file.name.replace(/\.[^.]+$/, '').trim() || 'Imported Document';

  if (lower.endsWith('.docx')) {
    if (file.size === 0) {
      return {
        title: baseTitle,
        fileName: file.name,
        plainText: '',
        richHtml: '',
        format: 'docx',
        error: 'The selected DOCX file is empty.',
      };
    }
    if (file.size > MAX_DOCX_BYTES) {
      return {
        title: baseTitle,
        fileName: file.name,
        plainText: '',
        richHtml: '',
        format: 'docx',
        error: `File "${file.name}" exceeds the 15 MB limit.`,
      };
    }
    try {
      const mammoth = await import('mammoth');
      const buffer = await file.arrayBuffer();
      const [htmlRes, rawRes] = await Promise.all([
        mammoth.convertToHtml({ arrayBuffer: buffer }),
        mammoth.extractRawText({ arrayBuffer: buffer }),
      ]);
      const safeHtml = sanitizeRichHtml(htmlRes.value || '');
      const plainText = (rawRes.value || stripHtmlToText(safeHtml)).trim();
      if (!plainText) {
        return {
          title: baseTitle,
          fileName: file.name,
          plainText: '',
          richHtml: '',
          format: 'docx',
          error: 'Could not find readable text inside this DOCX file.',
        };
      }
      return {
        title: baseTitle,
        fileName: file.name,
        plainText,
        richHtml: safeHtml || `<p>${escapeHtmlBasic(plainText)}</p>`,
        format: 'docx',
      };
    } catch (err: any) {
      return {
        title: baseTitle,
        fileName: file.name,
        plainText: '',
        richHtml: '',
        format: 'docx',
        error: `Failed to read DOCX "${file.name}": ${err?.message || 'parse error'}.`,
      };
    }
  }

  const format: 'pdf' | 'md' | 'txt' = lower.endsWith('.pdf')
    ? 'pdf'
    : lower.endsWith('.md')
    ? 'md'
    : 'txt';

  const extracted = await extractDocumentContent(file);
  if (extracted.error && !extracted.text) {
    return {
      title: baseTitle,
      fileName: file.name,
      plainText: '',
      richHtml: '',
      format,
      pageCount: extracted.pageCount,
      error: extracted.error,
    };
  }

  const plainText = extracted.text.trim();
  const paragraphs = plainText
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtmlBasic(p)}</p>`)
    .join('');

  return {
    title: baseTitle,
    fileName: file.name,
    plainText,
    richHtml: paragraphs || `<p>${escapeHtmlBasic(plainText)}</p>`,
    format,
    pageCount: extracted.pageCount,
    error: extracted.isLikelyScanned ? extracted.error : undefined,
  };
}

export interface DiffHighlightChunk {
  text: string;
  kind: 'unchanged' | 'changed' | 'restructured' | 'added';
}

/**
 * Computes word/phrase-level diff chunks between original & paraphrased text
 * using diff-match-patch for the Writing Studio color highlight system:
 *   - Orange: changed words (delete/insert pair)
 *   - Blue: sentence restructuring (longer replaced segment >= 4 words)
 *   - Green: newly added words
 *   - Grey: unchanged text
 */
export function computeParaphraseDiffChunks(
  original: string,
  rewritten: string
): DiffHighlightChunk[] {
  const src = original.trim();
  const dst = rewritten.trim();
  if (!dst) return [];
  if (!src) return [{ text: dst, kind: 'added' }];

  const dmp = new diff_match_patch();
  const diffs = dmp.diff_main(src, dst);
  dmp.diff_cleanupSemantic(diffs);

  const chunks: DiffHighlightChunk[] = [];
  for (let i = 0; i < diffs.length; i++) {
    const [op, text] = diffs[i];
    if (op === DIFF_EQUAL) {
      chunks.push({ text, kind: 'unchanged' });
    } else if (op === DIFF_DELETE) {
      const next = diffs[i + 1];
      if (next && next[0] === DIFF_INSERT) {
        const wordCount = next[1].trim().split(/\s+/).filter(Boolean).length;
        chunks.push({
          text: next[1],
          kind: wordCount >= 4 ? 'restructured' : 'changed',
        });
        i += 1;
      }
      // pure deletions are omitted from the output view
    } else if (op === DIFF_INSERT) {
      chunks.push({ text, kind: 'added' });
    }
  }
  return chunks;
}

/**
 * Applies a single grammar suggestion cleanly to plain text fallback or checks status.
 */
export function applySuggestionStatus(
  suggestions: GrammarSuggestion[],
  id: string,
  nextStatus: 'accepted' | 'dismissed'
): GrammarSuggestion[] {
  return suggestions.map((s) => (s.id === id ? { ...s, status: nextStatus } : s));
}

export function replaceFirstOccurrence(source: string, find: string, replaceWith: string): {
  result: string;
  count: number;
} {
  if (!find) return { result: source, count: 0 };
  const idx = source.indexOf(find);
  if (idx === -1) return { result: source, count: 0 };
  return {
    result: source.slice(0, idx) + replaceWith + source.slice(idx + find.length),
    count: 1,
  };
}
