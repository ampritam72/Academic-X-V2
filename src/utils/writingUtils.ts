/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import type {
  WritingDocument,
  WritingFolderKey,
  WritingLanguage,
  WritingToolId,
} from '../types/writing';
import { DEFAULT_WRITING_GOALS, EMPTY_WRITING_SCORE } from '../types/writing';

export function makeWritingId(prefix = 'wdoc'): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function stripHtmlToText(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countWordsAndChars(rawText: string): { words: number; chars: number } {
  const cleaned = rawText.replace(/\u200B/g, '');
  const trimmed = cleaned.trim();
  if (!trimmed) return { words: 0, chars: 0 };
  // Splits English & Bengali Unicode word tokens cleanly without splitting contractions or numbers
  const words = trimmed.split(/\s+/).filter(Boolean).length;
  return { words, chars: cleaned.length };
}

/**
 * Extracts citation tokens like [1], [1, 2], (Rahman, 2024), (Smith et al., 2023a)
 * and DOIs so the editor can highlight & protect them from unintended edits.
 */
export function detectCitationsInText(text: string): string[] {
  if (!text) return [];
  const matches = new Set<string>();
  const patterns = [
    /\[\d+(?:\s*[-,–]\s*\d+)*\]/g,
    /\([A-Z][A-Za-z.'\-\s]+(?:et al\.)?,\s*\d{4}[a-z]?(?:;\s*[A-Z][A-Za-z.'\-\s]+,\s*\d{4}[a-z]?)*\)/g,
    /\b10\.\d{4,9}\/[-._;()/:A-Z0-9]+\b/gi,
  ];
  for (const regex of patterns) {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      matches.add(m[0].trim());
    }
  }
  return Array.from(matches);
}

export function parseFreezeWordsInput(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(/[,\n]+/)) {
    const clean = part.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean.slice(0, 48));
    if (result.length >= 30) break;
  }
  return result;
}

export function getFolderKeyForTool(tool: WritingToolId): WritingFolderKey {
  if (tool === 'paraphraser') return '02 - Paraphraser Sessions';
  if (tool === 'grammar') return '03 - Grammar Reports';
  return '01 - Drafts & Documents';
}

export function createWritingDocument(params: {
  title?: string;
  tool: WritingToolId;
  language?: WritingLanguage;
  inputText?: string;
  richHtml?: string;
}): WritingDocument {
  const now = Date.now();
  const inputText = params.inputText ?? '';
  const stats = countWordsAndChars(inputText || stripHtmlToText(params.richHtml || ''));
  const defaultTitle =
    params.tool === 'paraphraser'
      ? 'Untitled Paraphrase'
      : params.tool === 'grammar'
      ? 'Untitled Document'
      : 'Untitled Draft';

  return {
    id: makeWritingId('wdoc'),
    title: params.title?.trim() || defaultTitle,
    tool: params.tool,
    language: params.language || 'en-US',
    status: 'draft',
    inputText,
    outputText: '',
    richHtml: params.richHtml || (inputText ? `<p>${escapeHtmlBasic(inputText)}</p>` : ''),
    paraphraseMode: 'academic',
    customInstruction: '',
    synonymStrength: 'medium',
    freezeWords: [],
    preserveCitations: true,
    goals: { ...DEFAULT_WRITING_GOALS, language: params.language || 'en-US' },
    suggestions: [],
    score: { ...EMPTY_WRITING_SCORE },
    driveFolderKey: getFolderKeyForTool(params.tool),
    wordCount: stats.words,
    charCount: stats.chars,
    createdAt: now,
    updatedAt: now,
  };
}

export function duplicateWritingDocument(source: WritingDocument): WritingDocument {
  const now = Date.now();
  return {
    ...source,
    id: makeWritingId('wdoc'),
    title: `${source.title} (Copy)`,
    status: 'draft',
    driveFileId: undefined,
    lastSyncedAt: undefined,
    createdAt: now,
    updatedAt: now,
  };
}

export function escapeHtmlBasic(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\n/g, '<br />');
}

