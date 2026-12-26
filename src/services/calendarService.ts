/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { getCacheData, setCacheData } from '../lib/cacheDB';
import { getRoutineForDay, getRoutineForSemester, type RoutineItem } from './routineService';
import { normalizeSection, normalizeSemester } from '../utils/academicUtils';
import {
  getDayOfWeekShort,
  normalizeTimeTo24h,
  parseDateStr,
  parseStrictDateString,
} from '../utils/calendarDateUtils';
import type {
  CalendarEventInput,
  CalendarEventType,
  EventPriority,
  PresentationMode,
  ReminderOption,
  UnifiedCalendarEvent,
} from '../types/calendar';
import type { UserProfile } from '../types';

const VALID_TYPES: CalendarEventType[] = ['class', 'exam', 'presentation', 'assignment', 'study'];
const VALID_REMINDERS: ReminderOption[] = ['none', 'at_time', '15m', '30m', '1h', '1d'];
const VALID_PRIORITIES: EventPriority[] = ['', 'low', 'medium', 'high'];
const VALID_PRESENTATION_MODES: PresentationMode[] = ['', 'individual', 'group'];

// Prevent rapid duplicate submissions (double tap / flaky network retry)
const recentSubmissions = new Map<string, number>();

function makeSubmissionFingerprint(uid: string, input: CalendarEventInput): string {
  return `${uid}|${input.type}|${input.title.trim().toLowerCase()}|${input.date}|${input.startTime}|${input.shareWithSection ? 'sec' : 'per'}`;
}

export function generateCalendarEventId(prefix = 'evt'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

function sanitizeEventPayload(input: CalendarEventInput) {
  const type: CalendarEventType = VALID_TYPES.includes(input.type) ? input.type : 'study';
  const reminder: ReminderOption = VALID_REMINDERS.includes(input.reminder) ? input.reminder : 'none';
  const priority: EventPriority = VALID_PRIORITIES.includes(input.priority) ? input.priority : '';
  const presentationMode: PresentationMode = VALID_PRESENTATION_MODES.includes(input.presentationMode)
    ? input.presentationMode
    : '';
  const allDay = Boolean(input.allDay);

  return {
    type,
    title: String(input.title || '').trim().slice(0, 160),
    course: String(input.course || '').trim().slice(0, 120),
    date: String(input.date || '').trim().slice(0, 10),
    startTime: allDay ? '' : normalizeTimeTo24h(input.startTime || '').slice(0, 10),
    endTime: allDay ? '' : normalizeTimeTo24h(input.endTime || '').slice(0, 10),
    allDay,
    room: String(input.room || '').trim().slice(0, 80),
    teacher: String(input.teacher || '').trim().slice(0, 100),
    description: String(input.description || '').trim().slice(0, 2000),
    submissionInstructions: String(input.submissionInstructions || '').trim().slice(0, 1000),
    examSubtype: String(input.examSubtype || '').trim().slice(0, 40),
    presentationMode,
    classType: String(input.classType || '').trim().slice(0, 40),
    priority,
    reminder,
  };
}

export function validateCalendarEventInput(input: CalendarEventInput): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = (input.title || '').trim();
  if (!title) {
    errors.title = 'Please enter a title for this schedule item.';
  } else if (title.length > 160) {
    errors.title = 'Title must be 160 characters or fewer.';
  }

  if (!input.date || !parseDateStr(input.date)) {
    errors.date = 'Please select a valid date.';
  }

  if (!input.allDay && input.startTime && input.endTime) {
    const startNorm = normalizeTimeTo24h(input.startTime);
    const endNorm = normalizeTimeTo24h(input.endTime);
    if (startNorm && endNorm && endNorm < startNorm) {
      errors.endTime = 'End time cannot be earlier than start time.';
    }
  }

  if (input.description && input.description.length > 2000) {
    errors.description = 'Description must be 2,000 characters or fewer.';
  }

  return errors;
}

