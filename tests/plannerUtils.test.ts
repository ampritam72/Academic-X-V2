/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  computePlannerStats,
  filterPersonalNotes,
  filterPersonalTasks,
  formatNoteForExport,
  formatTaskDueLabel,
  isTaskDueToday,
  isTaskOverdue,
  isTaskUpcoming,
  PLANNER_LIMITS,
  sanitizeNoteInput,
  sanitizeTaskInput,
  sortPersonalNotes,
  sortPersonalTasks,
  validateNoteInput,
  validateTaskInput,
} from '../src/utils/plannerUtils';
import type { PersonalNote, PersonalTask } from '../src/types/planner';

function makeNote(overrides: Partial<PersonalNote> = {}): PersonalNote {
  return {
    id: overrides.id || 'note_1',
    userId: overrides.userId || 'uid_1',
    title: overrides.title ?? 'OS Deadlock Notes',
    content: overrides.content ?? 'Four Coffman conditions for deadlock.',
    category: overrides.category || 'Lecture',
    courseCode: overrides.courseCode ?? 'CSE-3101',
    pinned: overrides.pinned ?? false,
    checklist: overrides.checklist ?? [],
    updatedEpoch: overrides.updatedEpoch ?? 1700000000000,
  };
}

function makeTask(overrides: Partial<PersonalTask> = {}): PersonalTask {
  return {
    id: overrides.id || 'task_1',
    userId: overrides.userId || 'uid_1',
    title: overrides.title ?? 'Finish Lab Report 04',
    description: overrides.description ?? 'Include screenshots and complexity table.',
    priority: overrides.priority || 'medium',
    category: overrides.category || 'Lab',
    courseCode: overrides.courseCode ?? 'CSE-3102',
    dueDate: overrides.dueDate ?? '2026-12-15',
    dueTime: overrides.dueTime ?? '14:30',
    completed: overrides.completed ?? false,
    subtasks: overrides.subtasks ?? [],
    updatedEpoch: overrides.updatedEpoch ?? 1700000000000,
  };
}

