/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ResearchProjectType = 'thesis' | 'fyp' | 'project' | 'paper';
export type ResearchTemplateId = 'ml_ai' | 'software' | 'survey';
export type RoadmapStatus = 'pending' | 'in_progress' | 'completed';
export type PaperReadingStatus = 'to_read' | 'reading' | 'read' | 'cited';
export type CitationStyle = 'APA' | 'IEEE' | 'Harvard' | 'BibTeX';
export type ResearchFileVersion = 'Draft' | 'v1' | 'v2' | 'v3' | 'Final';
export type ResearchChapterStatus = 'not_started' | 'drafting' | 'review' | 'done';

export interface ResearchChapter {
  id: string;
  order: number;
  title: string;
  targetWords: number;
  currentWords: number;
  status: ResearchChapterStatus;
  notes?: string;
}

export interface ResearchRoadmapStep {
  id: string;
  order: number;
  title: string;
  status: RoadmapStatus;
  dueDate?: string;
}

export interface ResearchFolder {
  id: string;
  name: string;
  description: string;
  hintTypes: string;
  isDefault: boolean;
  driveFolderId?: string;
  order: number;
}

export interface ResearchFileVersionEntry {
  id: string;
  version: ResearchFileVersion;
  name: string;
  url: string;
  downloadUrl?: string;
  driveFileId?: string;
  storage: 'drive' | 'link';
  sizeBytes?: number;
  note?: string;
  createdAt: number;
}

export interface ResearchFileItem {
  id: string;
  folderId: string;
  name: string;
  mimeType: string;
  sizeBytes?: number;
  storage: 'drive' | 'link';
  driveFileId?: string;
  url: string;
  downloadUrl?: string;
  version: ResearchFileVersion;
  notes?: string;
  history?: ResearchFileVersionEntry[];
  createdAt: number;
}

export interface ResearchPaper {
  id: string;
  title: string;
  authors: string;
  year: string;
  venue: string; // Journal or Conference
  volume?: string;
  pages?: string;
  doi?: string;
  url?: string;
  status: PaperReadingStatus;
  problem?: string;
  method?: string;
  dataset?: string;
  keyResult?: string;
  limitation?: string;
  notes?: string;
  verifiedManually: boolean;
  createdAt: number;
}

export interface ResearchNote {
  id: string;
  kind: 'idea' | 'observation' | 'meeting' | 'journal';
  title: string;
  content: string;
  dateStr: string; // YYYY-MM-DD
  createdAt: number;
  updatedAt: number;
}

export interface ResearchTask {
  id: string;
  title: string;
  dueDate?: string; // YYYY-MM-DD
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  addedToCalendar?: boolean;
  createdAt: number;
}

export interface ResearchExperiment {
  id: string;
  name: string; // e.g., Random Forest v2
  dataset: string;
  accuracy?: number; // 0..100
  precision?: number; // 0..100
  recall?: number; // 0..100
  f1Score?: number; // 0..100
  loss?: number;
  notes?: string;
  createdAt: number;
}

export interface ResearchMeetingItem {
  id: string;
  title: string;
  kind: 'supervisor_meeting' | 'submission' | 'presentation' | 'milestone';
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  location?: string;
  agenda?: string;
  addedToCalendar?: boolean;
  createdAt: number;
}

export interface ResearchXyraMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: number;
  savedToNotes?: boolean;
}

export interface ResearchActivityItem {
  id: string;
  action: string;
  detail: string;
  timestamp: number;
}

