/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { getDhakaTodayDateStr } from '../utils/calendarDateUtils';
import {
  computePlannerStats,
  type PlannerSummaryStats,
} from '../utils/plannerUtils';
import {
  clearCompletedPersonalTasks,
  createPersonalNote,
  createPersonalTask,
  deletePersonalNote,
  deletePersonalTask,
  loadCachedPlannerData,
  subscribePersonalNotes,
  subscribePersonalTasks,
  togglePersonalNotePin,
  togglePersonalTaskComplete,
  updatePersonalNote,
  updatePersonalTask,
} from '../services/plannerService';
import type {
  PersonalNote,
  PersonalNoteInput,
  PersonalTask,
  PersonalTaskInput,
} from '../types/planner';

interface PlannerContextValue {
  notes: PersonalNote[];
  tasks: PersonalTask[];
  todayStr: string;
  isLoading: boolean;
  stats: PlannerSummaryStats;
  addNote: (input: PersonalNoteInput) => Promise<string>;
  editNote: (noteId: string, input: PersonalNoteInput) => Promise<void>;
  togglePinNote: (noteId: string, pinned: boolean) => Promise<void>;
  removeNote: (noteId: string) => Promise<void>;
  addTask: (input: PersonalTaskInput) => Promise<string>;
  editTask: (taskId: string, input: PersonalTaskInput) => Promise<void>;
  toggleTaskComplete: (taskId: string, completed: boolean) => Promise<void>;
  removeTask: (taskId: string) => Promise<void>;
  clearCompletedTasks: () => Promise<number>;
}

const PlannerContext = createContext<PlannerContextValue | undefined>(undefined);

export function PlannerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id || '';

  const [todayStr, setTodayStr] = useState<string>(() => getDhakaTodayDateStr());
  const [notes, setNotes] = useState<PersonalNote[]>([]);
  const [tasks, setTasks] = useState<PersonalTask[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = getDhakaTodayDateStr();
      setTodayStr((prev) => (prev !== next ? next : prev));
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!uid) {
      setNotes([]);
      setTasks([]);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    let receivedInitial = false;

    setIsLoading(true);

    loadCachedPlannerData(uid)
      .then((cached) => {
        if (cancelled) return;
        if (cached.notes.length > 0) setNotes(cached.notes);
        if (cached.tasks.length > 0) setTasks(cached.tasks);
        if (cached.notes.length > 0 || cached.tasks.length > 0) {
          setIsLoading(false);
        }
      })
      .catch(() => {});

    const markDone = () => {
      if (!cancelled && !receivedInitial) {
        receivedInitial = true;
        setIsLoading(false);
      }
    };

    const unsubNotes = subscribePersonalNotes(
      uid,
      (items) => {
        if (cancelled) return;
        setNotes(items);
        markDone();
      },
      () => markDone()
    );

    const unsubTasks = subscribePersonalTasks(
      uid,
      (items) => {
        if (cancelled) return;
        setTasks(items);
        markDone();
      },
      () => markDone()
    );

    const timeout = window.setTimeout(markDone, 3000);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      unsubNotes();
      unsubTasks();
    };
  }, [uid]);

  const stats = useMemo(
    () => computePlannerStats(notes, tasks, todayStr),
    [notes, tasks, todayStr]
  );

  const addNote = useCallback(
    async (input: PersonalNoteInput) => {
      if (!uid) throw new Error('You must be signed in.');
      return createPersonalNote(uid, input);
    },
    [uid]
  );

  const editNote = useCallback(
    async (noteId: string, input: PersonalNoteInput) => {
      if (!uid) throw new Error('You must be signed in.');
      await updatePersonalNote(uid, noteId, input);
    },
    [uid]
  );

  const togglePinNote = useCallback(
    async (noteId: string, pinned: boolean) => {
      if (!uid) throw new Error('You must be signed in.');
      await togglePersonalNotePin(uid, noteId, pinned);
    },
    [uid]
  );

  const removeNote = useCallback(
    async (noteId: string) => {
      if (!uid) throw new Error('You must be signed in.');
      await deletePersonalNote(uid, noteId);
    },
    [uid]
  );

  const addTask = useCallback(
    async (input: PersonalTaskInput) => {
      if (!uid) throw new Error('You must be signed in.');
      return createPersonalTask(uid, input);
    },
    [uid]
  );

  const editTask = useCallback(
    async (taskId: string, input: PersonalTaskInput) => {
      if (!uid) throw new Error('You must be signed in.');
      await updatePersonalTask(uid, taskId, input);
    },
    [uid]
  );

  const toggleTaskComplete = useCallback(
    async (taskId: string, completed: boolean) => {
      if (!uid) throw new Error('You must be signed in.');
      await togglePersonalTaskComplete(uid, taskId, completed);
    },
    [uid]
  );

  const removeTask = useCallback(
    async (taskId: string) => {
      if (!uid) throw new Error('You must be signed in.');
      await deletePersonalTask(uid, taskId);
    },
    [uid]
  );

  const clearCompletedTasks = useCallback(async () => {
    if (!uid) throw new Error('You must be signed in.');
    const completedIds = tasks.filter((t) => t.completed).map((t) => t.id);
    if (completedIds.length === 0) return 0;
    await clearCompletedPersonalTasks(uid, completedIds);
    return completedIds.length;
  }, [uid, tasks]);

  const value = useMemo<PlannerContextValue>(
    () => ({
      notes,
      tasks,
      todayStr,
      isLoading,
      stats,
      addNote,
      editNote,
      togglePinNote,
      removeNote,
      addTask,
      editTask,
      toggleTaskComplete,
      removeTask,
      clearCompletedTasks,
    }),
    [
      notes,
      tasks,
      todayStr,
      isLoading,
      stats,
      addNote,
      editNote,
      togglePinNote,
      removeNote,
      addTask,
      editTask,
      toggleTaskComplete,
      removeTask,
      clearCompletedTasks,
    ]
  );

  return <PlannerContext.Provider value={value}>{children}</PlannerContext.Provider>;
}

export function usePlanner(): PlannerContextValue {
  const ctx = useContext(PlannerContext);
  if (!ctx) {
    throw new Error('usePlanner must be used within a PlannerProvider');
  }
  return ctx;
}