describe('Personal Notepad — Validation, Sanitization, Sorting & Filtering', () => {
  it('validates required title and max lengths for notes', () => {
    expect(
      validateNoteInput({
        title: '   ',
        content: 'Some text',
        category: 'Lecture',
        courseCode: '',
        pinned: false,
        checklist: [],
      }).title
    ).toBeTruthy();

    expect(
      validateNoteInput({
        title: 'Valid Note',
        content: 'x'.repeat(PLANNER_LIMITS.NOTE_CONTENT_MAX + 1),
        category: 'Exam',
        courseCode: 'CSE-3101',
        pinned: true,
        checklist: [],
      }).content
    ).toBeTruthy();

    expect(
      validateNoteInput({
        title: 'Midterm Checklist',
        content: 'Chapters 1 to 4',
        category: 'Exam',
        courseCode: 'CSE-2101',
        pinned: false,
        checklist: [],
      })
    ).toEqual({});
  });

  it('sanitizes note fields, strips blank checklist items, and caps checklist length', () => {
    const oversizedChecklist = Array.from({ length: PLANNER_LIMITS.NOTE_CHECKLIST_MAX + 5 }, (_, i) => ({
      id: `item-${i}`,
      text: i === 0 ? '   ' : `Item ${i}`,
      done: i % 2 === 0,
    }));

    const clean = sanitizeNoteInput({
      title: '  Algorithms Review  ',
      content: 'DP & Greedy notes',
      category: 'InvalidCat' as any,
      courseCode: '  CSE-3201  ',
      pinned: true,
      checklist: oversizedChecklist,
    });

    expect(clean.title).toBe('Algorithms Review');
    expect(clean.category).toBe('General');
    expect(clean.courseCode).toBe('CSE-3201');
    expect(clean.checklist.length).toBe(PLANNER_LIMITS.NOTE_CHECKLIST_MAX);
    expect(clean.checklist.some((c) => c.text.trim() === '')).toBe(false);
  });

  it('sorts pinned notes first then by most recently updated', () => {
    const notes = [
      makeNote({ id: 'n1', pinned: false, updatedEpoch: 3000 }),
      makeNote({ id: 'n2', pinned: true, updatedEpoch: 1000 }),
      makeNote({ id: 'n3', pinned: true, updatedEpoch: 2000 }),
      makeNote({ id: 'n4', pinned: false, updatedEpoch: 4000 }),
    ];

    expect(sortPersonalNotes(notes).map((n) => n.id)).toEqual(['n3', 'n2', 'n4', 'n1']);
  });

  it('filters notes by Pinned, Category, and search terms across checklist items', () => {
    const notes = [
      makeNote({
        id: 'n1',
        title: 'Database Normalization',
        category: 'Lecture',
        courseCode: 'CSE-3105',
        pinned: true,
      }),
      makeNote({
        id: 'n2',
        title: 'Lab Viva Prep',
        category: 'Lab',
        courseCode: 'CSE-3106',
        pinned: false,
        checklist: [{ id: 'c1', text: 'Practice Dijkstra trace', done: false }],
      }),
    ];

    expect(filterPersonalNotes(notes, 'Pinned', '').map((n) => n.id)).toEqual(['n1']);
    expect(filterPersonalNotes(notes, 'Lab', '').map((n) => n.id)).toEqual(['n2']);
    expect(filterPersonalNotes(notes, 'All', 'dijkstra').map((n) => n.id)).toEqual(['n2']);
    expect(filterPersonalNotes(notes, 'All', '3105').map((n) => n.id)).toEqual(['n1']);
  });

  it('formats note content and checklist cleanly for text export', () => {
    const exported = formatNoteForExport(
      makeNote({
        title: 'Exam Plan',
        category: 'Exam',
        courseCode: 'CSE-4101',
        content: 'Focus on past 3 years questions.',
        checklist: [
          { id: '1', text: 'Solve 2024 Fall', done: true },
          { id: '2', text: 'Revise Theorems', done: false },
        ],
      })
    );

    expect(exported).toContain('Exam Plan');
    expect(exported).toContain('Exam · CSE-4101');
    expect(exported).toContain('[x] Solve 2024 Fall');
    expect(exported).toContain('[ ] Revise Theorems');
  });
});

