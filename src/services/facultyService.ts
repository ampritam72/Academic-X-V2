/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import rawFacultyDataset from '../data/vuCseFacultyData.json';
import { SUMMER_2026_ROUTINE } from '../data/summer2026Routine';
import type { RoutineItem } from './routineService';
import { getDhakaNowParts } from '../utils/academicUtils';
import type {
  ActiveRoutineDay,
  BusyTeacherEntry,
  DepartmentOfficer,
  FacultyDatasetMeta,
  FacultyFilterChip,
  FacultyProfile,
  FreeTeacherEntry,
  FreeTeachersFinderResult,
  RoutineTimeSlot,
  TeacherClassEntry,
  TeacherLiveStatus,
  TeacherWeeklySchedule,
} from '../types/faculty';

export const ACTIVE_ROUTINE_DAYS: ActiveRoutineDay[] = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
];

export const ACTIVE_DAY_SHORT: Record<ActiveRoutineDay, string> = {
  Sunday: 'Sun',
  Monday: 'Mon',
  Tuesday: 'Tue',
  Wednesday: 'Wed',
  Thursday: 'Thu',
};

export const ROUTINE_TIME_SLOTS: RoutineTimeSlot[] = [
  {
    index: 0,
    label: '09:00 AM - 10:15 AM',
    shortLabel: '9:00–10:15',
    start: '09:00 AM',
    end: '10:15 AM',
    startMinutes: 9 * 60,
    endMinutes: 10 * 60 + 15,
  },
  {
    index: 1,
    label: '10:15 AM - 11:30 AM',
    shortLabel: '10:15–11:30',
    start: '10:15 AM',
    end: '11:30 AM',
    startMinutes: 10 * 60 + 15,
    endMinutes: 11 * 60 + 30,
  },
  {
    index: 2,
    label: '11:30 AM - 12:45 PM',
    shortLabel: '11:30–12:45',
    start: '11:30 AM',
    end: '12:45 PM',
    startMinutes: 11 * 60 + 30,
    endMinutes: 12 * 60 + 45,
  },
  {
    index: 3,
    label: '01:15 PM - 02:30 PM',
    shortLabel: '1:15–2:30',
    start: '01:15 PM',
    end: '02:30 PM',
    startMinutes: 13 * 60 + 15,
    endMinutes: 14 * 60 + 30,
  },
  {
    index: 4,
    label: '02:30 PM - 03:45 PM',
    shortLabel: '2:30–3:45',
    start: '02:30 PM',
    end: '03:45 PM',
    startMinutes: 14 * 60 + 30,
    endMinutes: 15 * 60 + 45,
  },
  {
    index: 5,
    label: '03:45 PM - 05:00 PM',
    shortLabel: '3:45–5:00',
    start: '03:45 PM',
    end: '05:00 PM',
    startMinutes: 15 * 60 + 45,
    endMinutes: 17 * 60,
  },
];

export const BREAK_START_MINUTES = 12 * 60 + 45; // 12:45 PM
export const BREAK_END_MINUTES = 13 * 60 + 15; // 01:15 PM

/**
 * Exact spelling reconciliation between the Summer 2026 routine PDFs
 * and the official VU CSE faculty JSON directory.
 */
export const ROUTINE_TEACHER_ALIASES: Record<string, string> = {
  'anupoma barman shetu': 'anupoma-barmon-shetu',
  'nour nabi': 'md-nour-noby',
  'shamim ahmed': 'shamim-ahmad',
  'shorav paul': 'shourav-paul',
  'sumaiya tasnim dristi': 'sumaiya-tasnim',
};

const BUNDLED_META = (rawFacultyDataset as unknown as { meta: FacultyDatasetMeta }).meta;
const BUNDLED_FACULTY = ((rawFacultyDataset as unknown as { faculty: FacultyProfile[] }).faculty || []).map(
  (f) => ({ ...f })
);
const BUNDLED_OFFICERS = ((rawFacultyDataset as unknown as { officers: DepartmentOfficer[] }).officers || []).map(
  (o) => ({ ...o })
);