export function getPersonalEventsCacheKey(userId: string): string {
  return `user_calendar_events_${userId}`;
}

export function getSectionScheduleCacheKey(semester: string, section: string): string {
  return `section_schedules_${semester}_${section}`;
}

export async function loadCachedPersonalEvents(userId: string): Promise<UnifiedCalendarEvent[]> {
  const cached = await getCacheData<UnifiedCalendarEvent[]>(getPersonalEventsCacheKey(userId));
  return Array.isArray(cached) ? cached : [];
}

export async function loadCachedSectionSchedules(
  semester: string,
  section: string
): Promise<UnifiedCalendarEvent[]> {
  if (!semester || !section) return [];
  const cached = await getCacheData<UnifiedCalendarEvent[]>(getSectionScheduleCacheKey(semester, section));
  return Array.isArray(cached) ? cached : [];
}

export function mapPersonalDocToEvent(
  id: string,
  data: Record<string, any>,
  pendingSync = false
): UnifiedCalendarEvent | null {
  const date = parseStrictDateString(data.date);
  if (!date) return null;
  const type: CalendarEventType = VALID_TYPES.includes(data.type) ? data.type : 'study';
  const reminder: ReminderOption = VALID_REMINDERS.includes(data.reminder) ? data.reminder : 'none';

  return {
    id: `personal:${id}`,
    sourceId: id,
    source: 'personal',
    type,
    title: String(data.title || 'Untitled Event'),
    course: String(data.course || ''),
    date,
    startTime: String(data.startTime || ''),
    endTime: String(data.endTime || ''),
    allDay: Boolean(data.allDay),
    room: String(data.room || ''),
    teacher: String(data.teacher || ''),
    description: String(data.description || ''),
    submissionInstructions: String(data.submissionInstructions || ''),
    examSubtype: String(data.examSubtype || ''),
    presentationMode: VALID_PRESENTATION_MODES.includes(data.presentationMode)
      ? data.presentationMode
      : '',
    classType: String(data.classType || ''),
    priority: VALID_PRIORITIES.includes(data.priority) ? data.priority : '',
    reminder,
    completed: Boolean(data.completed),
    canEdit: true,
    canDelete: true,
    canToggleComplete: true,
    pendingSync,
  };
}

export function mapSectionDocToEvent(
  id: string,
  data: Record<string, any>,
  currentUser: UserProfile,
  pendingSync = false
): UnifiedCalendarEvent | null {
  const date = parseStrictDateString(data.date);
  if (!date) return null;
  const type: CalendarEventType = VALID_TYPES.includes(data.type) ? data.type : 'class';
  const isAdmin = currentUser.roles?.includes('Admin');
  const isCR = currentUser.roles?.includes('CR');
  const isAuthor = data.authorId === currentUser.id;
  const canManage = Boolean(isAdmin || (isCR && isAuthor));

  return {
    id: `section:${id}`,
    sourceId: id,
    source: 'section_official',
    type,
    title: String(data.title || 'Section Schedule'),
    course: String(data.course || ''),
    date,
    startTime: String(data.startTime || ''),
    endTime: String(data.endTime || ''),
    allDay: Boolean(data.allDay),
    room: String(data.room || ''),
    teacher: String(data.teacher || ''),
    description: String(data.description || ''),
    submissionInstructions: String(data.submissionInstructions || ''),
    examSubtype: String(data.examSubtype || ''),
    presentationMode: VALID_PRESENTATION_MODES.includes(data.presentationMode)
      ? data.presentationMode
      : '',
    classType: String(data.classType || ''),
    priority: '',
    reminder: 'none',
    completed: false,
    authorName: String(data.authorName || ''),
    semester: String(data.semester || ''),
    section: String(data.section || ''),
    canEdit: canManage,
    canDelete: canManage,
    canToggleComplete: false,
    pendingSync,
  };
}

