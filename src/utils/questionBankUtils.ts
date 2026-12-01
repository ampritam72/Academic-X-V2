/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SEMESTER_LIST, type SemesterId } from '../data/cseCourses';
import {
  EXAM_TYPES,
  SESSION_TERMS,
  type ExamType,
  type QuestionBankFilterState,
  type QuestionFileType,
  type QuestionPaper,
  type QuestionPaperInput,
  type SessionOption,
  type SessionTerm,
} from '../types/questionBank';

export function buildSessionKey(term: SessionTerm, year: number): string {
  return `${term}-${year}`;
}

export function formatSessionLabel(term: SessionTerm, year: number): string {
  return `${term} ${year}`;
}

export function parseSessionKey(sessionKey: string): { term: SessionTerm; year: number } | null {
  const match = String(sessionKey || '').trim().match(/^(Spring|Summer)-(\d{4})$/);
  if (!match) return null;
  const term = match[1] as SessionTerm;
  const year = parseInt(match[2], 10);
  if (year < 2018 || year > 2035) return null;
  return { term, year };
}

/**
 * Generates chronological Spring & Summer academic sessions newest-first
 * (Summer comes after Spring within the same calendar year).
 */
export function generateAcademicSessions(
  startYear = 2023,
  endYear?: number
): SessionOption[] {
  const nowYear = new Date().getFullYear();
  const resolvedEnd = Math.max(endYear ?? Math.max(nowYear, 2026), startYear);
  const list: SessionOption[] = [];
  for (let year = resolvedEnd; year >= startYear; year--) {
    list.push({
      term: 'Summer',
      year,
      key: buildSessionKey('Summer', year),
      label: formatSessionLabel('Summer', year),
    });
    list.push({
      term: 'Spring',
      year,
      key: buildSessionKey('Spring', year),
      label: formatSessionLabel('Spring', year),
    });
  }
  return list;
}

/**
 * Merges standard generated sessions with any extra historical/future sessions present in saved papers.
 */