// Runtime caches (can be hydrated from Firestore common collections)
let activeFacultyList: FacultyProfile[] = BUNDLED_FACULTY;
let activeOfficersList: DepartmentOfficer[] = BUNDLED_OFFICERS;

export function getFacultyMeta(): FacultyDatasetMeta {
  return BUNDLED_META;
}

export function getResearchFilterChips(): FacultyFilterChip[] {
  if (activeFacultyList === BUNDLED_FACULTY && BUNDLED_META?.filter_chips?.length) {
    return BUNDLED_META.filter_chips;
  }
  const counts = new Map<string, number>();
  for (const f of activeFacultyList) {
    for (const field of f.research_fields || []) {
      counts.set(field, (counts.get(field) || 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .map(([field, faculty_count]) => ({ field, faculty_count }))
    .sort((a, b) => b.faculty_count - a.faculty_count || a.field.localeCompare(b.field));
}

export function getBundledFacultyList(): FacultyProfile[] {
  return BUNDLED_FACULTY;
}

export function getBundledOfficersList(): DepartmentOfficer[] {
  return BUNDLED_OFFICERS;
}

export function getAllFaculty(): FacultyProfile[] {
  return activeFacultyList;
}

export function getAllOfficers(): DepartmentOfficer[] {
  return activeOfficersList;
}

export function applyRemoteFaculty(list: FacultyProfile[]): void {
  if (Array.isArray(list) && list.length > 0) {
    activeFacultyList = list;
  }
}

export function applyRemoteOfficers(list: DepartmentOfficer[]): void {
  if (Array.isArray(list) && list.length > 0) {
    activeOfficersList = list;
  }
}

export function resetFacultyCachesToBundled(): void {
  activeFacultyList = BUNDLED_FACULTY;
  activeOfficersList = BUNDLED_OFFICERS;
}

export function normalizeFacultyKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b(prof|professor|dr|md|mst|ph\.?\s*d|engr|mr|ms|mrs)\.?\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function makeExternalTeacherId(name: string): string {
  const slug = String(name || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `ext-${slug || 'faculty'}`;
}

export function buildExternalTeacherProfile(name: string): FacultyProfile {
  const cleanName = String(name || 'Instructor').trim();
  return {
    id: makeExternalTeacherId(cleanName),
    category: 'Faculty',
    faculty_type: 'External',
    name: cleanName,
    designation: 'Visiting Faculty',
    degree: '',
    email: '',
    status: 'Active',
    has_real_photo: false,
    local_photo_file: '',
    photo_url: '',
    profile_url: '',
    publication_section_url: '',
    google_scholar: '',
    orcid: '',
    research_fields: [],
    top_research_fields: [],
    field_counts: {},
    field_source: 'none',
    publication_count: 0,
    publication_types: {},
    publications: [],
    isExternal: true,
    routineName: cleanName,
  };
}

const lookupIndexCache = new WeakMap<
  FacultyProfile[],
  { byId: Map<string, FacultyProfile>; byNorm: Map<string, FacultyProfile> }
>();

function buildLookupIndexes(facultyList: FacultyProfile[]) {
  const cached = lookupIndexCache.get(facultyList);
  if (cached) return cached;
  const byId = new Map<string, FacultyProfile>();
  const byNorm = new Map<string, FacultyProfile>();
  for (const f of facultyList) {
    byId.set(f.id, f);
    const key = normalizeFacultyKey(f.name);
    if (key && !byNorm.has(key)) {
      byNorm.set(key, f);
    }
  }
  const built = { byId, byNorm };
  lookupIndexCache.set(facultyList, built);
  return built;
}

export function resolveTeacherFromRoutine(
  rawName: string,
  facultyList: FacultyProfile[] = activeFacultyList
): FacultyProfile {
  const cleaned = String(rawName || '').trim();
  if (!cleaned) return buildExternalTeacherProfile('Instructor TBA');

  const { byId, byNorm } = buildLookupIndexes(facultyList);
  const exactId = byId.get(cleaned);
  if (exactId) return exactId;

  const key = normalizeFacultyKey(cleaned);
  const aliasId = ROUTINE_TEACHER_ALIASES[key];
  if (aliasId) {
    const aliased = byId.get(aliasId);
    if (aliased) return { ...aliased, routineName: cleaned };
  }

  const matched = byNorm.get(key);
  if (matched) return { ...matched, routineName: cleaned };

  return buildExternalTeacherProfile(cleaned);
}

export function getFacultyById(
  id: string,
  facultyList: FacultyProfile[] = activeFacultyList,
  routineData: Record<string, Record<string, RoutineItem[]>> = SUMMER_2026_ROUTINE
): FacultyProfile | null {
  if (!id) return null;
  const direct = facultyList.find((f) => f.id === id);
  if (direct) return direct;

  if (id.startsWith('ext-')) {
    // Reconstruct display name from routine entries if present
    for (const week of Object.values(routineData)) {
      for (const items of Object.values(week)) {
        for (const it of items) {
          for (const candidate of [it.teacher, it.teacher2]) {
            if (candidate && makeExternalTeacherId(candidate) === id) {
              return buildExternalTeacherProfile(candidate);
            }
          }
        }
      }
    }
  }
  return null;
}

export function parseTimeToMinutes(raw: string): number | null {
  const match = String(raw || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();
  if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

export function resolveSlotIndex(startTime: string, endTime?: string): number {
  const startMin = parseTimeToMinutes(startTime);
  if (startMin == null) return -1;
  const exact = ROUTINE_TIME_SLOTS.find((s) => s.startMinutes === startMin);
  if (exact) return exact.index;

  const endMin = endTime ? parseTimeToMinutes(endTime) : null;
  const overlapping = ROUTINE_TIME_SLOTS.find((s) =>
    endMin != null ? startMin < s.endMinutes && endMin > s.startMinutes : startMin >= s.startMinutes && startMin < s.endMinutes
  );
  return overlapping ? overlapping.index : -1;
}

export function getActiveSlotAtMinutes(totalMinutes: number): {
  slot: RoutineTimeSlot | null;
  isBreak: boolean;
  isOffHours: boolean;
} {
  if (totalMinutes >= BREAK_START_MINUTES && totalMinutes < BREAK_END_MINUTES) {
    return { slot: null, isBreak: true, isOffHours: false };
  }
  const slot = ROUTINE_TIME_SLOTS.find(
    (s) => totalMinutes >= s.startMinutes && totalMinutes < s.endMinutes
  );
  if (slot) {
    return { slot, isBreak: false, isOffHours: false };
  }
  return { slot: null, isBreak: false, isOffHours: true };
}

function createEmptyDayMap<T>(factory: () => T): Record<ActiveRoutineDay, T> {
  return {
    Sunday: factory(),
    Monday: factory(),
    Tuesday: factory(),
    Wednesday: factory(),
    Thursday: factory(),
  };
}

export function getAllRoutineTeacherProfiles(
  facultyList: FacultyProfile[] = activeFacultyList,
  routineData: Record<string, Record<string, RoutineItem[]>> = SUMMER_2026_ROUTINE
): FacultyProfile[] {
  const merged = new Map<string, FacultyProfile>();
  for (const f of facultyList) {
    merged.set(f.id, f);
  }
  for (const week of Object.values(routineData)) {
    for (const items of Object.values(week)) {
      for (const it of items) {
        for (const tName of [it.teacher, it.teacher2]) {
          if (!tName) continue;
          const resolved = resolveTeacherFromRoutine(tName, facultyList);
          if (!merged.has(resolved.id)) {
            merged.set(resolved.id, resolved);
          }
        }
      }
    }
  }
  return Array.from(merged.values());
}

/**
 * Computes a complete weekly teaching & free-time schedule for any teacher
 * (directory ID, routine display name, or external faculty ID).
 */
export function getTeacherSchedule(
  teacherNameOrId: string,
  routineData: Record<string, Record<string, RoutineItem[]>> = SUMMER_2026_ROUTINE,
  facultyList: FacultyProfile[] = activeFacultyList
): TeacherWeeklySchedule {
  const profile =
    getFacultyById(teacherNameOrId, facultyList, routineData) ||
    resolveTeacherFromRoutine(teacherNameOrId, facultyList);

  const byDay = createEmptyDayMap<TeacherClassEntry[]>(() => []);
  const slotGrid = createEmptyDayMap<TeacherClassEntry[][]>(() =>
    ROUTINE_TIME_SLOTS.map(() => [])
  );
  const allClasses: TeacherClassEntry[] = [];
  const seenKeys = new Set<string>();

  for (const [sem, week] of Object.entries(routineData)) {
    if (!week) continue;
    for (const day of ACTIVE_ROUTINE_DAYS) {
      const items = week[day] || [];
      for (const item of items) {
        const candidates = [
          { name: item.teacher, co: item.teacher2 },
          ...(item.teacher2 ? [{ name: item.teacher2, co: item.teacher }] : []),
        ];
        for (const cand of candidates) {
          if (!cand.name) continue;
          const resolved = resolveTeacherFromRoutine(cand.name, facultyList);
          if (resolved.id !== profile.id) continue;

          const slotIndex = resolveSlotIndex(item.time, item.endTime);
          // Deduplicate combined classes that list the exact same course/day/slot/room
          const dedupeKey = `${day}|${slotIndex}|${item.code}|${item.room}|${item.semester || sem}|${item.section || ''}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);

          const entry: TeacherClassEntry = {
            day,
            slotIndex,
            time: item.time,
            endTime: item.endTime,
            code: item.code,
            title: item.title,
            room: item.room,
            semester: item.semester || sem,
            section: item.section || '',
            type: item.type,
            combinedWith: item.combinedWith,
            coTeacher: cand.co,
          };

          allClasses.push(entry);
          byDay[day].push(entry);
          if (slotIndex >= 0 && slotIndex < ROUTINE_TIME_SLOTS.length) {
            slotGrid[day][slotIndex].push(entry);
          }
        }
      }
    }
  }

  // Sort each day chronologically
  let totalFreeSlots = 0;
  let activeDaysCount = 0;
  for (const day of ACTIVE_ROUTINE_DAYS) {
    byDay[day].sort((a, b) => a.slotIndex - b.slotIndex || a.code.localeCompare(b.code));
    if (byDay[day].length > 0) activeDaysCount++;
    for (let i = 0; i < ROUTINE_TIME_SLOTS.length; i++) {
      if (slotGrid[day][i].length === 0) totalFreeSlots++;
    }
  }

  return {
    teacherKey: profile.id,
    teacherName: profile.name,
    classes: allClasses,
    byDay,
    slotGrid,
    totalWeeklyClasses: allClasses.length,
    totalFreeSlots,
    activeDaysCount,
  };
}

const WEEKDAY_INDEX_TO_ACTIVE_DAY: Record<number, ActiveRoutineDay | null> = {
  0: 'Sunday',
  1: 'Monday',
  2: 'Tuesday',
  3: 'Wednesday',
  4: 'Thursday',
  5: null, // Friday
  6: null, // Saturday
};

export function getTeacherLiveStatus(
  teacherNameOrId: string,
  routineData: Record<string, Record<string, RoutineItem[]>> = SUMMER_2026_ROUTINE,
  facultyList: FacultyProfile[] = activeFacultyList,
  referenceDate: Date = new Date()
): TeacherLiveStatus {
  const profile =
    getFacultyById(teacherNameOrId, facultyList, routineData) ||
    resolveTeacherFromRoutine(teacherNameOrId, facultyList);
  const schedule = getTeacherSchedule(profile.id, routineData, facultyList);

  if (profile.status === 'On Study Leave') {
    return {
      state: 'on_leave',
      headline: 'Study Leave',
      detail: '',
      freeSlotsToday: [],
      classesToday: [],
    };
  }

  if (schedule.totalWeeklyClasses === 0) {
    return {
      state: 'no_routine',
      headline: 'No classes',
      detail: 'Summer 2026',
      freeSlotsToday: [],
      classesToday: [],
    };
  }

  const now = getDhakaNowParts(referenceDate);
  const activeDay = WEEKDAY_INDEX_TO_ACTIVE_DAY[now.weekdayIndex] ?? null;

  if (!activeDay) {
    return {
      state: 'off_hours',
      headline: 'Weekend',
      detail: `${schedule.totalWeeklyClasses} classes/wk`,
      freeSlotsToday: [],
      classesToday: [],
    };
  }

  const classesToday = schedule.byDay[activeDay];
  const freeSlotsToday = ROUTINE_TIME_SLOTS.filter(
    (s) => schedule.slotGrid[activeDay][s.index].length === 0
  );
  const nextFreeSlotToday = freeSlotsToday.find((s) => s.endMinutes > now.totalMinutes);
  const nextClassToday = classesToday.find((c) => {
    const start = parseTimeToMinutes(c.time);
    return start != null && start > now.totalMinutes;
  });

  const timeCtx = getActiveSlotAtMinutes(now.totalMinutes);

  if (timeCtx.isBreak) {
    return {
      state: 'break',
      headline: 'Break · 12:45–1:15 PM',
      detail: nextClassToday
        ? `Next: ${nextClassToday.code} (${nextClassToday.time})`
        : 'Done for today',
      nextClassToday,
      nextFreeSlotToday,
      freeSlotsToday,
      classesToday,
    };
  }

  if (timeCtx.isOffHours || !timeCtx.slot) {
    return {
      state: 'off_hours',
      headline: now.totalMinutes < ROUTINE_TIME_SLOTS[0].startMinutes ? 'Before classes' : 'After classes',
      detail:
        now.totalMinutes < ROUTINE_TIME_SLOTS[0].startMinutes && classesToday.length > 0
          ? `First: ${classesToday[0].code} (${classesToday[0].time})`
          : classesToday.length > 0
            ? `${classesToday.length} ${classesToday.length === 1 ? 'class' : 'classes'} today`
            : 'No classes today',
      nextClassToday,
      nextFreeSlotToday,
      freeSlotsToday,
      classesToday,
    };
  }

  const currentMatches = schedule.slotGrid[activeDay][timeCtx.slot.index];
  if (currentMatches.length > 0) {
    const currentClass = currentMatches[0];
    return {
      state: 'in_class',
      headline: `Room ${currentClass.room || 'TBA'} · until ${currentClass.endTime}`,
      detail: `${currentClass.code}${currentClass.section ? ` · Sec ${currentClass.section}` : ''}`,
      currentClass,
      nextClassToday,
      nextFreeSlotToday,
      freeSlotsToday,
      classesToday,
    };
  }

  return {
    state: 'free',
    headline: 'Free now',
    detail: nextClassToday
      ? `Until ${nextClassToday.time} · ${nextClassToday.code}`
      : `Rest of ${activeDay}`,
    nextClassToday,
    nextFreeSlotToday,
    freeSlotsToday,
    classesToday,
  };
}

export interface FindFreeTeachersParams {
  useNow?: boolean;
  day?: ActiveRoutineDay;
  slotIndex?: number;
  researchField?: string;
  activeOnly?: boolean;
  regularOnly?: boolean;
  includeExternal?: boolean;
  search?: string;
  referenceDate?: Date;
}

export function findFreeTeachers(
  params: FindFreeTeachersParams,
  facultyList: FacultyProfile[] = activeFacultyList,
  routineData: Record<string, Record<string, RoutineItem[]>> = SUMMER_2026_ROUTINE
): FreeTeachersFinderResult {
  const {
    useNow = false,
    researchField = '',
    activeOnly = true,
    regularOnly = false,
    includeExternal = true,
    search = '',
    referenceDate = new Date(),
  } = params;

  let targetDay: ActiveRoutineDay | null = params.day ?? 'Sunday';
  let targetSlot: RoutineTimeSlot | null =
    typeof params.slotIndex === 'number' ? ROUTINE_TIME_SLOTS[params.slotIndex] ?? ROUTINE_TIME_SLOTS[0] : ROUTINE_TIME_SLOTS[0];
  let isBreak = false;
  let isOffDay = false;
  let isOffHours = false;

  if (useNow) {
    const now = getDhakaNowParts(referenceDate);
    targetDay = WEEKDAY_INDEX_TO_ACTIVE_DAY[now.weekdayIndex] ?? null;
    if (!targetDay) {
      isOffDay = true;
      targetSlot = null;
    } else {
      const ctx = getActiveSlotAtMinutes(now.totalMinutes);
      isBreak = ctx.isBreak;
      isOffHours = ctx.isOffHours;
      targetSlot = ctx.slot;
    }
  }

  const allProfiles = includeExternal
    ? getAllRoutineTeacherProfiles(facultyList, routineData)
    : [...facultyList];

  // Build schedule map once for all candidates
  const scheduleById = new Map<string, TeacherWeeklySchedule>();
  for (const prof of allProfiles) {
    scheduleById.set(prof.id, {
      teacherKey: prof.id,
      teacherName: prof.name,
      classes: [],
      byDay: createEmptyDayMap<TeacherClassEntry[]>(() => []),
      slotGrid: createEmptyDayMap<TeacherClassEntry[][]>(() => ROUTINE_TIME_SLOTS.map(() => [])),
      totalWeeklyClasses: 0,
      totalFreeSlots: ROUTINE_TIME_SLOTS.length * ACTIVE_ROUTINE_DAYS.length,
      activeDaysCount: 0,
    });
  }

  const seenKeys = new Set<string>();
  for (const [sem, week] of Object.entries(routineData)) {
    if (!week) continue;
    for (const day of ACTIVE_ROUTINE_DAYS) {
      for (const item of week[day] || []) {
        const slotIndex = resolveSlotIndex(item.time, item.endTime);
        const pairs = [
          { name: item.teacher, co: item.teacher2 },
          ...(item.teacher2 ? [{ name: item.teacher2, co: item.teacher }] : []),
        ];
        for (const pair of pairs) {
          if (!pair.name) continue;
          const resolved = resolveTeacherFromRoutine(pair.name, facultyList);
          const sched = scheduleById.get(resolved.id);
          if (!sched) continue;
          const dedupeKey = `${resolved.id}|${day}|${slotIndex}|${item.code}|${item.room}|${item.semester || sem}|${item.section || ''}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);

          const entry: TeacherClassEntry = {
            day,
            slotIndex,
            time: item.time,
            endTime: item.endTime,
            code: item.code,
            title: item.title,
            room: item.room,
            semester: item.semester || sem,
            section: item.section || '',
            type: item.type,
            combinedWith: item.combinedWith,
            coTeacher: pair.co,
          };
          sched.classes.push(entry);
          sched.byDay[day].push(entry);
          if (slotIndex >= 0 && slotIndex < ROUTINE_TIME_SLOTS.length) {
            sched.slotGrid[day][slotIndex].push(entry);
          }
          sched.totalWeeklyClasses++;
        }
      }
    }
  }

  const q = search.trim().toLowerCase();
  const fieldFilter = researchField.trim();

  const free: FreeTeacherEntry[] = [];
  const busy: BusyTeacherEntry[] = [];
  const onLeave: FacultyProfile[] = [];
  const noRoutine: FacultyProfile[] = [];

  for (const profile of allProfiles) {
    if (regularOnly && profile.faculty_type !== 'Regular') continue;
    if (fieldFilter && !(profile.research_fields || []).includes(fieldFilter)) continue;
    if (q) {
      const hay = `${profile.name} ${profile.designation} ${profile.email} ${(profile.research_fields || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }

    const sched = scheduleById.get(profile.id)!;

    if (profile.status === 'On Study Leave') {
      if (!activeOnly) onLeave.push(profile);
      else onLeave.push(profile);
      continue;
    }

    if (sched.totalWeeklyClasses === 0) {
      noRoutine.push(profile);
      continue;
    }

    if (!targetDay || !targetSlot) {
      // Off day / break / off hours: keep list informative without claiming slot conflicts
      free.push({
        profile,
        classesOnSelectedDay: targetDay ? sched.byDay[targetDay].length : 0,
        totalWeeklyClasses: sched.totalWeeklyClasses,
      });
      continue;
    }

    const slotClasses = sched.slotGrid[targetDay][targetSlot.index];
    if (slotClasses.length > 0) {
      busy.push({ profile, classes: slotClasses });
    } else {
      const daySorted = [...sched.byDay[targetDay]].sort((a, b) => a.slotIndex - b.slotIndex);
      const nextClassToday = daySorted.find((c) => c.slotIndex > targetSlot!.index);
      free.push({
        profile,
        nextClassToday,
        classesOnSelectedDay: daySorted.length,
        totalWeeklyClasses: sched.totalWeeklyClasses,
      });
    }
  }

  free.sort((a, b) => {
    // Prefer teachers actually on campus that day (have classes that day) first, then alphabetical
    const aHasToday = a.classesOnSelectedDay > 0 ? 0 : 1;
    const bHasToday = b.classesOnSelectedDay > 0 ? 0 : 1;
    if (aHasToday !== bHasToday) return aHasToday - bHasToday;
    return a.profile.name.localeCompare(b.profile.name);
  });
  busy.sort((a, b) => a.profile.name.localeCompare(b.profile.name));
  onLeave.sort((a, b) => a.name.localeCompare(b.name));
  noRoutine.sort((a, b) => a.name.localeCompare(b.name));

  return {
    day: targetDay,
    slot: targetSlot,
    isBreak,
    isOffDay,
    isOffHours,
    free,
    busy,
    onLeave,
    noRoutine,
  };
}

export function getFacultyInitials(name: string): string {
  const cleaned = String(name || '')
    .replace(/\b(Prof|Professor|Dr|Md|Mst|Ph\.?D|Engr|Mr|Ms|Mrs)\.?\b/gi, '')
    .replace(/[^a-zA-Z\s]/g, ' ')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const SHORTLIST_STORAGE_KEY = 'academicx_faculty_shortlist';

export function getShortlistedFacultyIds(): string[] {
  try {
    const raw = localStorage.getItem(SHORTLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleFacultyShortlist(facultyId: string): { saved: boolean; ids: string[] } {
  const current = new Set(getShortlistedFacultyIds());
  let saved = false;
  if (current.has(facultyId)) {
    current.delete(facultyId);
    saved = false;
  } else {
    current.add(facultyId);
    saved = true;
  }
  const next = Array.from(current);
  try {
    localStorage.setItem(SHORTLIST_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return { saved, ids: next };
}

export function buildThesisEmailTemplate(
  faculty: FacultyProfile,
  student?: { fullName?: string; studentId?: string; semester?: string }
): string {
  const topic =
    faculty.top_research_fields?.[0] ||
    faculty.research_fields?.[0] ||
    'your recent research area';
  const senderName = student?.fullName || '[Your Full Name]';
  const senderId = student?.studentId || '[Your Student ID]';
  const senderSem = student?.semester || '[Your Semester]';

  return `Subject: Thesis Supervision Request — ${topic}

Dear ${faculty.name},

I am ${senderName} (ID: ${senderId}, ${senderSem} Semester, CSE, Varendra University). I am interested in working on ${topic} for my undergraduate thesis/project under your supervision.

Could we meet briefly during one of your free slots to discuss this?

Regards,
${senderName}
ID: ${senderId}`;
}
