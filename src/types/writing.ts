/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type WritingToolId = 'paraphraser' | 'grammar' | 'ai-detector' | 'plagiarism';

export type WritingStudioTab =
  | 'overview'
  | 'paraphraser'
  | 'grammar'
  | 'ai-detector'
  | 'plagiarism'
  | 'history';

export type WritingLanguage = 'en-US' | 'en-GB' | 'bn';

export type ParaphraseMode =
  | 'standard'
  | 'academic'
  | 'formal'
  | 'fluency'
  | 'creative'
  | 'simplify'
  | 'expand'
  | 'shorten'
  | 'custom';

export type SynonymStrength = 'low' | 'medium' | 'high';

export type GrammarCategory =
  | 'grammar'
  | 'spelling'
  | 'punctuation'
  | 'clarity'
  | 'vocabulary'
  | 'tone'
  | 'conciseness'
  | 'academic_style';

export type WritingAudience = 'general' | 'knowledgeable' | 'expert';
export type WritingFormality = 'informal' | 'neutral' | 'formal';
export type WritingDomain = 'academic' | 'business' | 'general' | 'technical';
export type WritingIntent = 'inform' | 'describe' | 'explain' | 'convince';

export interface WritingGoals {
  audience: WritingAudience;
  formality: WritingFormality;
  domain: WritingDomain;
  intent: WritingIntent;
  language: WritingLanguage;
}

export interface GrammarSuggestion {
  id: string;
  category: GrammarCategory;
  issue: string;
  original: string;
  suggested: string;
  explanation: string;
  from: number;
  to: number;
  status: 'open' | 'accepted' | 'dismissed';
}

export interface WritingPerformanceScore {
  overall: number | null;
  grammar: number | null;
  clarity: number | null;
  vocabulary: number | null;
  readability: number | null;
  academicStyle: number | null;
}

export type WritingFolderKey =
  | '01 - Drafts & Documents'
  | '02 - Paraphraser Sessions'
  | '03 - Grammar Reports'
  | '04 - Exports'
  | '05 - Uploaded Sources';

export const WRITING_DRIVE_FOLDERS: ReadonlyArray<{
  key: WritingFolderKey;
  label: string;
  description: string;
}> = [
  {
    key: '01 - Drafts & Documents',
    label: 'Drafts & Documents',
    description: 'Saved writing drafts & rich-text documents',
  },
  {
    key: '02 - Paraphraser Sessions',
    label: 'Paraphraser Sessions',
    description: 'Original & rewritten versions with mode settings',
  },
  {
    key: '03 - Grammar Reports',
    label: 'Grammar Reports',
    description: 'Document snapshots, goals & correction states',
  },
  {
    key: '04 - Exports',
    label: 'Exports',
    description: 'Generated PDF, TXT & Markdown copies',
  },
  {
    key: '05 - Uploaded Sources',
    label: 'Uploaded Sources',
    description: 'Uploaded PDF, DOCX & TXT source documents',
  },
];