export interface ResearchWorkspace {
  id: string;
  title: string;
  type: ResearchProjectType;
  template: ResearchTemplateId;
  year: string;
  supervisor: string;
  teamMembers: string[];
  abstract: string;
  objectives: string;
  githubUrl?: string;
  upcomingDeadlineTitle?: string;
  upcomingDeadlineDate?: string; // YYYY-MM-DD
  status: 'active' | 'completed' | 'paused';
  roadmap: ResearchRoadmapStep[];
  folders: ResearchFolder[];
  files: ResearchFileItem[];
  papers: ResearchPaper[];
  notes: ResearchNote[];
  tasks: ResearchTask[];
  experiments: ResearchExperiment[];
  meetings?: ResearchMeetingItem[];
  xyraHistory?: ResearchXyraMessage[];
  defenseChecklist?: Record<string, boolean>;
  chapters?: ResearchChapter[];
  activity: ResearchActivityItem[];
  driveFolderId?: string;
  driveJsonFileId?: string;
  lastSyncedAt?: number;
  createdAt: number;
  updatedAt: number;
}

export const RESEARCH_PROJECT_TYPE_LABELS: Record<ResearchProjectType, string> = {
  thesis: 'Thesis',
  fyp: 'Final Year Project',
  project: 'Mini Project',
  paper: 'Research Paper',
};

export const RESEARCH_TEMPLATES: Record<
  ResearchTemplateId,
  {
    label: string;
    shortDesc: string;
    defaultFolders: Array<{ name: string; description: string; hintTypes: string }>;
    roadmapTitles: string[];
  }
> = {
  ml_ai: {
    label: 'ML / AI Research',
    shortDesc: 'Datasets, models, metrics & thesis report',
    defaultFolders: [
      { name: '01 - Research Proposal', description: 'Proposal slides, scope & objectives', hintTypes: 'DOCX, PDF' },
      { name: '02 - Literature Review', description: 'Research papers, journals & review notes', hintTypes: 'PDF, BibTeX' },
      { name: '03 - Datasets', description: 'Raw & preprocessed survey/ML datasets', hintTypes: 'CSV, XLSX, JSON' },
      { name: '04 - Source Code', description: 'Python scripts, Colab links & notebooks', hintTypes: 'PY, IPYNB, ZIP' },
      { name: '05 - Methodology', description: 'Architecture diagrams & flowcharts', hintTypes: 'PNG, PDF, DRAWIO' },
      { name: '06 - Experiments', description: 'Training logs, configs & model outputs', hintTypes: 'TXT, JSON, CSV' },
      { name: '07 - Results & Analysis', description: 'Confusion matrix, ROC & comparison charts', hintTypes: 'PNG, PDF, XLSX' },
      { name: '08 - Supervisor Feedback', description: 'Comments, revisions & meeting notes', hintTypes: 'PDF, DOCX, TXT' },
      { name: '09 - Final Thesis', description: 'Final thesis book & defense presentation', hintTypes: 'PDF, PPTX, DOCX' },
    ],
    roadmapTitles: [
      'Topic Selection',
      'Supervisor Selection',
      'Research Proposal',
      'Literature Review',
      'Data Collection & Cleaning',
      'Methodology Design',
      'Model Implementation',
      'Result Analysis',
      'Thesis Writing',
      'Final Defense',
    ],
  },
  software: {
    label: 'Software / App Project',
    shortDesc: 'SRS, UI design, codebase & deployment',
    defaultFolders: [
      { name: '01 - Research Proposal', description: 'Project proposal & feasibility brief', hintTypes: 'DOCX, PDF' },
      { name: '02 - Literature Review', description: 'Related apps & technical studies', hintTypes: 'PDF, Links' },
      { name: '03 - Datasets', description: 'Database schemas, mock & test data', hintTypes: 'SQL, JSON, CSV' },
      { name: '04 - Source Code', description: 'Repository links, builds & scripts', hintTypes: 'GitHub, ZIP' },
      { name: '05 - Methodology', description: 'SRS, UML, ERD & system architecture', hintTypes: 'PNG, PDF, FIG' },
      { name: '06 - Experiments', description: 'QA testing, benchmarks & API logs', hintTypes: 'CSV, TXT, JSON' },
      { name: '07 - Results & Analysis', description: 'Screenshots, metrics & user feedback', hintTypes: 'PNG, PDF' },
      { name: '08 - Supervisor Feedback', description: 'Review comments & sprint notes', hintTypes: 'DOCX, PDF' },
      { name: '09 - Final Thesis', description: 'Final report, manual & demo slides', hintTypes: 'PDF, PPTX' },
    ],
    roadmapTitles: [
      'Problem Identification',
      'Supervisor Selection',
      'Project Proposal',
      'Requirement Analysis (SRS)',
      'UI/UX & System Design',
      'Core Development',
      'Integration & APIs',
      'Testing & QA',
      'Documentation & Report',
      'Final Demo & Defense',
    ],
  },
  survey: {
    label: 'Survey / Review Paper',
    shortDesc: 'SLR screening, matrix, synthesis & draft',
    defaultFolders: [
      { name: '01 - Research Proposal', description: 'Research questions & review protocol', hintTypes: 'DOCX, PDF' },
      { name: '02 - Literature Review', description: 'Primary papers & journal PDFs', hintTypes: 'PDF, BibTeX' },
      { name: '03 - Datasets', description: 'Extracted metadata & screening sheets', hintTypes: 'CSV, XLSX' },
      { name: '04 - Source Code', description: 'Visualization & citation scripts', hintTypes: 'PY, R, BIB' },
      { name: '05 - Methodology', description: 'PRISMA flowchart & inclusion criteria', hintTypes: 'PNG, PDF' },
      { name: '06 - Experiments', description: 'Quality assessment scoring sheets', hintTypes: 'XLSX, CSV' },
      { name: '07 - Results & Analysis', description: 'Taxonomy tables & trend graphs', hintTypes: 'PNG, PDF' },
      { name: '08 - Supervisor Feedback', description: 'Reviewer comments & revision tracks', hintTypes: 'DOCX, PDF' },
      { name: '09 - Final Thesis', description: 'Camera-ready manuscript & slides', hintTypes: 'PDF, TEX, PPTX' },
    ],
    roadmapTitles: [
      'Topic & Scope Framing',
      'Supervisor Selection',
      'Review Protocol Design',
      'Database Paper Search',
      'Title & Abstract Screening',
      'Full-Text Selection',
      'Data Extraction Matrix',
      'Synthesis & Gap Analysis',
      'Manuscript Writing',
      'Submission & Defense',
    ],
  },
};

