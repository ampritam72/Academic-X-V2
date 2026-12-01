/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { SemesterId } from '../data/cseCourses';

export const SESSION_TERMS = ['Spring', 'Summer'] as const;
export type SessionTerm = (typeof SESSION_TERMS)[number];

export const EXAM_TYPES = ['Midterm', 'Final'] as const;
export type ExamType = (typeof EXAM_TYPES)[number];

export type QuestionFileType = 'pdf' | 'image' | 'drive' | 'link';
export type QuestionPaperStatus = 'approved' | 'pending';
export type QuestionRequestStatus = 'open' | 'fulfilled';

export interface SessionOption {
  term: SessionTerm;
  year: number;
  key: string; // e.g., "Summer-2026"
  label: string; // e.g., "Summer 2026"
}

export interface QuestionPaper {
  id: string;
  title: string;
  semester: SemesterId;
  courseCode: string;
  courseTitle: string;
  sessionTerm: SessionTerm;
  sessionYear: number;
  sessionKey: string; // "Spring-2026" | "Summer-2026"
  examType: ExamType;
  paperLabel: string; // Optional: "Set A", "Set B", "Retake"
  fileUrl: string;
  fileType: QuestionFileType;
  driveFileId: string;
  teacherName: string;
  notes: string;
  status: QuestionPaperStatus;
  uploadedBy: string;
  uploaderName: string;
  uploaderRole: string;
  createdAtMs: number;
  pendingSync?: boolean;
}

export interface QuestionPaperInput {
  title: string;
  semester: SemesterId;
  courseCode: string;
  courseTitle: string;
  sessionTerm: SessionTerm;
  sessionYear: number;
  examType: ExamType;
  paperLabel?: string;
  fileUrl: string;
  fileType?: QuestionFileType;
  driveFileId?: string;
  teacherName?: string;
  notes?: string;
}

export interface QuestionRequest {
  id: string;
  semester: SemesterId;
  courseCode: string;
  courseTitle: string;
  sessionTerm: SessionTerm;
  sessionYear: number;
  sessionKey: string;
  examType: ExamType;
  details: string;
  requestedBy: string;
  requesterName: string;
  upvoterIds: string[];
  status: QuestionRequestStatus;
  fulfilledPaperId: string;
  createdAtMs: number;
}

export interface QuestionRequestInput {
  semester: SemesterId;
  courseCode: string;
  courseTitle: string;
  sessionTerm: SessionTerm;
  sessionYear: number;
  examType: ExamType;
  details?: string;
}

export interface QuestionBankFilterState {
  semester: 'All' | SemesterId;
  sessionKey: 'All' | string;
  examType: 'All' | ExamType;
  courseCode: 'All' | string;
  search: string;
}
