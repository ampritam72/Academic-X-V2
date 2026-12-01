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
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { loadUserCompletionsMap, saveUserCompletionFlag } from '../lib/directoryCache';
import { useAuth } from './AuthContext';
import {
  createPersonalCalendarEvent,
  createSectionScheduleEvent,
  deletePersonalCalendarEvent,
  deleteSectionScheduleEvent,
  hydrateRoutineAndExtractCourses,
  loadCachedPersonalEvents,
  loadCachedSectionSchedules,
  normalizeAssignmentsToCalendarEvents,
  patchPersonalCalendarEvent,
  projectRoutineEventsForDates,
  subscribePersonalCalendarEvents,
  subscribeSectionSchedules,
  updatePersonalCalendarEvent,
  updateSectionScheduleEvent,
} from '../services/calendarService';
import {
  stopCalendarEventReminders,
  syncCalendarEventReminders,
} from '../services/notificationService';
import {
  addDays,
  addMonths,
  getDhakaTodayDateStr,
  getEventSortKey,
  getMonthMatrix,
  parseDateStr,
} from '../utils/calendarDateUtils';
import { normalizeSection, normalizeSemester } from '../utils/academicUtils';
import type {
  CalendarEventInput,
  CalendarEventType,
  ReminderOption,
  UnifiedCalendarEvent,
} from '../types/calendar';

interface CalendarContextValue {
  todayStr: string;
  selectedDate: string;
  setSelectedDate: (dateStr: string) => void;
  displayedYear: number;
  displayedMonth: number; // 1..12
  setDisplayedMonthYear: (year: number, month: number) => void;
  goToNextMonth: () => void;
  goToPrevMonth: () => void;
  goToToday: () => void;
  isLoading: boolean;
  isOnline: boolean;
  hasPendingSync: boolean;
  courseSuggestions: string[];
  canPublishSectionSchedule: boolean;
  getEventsForDate: (dateStr: string, categoryFilter?: CalendarEventType | 'all') => UnifiedCalendarEvent[];
  getEventsForMonthGrid: (
    year: number,
    month: number,
    categoryFilter?: CalendarEventType | 'all'
  ) => Map<string, UnifiedCalendarEvent[]>;
  getUpcomingAgendaEvents: (
    fromDateStr: string,
    daysAhead?: number,
    categoryFilter?: CalendarEventType | 'all'
  ) => UnifiedCalendarEvent[];
  createEvent: (input: CalendarEventInput) => Promise<void>;
  updateEvent: (event: UnifiedCalendarEvent, input: CalendarEventInput) => Promise<void>;
  deleteEvent: (event: UnifiedCalendarEvent) => Promise<void>;
  rescheduleEvent: (
    event: UnifiedCalendarEvent,
    date: string,
    startTime: string,
    endTime: string,
    allDay: boolean
  ) => Promise<void>;
  toggleEventCompletion: (event: UnifiedCalendarEvent) => Promise<void>;
  updateEventReminder: (event: UnifiedCalendarEvent, reminder: ReminderOption) => Promise<void>;

  // Shared modal orchestration so Dashboard & CalendarScheduleScreen reuse 1 modal tree
  isTypeSheetOpen: boolean;
  openAddEventFlow: (forDate?: string) => void;
  closeAddTypeSheet: () => void;
  formModalState: {
    isOpen: boolean;
    type: CalendarEventType;
    initialDate: string;
    editingEvent: UnifiedCalendarEvent | null;
  };
  openEventForm: (
    type: CalendarEventType,
    initialDate?: string,
    editingEvent?: UnifiedCalendarEvent | null
  ) => void;
  closeEventForm: () => void;
  detailEvent: UnifiedCalendarEvent | null;
  openEventDetail: (event: UnifiedCalendarEvent) => void;
  closeEventDetail: () => void;
}

const CalendarContext = createContext<CalendarContextValue | null>(null);