export function subscribePersonalCalendarEvents(
  userId: string,
  onUpdate: (events: UnifiedCalendarEvent[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const colRef = collection(db, 'users', userId, 'calendarEvents');
  const q = query(colRef, limit(250));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const mapped: UnifiedCalendarEvent[] = [];
      snapshot.docs.forEach((docSnap) => {
        const evt = mapPersonalDocToEvent(
          docSnap.id,
          docSnap.data() as Record<string, any>,
          docSnap.metadata.hasPendingWrites
        );
        if (evt) mapped.push(evt);
      });
      onUpdate(mapped);
      setCacheData(getPersonalEventsCacheKey(userId), mapped).catch(() => {});
    },
    (error) => {
      console.warn('Personal calendar events listener error:', error);
      onError?.(error);
    }
  );
}

export function subscribeSectionSchedules(
  user: UserProfile,
  onUpdate: (events: UnifiedCalendarEvent[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const semester = normalizeSemester(user.semester);
  const section = normalizeSection(user.section);
  if (!semester || !section) {
    onUpdate([]);
    return () => {};
  }

  const colRef = collection(db, 'section_schedules');
  const q = query(
    colRef,
    where('semester', '==', semester),
    where('section', '==', section),
    limit(150)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const mapped: UnifiedCalendarEvent[] = [];
      snapshot.docs.forEach((docSnap) => {
        const evt = mapSectionDocToEvent(
          docSnap.id,
          docSnap.data() as Record<string, any>,
          user,
          docSnap.metadata.hasPendingWrites
        );
        if (evt) mapped.push(evt);
      });
      onUpdate(mapped);
      setCacheData(getSectionScheduleCacheKey(semester, section), mapped).catch(() => {});
    },
    (error) => {
      console.warn('Section schedules listener error:', error);
      onError?.(error);
    }
  );
}

export async function createPersonalCalendarEvent(
  userId: string,
  input: CalendarEventInput
): Promise<string> {
  const fp = makeSubmissionFingerprint(userId, input);
  const lastTs = recentSubmissions.get(fp);
  if (lastTs && Date.now() - lastTs < 4000) {
    throw new Error('This schedule item was just saved. Please wait a moment.');
  }
  recentSubmissions.set(fp, Date.now());

  const clean = sanitizeEventPayload(input);
  const eventId = generateCalendarEventId('cal');
  const path = `users/${userId}/calendarEvents/${eventId}`;

  try {
    await setDoc(doc(db, 'users', userId, 'calendarEvents', eventId), {
      userId,
      ...clean,
      completed: Boolean(input.completed),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return eventId;
  } catch (error) {
    recentSubmissions.delete(fp);
    handleFirestoreError(error, 'create', path);
    throw error;
  }
}

export async function updatePersonalCalendarEvent(
  userId: string,
  sourceId: string,
  input: CalendarEventInput
): Promise<void> {
  const clean = sanitizeEventPayload(input);
  const path = `users/${userId}/calendarEvents/${sourceId}`;

  try {
    await updateDoc(doc(db, 'users', userId, 'calendarEvents', sourceId), {
      ...clean,
      completed: Boolean(input.completed),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function patchPersonalCalendarEvent(
  userId: string,
  sourceId: string,
  patch: Partial<{
    date: string;
    startTime: string;
    endTime: string;
    allDay: boolean;
    reminder: ReminderOption;
    completed: boolean;
  }>
): Promise<void> {
  const path = `users/${userId}/calendarEvents/${sourceId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'calendarEvents', sourceId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function deletePersonalCalendarEvent(
  userId: string,
  sourceId: string
): Promise<void> {
  const path = `users/${userId}/calendarEvents/${sourceId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'calendarEvents', sourceId));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
    throw error;
  }
}

export async function createSectionScheduleEvent(
  user: UserProfile,
  input: CalendarEventInput
): Promise<string> {
  const semester = normalizeSemester(user.semester);
  const section = normalizeSection(user.section);
  if (!semester || !section) {
    throw new Error('Your semester and section must be set in Profile to publish a section schedule.');
  }

  const fp = makeSubmissionFingerprint(user.id, input);
  const lastTs = recentSubmissions.get(fp);
  if (lastTs && Date.now() - lastTs < 4000) {
    throw new Error('This schedule item was just published. Please wait a moment.');
  }
  recentSubmissions.set(fp, Date.now());

  const clean = sanitizeEventPayload(input);
  const scheduleId = generateCalendarEventId('sec');
  const path = `section_schedules/${scheduleId}`;

  try {
    await setDoc(doc(db, 'section_schedules', scheduleId), {
      authorId: user.id,
      authorName: String(user.fullName || 'CR').slice(0, 120),
      type: clean.type,
      title: clean.title,
      course: clean.course,
      date: clean.date,
      startTime: clean.startTime,
      endTime: clean.endTime,
      allDay: clean.allDay,
      room: clean.room,
      teacher: clean.teacher,
      description: clean.description,
      submissionInstructions: clean.submissionInstructions,
      examSubtype: clean.examSubtype,
      presentationMode: clean.presentationMode,
      classType: clean.classType,
      semester,
      section,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return scheduleId;
  } catch (error) {
    recentSubmissions.delete(fp);
    handleFirestoreError(error, 'create', path);
    throw error;
  }
}

export async function updateSectionScheduleEvent(
  _user: UserProfile,
  sourceId: string,
  input: CalendarEventInput
): Promise<void> {
  const clean = sanitizeEventPayload(input);
  const path = `section_schedules/${sourceId}`;

  try {
    await updateDoc(doc(db, 'section_schedules', sourceId), {
      type: clean.type,
      title: clean.title,
      course: clean.course,
      date: clean.date,
      startTime: clean.startTime,
      endTime: clean.endTime,
      allDay: clean.allDay,
      room: clean.room,
      teacher: clean.teacher,
      description: clean.description,
      submissionInstructions: clean.submissionInstructions,
      examSubtype: clean.examSubtype,
      presentationMode: clean.presentationMode,
      classType: clean.classType,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function deleteSectionScheduleEvent(sourceId: string): Promise<void> {
  const path = `section_schedules/${sourceId}`;
  try {
    await deleteDoc(doc(db, 'section_schedules', sourceId));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
    throw error;
  }
}

/**
 * Ensures the student's semester routine is hydrated into memory/cache and returns unique course names.
 */
export async function hydrateRoutineAndExtractCourses(
  semesterRaw?: string,
  sectionRaw?: string
): Promise<string[]> {
  const semester = normalizeSemester(semesterRaw) || '7th';
  const section = normalizeSection(sectionRaw) || 'B';
  await getRoutineForSemester(semester);

  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'];
  const courseSet = new Set<string>();
  days.forEach((day) => {
    const items = getRoutineForDay(day, semester, section);
    items.forEach((cls: RoutineItem) => {
      const label = cls.title
        ? `${cls.code} — ${cls.title}`
        : cls.code;
      if (label.trim()) courseSet.add(label.trim());
    });
  });

  return Array.from(courseSet);
}

/**
 * Projects weekly recurring Class Routine slots onto an arbitrary list of YYYY-MM-DD dates.
 * Correctly skips Fri/Sat or days without scheduled classes.
 */
export function projectRoutineEventsForDates(
  dateStrings: string[],
  semesterRaw?: string,
  sectionRaw?: string
): UnifiedCalendarEvent[] {
  const semester = normalizeSemester(semesterRaw) || '7th';
  const section = normalizeSection(sectionRaw) || 'B';

  const result: UnifiedCalendarEvent[] = [];

  for (const dateStr of dateStrings) {
    const weekday = getDayOfWeekShort(dateStr);
    if (weekday === 'Fri' || weekday === 'Sat') continue;
    const dayClasses = getRoutineForDay(weekday, semester, section);
    if (!dayClasses || dayClasses.length === 0) continue;

    dayClasses.forEach((cls, idx) => {
      const startTime = normalizeTimeTo24h(cls.time);
      const endTime = normalizeTimeTo24h(cls.endTime);
      const isLab =
        (cls.title || '').toLowerCase().includes('lab') ||
        (cls.room || '').toLowerCase().includes('lab');

      result.push({
        id: `routine:${dateStr}:${cls.code}:${idx}`,
        sourceId: `${cls.code}_${weekday}_${idx}`,
        source: 'routine',
        type: 'class',
        title: cls.title || cls.code || 'Scheduled Class',
        course: cls.code || '',
        date: dateStr,
        startTime,
        endTime,
        allDay: !startTime,
        room: cls.room && cls.room !== 'TBA' ? cls.room : '',
        teacher: cls.teacher && cls.teacher !== 'TBA' ? cls.teacher : '',
        description: `Weekly scheduled ${isLab ? 'lab session' : 'lecture'} for Sem ${semester}, Sec ${section}.`,
        submissionInstructions: '',
        examSubtype: '',
        presentationMode: '',
        classType: isLab ? 'Lab Session' : 'Regular Lecture',
        priority: '',
        reminder: '15m',
        completed: false,
        semester,
        section,
        canEdit: false,
        canDelete: false,
        canToggleComplete: false,
      });
    });
  }

  return result;
}

/**
 * Normalizes real Firestore NoticeBoard assignments / CTs into UnifiedCalendarEvents.
 * Never fabricates dates: items without a valid structured `deadline` are excluded.
 */
export function normalizeAssignmentsToCalendarEvents(
  rawDocs: Array<{ id: string; data: Record<string, any> }>,
  user: UserProfile,
  completionsMap: Record<string, boolean>
): UnifiedCalendarEvent[] {
  const userSection = normalizeSection(user.section);
  const userSemester = normalizeSemester(user.semester);
  const events: UnifiedCalendarEvent[] = [];

  for (const { id, data } of rawDocs) {
    const validDate = parseStrictDateString(data.deadline);
    if (!validDate) continue;

    const secOk = !data.section || !userSection || normalizeSection(data.section) === userSection;
    const semOk = !data.semester || !userSemester || normalizeSemester(data.semester) === userSemester;
    if (!secOk || !semOk) continue;

    const rawType = String(data.type || '').toLowerCase();
    const mappedType: CalendarEventType =
      rawType === 'ct' || rawType === 'exam' || rawType === 'quiz'
        ? 'exam'
        : rawType === 'presentation' || rawType === 'viva'
        ? 'presentation'
        : 'assignment';

    const completed =
      completionsMap[id] !== undefined
        ? Boolean(completionsMap[id])
        : Array.isArray(data.completedBy) && data.completedBy.includes(user.id);

    const startTime = normalizeTimeTo24h(String(data.time || data.startTime || ''));

    events.push({
      id: `notice:${id}`,
      sourceId: id,
      source: 'notice',
      type: mappedType,
      title: String(data.title || (mappedType === 'exam' ? 'Class Test' : 'Assignment')),
      course: String(data.course || ''),
      date: validDate,
      startTime,
      endTime: '',
      allDay: !startTime,
      room: String(data.room || ''),
      teacher: '',
      description: String(data.description || ''),
      submissionInstructions: mappedType === 'assignment' ? String(data.instructions || '') : '',
      examSubtype: mappedType === 'exam' ? 'Class Test (CT)' : '',
      presentationMode: '',
      classType: '',
      priority: '',
      reminder: '1d',
      completed,
      semester: String(data.semester || ''),
      section: String(data.section || ''),
      canEdit: false,
      canDelete: false,
      canToggleComplete: true,
    });
  }

  return events;
}