describe('Personal Task Planner — Validation, Sorting, Status & Stats', () => {
  const TODAY = '2026-12-14';

  it('validates task inputs and rejects invalid dates cleanly', () => {
    expect(
      validateTaskInput({
        title: '',
        description: '',
        priority: 'medium',
        category: 'Study',
        courseCode: '',
        dueDate: '',
        dueTime: '',
        completed: false,
        subtasks: [],
      }).title
    ).toBeTruthy();

    expect(
      validateTaskInput({
        title: 'Valid Task',
        description: '',
        priority: 'high',
        category: 'Exam',
        courseCode: 'CSE-3101',
        dueDate: '2026-99-99',
        dueTime: '',
        completed: false,
        subtasks: [],
      }).dueDate
    ).toBeTruthy();
  });

  it('sanitizes task dates/times and strips orphaned time when dueDate is absent', () => {
    const clean = sanitizeTaskInput({
      title: '  Revise Compiler Design  ',
      description: '  LL(1) & LR(0) parsing  ',
      priority: 'high',
      category: 'Study',
      courseCode: 'CSE-4103',
      dueDate: '',
      dueTime: '15:30',
      completed: false,
      subtasks: [
        { id: 's1', title: '  ', done: false },
        { id: 's2', title: 'Build FIRST/FOLLOW table', done: true },
      ],
    });

    expect(clean.title).toBe('Revise Compiler Design');
    expect(clean.dueDate).toBe('');
    expect(clean.dueTime).toBe('');
    expect(clean.subtasks).toHaveLength(1);
    expect(clean.subtasks[0].title).toBe('Build FIRST/FOLLOW table');
  });

  it('computes overdue, due today, and upcoming task states accurately', () => {
    const overdue = makeTask({ dueDate: '2026-12-12', completed: false });
    const dueToday = makeTask({ dueDate: TODAY, completed: false });
    const upcoming = makeTask({ dueDate: '2026-12-18', completed: false });
    const completedPast = makeTask({ dueDate: '2026-12-10', completed: true });

    expect(isTaskOverdue(overdue, TODAY)).toBe(true);
    expect(isTaskOverdue(completedPast, TODAY)).toBe(false);
    expect(isTaskDueToday(dueToday, TODAY)).toBe(true);
    expect(isTaskUpcoming(upcoming, TODAY)).toBe(true);
    expect(isTaskUpcoming(dueToday, TODAY)).toBe(false);
  });

  it('sorts active tasks before completed, dated earliest first, then by priority', () => {
    const tDone = makeTask({ id: 'done', completed: true, dueDate: '2026-12-14', priority: 'high' });
    const tUndatedHigh = makeTask({ id: 'undated', completed: false, dueDate: '', priority: 'high' });
    const tLaterHigh = makeTask({ id: 'later', completed: false, dueDate: '2026-12-20', priority: 'high' });
    const tTodayLow = makeTask({ id: 'today_low', completed: false, dueDate: TODAY, priority: 'low' });
    const tTodayHigh = makeTask({ id: 'today_high', completed: false, dueDate: TODAY, priority: 'high' });

    expect(
      sortPersonalTasks([tDone, tUndatedHigh, tLaterHigh, tTodayLow, tTodayHigh]).map((t) => t.id)
    ).toEqual(['today_high', 'today_low', 'later', 'undated', 'done']);
  });

  it('filters tasks across Today (including overdue), Upcoming, Done, category, and search', () => {
    const tasks = [
      makeTask({ id: 'over', title: 'Overdue Task', dueDate: '2026-12-12', category: 'Assignment' }),
      makeTask({ id: 'today', title: 'Today Task', dueDate: TODAY, category: 'Study' }),
      makeTask({ id: 'up', title: 'Upcoming Lab', dueDate: '2026-12-16', category: 'Lab' }),
      makeTask({ id: 'done', title: 'Finished Quiz', dueDate: TODAY, completed: true, category: 'Exam' }),
    ];

    expect(filterPersonalTasks(tasks, 'today', 'All', '', TODAY).map((t) => t.id)).toEqual([
      'over',
      'today',
    ]);
    expect(filterPersonalTasks(tasks, 'upcoming', 'All', '', TODAY).map((t) => t.id)).toEqual([
      'up',
    ]);
    expect(filterPersonalTasks(tasks, 'completed', 'All', '', TODAY).map((t) => t.id)).toEqual([
      'done',
    ]);
    expect(filterPersonalTasks(tasks, 'all', 'Lab', '', TODAY).map((t) => t.id)).toEqual(['up']);
    expect(filterPersonalTasks(tasks, 'all', 'All', 'quiz', TODAY).map((t) => t.id)).toEqual([
      'done',
    ]);
  });

  it('computes planner summary stats and human-readable due labels', () => {
    const notes = [
      makeNote({ id: 'n1', pinned: true }),
      makeNote({ id: 'n2', pinned: false }),
    ];
    const tasks = [
      makeTask({ id: 't1', dueDate: '2026-12-12', completed: false }), // overdue
      makeTask({ id: 't2', dueDate: TODAY, completed: false }), // due today
      makeTask({ id: 't3', dueDate: '2026-12-18', completed: true }), // completed
      makeTask({ id: 't4', dueDate: '', completed: false }), // pending undated
    ];

    const stats = computePlannerStats(notes, tasks, TODAY);
    expect(stats.totalNotes).toBe(2);
    expect(stats.pinnedNotes).toBe(1);
    expect(stats.totalTasks).toBe(4);
    expect(stats.completedTasks).toBe(1);
    expect(stats.pendingTasks).toBe(3);
    expect(stats.todayPendingTasks).toBe(1);
    expect(stats.overdueTasks).toBe(1);
    expect(stats.completionPct).toBe(25);

    expect(formatTaskDueLabel('', '', TODAY)).toBe('Anytime');
    expect(formatTaskDueLabel(TODAY, '14:05', TODAY)).toBe('Today · 2:05 PM');
    expect(formatTaskDueLabel('2026-12-20', '', TODAY)).toBe('Dec 20');
  });
});