export const PAPER_STATUS_META: Record<
  PaperReadingStatus,
  { label: string; className: string }
> = {
  to_read: {
    label: 'To Read',
    className:
      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  reading: {
    label: 'Reading',
    className:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  },
  read: {
    label: 'Read',
    className:
      'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#D4E4FC] dark:border-[#3B82F6]/35',
  },
  cited: {
    label: 'Cited',
    className:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  },
};

export const CHAPTER_STATUS_META: Record<
  ResearchChapterStatus,
  { label: string; className: string }
> = {
  not_started: {
    label: 'Not Started',
    className:
      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  drafting: {
    label: 'Drafting',
    className:
      'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#D4E4FC] dark:border-[#3B82F6]/35',
  },
  review: {
    label: 'In Review',
    className:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  },
  done: {
    label: 'Done',
    className:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  },
};

export const COMING_SOON_RESEARCH_FEATURES = [
  {
    id: 'supervisor-portal',
    title: 'Supervisor Portal',
    desc: 'Faculty review, approval & direct comments inside workspace',
    eta: 'Future Work',
  },
  {
    id: 'plagiarism-checker',
    title: 'Plagiarism Checker',
    desc: 'Official database similarity verification report',
    eta: 'Coming Soon',
  },
  {
    id: 'ai-detector',
    title: 'AI Detector',
    desc: 'Estimated AI-written probability check (non-definitive)',
    eta: 'Coming Soon',
  },
  {
    id: 'live-team',
    title: 'Live Team Sync',
    desc: 'Real-time simultaneous editing across group members',
    eta: 'Coming Soon',
  },
] as const;

export const CITATION_VERIFY_NOTICE =
  'Always verify authors, title, journal/conference, year, and DOI manually against the original published paper before submitting your thesis.';
