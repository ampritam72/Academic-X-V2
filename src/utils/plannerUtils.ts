/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  NOTE_CATEGORIES,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type NoteCategory,
  type NoteChecklistItem,
  type PersonalNote,
  type PersonalNoteInput,
  type PersonalTask,
  type PersonalTaskInput,
  type TaskCategory,
  type TaskFilterTab,
  type TaskPriority,
  type TaskSubtask,
} from '../types/planner';
import { normalizeTimeTo24h, parseDateStr } from './calendarDateUtils';

export const PLANNER_LIMITS = {
  NOTE_TITLE_MAX: 160,
  NOTE_CONTENT_MAX: 25000,
  NOTE_CHECKLIST_MAX: 30,
  NOTE_CHECKLIST_TEXT_MAX: 200,
  TASK_TITLE_MAX: 180,
  TASK_DESCRIPTION_MAX: 1500,
  TASK_SUBTASKS_MAX: 20,
  TASK_SUBTASK_TITLE_MAX: 180,
  COURSE_CODE_MAX: 32,
  ID_MAX: 64,
} as const;

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function generatePlannerId(prefix: 'note' | 'task' | 'chk' | 'sub'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.slice(0, PLANNER_LIMITS.ID_MAX);
}

export function sanitizeChecklistItems(items: NoteChecklistItem[] | undefined): NoteChecklistItem[] {
  if (!Array.isArray(items)) return [];
  const clean: NoteChecklistItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const text = String(item.text || '').trim().slice(0, PLANNER_LIMITS.NOTE_CHECKLIST_TEXT_MAX);
    if (!text) continue;
    const rawId = String(item.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, PLANNER_LIMITS.ID_MAX);
    clean.push({
      id: rawId || generatePlannerId('chk'),
      text,
      done: Boolean(item.done),
    });
    if (clean.length >= PLANNER_LIMITS.NOTE_CHECKLIST_MAX) break;
  }
  return clean;
}

export function sanitizeNoteInput(input: PersonalNoteInput) {
  const category: NoteCategory = NOTE_CATEGORIES.includes(input.category) ? input.category : 'General';
  return {
    title: String(input.title || '').trim().slice(0, PLANNER_LIMITS.NOTE_TITLE_MAX),
    content: String(input.content || '').slice(0, PLANNER_LIMITS.NOTE_CONTENT_MAX),
    category,
    courseCode: String(input.courseCode || '').trim().slice(0, PLANNER_LIMITS.COURSE_CODE_MAX),
    pinned: Boolean(input.pinned),
    checklist: sanitizeChecklistItems(input.checklist),
  };
}

export function validateNoteInput(input: PersonalNoteInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = String(input.title || '').trim();
  if (!title) {
    errors.title = 'Please enter a note title.';
  } else if (title.length > PLANNER_LIMITS.NOTE_TITLE_MAX) {
    errors.title = `Title must be ${PLANNER_LIMITS.NOTE_TITLE_MAX} characters or fewer.`;
  }
  if (String(input.content || '').length > PLANNER_LIMITS.NOTE_CONTENT_MAX) {
    errors.content = `Note content exceeds ${PLANNER_LIMITS.NOTE_CONTENT_MAX.toLocaleString()} characters.`;
  }
  return errors;
}

export function sanitizeSubtasks(items: TaskSubtask[] | undefined): TaskSubtask[] {
  if (!Array.isArray(items)) return [];
  const clean: TaskSubtask[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const title = String(item.title || '').trim().slice(0, PLANNER_LIMITS.TASK_SUBTASK_TITLE_MAX);
    if (!title) continue;
    const rawId = String(item.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, PLANNER_LIMITS.ID_MAX);
    clean.push({
      id: rawId || generatePlannerId('sub'),
      title,
      done: Boolean(item.done),
    });
    if (clean.length >= PLANNER_LIMITS.TASK_SUBTASKS_MAX) break;
  }
  return clean;
}