export function CalendarProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const todayStr = getDhakaTodayDateStr();
  const todayParsed = parseDateStr(todayStr) || { year: 2026, month: 1, day: 1 };

  const [selectedDate, setSelectedDateState] = useState<string>(todayStr);
  const [displayedYear, setDisplayedYear] = useState<number>(todayParsed.year);
  const [displayedMonth, setDisplayedMonth] = useState<number>(todayParsed.month);

  const [personalEvents, setPersonalEvents] = useState<UnifiedCalendarEvent[]>([]);
  const [sectionEvents, setSectionEvents] = useState<UnifiedCalendarEvent[]>([]);
  const [rawAssignments, setRawAssignments] = useState<Array<{ id: string; data: Record<string, any> }>>([]);
  const [completionsMap, setCompletionsMap] = useState<Record<string, boolean>>({});
  const [routineVersion, setRoutineVersion] = useState<number>(0);
  const [courseSuggestions, setCourseSuggestions] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Modal state
  const [isTypeSheetOpen, setIsTypeSheetOpen] = useState(false);
  const [addTargetDate, setAddTargetDate] = useState<string>(todayStr);
  const [formModalState, setFormModalState] = useState<{
    isOpen: boolean;
    type: CalendarEventType;
    initialDate: string;
    editingEvent: UnifiedCalendarEvent | null;
  }>({
    isOpen: false,
    type: 'assignment',
    initialDate: todayStr,
    editingEvent: null,
  });
  const [detailEventId, setDetailEventId] = useState<string | null>(null);
  const [detailEventSnapshot, setDetailEventSnapshot] = useState<UnifiedCalendarEvent | null>(null);

  // Track online/offline connectivity for accurate sync indicators
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Hydrate semester routine + course list
  useEffect(() => {
    if (!user) return;
    let active = true;
    hydrateRoutineAndExtractCourses(user.semester, user.section)
      .then((courses) => {
        if (!active) return;
        setCourseSuggestions(courses);
        setRoutineVersion((v) => v + 1);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, user?.semester, user?.section]);

  // Subscribe to personal events + hydrate IndexedDB offline cache first
  useEffect(() => {
    if (!user?.id) {
      setPersonalEvents([]);
      setSectionEvents([]);
      setRawAssignments([]);
      setIsLoading(false);
      stopCalendarEventReminders();
      return;
    }

    let cancelled = false;
    setIsLoading(true);

    const sem = normalizeSemester(user.semester);
    const sec = normalizeSection(user.section);

    Promise.all([
      loadCachedPersonalEvents(user.id),
      loadCachedSectionSchedules(sem, sec),
    ])
      .then(([cachedPersonal, cachedSection]) => {
        if (cancelled) return;
        if (cachedPersonal.length > 0) setPersonalEvents(cachedPersonal);
        if (cachedSection.length > 0) setSectionEvents(cachedSection);
      })
      .catch(() => {});

    const unsubPersonal = subscribePersonalCalendarEvents(
      user.id,
      (events) => {
        if (cancelled) return;
        setPersonalEvents(events);
        setIsLoading(false);
      },
      () => {
        if (!cancelled) setIsLoading(false);
      }
    );

    const unsubSection = subscribeSectionSchedules(user, (events) => {
      if (!cancelled) setSectionEvents(events);
    });

    // Real-time NoticeBoard assignments / CTs
    const assignmentsQuery = query(collection(db, 'assignments'), limit(120));
    const unsubAssignments = onSnapshot(
      assignmentsQuery,
      async (snap) => {
        if (cancelled) return;
        const list = snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, any> }));
        setRawAssignments(list);
        try {
          const map = await loadUserCompletionsMap(
            user.id,
            list.map((a) => a.id)
          );
          if (!cancelled) setCompletionsMap(map);
        } catch {
          // ignore completion fetch error
        }
      },
      (err) => {
        console.warn('Calendar assignments listener error:', err);
      }
    );

    return () => {
      cancelled = true;
      unsubPersonal();
      unsubSection();
      unsubAssignments();
      stopCalendarEventReminders();
    };
  }, [user?.id, user?.semester, user?.section]);

  // Sync active-PWA reminders whenever personal/section events change
  useEffect(() => {
    if (!user?.id) return;
    syncCalendarEventReminders([...personalEvents, ...sectionEvents]);
  }, [user?.id, personalEvents, sectionEvents]);

  const noticeEvents = useMemo(() => {
    if (!user) return [];
    return normalizeAssignmentsToCalendarEvents(rawAssignments, user, completionsMap);
  }, [rawAssignments, user, completionsMap]);

  // Index non-routine events by date for O(1) lookups across views
  const nonRoutineEventsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarEvent[]>();
    const combined = [...personalEvents, ...sectionEvents, ...noticeEvents];
    for (const evt of combined) {
      const bucket = map.get(evt.date);
      if (bucket) bucket.push(evt);
      else map.set(evt.date, [evt]);
    }
    return map;
  }, [personalEvents, sectionEvents, noticeEvents]);

  const setSelectedDate = useCallback((dateStr: string) => {
    const parsed = parseDateStr(dateStr);
    if (!parsed) return;
    setSelectedDateState(dateStr);
    setDisplayedYear(parsed.year);
    setDisplayedMonth(parsed.month);
  }, []);

  const setDisplayedMonthYear = useCallback((year: number, month: number) => {
    setDisplayedYear(year);
    setDisplayedMonth(month);
  }, []);

  const goToNextMonth = useCallback(() => {
    setDisplayedYear((prevYear) => {
      const next = addMonths(prevYear, displayedMonth, 1);
      setDisplayedMonth(next.month);
      return next.year;
    });
  }, [displayedMonth]);

  const goToPrevMonth = useCallback(() => {
    setDisplayedYear((prevYear) => {
      const prev = addMonths(prevYear, displayedMonth, -1);
      setDisplayedMonth(prev.month);
      return prev.year;
    });
  }, [displayedMonth]);

  const goToToday = useCallback(() => {
    const nowStr = getDhakaTodayDateStr();
    const parsed = parseDateStr(nowStr);
    setSelectedDateState(nowStr);
    if (parsed) {
      setDisplayedYear(parsed.year);
      setDisplayedMonth(parsed.month);
    }
  }, []);

  const getEventsForDate = useCallback(
    (dateStr: string, categoryFilter: CalendarEventType | 'all' = 'all'): UnifiedCalendarEvent[] => {
      if (!user) return [];
      const routineEvents = projectRoutineEventsForDates([dateStr], user.semester, user.section);
      const stored = nonRoutineEventsByDate.get(dateStr) || [];
      const merged = [...routineEvents, ...stored];
      const filtered =
        categoryFilter === 'all' ? merged : merged.filter((e) => e.type === categoryFilter);
      return filtered.sort((a, b) => getEventSortKey(a).localeCompare(getEventSortKey(b)));
    },
    [user, nonRoutineEventsByDate, routineVersion]
  );

  const getEventsForMonthGrid = useCallback(
    (
      year: number,
      month: number,
      categoryFilter: CalendarEventType | 'all' = 'all'
    ): Map<string, UnifiedCalendarEvent[]> => {
      const map = new Map<string, UnifiedCalendarEvent[]>();
      if (!user) return map;
      const cells = getMonthMatrix(year, month, todayStr);
      const dateStrings = cells.map((c) => c.dateStr);
      const routineEvents = projectRoutineEventsForDates(dateStrings, user.semester, user.section);

      for (const dateStr of dateStrings) {
        const stored = nonRoutineEventsByDate.get(dateStr) || [];
        const dayRoutine = routineEvents.filter((r) => r.date === dateStr);
        const merged = [...dayRoutine, ...stored];
        const filtered =
          categoryFilter === 'all' ? merged : merged.filter((e) => e.type === categoryFilter);
        if (filtered.length > 0) {
          filtered.sort((a, b) => getEventSortKey(a).localeCompare(getEventSortKey(b)));
          map.set(dateStr, filtered);
        }
      }
      return map;
    },
    [user, nonRoutineEventsByDate, todayStr, routineVersion]
  );

  const getUpcomingAgendaEvents = useCallback(
    (
      fromDateStr: string,
      daysAhead = 45,
      categoryFilter: CalendarEventType | 'all' = 'all'
    ): UnifiedCalendarEvent[] => {
      if (!user) return [];
      const rangeDates: string[] = [];
      for (let i = 0; i < daysAhead; i++) {
        rangeDates.push(addDays(fromDateStr, i));
      }
      const endDateStr = rangeDates[rangeDates.length - 1];
      const routineEvents = projectRoutineEventsForDates(rangeDates, user.semester, user.section);

      const storedInRange: UnifiedCalendarEvent[] = [];
      nonRoutineEventsByDate.forEach((evts, dateStr) => {
        if (dateStr >= fromDateStr && dateStr <= endDateStr) {
          storedInRange.push(...evts);
        }
      });

      const merged = [...routineEvents, ...storedInRange];
      const filtered =
        categoryFilter === 'all' ? merged : merged.filter((e) => e.type === categoryFilter);
      return filtered.sort((a, b) => getEventSortKey(a).localeCompare(getEventSortKey(b)));
    },
    [user, nonRoutineEventsByDate, routineVersion]
  );

  const canPublishSectionSchedule = Boolean(
    user?.roles?.includes('CR') || user?.roles?.includes('Admin')
  );

  const hasPendingSync = useMemo(
    () =>
      personalEvents.some((e) => e.pendingSync) || sectionEvents.some((e) => e.pendingSync),
    [personalEvents, sectionEvents]
  );

  const createEvent = useCallback(
    async (input: CalendarEventInput) => {
      if (!user?.id) throw new Error('You must be signed in to save a schedule.');
      if (input.shareWithSection && canPublishSectionSchedule) {
        await createSectionScheduleEvent(user, input);
      } else {
        await createPersonalCalendarEvent(user.id, input);
      }
      // Jump selected date to the newly created event date so user sees it immediately
      if (parseDateStr(input.date)) {
        setSelectedDate(input.date);
      }
    },
    [user, canPublishSectionSchedule, setSelectedDate]
  );

  const updateEvent = useCallback(
    async (event: UnifiedCalendarEvent, input: CalendarEventInput) => {
      if (!user?.id) throw new Error('You must be signed in.');
      if (event.source === 'personal') {
        await updatePersonalCalendarEvent(user.id, event.sourceId, input);
      } else if (event.source === 'section_official' && event.canEdit) {
        await updateSectionScheduleEvent(user, event.sourceId, input);
      } else {
        throw new Error('You do not have permission to edit this event.');
      }
      if (parseDateStr(input.date)) {
        setSelectedDate(input.date);
      }
    },
    [user, setSelectedDate]
  );

  const deleteEvent = useCallback(
    async (event: UnifiedCalendarEvent) => {
      if (!user?.id) throw new Error('You must be signed in.');
      if (event.source === 'personal') {
        await deletePersonalCalendarEvent(user.id, event.sourceId);
      } else if (event.source === 'section_official' && event.canDelete) {
        await deleteSectionScheduleEvent(event.sourceId);
      } else {
        throw new Error('You do not have permission to delete this event.');
      }
      if (detailEventId === event.id) {
        setDetailEventId(null);
        setDetailEventSnapshot(null);
      }
    },
    [user, detailEventId]
  );

  const rescheduleEvent = useCallback(
    async (
      event: UnifiedCalendarEvent,
      date: string,
      startTime: string,
      endTime: string,
      allDay: boolean
    ) => {
      if (!user?.id) throw new Error('You must be signed in.');
      if (event.source === 'personal') {
        await patchPersonalCalendarEvent(user.id, event.sourceId, {
          date,
          startTime: allDay ? '' : startTime,
          endTime: allDay ? '' : endTime,
          allDay,
        });
      } else if (event.source === 'section_official' && event.canEdit) {
        await updateSectionScheduleEvent(user, event.sourceId, {
          type: event.type,
          title: event.title,
          course: event.course,
          date,
          startTime,
          endTime,
          allDay,
          room: event.room,
          teacher: event.teacher,
          description: event.description,
          submissionInstructions: event.submissionInstructions,
          examSubtype: event.examSubtype,
          presentationMode: event.presentationMode,
          classType: event.classType,
          priority: event.priority,
          reminder: event.reminder,
        });
      } else {
        throw new Error('This event cannot be rescheduled.');
      }
      setSelectedDate(date);
    },
    [user, setSelectedDate]
  );

  const toggleEventCompletion = useCallback(
    async (event: UnifiedCalendarEvent) => {
      if (!user?.id) return;
      const nextCompleted = !event.completed;
      if (event.source === 'personal') {
        await patchPersonalCalendarEvent(user.id, event.sourceId, {
          completed: nextCompleted,
        });
      } else if (event.source === 'notice') {
        // Optimistic update + persist to consolidated completions doc
        setCompletionsMap((prev) => ({ ...prev, [event.sourceId]: nextCompleted }));
        await saveUserCompletionFlag(user.id, event.sourceId, nextCompleted, completionsMap);
      }
    },
    [user?.id, completionsMap]
  );

  const updateEventReminder = useCallback(
    async (event: UnifiedCalendarEvent, reminder: ReminderOption) => {
      if (!user?.id) return;
      if (event.source === 'personal') {
        await patchPersonalCalendarEvent(user.id, event.sourceId, { reminder });
      }
    },
    [user?.id]
  );

  // Modal triggers
  const openAddEventFlow = useCallback(
    (forDate?: string) => {
      setAddTargetDate(forDate || selectedDate);
      setIsTypeSheetOpen(true);
    },
    [selectedDate]
  );

  const closeAddTypeSheet = useCallback(() => {
    setIsTypeSheetOpen(false);
  }, []);

  const openEventForm = useCallback(
    (
      type: CalendarEventType,
      initialDate?: string,
      editingEvent: UnifiedCalendarEvent | null = null
    ) => {
      setIsTypeSheetOpen(false);
      setFormModalState({
        isOpen: true,
        type,
        initialDate: editingEvent?.date || initialDate || addTargetDate || selectedDate,
        editingEvent,
      });
    },
    [addTargetDate, selectedDate]
  );

  const closeEventForm = useCallback(() => {
    setFormModalState((prev) => ({ ...prev, isOpen: false, editingEvent: null }));
  }, []);

  const openEventDetail = useCallback((event: UnifiedCalendarEvent) => {
    setDetailEventId(event.id);
    setDetailEventSnapshot(event);
  }, []);

  const closeEventDetail = useCallback(() => {
    setDetailEventId(null);
    setDetailEventSnapshot(null);
  }, []);

  // Keep open detail event live-synced when edited/completed/rescheduled
  const detailEvent = useMemo(() => {
    if (!detailEventId) return null;
    const allStored = [...personalEvents, ...sectionEvents, ...noticeEvents];
    const liveMatch = allStored.find((e) => e.id === detailEventId);
    return liveMatch || detailEventSnapshot;
  }, [detailEventId, detailEventSnapshot, personalEvents, sectionEvents, noticeEvents]);

  const value: CalendarContextValue = {
    todayStr,
    selectedDate,
    setSelectedDate,
    displayedYear,
    displayedMonth,
    setDisplayedMonthYear,
    goToNextMonth,
    goToPrevMonth,
    goToToday,
    isLoading,
    isOnline,
    hasPendingSync,
    courseSuggestions,
    canPublishSectionSchedule,
    getEventsForDate,
    getEventsForMonthGrid,
    getUpcomingAgendaEvents,
    createEvent,
    updateEvent,
    deleteEvent,
    rescheduleEvent,
    toggleEventCompletion,
    updateEventReminder,
    isTypeSheetOpen,
    openAddEventFlow,
    closeAddTypeSheet,
    formModalState,
    openEventForm,
    closeEventForm,
    detailEvent,
    openEventDetail,
    closeEventDetail,
  };

  return <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>;
}

export function useAcademicCalendar(): CalendarContextValue {
  const ctx = useContext(CalendarContext);
  if (!ctx) {
    throw new Error('useAcademicCalendar must be used inside CalendarProvider');
  }
  return ctx;
}