export function buildMergedSessionOptions(papers: QuestionPaper[]): SessionOption[] {
  const map = new Map<string, SessionOption>();
  for (const s of generateAcademicSessions(2023, Math.max(new Date().getFullYear(), 2026))) {
    map.set(s.key, s);
  }
  for (const p of papers) {
    if (!map.has(p.sessionKey)) {
      map.set(p.sessionKey, {
        term: p.sessionTerm,
        year: p.sessionYear,
        key: p.sessionKey,
        label: formatSessionLabel(p.sessionTerm, p.sessionYear),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year;
    // Summer is later in the year than Spring
    if (a.term === b.term) return 0;
    return a.term === 'Summer' ? -1 : 1;
  });
}

export function extractGoogleDriveFileId(url: string): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const byPath = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (byPath) return byPath[1];
  const byQuery = trimmed.match(/drive\.google\.com\/(?:open|uc)\?[^#]*id=([a-zA-Z0-9_-]{10,})/);
  if (byQuery) return byQuery[1];
  return null;
}

export function detectQuestionFileType(url: string, explicitDriveId?: string): QuestionFileType {
  if (explicitDriveId || extractGoogleDriveFileId(url)) return 'drive';
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.pdf')) return 'pdf';
  if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(clean)) return 'image';
  return 'link';
}

export function getEmbedPreviewUrl(
  fileUrl: string,
  fileType: QuestionFileType,
  driveFileId?: string
): { mode: 'iframe' | 'image' | 'external'; src: string; downloadUrl: string } {
  const safeUrl = (fileUrl || '').trim();
  const isHttpsUrl = (() => {
    try {
      return new URL(safeUrl).protocol === 'https:';
    } catch {
      return false;
    }
  })();

  const rawDriveId = (driveFileId || extractGoogleDriveFileId(safeUrl) || '').trim();
  const resolvedDriveId = /^[a-zA-Z0-9_-]{10,128}$/.test(rawDriveId) ? rawDriveId : '';

  if (resolvedDriveId) {
    return {
      mode: 'iframe',
      src: `https://drive.google.com/file/d/${encodeURIComponent(resolvedDriveId)}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${encodeURIComponent(resolvedDriveId)}`,
    };
  }

  if (!isHttpsUrl) {
    return { mode: 'external', src: '', downloadUrl: '' };
  }

  if (fileType === 'image') {
    return { mode: 'image', src: safeUrl, downloadUrl: safeUrl };
  }

  if (fileType === 'pdf') {
    return { mode: 'iframe', src: safeUrl, downloadUrl: safeUrl };
  }

  return { mode: 'external', src: safeUrl, downloadUrl: safeUrl };
}

export function compareQuestionPapers(a: QuestionPaper, b: QuestionPaper): number {
  if (b.sessionYear !== a.sessionYear) return b.sessionYear - a.sessionYear;
  if (a.sessionTerm !== b.sessionTerm) {
    return a.sessionTerm === 'Summer' ? -1 : 1;
  }
  // Final appears alongside Midterm deterministically
  if (a.examType !== b.examType) {
    return a.examType === 'Final' ? -1 : 1;
  }
  return b.createdAtMs - a.createdAtMs;
}

export function filterQuestionPapers(
  papers: QuestionPaper[],
  filters: QuestionBankFilterState
): QuestionPaper[] {
  const q = filters.search.trim().toLowerCase();

  return papers
    .filter((paper) => {
      if (filters.semester !== 'All' && paper.semester !== filters.semester) return false;
      if (filters.sessionKey !== 'All' && paper.sessionKey !== filters.sessionKey) return false;
      if (filters.examType !== 'All' && paper.examType !== filters.examType) return false;
      if (
        filters.courseCode !== 'All' &&
        paper.courseCode.toLowerCase() !== filters.courseCode.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const hay = [
          paper.title,
          paper.courseCode,
          paper.courseTitle,
          paper.sessionKey,
          `${paper.sessionTerm} ${paper.sessionYear}`,
          paper.examType,
          paper.teacherName,
          paper.paperLabel,
          paper.notes,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort(compareQuestionPapers);
}

export function validateQuestionPaperInput(
  input: QuestionPaperInput
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.title || input.title.trim().length < 2) {
    errors.title = 'Enter a descriptive paper title.';
  } else if (input.title.trim().length > 180) {
    errors.title = 'Title must be 180 characters or fewer.';
  }

  if (!SEMESTER_LIST.includes(input.semester as SemesterId)) {
    errors.semester = 'Select a valid semester (1st–8th).';
  }

  if (!input.courseCode || input.courseCode.trim().length < 2) {
    errors.courseCode = 'Select or enter a course code (e.g. CSE 311).';
  }

  if (!input.courseTitle || input.courseTitle.trim().length < 2) {
    errors.courseTitle = 'Course title is required.';
  }

  if (!SESSION_TERMS.includes(input.sessionTerm)) {
    errors.sessionTerm = 'Session must be Spring or Summer.';
  }

  if (
    !Number.isInteger(input.sessionYear) ||
    input.sessionYear < 2018 ||
    input.sessionYear > 2035
  ) {
    errors.sessionYear = 'Year must be between 2018 and 2035.';
  }

  if (!EXAM_TYPES.includes(input.examType as ExamType)) {
    errors.examType = 'Exam type must be Midterm or Final.';
  }

  const cleanUrl = (input.fileUrl || '').trim();
  if (!cleanUrl) {
    errors.fileUrl = 'Upload a file to Google Drive or paste a valid https:// link.';
  } else if (!/^https:\/\/\S+$/i.test(cleanUrl)) {
    errors.fileUrl = 'Link must start with https:// and contain no spaces.';
  } else if (cleanUrl.length > 1200) {
    errors.fileUrl = 'URL is too long.';
  }

  if (input.notes && input.notes.trim().length > 400) {
    errors.notes = 'Notes must be 400 characters or fewer.';
  }

  return errors;
}