export interface WritingDocument {
  id: string;
  title: string;
  tool: WritingToolId;
  language: WritingLanguage;
  status: 'draft' | 'saved' | 'exported';
  inputText: string;
  outputText?: string;
  richHtml?: string;
  paraphraseMode?: ParaphraseMode;
  customInstruction?: string;
  synonymStrength?: SynonymStrength;
  freezeWords?: string[];
  preserveCitations?: boolean;
  goals?: WritingGoals;
  suggestions?: GrammarSuggestion[];
  score?: WritingPerformanceScore;
  driveFileId?: string;
  driveFolderKey?: WritingFolderKey;
  lastSyncedAt?: number;
  wordCount: number;
  charCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface WritingStudioDriveMeta {
  rootFolderId?: string;
  folderIds: Partial<Record<WritingFolderKey, string>>;
  indexFileId?: string;
  lastSyncedAt?: number;
}

export interface WritingStudioStoreState {
  documents: WritingDocument[];
  driveMeta: WritingStudioDriveMeta;
}

export const WRITING_LANGUAGE_LABELS: Record<WritingLanguage, string> = {
  'en-US': 'English (US)',
  'en-GB': 'English (UK)',
  bn: 'বাংলা (Bangla)',
};

export const PARAPHRASE_MODES: ReadonlyArray<{
  id: ParaphraseMode;
  label: string;
  desc: string;
}> = [
  { id: 'standard', label: 'Standard', desc: 'Balanced rewrite for everyday clarity' },
  { id: 'academic', label: 'Academic', desc: 'Ideal for assignments, thesis & papers' },
  { id: 'formal', label: 'Formal', desc: 'Professional & structured phrasing' },
  { id: 'fluency', label: 'Fluency', desc: 'Smooth flow & natural readability' },
  { id: 'creative', label: 'Creative', desc: 'Fresh expressions & varied structure' },
  { id: 'simplify', label: 'Simplify', desc: 'Clear, easier-to-read sentences' },
  { id: 'expand', label: 'Expand', desc: 'More detail and supporting context' },
  { id: 'shorten', label: 'Shorten', desc: 'Concise summary without key loss' },
  { id: 'custom', label: 'Custom', desc: 'Follow your own rewrite instruction' },
];

export const GRAMMAR_CATEGORY_META: Record<
  GrammarCategory,
  { label: string; colorClass: string; underlineHex: string; chipClass: string }
> = {
  grammar: {
    label: 'Grammar',
    colorClass: 'text-rose-700 dark:text-rose-300',
    underlineHex: '#EF4444',
    chipClass: 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300',
  },
  spelling: {
    label: 'Spelling',
    colorClass: 'text-rose-700 dark:text-rose-300',
    underlineHex: '#DC2626',
    chipClass: 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300',
  },
  punctuation: {
    label: 'Punctuation',
    colorClass: 'text-orange-700 dark:text-orange-300',
    underlineHex: '#F97316',
    chipClass: 'bg-orange-50 dark:bg-orange-500/15 border-orange-200 dark:border-orange-500/35 text-orange-700 dark:text-orange-300',
  },
  clarity: {
    label: 'Clarity',
    colorClass: 'text-[#1A64F0] dark:text-[#93C5FD]',
    underlineHex: '#1A64F0',
    chipClass: 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD]',
  },
  vocabulary: {
    label: 'Vocabulary',
    colorClass: 'text-indigo-700 dark:text-indigo-300',
    underlineHex: '#6366F1',
    chipClass: 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-200 dark:border-indigo-500/35 text-indigo-700 dark:text-indigo-300',
  },
  tone: {
    label: 'Tone',
    colorClass: 'text-teal-700 dark:text-teal-300',
    underlineHex: '#14B8A6',
    chipClass: 'bg-teal-50 dark:bg-teal-500/15 border-teal-200 dark:border-teal-500/35 text-teal-700 dark:text-teal-300',
  },
  conciseness: {
    label: 'Conciseness',
    colorClass: 'text-amber-700 dark:text-amber-300',
    underlineHex: '#F59E0B',
    chipClass: 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/35 text-amber-700 dark:text-amber-300',
  },
  academic_style: {
    label: 'Academic Style',
    colorClass: 'text-emerald-700 dark:text-emerald-300',
    underlineHex: '#10B981',
    chipClass: 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300',
  },
};

export const WRITING_TOOLS_CATALOG: ReadonlyArray<{
  id: WritingToolId;
  tab: WritingStudioTab;
  displayName: string;
  shortLabel: string;
  subtitle: string;
  launchStatus: 'preview_ui' | 'available' | 'coming_soon';
  badgeLabel: string;
  folderKey?: WritingFolderKey;
}> = [
  {
    id: 'paraphraser',
    tab: 'paraphraser',
    displayName: 'Xyra Paraphraser',
    shortLabel: 'Paraphraser',
    subtitle: 'Rewrite and refine your academic writing',
    launchStatus: 'preview_ui',
    badgeLabel: 'Preview UI',
    folderKey: '02 - Paraphraser Sessions',
  },
  {
    id: 'grammar',
    tab: 'grammar',
    displayName: 'Xyra Grammar Assistant',
    shortLabel: 'Grammar',
    subtitle: 'Improve grammar, clarity and accuracy',
    launchStatus: 'preview_ui',
    badgeLabel: 'Preview UI',
    folderKey: '03 - Grammar Reports',
  },
  {
    id: 'ai-detector',
    tab: 'ai-detector',
    displayName: 'Xyra AI Detector',
    shortLabel: 'AI Detector',
    subtitle: 'Analyze AI-generated writing patterns',
    launchStatus: 'coming_soon',
    badgeLabel: 'Coming Soon',
  },
  {
    id: 'plagiarism',
    tab: 'plagiarism',
    displayName: 'Xyra Plagiarism Checker',
    shortLabel: 'Plagiarism',
    subtitle: 'Check originality and identify matching sources',
    launchStatus: 'coming_soon',
    badgeLabel: 'Coming Soon',
  },
];

export const DEFAULT_WRITING_GOALS: WritingGoals = {
  audience: 'knowledgeable',
  formality: 'formal',
  domain: 'academic',
  intent: 'explain',
  language: 'en-US',
};

export const EMPTY_WRITING_SCORE: WritingPerformanceScore = {
  overall: null,
  grammar: null,
  clarity: null,
  vocabulary: null,
  readability: null,
  academicStyle: null,
};

export const ACADEMIC_INTEGRITY_NOTICE =
  'Use Writing Studio responsibly to refine clarity and structure. Always cite original authors properly and verify all references manually before submitting assignments or thesis drafts.';

export const AI_DETECTOR_DISCLAIMER =
  'AI detection results are probabilistic estimates and should not be treated as definitive evidence of authorship or academic misconduct.';
