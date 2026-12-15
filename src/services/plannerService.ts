/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { getCacheData, setCacheData } from '../lib/cacheDB';
import {
  NOTE_CATEGORIES,
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type NoteCategory,
  type PersonalNote,
  type PersonalNoteInput,
  type PersonalTask,
  type PersonalTaskInput,
  type TaskCategory,
  type TaskPriority,
} from '../types/planner';
import {
  generatePlannerId,
  sanitizeChecklistItems,
  sanitizeNoteInput,
  sanitizeSubtasks,
  sanitizeTaskInput,
  sortPersonalNotes,
  sortPersonalTasks,
} from '../utils/plannerUtils';

export function getNotesCacheKey(userId: string): string {
  return `user_personal_notes_${userId}`;
}

export function getTasksCacheKey(userId: string): string {
  return `user_personal_tasks_${userId}`;
}

export async function loadCachedPlannerData(userId: string): Promise<{
  notes: PersonalNote[];
  tasks: PersonalTask[];
}> {
  const [notes, tasks] = await Promise.all([
    getCacheData<PersonalNote[]>(getNotesCacheKey(userId)),
    getCacheData<PersonalTask[]>(getTasksCacheKey(userId)),
  ]);
  return {
    notes: Array.isArray(notes) ? sortPersonalNotes(notes) : [],
    tasks: Array.isArray(tasks) ? sortPersonalTasks(tasks) : [],
  };
}

function mapDocToPersonalNote(
  id: string,
  userId: string,
  data: Record<string, any>,
  pendingSync: boolean
): PersonalNote | null {
  if (!data || typeof data.title !== 'string') return null;
  const category: NoteCategory = NOTE_CATEGORIES.includes(data.category) ? data.category : 'General';
  return {
    id,
    userId: String(data.userId || userId),
    title: String(data.title || 'Untitled Note'),
    content: String(data.content || ''),
    category,
    courseCode: String(data.courseCode || ''),
    pinned: Boolean(data.pinned),
    checklist: sanitizeChecklistItems(data.checklist),
    updatedEpoch: typeof data.updatedEpoch === 'number' ? data.updatedEpoch : Date.now(),
    pendingSync,
  };
}

function mapDocToPersonalTask(
  id: string,
  userId: string,
  data: Record<string, any>,
  pendingSync: boolean
): PersonalTask | null {
  if (!data || typeof data.title !== 'string') return null;
  const priority: TaskPriority = TASK_PRIORITIES.includes(data.priority) ? data.priority : 'medium';
  const category: TaskCategory = TASK_CATEGORIES.includes(data.category) ? data.category : 'Study';
  return {
    id,
    userId: String(data.userId || userId),
    title: String(data.title || 'Untitled Task'),
    description: String(data.description || ''),
    priority,
    category,
    courseCode: String(data.courseCode || ''),
    dueDate: String(data.dueDate || ''),
    dueTime: String(data.dueTime || ''),
    completed: Boolean(data.completed),
    subtasks: sanitizeSubtasks(data.subtasks),
    updatedEpoch: typeof data.updatedEpoch === 'number' ? data.updatedEpoch : Date.now(),
    pendingSync,
  };
}

