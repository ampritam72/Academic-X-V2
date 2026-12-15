/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type NoteCategory = 'Lecture' | 'Exam' | 'Lab' | 'Personal' | 'General';

export const NOTE_CATEGORIES: readonly NoteCategory[] = [
  'Lecture',
  'Exam',
  'Lab',
  'Personal',
  'General',
] as const;

export interface NoteChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface PersonalNote {
  id: string;
  userId: string;
  title: string;
  content: string;
  category: NoteCategory;
  courseCode: string;
  pinned: boolean;
  checklist: NoteChecklistItem[];
  updatedEpoch: number;
  pendingSync?: boolean;
}

export interface PersonalNoteInput {
  title: string;
  content: string;
  category: NoteCategory;
  courseCode: string;
  pinned: boolean;
  checklist: NoteChecklistItem[];
}

export type TaskPriority = 'high' | 'medium' | 'low';

export const TASK_PRIORITIES: readonly TaskPriority[] = ['high', 'medium', 'low'] as const;

export type TaskCategory = 'Study' | 'Assignment' | 'Lab' | 'Exam' | 'Personal';

export const TASK_CATEGORIES: readonly TaskCategory[] = [
  'Study',
  'Assignment',
  'Lab',
  'Exam',
  'Personal',
] as const;

export interface TaskSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface PersonalTask {
  id: string;
  userId: string;
  title: string;
  description: string;
  priority: TaskPriority;
  category: TaskCategory;
  courseCode: string;
  dueDate: string; // '' or YYYY-MM-DD
  dueTime: string; // '' or HH:mm
  completed: boolean;
  subtasks: TaskSubtask[];
  updatedEpoch: number;
  pendingSync?: boolean;
}

export interface PersonalTaskInput {
  title: string;
  description: string;
  priority: TaskPriority;
  category: TaskCategory;
  courseCode: string;
  dueDate: string;
  dueTime: string;
  completed: boolean;
  subtasks: TaskSubtask[];
}

export type TaskFilterTab = 'all' | 'today' | 'upcoming' | 'completed';
