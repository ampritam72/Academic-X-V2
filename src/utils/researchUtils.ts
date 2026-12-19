/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { jsPDF } from 'jspdf';
import {
  RESEARCH_PROJECT_TYPE_LABELS,
  RESEARCH_TEMPLATES,
  type CitationStyle,
  type ResearchActivityItem,
  type ResearchChapter,
  type ResearchExperiment,
  type ResearchPaper,
  type ResearchProjectType,
  type ResearchRoadmapStep,
  type ResearchTemplateId,
  type ResearchWorkspace,
} from '../types/research';
import { getDhakaNowParts } from './academicUtils';

export function makeResearchId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function appendActivity(
  workspace: ResearchWorkspace,
  action: string,
  detail: string
): ResearchActivityItem[] {
  const next: ResearchActivityItem = {
    id: makeResearchId('act'),
    action,
    detail,
    timestamp: Date.now(),
  };
  return [next, ...(workspace.activity || [])].slice(0, 40);
}

export function createWorkspaceFromTemplate(params: {
  title: string;
  type: ResearchProjectType;
  template: ResearchTemplateId;
  supervisor?: string;
  year?: string;
  abstract?: string;
  objectives?: string;
  ownerName?: string;
}): ResearchWorkspace {
  const now = Date.now();
  const tpl = RESEARCH_TEMPLATES[params.template];
  const year = params.year?.trim() || getDhakaNowParts().dateStr.slice(0, 4);

  return {
    id: makeResearchId('ws'),
    title: params.title.trim(),
    type: params.type,
    template: params.template,
    year,
    supervisor: params.supervisor?.trim() || 'To be assigned',
    teamMembers: params.ownerName ? [params.ownerName.trim()] : [],
    abstract: params.abstract?.trim() || '',
    objectives: params.objectives?.trim() || '',
    status: 'active',
    roadmap: tpl.roadmapTitles.map((title, idx) => ({
      id: makeResearchId(`rm${idx}`),
      order: idx + 1,
      title,
      status: idx === 0 ? 'in_progress' : 'pending',
    })),
    folders: tpl.defaultFolders.map((f, idx) => ({
      id: makeResearchId(`fld${idx}`),
      name: f.name,
      description: f.description,
      hintTypes: f.hintTypes,
      isDefault: true,
      order: idx + 1,
    })),
    files: [],
    papers: [],
    notes: [],
    tasks: [],
    experiments: [],
    activity: [
      {
        id: makeResearchId('act'),
        action: 'Workspace created',
        detail: `${tpl.label} template initialized with 9 folders & 10 roadmap steps`,
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export function computeRoadmapProgress(steps: ResearchRoadmapStep[]): {
  completed: number;
  inProgress: number;
  total: number;
  pct: number;
} {
  const total = steps.length;
  if (total === 0) {
    return { completed: 0, inProgress: 0, total: 0, pct: 0 };
  }
  const completed = steps.filter((s) => s.status === 'completed').length;
  const inProgress = steps.filter((s) => s.status === 'in_progress').length;
  const pct = Math.round((completed * 100 + inProgress * 35) / total);
  return { completed, inProgress, total, pct: Math.min(100, pct) };
}

export function getBestExperimentId(experiments: ResearchExperiment[]): string | null {
  if (experiments.length === 0) return null;
  const useF1 = experiments.some(
    (exp) => typeof exp.f1Score === 'number' && Number.isFinite(exp.f1Score)
  );
  let bestId: string | null = null;
  let bestScore = -Infinity;

  for (const exp of experiments) {
    const score = useF1
      ? typeof exp.f1Score === 'number' && Number.isFinite(exp.f1Score)
        ? exp.f1Score
        : -Infinity
      : typeof exp.accuracy === 'number' && Number.isFinite(exp.accuracy)
      ? exp.accuracy
      : -Infinity;
    if (score > bestScore) {
      bestScore = score;
      bestId = exp.id;
    }
  }
  return bestScore > -Infinity ? bestId : null;
}

function makeBibKey(paper: ResearchPaper): string {
  const firstAuthor = (paper.authors || 'author')
    .split(',')[0]
    .trim()
    .split(/\s+/)
    .pop() || 'ref';
  const cleanAuthor = firstAuthor.replace(/[^a-zA-Z]/g, '').toLowerCase() || 'ref';
  const year = (paper.year || 'nd').replace(/[^0-9]/g, '') || 'nd';
  const firstWord = (paper.title || 'paper')
    .split(/\s+/)
    .find((w) => w.replace(/[^a-zA-Z]/g, '').length > 2) || 'work';
  const cleanWord = firstWord.replace(/[^a-zA-Z]/g, '').toLowerCase();
  return `${cleanAuthor}${year}${cleanWord}`;
}

export function formatCitation(
  paper: ResearchPaper,
  style: CitationStyle,
  indexNumber = 1
): string {
  const authors = paper.authors.trim() || 'Unknown Author';
  const year = paper.year.trim() || 'n.d.';
  const title = paper.title.trim() || 'Untitled Paper';
  const venue = paper.venue.trim() || 'Unpublished';
  const vol = paper.volume?.trim();
  const pages = paper.pages?.trim();
  const doi = paper.doi?.trim();
  const doiUrl = doi ? (doi.startsWith('http') ? doi : `https://doi.org/${doi}`) : '';

  switch (style) {
    case 'APA':
      return `${authors} (${year}). ${title}. ${venue}${vol ? `, ${vol}` : ''}${
        pages ? `, ${pages}` : ''
      }.${doiUrl ? ` ${doiUrl}` : ''}`;

    case 'IEEE':
      return `[${indexNumber}] ${authors}, "${title}," ${venue}${vol ? `, vol. ${vol}` : ''}${
        pages ? `, pp. ${pages}` : ''
      }, ${year}.${doi ? ` doi: ${doi.replace(/^https?:\/\/doi\.org\//i, '')}.` : ''}`;

    case 'Harvard':
      return `${authors} (${year}) '${title}', ${venue}${vol ? `, ${vol}` : ''}${
        pages ? `, pp. ${pages}` : ''
      }.${doiUrl ? ` Available at: ${doiUrl}.` : ''}`;

    case 'BibTeX': {
      const key = makeBibKey(paper);
      const lines = [
        `@article{${key},`,
        `  title={${title}},`,
        `  author={${authors}},`,
        `  journal={${venue}},`,
        `  year={${year}}${vol || pages || doi ? ',' : ''}`,
      ];
      if (vol) lines.push(`  volume={${vol}}${pages || doi ? ',' : ''}`);
      if (pages) lines.push(`  pages={${pages}}${doi ? ',' : ''}`);
      if (doi) lines.push(`  doi={${doi.replace(/^https?:\/\/doi\.org\//i, '')}}`);
      lines.push(`}`);
      return lines.join('\n');
    }
  }
}

export function buildBibTeXExport(papers: ResearchPaper[]): string {
  const header = [
    '% Academic X — Research Hub BibTeX Export',
    '% NOTE: Please verify all authors, venues, years, and DOIs manually against original sources.',
    '',
  ].join('\n');
  return header + papers.map((p, i) => formatCitation(p, 'BibTeX', i + 1)).join('\n\n') + '\n';
}

export async function lookupPaperByDoi(rawDoi: string): Promise<Partial<ResearchPaper>> {
  const cleaned = rawDoi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:\s*/i, '');
  if (!cleaned || !cleaned.includes('/')) {
    throw new Error('Enter a valid DOI (e.g., 10.1145/3292500.3330701).');
  }

  const res = await fetch(`https://api.crossref.org/works/${encodeURIComponent(cleaned)}`);
  if (!res.ok) {
    throw new Error('DOI not found on CrossRef. Please enter paper details manually.');
  }

  const json = await res.json();
  const msg = json?.message || {};
  const title = Array.isArray(msg.title) ? String(msg.title[0] || '') : '';
  const venue = Array.isArray(msg['container-title']) ? String(msg['container-title'][0] || '') : '';
  const authors = Array.isArray(msg.author)
    ? msg.author
        .map((a: any) => [a.given, a.family].filter(Boolean).join(' '))
        .filter(Boolean)
        .join(', ')
    : '';
  const yearParts =
    msg.published?.['date-parts']?.[0] ||
    msg['published-print']?.['date-parts']?.[0] ||
    msg.issued?.['date-parts']?.[0];
  const year = Array.isArray(yearParts) && yearParts[0] ? String(yearParts[0]) : '';

  return {
    title,
    authors,
    year,
    venue,
    volume: msg.volume ? String(msg.volume) : '',
    pages: msg.page ? String(msg.page) : '',
    doi: cleaned,
    url: msg.URL ? String(msg.URL) : `https://doi.org/${cleaned}`,
    verifiedManually: false,
  };
}

export interface DatasetColumnStat {
  name: string;
  missing: number;
  uniqueCount: number;
  numeric: boolean;
  min?: number;
  max?: number;
  mean?: number;
}

export interface DatasetPreviewResult {
  rowCount: number;
  colCount: number;
  headers: string[];
  previewRows: Array<Record<string, string>>;
  columnStats: DatasetColumnStat[];
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export function analyzeDatasetText(content: string, fileName: string): DatasetPreviewResult {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

  let headers: string[] = [];
  let rows: Array<Record<string, string>> = [];

  if (fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.data)
      ? parsed.data
      : [parsed];
    if (!Array.isArray(list) || list.length === 0 || typeof list[0] !== 'object') {
      throw new Error('JSON must contain an array of objects.');
    }
    const headerSet = new Set<string>();
    list.slice(0, 500).forEach((item: any) => {
      if (item && typeof item === 'object') {
        Object.keys(item).forEach((k) => headerSet.add(k));
      }
    });
    headers = Array.from(headerSet);
    rows = list.slice(0, 2000).map((item: any) => {
      const rec: Record<string, string> = {};
      headers.forEach((h) => {
        const val = item?.[h];
        rec[h] = val === null || val === undefined ? '' : String(val);
      });
      return rec;
    });
  } else {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new Error('CSV needs a header row and at least one data row.');
    }
    headers = splitCsvLine(lines[0]).map((h, i) => h || `Column_${i + 1}`);
    rows = lines.slice(1, 2001).map((line) => {
      const cols = splitCsvLine(line);
      const rec: Record<string, string> = {};
      headers.forEach((h, i) => {
        rec[h] = cols[i] ?? '';
      });
      return rec;
    });
  }

  const columnStats: DatasetColumnStat[] = headers.map((col) => {
    let missing = 0;
    const uniques = new Set<string>();
    const nums: number[] = [];

    for (const r of rows) {
      const raw = (r[col] ?? '').trim();
      if (!raw || raw.toLowerCase() === 'null' || raw.toLowerCase() === 'nan' || raw.toLowerCase() === 'n/a') {
        missing++;
        continue;
      }
      uniques.add(raw);
      const parsedNum = Number(raw);
      if (Number.isFinite(parsedNum)) {
        nums.push(parsedNum);
      }
    }

    const nonMissing = rows.length - missing;
    const isNumeric = nonMissing > 0 && nums.length / nonMissing >= 0.85;
    if (isNumeric && nums.length > 0) {
      const min = Math.min(...nums);
      const max = Math.max(...nums);
      const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      return {
        name: col,
        missing,
        uniqueCount: uniques.size,
        numeric: true,
        min: Number(min.toFixed(2)),
        max: Number(max.toFixed(2)),
        mean: Number(mean.toFixed(2)),
      };
    }

    return {
      name: col,
      missing,
      uniqueCount: uniques.size,
      numeric: false,
    };
  });

  return {
    rowCount: rows.length,
    colCount: headers.length,
    headers,
    previewRows: rows.slice(0, 6),
    columnStats,
  };
}

export function generateSupervisorBriefPdf(workspace: ResearchWorkspace): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const margin = 44;
  const maxWidth = doc.internal.pageSize.getWidth() - margin * 2;
  let y = 52;

  const ensureSpace = (needed: number) => {
    if (y + needed > doc.internal.pageSize.getHeight() - 48) {
      doc.addPage();
      y = 48;
    }
  };

  doc.setFillColor(26, 100, 240);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 10, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(workspace.title, maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 20 + 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Academic X Research Hub · ${RESEARCH_PROJECT_TYPE_LABELS[workspace.type]} (${workspace.year}) · Supervisor: ${workspace.supervisor}`,
    margin,
    y
  );
  y += 18;

  const prog = computeRoadmapProgress(workspace.roadmap);
  doc.setDrawColor(220, 232, 250);
  doc.line(margin, y, margin + maxWidth, y);
  y += 18;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(26, 100, 240);
  doc.text(
    `Overall Progress: ${prog.pct}% (${prog.completed}/${prog.total} steps done)  |  Files: ${workspace.files.length}  |  Papers: ${workspace.papers.length}  |  Experiments: ${workspace.experiments.length}`,
    margin,
    y
  );
  y += 22;

  if (workspace.abstract) {
    ensureSpace(50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Abstract', margin, y);
    y += 14;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(workspace.abstract, maxWidth);
    doc.text(lines, margin, y);
    y += lines.length * 13 + 12;
  }

  ensureSpace(60);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('Thesis Roadmap', margin, y);
  y += 15;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  for (const step of workspace.roadmap) {
    ensureSpace(16);
    const statusTag =
      step.status === 'completed' ? '[DONE]' : step.status === 'in_progress' ? '[IN PROGRESS]' : '[PENDING]';
    doc.setTextColor(step.status === 'completed' ? 5 : 51, step.status === 'completed' ? 150 : 65, step.status === 'completed' ? 105 : 85);
    doc.text(`${step.order}. ${step.title} — ${statusTag}`, margin + 4, y);
    y += 14;
  }
  y += 10;

  if (workspace.experiments.length > 0) {
    ensureSpace(50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Model / Experiment Results', margin, y);
    y += 15;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const bestId = getBestExperimentId(workspace.experiments);
    for (const exp of workspace.experiments) {
      ensureSpace(16);
      const star = exp.id === bestId ? ' [BEST]' : '';
      doc.text(
        `- ${exp.name}${star} (${exp.dataset || 'Dataset'}): Acc=${exp.accuracy ?? '-'}% | Prec=${exp.precision ?? '-'}% | Rec=${exp.recall ?? '-'}% | F1=${exp.f1Score ?? '-'}%`,
        margin + 4,
        y
      );
      y += 13;
    }
    y += 10;
  }

  if (workspace.papers.length > 0) {
    ensureSpace(50);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('References (IEEE Style — Verify Manually)', margin, y);
    y += 15;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    workspace.papers.forEach((p, idx) => {
      const refLines = doc.splitTextToSize(formatCitation(p, 'IEEE', idx + 1), maxWidth);
      ensureSpace(refLines.length * 12 + 4);
      doc.text(refLines, margin + 4, y);
      y += refLines.length * 11 + 5;
    });
  }

  return doc;
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeTime(ts?: number): string {
  if (!ts) return 'Not synced';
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

function escapeCsvCell(value: string | number | undefined): string {
  const s = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function escapeLatexText(value: string | undefined): string {
  return (value || '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

export function buildExperimentsCsv(experiments: ResearchExperiment[]): string {
  const header = ['Name', 'Dataset', 'Accuracy (%)', 'Precision (%)', 'Recall (%)', 'F1-Score (%)', 'Loss', 'Notes'];
  const rows = experiments.map((e) => [
    escapeCsvCell(e.name),
    escapeCsvCell(e.dataset),
    escapeCsvCell(e.accuracy),
    escapeCsvCell(e.precision),
    escapeCsvCell(e.recall),
    escapeCsvCell(e.f1Score),
    escapeCsvCell(e.loss),
    escapeCsvCell(e.notes),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n') + '\n';
}

export function buildExperimentsLatexTable(experiments: ResearchExperiment[]): string {
  const bestId = getBestExperimentId(experiments);
  const lines = [
    '\\begin{table}[htbp]',
    '\\centering',
    '\\caption{Model Performance Comparison}',
    '\\begin{tabular}{lccccc}',
    '\\hline',
    'Model & Dataset & Acc (\\%) & Prec (\\%) & Rec (\\%) & F1 (\\%) \\\\',
    '\\hline',
  ];
  for (const e of experiments) {
    const isBest = e.id === bestId;
    const fmt = (v?: number) => (typeof v === 'number' ? (isBest ? `\\textbf{${v}}` : `${v}`) : '--');
    const name = isBest ? `\\textbf{${escapeLatexText(e.name)}}` : escapeLatexText(e.name);
    lines.push(
      `${name} & ${escapeLatexText(e.dataset)} & ${fmt(e.accuracy)} & ${fmt(e.precision)} & ${fmt(e.recall)} & ${fmt(e.f1Score)} \\\\`
    );
  }
  lines.push('\\hline', '\\end{tabular}', '\\end{table}');
  return lines.join('\n');
}

export function buildPaperMatrixCsv(papers: ResearchPaper[]): string {
  const header = ['Title', 'Authors', 'Year', 'Venue', 'DOI', 'Status', 'Manually Verified', 'Problem', 'Method', 'Dataset', 'Key Result', 'Limitation / Gap'];
  const rows = papers.map((p) => [
    escapeCsvCell(p.title),
    escapeCsvCell(p.authors),
    escapeCsvCell(p.year),
    escapeCsvCell(p.venue),
    escapeCsvCell(p.doi),
    escapeCsvCell(p.status),
    escapeCsvCell(p.verifiedManually ? 'Yes' : 'No'),
    escapeCsvCell(p.problem),
    escapeCsvCell(p.method),
    escapeCsvCell(p.dataset),
    escapeCsvCell(p.keyResult),
    escapeCsvCell(p.limitation),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n') + '\n';
}

export function buildPaperMatrixLatexTable(papers: ResearchPaper[]): string {
  const lines = [
    '% NOTE: Verify all paper details manually against original published sources.',
    '\\begin{table*}[htbp]',
    '\\centering',
    '\\caption{Literature Review Comparison Matrix}',
    '\\begin{tabular}{p{3.6cm}p{2.4cm}p{2.2cm}p{2.4cm}p{3.2cm}}',
    '\\hline',
    'Paper (Year) & Method & Dataset & Key Result & Limitation / Gap \\\\',
    '\\hline',
  ];
  for (const p of papers) {
    lines.push(
      `${escapeLatexText(p.title)} (${escapeLatexText(p.year || 'n.d.')}) & ${escapeLatexText(p.method || '--')} & ${escapeLatexText(p.dataset || '--')} & ${escapeLatexText(p.keyResult || '--')} & ${escapeLatexText(p.limitation || '--')} \\\\`
    );
  }
  lines.push('\\hline', '\\end{tabular}', '\\end{table*}');
  return lines.join('\n');
}

export function extractResearchGaps(papers: ResearchPaper[]): Array<{
  paperId: string;
  paperTitle: string;
  year: string;
  limitation: string;
}> {
  return papers
    .filter((p) => typeof p.limitation === 'string' && p.limitation.trim().length > 0)
    .map((p) => ({
      paperId: p.id,
      paperTitle: p.title,
      year: p.year || 'n.d.',
      limitation: p.limitation!.trim(),
    }));
}

export function getPaperReadingFunnel(papers: ResearchPaper[]): {
  toRead: number;
  reading: number;
  read: number;
  cited: number;
  unverified: number;
} {
  let toRead = 0;
  let reading = 0;
  let read = 0;
  let cited = 0;
  let unverified = 0;
  for (const p of papers) {
    if (p.status === 'to_read') toRead++;
    else if (p.status === 'reading') reading++;
    else if (p.status === 'read') read++;
    else if (p.status === 'cited') cited++;
    if (!p.verifiedManually) unverified++;
  }
  return { toRead, reading, read, cited, unverified };
}

export function getDateCountdownLabel(dateStr: string, todayStr = getDhakaNowParts().dateStr): {
  label: string;
  daysDiff: number;
  tone: 'overdue' | 'today' | 'soon' | 'later';
} {
  const target = new Date(`${dateStr}T00:00:00Z`).getTime();
  const today = new Date(`${todayStr}T00:00:00Z`).getTime();
  if (!Number.isFinite(target) || !Number.isFinite(today)) {
    return { label: dateStr, daysDiff: 0, tone: 'later' };
  }
  const daysDiff = Math.round((target - today) / 86_400_000);
  if (daysDiff < 0) return { label: `${Math.abs(daysDiff)}d overdue`, daysDiff, tone: 'overdue' };
  if (daysDiff === 0) return { label: 'Today', daysDiff, tone: 'today' };
  if (daysDiff === 1) return { label: 'Tomorrow', daysDiff, tone: 'soon' };
  if (daysDiff <= 7) return { label: `In ${daysDiff}d`, daysDiff, tone: 'soon' };
  return { label: `In ${daysDiff}d`, daysDiff, tone: 'later' };
}

export function buildWorkspaceMarkdownSummary(workspace: ResearchWorkspace): string {
  const prog = computeRoadmapProgress(workspace.roadmap);
  const gaps = extractResearchGaps(workspace.papers);
  const bestId = getBestExperimentId(workspace.experiments);
  const lines = [
    `# ${workspace.title}`,
    `- **Type:** ${RESEARCH_PROJECT_TYPE_LABELS[workspace.type]} (${workspace.year})`,
    `- **Supervisor:** ${workspace.supervisor}`,
    workspace.teamMembers.length > 0 ? `- **Team:** ${workspace.teamMembers.join(', ')}` : '',
    `- **Progress:** ${prog.pct}% (${prog.completed}/${prog.total} steps completed)`,
    '',
    workspace.abstract ? `## Abstract\n${workspace.abstract}\n` : '',
    workspace.objectives ? `## Objectives\n${workspace.objectives}\n` : '',
    '## Thesis Roadmap',
    ...workspace.roadmap.map(
      (s) => `- [${s.status === 'completed' ? 'x' : s.status === 'in_progress' ? '/' : ' '}] ${s.order}. ${s.title}${s.dueDate ? ` (Due: ${s.dueDate})` : ''}`
    ),
    '',
  ];

  if (workspace.experiments.length > 0) {
    lines.push('## Model / Experiment Results', '| Model | Dataset | Acc | Prec | Rec | F1 |', '| --- | --- | --- | --- | --- | --- |');
    for (const e of workspace.experiments) {
      const star = e.id === bestId ? ' (Best)' : '';
      lines.push(`| ${e.name}${star} | ${e.dataset} | ${e.accuracy ?? '-'}% | ${e.precision ?? '-'}% | ${e.recall ?? '-'}% | ${e.f1Score ?? '-'}% |`);
    }
    lines.push('');
  }

  if (gaps.length > 0) {
    lines.push('## Identified Research Gaps');
    for (const g of gaps) {
      lines.push(`- **${g.paperTitle} (${g.year}):** ${g.limitation}`);
    }
    lines.push('');
  }

  if (workspace.papers.length > 0) {
    lines.push('## References (Verify Manually Against Original Sources)');
    workspace.papers.forEach((p, i) => {
      lines.push(`${i + 1}. ${formatCitation(p, 'IEEE', i + 1)}`);
    });
    lines.push('');
  }

  return lines.filter((l) => l !== undefined).join('\n');
}

export function validateImportedWorkspace(raw: unknown): ResearchWorkspace {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid JSON backup file.');
  }
  const obj = raw as Record<string, any>;
  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    throw new Error('Workspace backup is missing a valid title.');
  }
  const now = Date.now();
  const base = createWorkspaceFromTemplate({
    title: obj.title.trim(),
    type: ['thesis', 'fyp', 'project', 'paper'].includes(obj.type) ? obj.type : 'thesis',
    template: ['ml_ai', 'software', 'survey'].includes(obj.template) ? obj.template : 'ml_ai',
    supervisor: typeof obj.supervisor === 'string' ? obj.supervisor : undefined,
    year: typeof obj.year === 'string' ? obj.year : undefined,
    abstract: typeof obj.abstract === 'string' ? obj.abstract : undefined,
    objectives: typeof obj.objectives === 'string' ? obj.objectives : undefined,
  });

  return {
    ...base,
    ...obj,
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : makeResearchId('ws'),
    title: obj.title.trim(),
    roadmap: Array.isArray(obj.roadmap) && obj.roadmap.length > 0 ? obj.roadmap : base.roadmap,
    folders: Array.isArray(obj.folders) && obj.folders.length > 0 ? obj.folders : base.folders,
    files: Array.isArray(obj.files) ? obj.files : [],
    papers: Array.isArray(obj.papers) ? obj.papers : [],
    notes: Array.isArray(obj.notes) ? obj.notes : [],
    tasks: Array.isArray(obj.tasks) ? obj.tasks : [],
    experiments: Array.isArray(obj.experiments) ? obj.experiments : [],
    meetings: Array.isArray(obj.meetings) ? obj.meetings : [],
    xyraHistory: Array.isArray(obj.xyraHistory) ? obj.xyraHistory.slice(-20) : [],
    teamMembers: Array.isArray(obj.teamMembers) ? obj.teamMembers : base.teamMembers,
    activity: Array.isArray(obj.activity) ? obj.activity : base.activity,
    defenseChecklist:
      obj.defenseChecklist && typeof obj.defenseChecklist === 'object' ? obj.defenseChecklist : {},
    chapters: Array.isArray(obj.chapters) ? obj.chapters : undefined,
    updatedAt: now,
  } as ResearchWorkspace;
}

export function buildAllCitationsText(
  papers: ResearchPaper[],
  style: CitationStyle
): string {
  if (style === 'BibTeX') {
    return buildBibTeXExport(papers);
  }
  const header = [
    `References (${style} Style)`,
    'NOTE: Verify all authors, titles, venues, years, and DOIs manually against original published sources.',
    '',
  ];
  const body = papers.map((p, idx) =>
    style === 'IEEE'
      ? formatCitation(p, 'IEEE', idx + 1)
      : `${idx + 1}. ${formatCitation(p, style, idx + 1)}`
  );
  return [...header, ...body].join('\n');
}

export function buildIcsForResearchMeetings(
  workspaceTitle: string,
  meetings: Array<{
    id: string;
    title: string;
    date: string;
    time?: string;
    location?: string;
    agenda?: string;
  }>
): string {
  const esc = (s: string) =>
    s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Academic X//Research Hub//EN',
    'CALSCALE:GREGORIAN',
  ];

  for (const m of meetings) {
    const cleanDate = m.date.replace(/-/g, '');
    if (!/^\d{8}$/.test(cleanDate)) continue;
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${m.id}@academicx.researchhub`);
    if (m.time && /^\d{2}:\d{2}$/.test(m.time)) {
      const t = m.time.replace(':', '') + '00';
      const endHour = String((Number(m.time.slice(0, 2)) + 1) % 24).padStart(2, '0');
      const endT = `${endHour}${m.time.slice(3, 5)}00`;
      lines.push(`DTSTART:${cleanDate}T${t}`);
      lines.push(`DTEND:${cleanDate}T${endT}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${cleanDate}`);
    }
    lines.push(`SUMMARY:${esc(`[Research] ${m.title}`)}`);
    if (m.location) lines.push(`LOCATION:${esc(m.location)}`);
    lines.push(`DESCRIPTION:${esc([workspaceTitle, m.agenda].filter(Boolean).join(' — '))}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export function duplicateWorkspace(source: ResearchWorkspace): ResearchWorkspace {
  const now = Date.now();
  return {
    ...source,
    id: makeResearchId('ws'),
    title: `${source.title} (Copy)`,
    status: 'active',
    driveFolderId: undefined,
    driveJsonFileId: undefined,
    lastSyncedAt: undefined,
    folders: source.folders.map((f) => ({
      ...f,
      id: makeResearchId('fld'),
      driveFolderId: undefined,
    })),
    files: [],
    activity: [
      {
        id: makeResearchId('act'),
        action: 'Workspace duplicated',
        detail: `Cloned structure & notes from "${source.title}"`,
        timestamp: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
}

export interface DefenseCheckItem {
  id: string;
  label: string;
  autoDone?: boolean;
}

export function getDefenseChecklistItems(ws: ResearchWorkspace): DefenseCheckItem[] {
  const hasProposal = ws.files.some((f) =>
    ws.folders.find((fl) => fl.id === f.folderId)?.name.startsWith('01')
  );
  const hasFinalThesis = ws.files.some((f) =>
    ws.folders.find((fl) => fl.id === f.folderId)?.name.startsWith('09')
  );
  const allVerified = ws.papers.length > 0 && ws.papers.every((p) => p.verifiedManually);
  const hasExperiments = ws.experiments.length > 0;

  return [
    { id: 'proposal_approved', label: 'Proposal approved & uploaded in Folder 01', autoDone: hasProposal },
    { id: 'lit_verified', label: 'All cited references manually verified against original papers', autoDone: allVerified },
    { id: 'dataset_backup', label: 'Dataset & source code backed up to Drive Folders 03–04' },
    { id: 'results_exported', label: 'Model metrics / results exported to CSV or LaTeX', autoDone: hasExperiments },
    { id: 'final_pdf_uploaded', label: 'Final thesis report & slides uploaded in Folder 09', autoDone: hasFinalThesis },
    { id: 'viva_rehearsed', label: 'Mock defense viva questions rehearsed & timed' },
  ];
}

export function getDefaultChapters(type: ResearchProjectType = 'thesis'): ResearchChapter[] {
  const isPaper = type === 'paper';
  const defs = isPaper
    ? [
        { title: 'Introduction & Problem Statement', targetWords: 800 },
        { title: 'Related Work & Research Gaps', targetWords: 1200 },
        { title: 'Proposed Methodology', targetWords: 1500 },
        { title: 'Experiments & Results Analysis', targetWords: 1500 },
        { title: 'Conclusion & Future Work', targetWords: 600 },
      ]
    : [
        { title: 'Chapter 1 — Introduction', targetWords: 1800 },
        { title: 'Chapter 2 — Literature Review', targetWords: 3000 },
        { title: 'Chapter 3 — Methodology', targetWords: 2800 },
        { title: 'Chapter 4 — Results & Discussion', targetWords: 3000 },
        { title: 'Chapter 5 — Conclusion & Future Work', targetWords: 1200 },
      ];
  return defs.map((d, idx) => ({
    id: makeResearchId(`ch${idx + 1}`),
    order: idx + 1,
    title: d.title,
    targetWords: d.targetWords,
    currentWords: 0,
    status: 'not_started',
  }));
}

export function computeChapterWritingStats(chapters: ResearchChapter[]): {
  totalWords: number;
  totalTarget: number;
  pct: number;
  doneCount: number;
} {
  if (chapters.length === 0) {
    return { totalWords: 0, totalTarget: 0, pct: 0, doneCount: 0 };
  }
  const totalWords = chapters.reduce((acc, c) => acc + Math.max(0, Number(c.currentWords) || 0), 0);
  const totalTarget = chapters.reduce((acc, c) => acc + Math.max(0, Number(c.targetWords) || 0), 0);
  const doneCount = chapters.filter((c) => c.status === 'done').length;
  const pct = totalTarget > 0 ? Math.min(100, Math.round((totalWords / totalTarget) * 100)) : 0;
  return { totalWords, totalTarget, pct, doneCount };
}

export function normalizePaperDoi(raw?: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, '')
    .replace(/^doi:\s*/, '')
    .replace(/[.,;]+$/, '');
}

function normalizePaperTitleKey(raw?: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function findDuplicatePaper(
  papers: ResearchPaper[],
  candidate: { title?: string; doi?: string },
  excludeId?: string | null
): { paper: ResearchPaper; reason: 'doi' | 'title' } | null {
  const candDoi = normalizePaperDoi(candidate.doi);
  const candTitle = normalizePaperTitleKey(candidate.title);

  for (const p of papers) {
    if (excludeId && p.id === excludeId) continue;
    const pDoi = normalizePaperDoi(p.doi);
    if (candDoi && pDoi && candDoi === pDoi) {
      return { paper: p, reason: 'doi' };
    }
  }

  if (candTitle && candTitle.length >= 6) {
    for (const p of papers) {
      if (excludeId && p.id === excludeId) continue;
      if (normalizePaperTitleKey(p.title) === candTitle) {
        return { paper: p, reason: 'title' };
      }
    }
  }

  return null;
}

function stripOuterBracesAndQuotes(val: string): string {
  let out = val.trim();
  while (
    (out.startsWith('{') && out.endsWith('}')) ||
    (out.startsWith('"') && out.endsWith('"'))
  ) {
    out = out.slice(1, -1).trim();
  }
  return out
    .replace(/\\&/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/[{}]/g, '')
    .trim();
}

export function parseBibTeXImport(rawText: string): Array<Partial<ResearchPaper>> {
  const results: Array<Partial<ResearchPaper>> = [];
  const entryStarts: number[] = [];
  const startRegex = /@[a-zA-Z]+\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = startRegex.exec(rawText)) !== null) {
    entryStarts.push(match.index);
  }

  for (let i = 0; i < entryStarts.length; i++) {
    const start = entryStarts[i];
    const openBrace = rawText.indexOf('{', start);
    if (openBrace === -1) continue;

    // Walk balanced braces so nested {Title} values never truncate an entry
    let depth = 1;
    let idx = openBrace + 1;
    while (idx < rawText.length && depth > 0) {
      if (rawText[idx] === '{') depth++;
      else if (rawText[idx] === '}') depth--;
      idx++;
    }
    const body = rawText.slice(openBrace + 1, idx - 1);
    const firstComma = body.indexOf(',');
    if (firstComma === -1) continue;
    const fieldsRaw = body.slice(firstComma + 1);

    const fields: Record<string, string> = {};
    let pos = 0;
    while (pos < fieldsRaw.length) {
      while (pos < fieldsRaw.length && /[\s,]/.test(fieldsRaw[pos])) pos++;
      if (pos >= fieldsRaw.length) break;

      const eqIdx = fieldsRaw.indexOf('=', pos);
      if (eqIdx === -1) break;
      const key = fieldsRaw.slice(pos, eqIdx).trim().toLowerCase();
      pos = eqIdx + 1;
      while (pos < fieldsRaw.length && /\s/.test(fieldsRaw[pos])) pos++;
      if (pos >= fieldsRaw.length) break;

      let value = '';
      if (fieldsRaw[pos] === '{') {
        let d = 1;
        const valStart = pos + 1;
        pos++;
        while (pos < fieldsRaw.length && d > 0) {
          if (fieldsRaw[pos] === '{') d++;
          else if (fieldsRaw[pos] === '}') d--;
          pos++;
        }
        value = fieldsRaw.slice(valStart, Math.max(valStart, pos - 1));
      } else if (fieldsRaw[pos] === '"') {
        const valStart = pos + 1;
        pos++;
        while (pos < fieldsRaw.length) {
          if (fieldsRaw[pos] === '"' && fieldsRaw[pos - 1] !== '\\') {
            pos++;
            break;
          }
          pos++;
        }
        value = fieldsRaw.slice(valStart, Math.max(valStart, pos - 1));
      } else {
        const valStart = pos;
        while (pos < fieldsRaw.length && fieldsRaw[pos] !== ',' && fieldsRaw[pos] !== '\n') pos++;
        value = fieldsRaw.slice(valStart, pos);
      }

      if (key) fields[key] = stripOuterBracesAndQuotes(value);
    }

    const title = fields.title || '';
    if (!title) continue;
    const authors = (fields.author || '').replace(/\s+and\s+/gi, ', ');
    const doi = normalizePaperDoi(fields.doi);
    results.push({
      title,
      authors,
      year: (fields.year || '').replace(/[^0-9]/g, '').slice(0, 4),
      venue: fields.journal || fields.booktitle || fields.publisher || '',
      volume: fields.volume || '',
      pages: (fields.pages || '').replace(/--/g, '-'),
      doi,
      url: fields.url || (doi ? `https://doi.org/${doi}` : ''),
      status: 'to_read',
      verifiedManually: false,
    });
  }

  return results;
}

export function parseRisImport(rawText: string): Array<Partial<ResearchPaper>> {
  const results: Array<Partial<ResearchPaper>> = [];
  const lines = rawText.split(/\r?\n/);
  let current: {
    title: string;
    authors: string[];
    year: string;
    venue: string;
    volume: string;
    startPage: string;
    endPage: string;
    doi: string;
    url: string;
  } | null = null;

  const ensureCurrent = () => {
    if (!current) {
      current = {
        title: '',
        authors: [],
        year: '',
        venue: '',
        volume: '',
        startPage: '',
        endPage: '',
        doi: '',
        url: '',
      };
    }
    return current;
  };

  const flush = () => {
    if (!current || !current.title.trim()) {
      current = null;
      return;
    }
    const pages =
      current.startPage && current.endPage
        ? `${current.startPage}-${current.endPage}`
        : current.startPage || current.endPage || '';
    const doi = normalizePaperDoi(current.doi);
    results.push({
      title: current.title.trim(),
      authors: current.authors.join(', '),
      year: current.year.replace(/[^0-9]/g, '').slice(0, 4),
      venue: current.venue.trim(),
      volume: current.volume.trim(),
      pages,
      doi,
      url: current.url.trim() || (doi ? `https://doi.org/${doi}` : ''),
      status: 'to_read',
      verifiedManually: false,
    });
    current = null;
  };

  for (const line of lines) {
    const m = /^([A-Z0-9]{2})\s{1,3}-\s*(.*)$/.exec(line);
    if (!m) continue;
    const tag = m[1];
    const val = m[2].trim();
    if (tag === 'TY') {
      flush();
      ensureCurrent();
    } else if (tag === 'ER') {
      flush();
    } else {
      const rec = ensureCurrent();
      if ((tag === 'TI' || tag === 'T1') && !rec.title) rec.title = val;
      else if (tag === 'AU' || tag === 'A1') {
        if (val) rec.authors.push(val);
      } else if ((tag === 'PY' || tag === 'Y1') && !rec.year) rec.year = val.slice(0, 4);
      else if ((tag === 'JO' || tag === 'T2' || tag === 'JF' || tag === 'BT') && !rec.venue) rec.venue = val;
      else if (tag === 'VL' && !rec.volume) rec.volume = val;
      else if (tag === 'SP' && !rec.startPage) rec.startPage = val;
      else if (tag === 'EP' && !rec.endPage) rec.endPage = val;
      else if (tag === 'DO' && !rec.doi) rec.doi = val;
      else if (tag === 'UR' && !rec.url) rec.url = val;
    }
  }
  flush();
  return results;
}

export interface ExperimentMetricDelta {
  key: 'accuracy' | 'precision' | 'recall' | 'f1Score' | 'loss';
  label: string;
  unit: string;
  lowerIsBetter: boolean;
  valA?: number;
  valB?: number;
  delta: number | null; // B - A
  improved: boolean | null;
}

export function computeExperimentDelta(
  runA: ResearchExperiment,
  runB: ResearchExperiment
): ExperimentMetricDelta[] {
  const defs: Array<{
    key: ExperimentMetricDelta['key'];
    label: string;
    unit: string;
    lowerIsBetter: boolean;
  }> = [
    { key: 'f1Score', label: 'F1-Score', unit: '%', lowerIsBetter: false },
    { key: 'accuracy', label: 'Accuracy', unit: '%', lowerIsBetter: false },
    { key: 'precision', label: 'Precision', unit: '%', lowerIsBetter: false },
    { key: 'recall', label: 'Recall', unit: '%', lowerIsBetter: false },
    { key: 'loss', label: 'Loss', unit: '', lowerIsBetter: true },
  ];

  return defs.map((d) => {
    const a = typeof runA[d.key] === 'number' && Number.isFinite(runA[d.key]) ? Number(runA[d.key]) : undefined;
    const b = typeof runB[d.key] === 'number' && Number.isFinite(runB[d.key]) ? Number(runB[d.key]) : undefined;
    if (a === undefined || b === undefined) {
      return { ...d, valA: a, valB: b, delta: null, improved: null };
    }
    const rawDiff = d.key === 'loss' ? Number((b - a).toFixed(4)) : Number((b - a).toFixed(2));
    const improved = rawDiff === 0 ? null : d.lowerIsBetter ? rawDiff < 0 : rawDiff > 0;
    return { ...d, valA: a, valB: b, delta: rawDiff, improved };
  });
}

interface DefenseSlide {
  num: number;
  title: string;
  bullets: string[];
}

function buildDefenseSlidesData(ws: ResearchWorkspace): DefenseSlide[] {
  const prog = computeRoadmapProgress(ws.roadmap);
  const gaps = extractResearchGaps(ws.papers);
  const bestId = getBestExperimentId(ws.experiments);
  const bestExp = ws.experiments.find((e) => e.id === bestId) || ws.experiments[0];
  const datasets = Array.from(
    new Set(
      [...ws.experiments.map((e) => e.dataset), ...ws.papers.map((p) => p.dataset || '')].filter(Boolean)
    )
  );
  const objectiveBullets = ws.objectives
    ? ws.objectives
        .split(/\r?\n/)
        .map((l) => l.replace(/^[-•*\d.)\s]+/, '').trim())
        .filter(Boolean)
        .slice(0, 5)
    : ['Define clear measurable research objectives and evaluation metrics.'];

  const refBullets =
    ws.papers.length > 0
      ? ws.papers.slice(0, 6).map((p, i) => formatCitation(p, 'IEEE', i + 1))
      : ['Add verified peer-reviewed papers in the Papers tab before defense.'];
  refBullets.push(
    'NOTE: Manually verify all authors, titles, venues, years, and DOIs against original published sources.'
  );

  return [
    {
      num: 1,
      title: 'Title Slide',
      bullets: [
        ws.title,
        `Type: ${RESEARCH_PROJECT_TYPE_LABELS[ws.type]} · Year: ${ws.year}`,
        `Supervisor: ${ws.supervisor}`,
        ws.teamMembers.length > 0
          ? `Presented by: ${ws.teamMembers.join(', ')}`
          : 'Presented by: Research Team',
      ],
    },
    {
      num: 2,
      title: 'Problem Statement',
      bullets: ws.abstract
        ? [ws.abstract.slice(0, 260) + (ws.abstract.length > 260 ? '...' : '')]
        : ['Explain the real-world problem and why current solutions fall short.'],
    },
    {
      num: 3,
      title: 'Research Objectives',
      bullets: objectiveBullets,
    },
    {
      num: 4,
      title: 'Literature Review & Research Gaps',
      bullets:
        gaps.length > 0
          ? gaps.slice(0, 4).map((g) => `${g.paperTitle} (${g.year}): ${g.limitation}`)
          : [
              `Reviewed ${ws.papers.length} paper(s). Record limitations in the Papers tab to auto-list gaps here.`,
            ],
    },
    {
      num: 5,
      title: 'Proposed Methodology',
      bullets: [
        'System architecture / workflow diagram (from Drive Folder 05 — Methodology)',
        `Roadmap status: ${prog.completed}/${prog.total} steps completed (${prog.pct}%)`,
        'Baseline vs. proposed approach comparison & validation strategy',
      ],
    },
    {
      num: 6,
      title: 'Dataset & Experimental Setup',
      bullets: [
        datasets.length > 0
          ? `Datasets: ${datasets.slice(0, 4).join(', ')}`
          : 'Dataset source, sample size, and train/val/test split',
        'Preprocessing, missing-value handling & feature engineering',
        'Tools, frameworks & hardware environment (backup in Folders 03–04)',
      ],
    },
    {
      num: 7,
      title: 'Model Results & Comparison',
      bullets:
        ws.experiments.length > 0
          ? ws.experiments.slice(0, 5).map((e) => {
              const star = e.id === bestId ? ' [BEST]' : '';
              return `${e.name}${star}: Acc ${e.accuracy ?? '-'}% | Prec ${e.precision ?? '-'}% | Rec ${e.recall ?? '-'}% | F1 ${e.f1Score ?? '-'}%${
                typeof e.loss === 'number' ? ` | Loss ${e.loss}` : ''
              }`;
            })
          : ['Log experiment runs in the Experiments tab to auto-populate comparison metrics.'],
    },
    {
      num: 8,
      title: 'Key Findings & Discussion',
      bullets: [
        bestExp
          ? `Top performing run: ${bestExp.name} (${bestExp.dataset}) with F1 ${bestExp.f1Score ?? '-'}% / Acc ${bestExp.accuracy ?? '-'}%.`
          : 'Highlight your strongest quantitative and qualitative observations.',
        'Discuss error cases, trade-offs, and practical implications.',
        'Compare improvements directly against reviewed baseline papers.',
      ],
    },
    {
      num: 9,
      title: 'Limitations & Future Work',
      bullets: [
        'Dataset scale, generalization, or compute constraints encountered',
        'Planned extensions and real-world deployment roadmap',
        'Potential follow-up journal or conference publication',
      ],
    },
    {
      num: 10,
      title: 'References (Verify Manually)',
      bullets: refBullets,
    },
  ];
}

export function buildDefenseSlideOutlineMarkdown(ws: ResearchWorkspace): string {
  const slides = buildDefenseSlidesData(ws);
  const lines = [
    `# Defense Presentation Outline — ${ws.title}`,
    `> Generated from Academic X Research Hub (${RESEARCH_PROJECT_TYPE_LABELS[ws.type]}, ${ws.year})`,
    '',
  ];
  for (const s of slides) {
    lines.push(`## Slide ${s.num}: ${s.title}`);
    for (const b of s.bullets) lines.push(`- ${b}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function generateDefenseSlideOutlinePdf(ws: ResearchWorkspace): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 44;
  const slides = buildDefenseSlidesData(ws);

  slides.forEach((slide, idx) => {
    if (idx > 0) doc.addPage();
    doc.setFillColor(26, 100, 240);
    doc.rect(0, 0, pageW, 12, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(26, 100, 240);
    doc.text(`SLIDE ${slide.num} OF ${slides.length}  ·  ACADEMIC X DEFENSE OUTLINE`, margin, 46);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42);
    doc.text(slide.title, margin, 78);

    doc.setDrawColor(207, 224, 252);
    doc.line(margin, 94, pageW - margin, 94);

    let y = 128;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(13);
    doc.setTextColor(30, 41, 59);
    for (const bullet of slide.bullets) {
      const wrapped = doc.splitTextToSize(`•  ${bullet}`, pageW - margin * 2);
      if (y + wrapped.length * 19 > pageH - 44) break;
      doc.text(wrapped, margin, y);
      y += wrapped.length * 19 + 10;
    }

    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`${ws.title.slice(0, 70)} · Supervisor: ${ws.supervisor}`, margin, pageH - 22);
  });

  return doc;
}