export function subscribePersonalNotes(
  userId: string,
  onUpdate: (notes: PersonalNote[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${userId}/personalNotes`;
  const q = query(collection(db, 'users', userId, 'personalNotes'), limit(120));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list: PersonalNote[] = [];
      snap.docs.forEach((docSnap) => {
        const mapped = mapDocToPersonalNote(
          docSnap.id,
          userId,
          docSnap.data() as Record<string, any>,
          docSnap.metadata.hasPendingWrites
        );
        if (mapped) list.push(mapped);
      });
      const sorted = sortPersonalNotes(list);
      onUpdate(sorted);
      setCacheData(getNotesCacheKey(userId), sorted).catch(() => {});
    },
    (error) => {
      console.warn('Personal notes listener error:', error);
      onError?.(error);
      try {
        handleFirestoreError(error, 'list', path);
      } catch {
        // surfaced to caller via onError callback
      }
    }
  );
}

export function subscribePersonalTasks(
  userId: string,
  onUpdate: (tasks: PersonalTask[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `users/${userId}/personalTasks`;
  const q = query(collection(db, 'users', userId, 'personalTasks'), limit(150));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list: PersonalTask[] = [];
      snap.docs.forEach((docSnap) => {
        const mapped = mapDocToPersonalTask(
          docSnap.id,
          userId,
          docSnap.data() as Record<string, any>,
          docSnap.metadata.hasPendingWrites
        );
        if (mapped) list.push(mapped);
      });
      const sorted = sortPersonalTasks(list);
      onUpdate(sorted);
      setCacheData(getTasksCacheKey(userId), sorted).catch(() => {});
    },
    (error) => {
      console.warn('Personal tasks listener error:', error);
      onError?.(error);
      try {
        handleFirestoreError(error, 'list', path);
      } catch {
        // surfaced to caller via onError callback
      }
    }
  );
}

export async function createPersonalNote(
  userId: string,
  input: PersonalNoteInput
): Promise<string> {
  const clean = sanitizeNoteInput(input);
  if (!clean.title) throw new Error('Note title is required.');
  const noteId = generatePlannerId('note');
  const path = `users/${userId}/personalNotes/${noteId}`;
  const updatedEpoch = Date.now();

  try {
    await setDoc(doc(db, 'users', userId, 'personalNotes', noteId), {
      userId,
      title: clean.title,
      content: clean.content,
      category: clean.category,
      courseCode: clean.courseCode,
      pinned: clean.pinned,
      checklist: clean.checklist,
      updatedEpoch,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return noteId;
  } catch (error) {
    handleFirestoreError(error, 'create', path);
    throw error;
  }
}

export async function updatePersonalNote(
  userId: string,
  noteId: string,
  input: PersonalNoteInput
): Promise<void> {
  const clean = sanitizeNoteInput(input);
  if (!clean.title) throw new Error('Note title is required.');
  const path = `users/${userId}/personalNotes/${noteId}`;
  const updatedEpoch = Date.now();

  try {
    await updateDoc(doc(db, 'users', userId, 'personalNotes', noteId), {
      title: clean.title,
      content: clean.content,
      category: clean.category,
      courseCode: clean.courseCode,
      pinned: clean.pinned,
      checklist: clean.checklist,
      updatedEpoch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function togglePersonalNotePin(
  userId: string,
  noteId: string,
  pinned: boolean
): Promise<void> {
  const path = `users/${userId}/personalNotes/${noteId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'personalNotes', noteId), {
      pinned,
      updatedEpoch: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function deletePersonalNote(userId: string, noteId: string): Promise<void> {
  const path = `users/${userId}/personalNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'personalNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
    throw error;
  }
}

export async function createPersonalTask(
  userId: string,
  input: PersonalTaskInput
): Promise<string> {
  const clean = sanitizeTaskInput(input);
  if (!clean.title) throw new Error('Task title is required.');
  const taskId = generatePlannerId('task');
  const path = `users/${userId}/personalTasks/${taskId}`;
  const updatedEpoch = Date.now();

  try {
    await setDoc(doc(db, 'users', userId, 'personalTasks', taskId), {
      userId,
      title: clean.title,
      description: clean.description,
      priority: clean.priority,
      category: clean.category,
      courseCode: clean.courseCode,
      dueDate: clean.dueDate,
      dueTime: clean.dueTime,
      completed: clean.completed,
      subtasks: clean.subtasks,
      updatedEpoch,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return taskId;
  } catch (error) {
    handleFirestoreError(error, 'create', path);
    throw error;
  }
}

export async function updatePersonalTask(
  userId: string,
  taskId: string,
  input: PersonalTaskInput
): Promise<void> {
  const clean = sanitizeTaskInput(input);
  if (!clean.title) throw new Error('Task title is required.');
  const path = `users/${userId}/personalTasks/${taskId}`;
  const updatedEpoch = Date.now();

  try {
    await updateDoc(doc(db, 'users', userId, 'personalTasks', taskId), {
      title: clean.title,
      description: clean.description,
      priority: clean.priority,
      category: clean.category,
      courseCode: clean.courseCode,
      dueDate: clean.dueDate,
      dueTime: clean.dueTime,
      completed: clean.completed,
      subtasks: clean.subtasks,
      updatedEpoch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function togglePersonalTaskComplete(
  userId: string,
  taskId: string,
  completed: boolean
): Promise<void> {
  const path = `users/${userId}/personalTasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'personalTasks', taskId), {
      completed,
      updatedEpoch: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function deletePersonalTask(userId: string, taskId: string): Promise<void> {
  const path = `users/${userId}/personalTasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'personalTasks', taskId));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
    throw error;
  }
}

export async function clearCompletedPersonalTasks(
  userId: string,
  completedTaskIds: string[]
): Promise<void> {
  if (completedTaskIds.length === 0) return;
  const path = `users/${userId}/personalTasks`;
  try {
    const batch = writeBatch(db);
    completedTaskIds.slice(0, 50).forEach((id) => {
      batch.delete(doc(db, 'users', userId, 'personalTasks', id));
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
    throw error;
  }
}