export function sanitizeTaskInput(input: PersonalTaskInput) {
  const priority: TaskPriority = TASK_PRIORITIES.includes(input.priority) ? input.priority : 'medium';
  const category: TaskCategory = TASK_CATEGORIES.includes(input.category) ? input.category : 'Study';
  const rawDate = String(input.dueDate || '').trim();
  const dueDate = rawDate && parseDateStr(rawDate) ? rawDate : '';
  const rawTime = String(input.dueTime || '').trim();
  const normalizedTime = dueDate && rawTime ? normalizeTimeTo24h(rawTime) : '';
  const dueTime = /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(normalizedTime) ? normalizedTime : '';

  return {
    title: String(input.title || '').trim().slice(0, PLANNER_LIMITS.TASK_TITLE_MAX),
    description: String(input.description || '').trim().slice(0, PLANNER_LIMITS.TASK_DESCRIPTION_MAX),
    priority,
    category,
    courseCode: String(input.courseCode || '').trim().slice(0, PLANNER_LIMITS.COURSE_CODE_MAX),
    dueDate,
    dueTime,
    completed: Boolean(input.completed),
    subtasks: sanitizeSubtasks(input.subtasks),
  };
}

export function validateTaskInput(input: PersonalTaskInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = String(input.title || '').trim();
  if (!title) {
    errors.title = 'Please enter a task title.';
  } else if (title.length > PLANNER_LIMITS.TASK_TITLE_MAX) {
    errors.title = `Title must be ${PLANNER_LIMITS.TASK_TITLE_MAX} characters or fewer.`;
  }

  const rawDate = String(input.dueDate || '').trim();
  if (rawDate && !parseDateStr(rawDate)) {
    errors.dueDate = 'Please enter a valid date (YYYY-MM-DD).';
  }

  if (String(input.description || '').length > PLANNER_LIMITS.TASK_DESCRIPTION_MAX) {
    errors.description = `Description must be ${PLANNER_LIMITS.TASK_DESCRIPTION_MAX} characters or fewer.`;
  }

  return errors;
}

export function sortPersonalNotes(notes: PersonalNote[]): PersonalNote[] {
  return [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.updatedEpoch - a.updatedEpoch;
  });
}

export function sortPersonalTasks(tasks: PersonalTask[]): PersonalTask[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;

    // Tasks with due dates sort before tasks without due dates when active
    if (!a.completed) {
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate < b.dueDate ? -1 : 1;
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
    }

    const pDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (pDiff !== 0) return pDiff;

    if (a.dueDate === b.dueDate && a.dueTime !== b.dueTime) {
      if (a.dueTime && b.dueTime) return a.dueTime < b.dueTime ? -1 : 1;
      return a.dueTime ? -1 : 1;
    }

    return b.updatedEpoch - a.updatedEpoch;
  });
}

export function isTaskOverdue(task: PersonalTask, todayStr: string): boolean {
  if (task.completed || !task.dueDate) return false;
  return task.dueDate < todayStr;
}

export function isTaskDueToday(task: PersonalTask, todayStr: string): boolean {
  if (!task.dueDate) return false;
  return task.dueDate === todayStr;
}

export function isTaskUpcoming(task: PersonalTask, todayStr: string): boolean {
  if (task.completed || !task.dueDate) return false;
  return task.dueDate > todayStr;
}

export function filterPersonalNotes(
  notes: PersonalNote[],
  filter: 'All' | 'Pinned' | NoteCategory,
  searchQuery: string
): PersonalNote[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = notes.filter((note) => {
    if (filter === 'Pinned' && !note.pinned) return false;
    if (filter !== 'All' && filter !== 'Pinned' && note.category !== filter) return false;
    if (!q) return true;
    const inTitle = note.title.toLowerCase().includes(q);
    const inContent = note.content.toLowerCase().includes(q);
    const inCourse = note.courseCode.toLowerCase().includes(q);
    const inChecklist = note.checklist.some((c) => c.text.toLowerCase().includes(q));
    return inTitle || inContent || inCourse || inChecklist;
  });
  return sortPersonalNotes(filtered);
}