export function sanitizeDriveFileName(title: string, ext: string): string {
  const base = title
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .slice(0, 64) || 'writing_document';
  const cleanExt = ext.replace(/^\./, '');
  return `${base}.${cleanExt}`;
}

export function buildWritingDocumentMarkdown(doc: WritingDocument): string {
  const body =
    doc.tool === 'paraphraser' && doc.outputText?.trim()
      ? `## Original Text\n\n${doc.inputText.trim()}\n\n## Paraphrased Text\n\n${doc.outputText.trim()}\n`
      : `${(doc.inputText || stripHtmlToText(doc.richHtml || '')).trim()}\n`;

  return [
    `# ${doc.title}`,
    `> Academic X · Xyra Writing Studio · ${doc.wordCount} words · ${doc.language}`,
    '',
    body,
  ].join('\n');
}

export function generateWritingDocumentPdf(writingDoc: WritingDocument): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageW - margin * 2;

  doc.setFillColor(26, 100, 240);
  doc.rect(0, 0, pageW, 10, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(writingDoc.title, maxWidth);
  doc.text(titleLines, margin, 52);

  let y = 52 + titleLines.length * 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Academic X — Xyra Writing Studio  ·  ${writingDoc.wordCount} words  ·  ${writingDoc.language}`,
    margin,
    y
  );
  y += 14;
  doc.setDrawColor(207, 224, 252);
  doc.line(margin, y, pageW - margin, y);
  y += 22;

  const content =
    writingDoc.tool === 'paraphraser' && writingDoc.outputText?.trim()
      ? `Original Text:\n${writingDoc.inputText}\n\nParaphrased Text:\n${writingDoc.outputText}`
      : writingDoc.inputText || stripHtmlToText(writingDoc.richHtml || '');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  const lines = doc.splitTextToSize(content || '(Empty document)', maxWidth);
  for (const line of lines) {
    if (y > pageH - 48) {
      doc.addPage();
      y = 48;
    }
    doc.text(line, margin, y);
    y += 16;
  }

  return doc;
}

export function formatWritingRelativeTime(ts?: number): string {
  if (!ts) return '—';
  const diff = Date.now() - ts;
  if (diff < 60_000) return 'Just now';
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function filterAndSortWritingDocs(
  docs: WritingDocument[],
  options: {
    search?: string;
    tool?: 'all' | WritingToolId;
    sortBy?: 'updated_desc' | 'updated_asc' | 'title_asc' | 'words_desc';
  }
): WritingDocument[] {
  const q = (options.search || '').trim().toLowerCase();
  const filtered = docs.filter((d) => {
    if (options.tool && options.tool !== 'all' && d.tool !== options.tool) return false;
    if (!q) return true;
    return (
      d.title.toLowerCase().includes(q) ||
      (d.inputText || '').toLowerCase().includes(q) ||
      (d.outputText || '').toLowerCase().includes(q)
    );
  });

  const sorted = [...filtered];
  switch (options.sortBy) {
    case 'updated_asc':
      sorted.sort((a, b) => a.updatedAt - b.updatedAt);
      break;
    case 'title_asc':
      sorted.sort((a, b) => a.title.localeCompare(b.title));
      break;
    case 'words_desc':
      sorted.sort((a, b) => b.wordCount - a.wordCount);
      break;
    case 'updated_desc':
    default:
      sorted.sort((a, b) => b.updatedAt - a.updatedAt);
      break;
  }
  return sorted;
}

/**
 * Splits English & Bangla text into sentences while respecting common abbreviations.
 */
export function splitIntoSentences(text: string): string[] {
  const cleaned = (text || '').trim();
  if (!cleaned) return [];
  const raw = cleaned
    .replace(/\b(e\.g|i\.e|et al|Dr|Prof|Mr|Mrs|Ms|Fig|Eq|vs)\./gi, '$1<DOT>')
    .split(/(?<=[.!?।])\s+|\n{2,}/g)
    .map((s) => s.replace(/<DOT>/g, '.').trim())
    .filter(Boolean);
  return raw;
}

