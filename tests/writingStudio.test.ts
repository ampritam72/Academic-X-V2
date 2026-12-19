/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'bun:test';
import {
  buildWritingDocumentMarkdown,
  countWordsAndChars,
  createWritingDocument,
  detectCitationsInText,
  duplicateWritingDocument,
  filterAndSortWritingDocs,
  getFolderKeyForTool,
  parseFreezeWordsInput,
  sanitizeDriveFileName,
  splitIntoSentences,
  stripHtmlToText,
} from '../src/utils/writingUtils';
import {
  applySuggestionStatus,
  computeParaphraseDiffChunks,
  replaceFirstOccurrence,
} from '../src/utils/writingFileIO';
import {
  WRITING_DRIVE_FOLDERS,
  WRITING_TOOLS_CATALOG,
  type GrammarSuggestion,
} from '../src/types/writing';

describe('Writing Studio Utilities & Schema', () => {
  it('defines the exact 5 Google Drive folders and honest tool launch statuses', () => {
    expect(WRITING_DRIVE_FOLDERS.map((f) => f.key)).toEqual([
      '01 - Drafts & Documents',
      '02 - Paraphraser Sessions',
      '03 - Grammar Reports',
      '04 - Exports',
      '05 - Uploaded Sources',
    ]);
    expect(WRITING_TOOLS_CATALOG.find((t) => t.id === 'paraphraser')?.badgeLabel).toBe('Preview UI');
    expect(WRITING_TOOLS_CATALOG.find((t) => t.id === 'grammar')?.badgeLabel).toBe('Preview UI');
    expect(WRITING_TOOLS_CATALOG.find((t) => t.id === 'ai-detector')?.badgeLabel).toBe('Coming Soon');
    expect(WRITING_TOOLS_CATALOG.find((t) => t.id === 'plagiarism')?.badgeLabel).toBe('Coming Soon');
  });

  it('counts English and Bangla words accurately and strips HTML cleanly', () => {
    expect(countWordsAndChars('')).toEqual({ words: 0, chars: 0 });
    expect(countWordsAndChars('Academic writing improves clarity.')).toEqual({
      words: 4,
      chars: 34,
    });
    const bn = countWordsAndChars('একাডেমিক লেখা আরও সুন্দর করুন।');
    expect(bn.words).toBe(5);

    const plain = stripHtmlToText('<h1>Title</h1><p>Hello <b>world</b> &amp; friends.</p>');
    expect(plain).toContain('Title');
    expect(plain).toContain('Hello world & friends.');
  });

  it('detects numeric, author-year, and DOI citations and parses freeze words uniquely', () => {
    const sample =
      'Deep learning [1, 2] outperforms baselines (Rahman, 2024; Smith et al., 2023a) per doi 10.1109/ACCESS.2025.001.';
    const cites = detectCitationsInText(sample);
    expect(cites).toContain('[1, 2]');
    expect(cites).toContain('(Rahman, 2024; Smith et al., 2023a)');
    expect(cites).toContain('10.1109/ACCESS.2025.001');

    const frozen = parseFreezeWordsInput('Transformer, BERT, transformer\nResNet-50,  ');
    expect(frozen).toEqual(['Transformer', 'BERT', 'ResNet-50']);
  });

  it('creates, routes to Drive folders, duplicates, exports markdown, and filters history docs', () => {
    const d1 = createWritingDocument({
      title: 'Thesis Intro',
      tool: 'grammar',
      inputText: 'First draft paragraph here.',
    });
    expect(d1.driveFolderKey).toBe('03 - Grammar Reports');
    expect(d1.score?.overall).toBeNull();
    expect(getFolderKeyForTool('paraphraser')).toBe('02 - Paraphraser Sessions');

    const copy = duplicateWritingDocument(d1);
    expect(copy.id).not.toBe(d1.id);
    expect(copy.title).toBe('Thesis Intro (Copy)');
    expect(copy.driveFileId).toBeUndefined();

    const md = buildWritingDocumentMarkdown(d1);
    expect(md).toContain('# Thesis Intro');
    expect(md).toContain('First draft paragraph here.');
    expect(sanitizeDriveFileName('Thesis: Chapter 1/2', 'pdf')).toBe('Thesis- Chapter 1-2.pdf');

    const d2 = createWritingDocument({
      title: 'Literature Summary',
      tool: 'paraphraser',
      inputText: 'Many words in this summary paragraph for sorting test.',
    });
    expect(filterAndSortWritingDocs([d1, d2], { tool: 'paraphraser' }).map((x) => x.id)).toEqual([d2.id]);
    expect(filterAndSortWritingDocs([d1, d2], { search: 'intro' }).map((x) => x.id)).toEqual([d1.id]);
    expect(filterAndSortWritingDocs([d1, d2], { sortBy: 'words_desc' })[0].id).toBe(d2.id);
  });

  it('computes paraphrase diff highlights, updates suggestion status, and replaces matches cleanly', () => {
    const chunks = computeParaphraseDiffChunks(
      'This method is very good for data.',
      'This approach is highly effective for data.'
    );
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.some((c) => c.kind === 'unchanged')).toBe(true);
    expect(chunks.some((c) => c.kind === 'changed' || c.kind === 'restructured' || c.kind === 'added')).toBe(true);

    const suggestions: GrammarSuggestion[] = [
      {
        id: 'sg1',
        category: 'clarity',
        issue: 'Wordy phrase',
        original: 'very good',
        suggested: 'effective',
        explanation: 'Use a more precise academic adjective.',
        from: 1,
        to: 10,
        status: 'open',
      },
    ];
    expect(applySuggestionStatus(suggestions, 'sg1', 'accepted')[0].status).toBe('accepted');
    expect(applySuggestionStatus(suggestions, 'sg1', 'dismissed')[0].status).toBe('dismissed');

    expect(replaceFirstOccurrence('foo bar foo', 'foo', 'baz')).toEqual({
      result: 'baz bar foo',
      count: 1,
    });
    expect(replaceFirstOccurrence('hello world', 'missing', 'baz')).toEqual({
      result: 'hello world',
      count: 0,
    });
  });

  it('splits English and Bangla academic sentences while preserving common abbreviations', () => {
    const en = splitIntoSentences(
      'Dr. Rahman studied e.g. transformers. They improved accuracy! Is that clear?'
    );
    expect(en).toEqual([
      'Dr. Rahman studied e.g. transformers.',
      'They improved accuracy!',
      'Is that clear?',
    ]);

    const bn = splitIntoSentences('প্রথম বাক্য এখানে শেষ। দ্বিতীয় বাক্য শুরু হলো!');
    expect(bn).toEqual(['প্রথম বাক্য এখানে শেষ।', 'দ্বিতীয় বাক্য শুরু হলো!']);
  });
});