export function filterPersonalTasks(
  tasks: PersonalTask[],
  tab: TaskFilterTab,
  categoryFilter: 'All' | TaskCategory,
  searchQuery: string,
  todayStr: string
): PersonalTask[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = tasks.filter((task) => {
    if (tab === 'today') {
      if (task.completed) return false;
      if (!isTaskDueToday(task, todayStr) && !isTaskOverdue(task, todayStr)) return false;
    } else if (tab === 'upcoming') {
      if (task.completed) return false;
      if (!isTaskUpcoming(task, todayStr)) return false;
    } else if (tab === 'completed') {
      if (!task.completed) return false;
    } else {
      // 'all' shows active + completed (active sorted first)
    }

    if (categoryFilter !== 'All' && task.category !== categoryFilter) return false;
    if (!q) return true;
    const inTitle = task.title.toLowerCase().includes(q);
    const inDesc = task.description.toLowerCase().includes(q);
    const inCourse = task.courseCode.toLowerCase().includes(q);
    const inSub = task.subtasks.some((s) => s.title.toLowerCase().includes(q));
    return inTitle || inDesc || inCourse || inSub;
  });
  return sortPersonalTasks(filtered);
}

export interface PlannerSummaryStats {
  totalNotes: number;
  pinnedNotes: number;
  totalTasks: number;
  pendingTasks: number;
  completedTasks: number;
  todayPendingTasks: number;
  overdueTasks: number;
  completionPct: number;
}

export function computePlannerStats(
  notes: PersonalNote[],
  tasks: PersonalTask[],
  todayStr: string
): PlannerSummaryStats {
  const totalNotes = notes.length;
  const pinnedNotes = notes.filter((n) => n.pinned).length;
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const pendingTasks = totalTasks - completedTasks;
  const todayPendingTasks = tasks.filter(
    (t) => !t.completed && isTaskDueToday(t, todayStr)
  ).length;
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t, todayStr)).length;
  const completionPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  return {
    totalNotes,
    pinnedNotes,
    totalTasks,
    pendingTasks,
    completedTasks,
    todayPendingTasks,
    overdueTasks,
    completionPct,
  };
}

export function formatTime12h(time24: string): string {
  const match = /^([01][0-9]|2[0-3]):([0-5][0-9])$/.exec(time24);
  if (!match) return time24;
  const h = Number(match[1]);
  const m = match[2];
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${suffix}`;
}

export function formatShortDateLabel(dateStr: string, todayStr: string): string {
  if (!dateStr) return 'No due date';
  if (dateStr === todayStr) return 'Today';
  const parsed = parseDateStr(dateStr);
  if (!parsed) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[parsed.month - 1]} ${parsed.day}`;
}

export function formatTaskDueLabel(dueDate: string, dueTime: string, todayStr: string): string {
  if (!dueDate) return 'Anytime';
  const dateLabel = formatShortDateLabel(dueDate, todayStr);
  if (dueTime) {
    return `${dateLabel} · ${formatTime12h(dueTime)}`;
  }
  return dateLabel;
}

export function formatRelativeDate(epochMs: number): string {
  if (!epochMs) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - epochMs) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  try {
    return new Date(epochMs).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Earlier';
  }
}

export function formatNoteForExport(note: PersonalNote): string {
  const lines: string[] = [note.title];
  const metaParts: string[] = [note.category];
  if (note.courseCode) metaParts.push(note.courseCode);
  lines.push(metaParts.join(' · '));
  lines.push('');
  if (note.content.trim()) {
    lines.push(note.content.trim());
  }
  if (note.checklist.length > 0) {
    if (note.content.trim()) lines.push('');
    lines.push('Checklist:');
    note.checklist.forEach((item) => {
      lines.push(`[${item.done ? 'x' : ' '}] ${item.text}`);
    });
  }
  return lines.join('\n');
}
