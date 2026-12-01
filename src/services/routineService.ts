/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { setCacheData, getCacheData } from '../lib/cacheDB';
import { getDhakaNowParts, normalizeSection, normalizeSemester } from '../utils/academicUtils';

export interface RoutineItem {
  code: string;
  title: string;
  time: string;
  endTime: string;
  room: string;
  type: 'lecture' | 'lab';
  teacher: string;
  teacher2?: string;
  teacherContact?: string;
  semester: string;
  designation?: string;
  section?: string;
}

export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const ROUTINE_CONFIG = {
  routine_name: 'Spring 2026',
  sheet_ID: '1Sdmr60rcZeBCa2ofswUr9mxIreIj71W9HYM1RRhvfMM',
  timeColumn: 1,
  timeRow: 0,
  dayColumn: 0,
  sheetNames: ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'],
  sections: ['A', 'B', 'C', 'D', 'E', 'F'],
  teacher_sheet: '989827005',
  teacher_row: 2,
  teacher_short_code: 1,
  teacher_name: 2,
  teacher_contact: 6,
};

const EMPTY_WEEK: Record<string, RoutineItem[]> = {
  Sunday: [],
  Monday: [],
  Tuesday: [],
  Wednesday: [],
  Thursday: [],
  Friday: [],
  Saturday: [],
};

const DAY_MAP = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function createEmptyWeek(): Record<string, RoutineItem[]> {
  return {
    Sunday: [],
    Monday: [],
    Tuesday: [],
    Wednesday: [],
    Thursday: [],
    Friday: [],
    Saturday: [],
  };
}

let cachedRoutine: Record<string, Record<string, RoutineItem[]>> = {};
let cachedSections: Record<string, string[]> = {};
const inflightFetches = new Map<string, Promise<{ rows: any[]; fromNetwork: boolean }>>();

const LAST_SYNC_KEY = 'academicx_routine_last_sync';

export function getLastRoutineSyncTime(): number | null {
  try {
    const val = localStorage.getItem(LAST_SYNC_KEY);
    return val ? Number(val) : null;
  } catch {
    return null;
  }
}

function setLastRoutineSyncTime(ts: number): void {
  try {
    localStorage.setItem(LAST_SYNC_KEY, String(ts));
  } catch {
    // ignore storage quota errors
  }
}

export function getAvailableSections(semester: string): string[] {
  const normSem = normalizeSemester(semester) || semester;
  return cachedSections[normSem] || ROUTINE_CONFIG.sections;
}

export function parseGvizPayload(text: string): any[] | null {
  if (!text || typeof text !== 'string') return null;
  const startIndex = text.indexOf('{');
  const endIndex = text.lastIndexOf('}');
  if (startIndex === -1 || endIndex === -1 || endIndex <= startIndex) return null;
  try {
    const jsonStr = text.substring(startIndex, endIndex + 1);
    const data = JSON.parse(jsonStr);
    if (!data?.table?.rows || !Array.isArray(data.table.rows)) return null;
    return data.table.rows;
  } catch {
    return null;
  }
}

export function parseRoutineRows(
  rows: any[],
  semester: string
): { week: Record<string, RoutineItem[]>; sections: string[] } {
  const processed = createEmptyWeek();
  const foundSections = new Set<string>();

  if (!Array.isArray(rows) || rows.length === 0) {
    return { week: processed, sections: ROUTINE_CONFIG.sections };
  }

  const headerRow = rows[ROUTINE_CONFIG.timeRow]?.c || [];
  const times: string[] = Array.isArray(headerRow)
    ? headerRow.map((cell: any) => (cell?.v != null ? String(cell.v).trim() : ''))
    : [];

  for (let i = ROUTINE_CONFIG.timeRow + 1; i < rows.length; i++) {
    const row = rows[i]?.c || [];
    if (!Array.isArray(row)) continue;

    const rawDay = row[ROUTINE_CONFIG.dayColumn]?.v != null
      ? String(row[ROUTINE_CONFIG.dayColumn].v).trim()
      : '';

    let dayKey = '';
    const dLower = rawDay.toLowerCase();
    if (dLower.includes('sun')) dayKey = 'Sunday';
    else if (dLower.includes('mon')) dayKey = 'Monday';
    else if (dLower.includes('tue')) dayKey = 'Tuesday';
    else if (dLower.includes('wed')) dayKey = 'Wednesday';
    else if (dLower.includes('thu')) dayKey = 'Thursday';
    else if (dLower.includes('fri')) dayKey = 'Friday';
    else if (dLower.includes('sat')) dayKey = 'Saturday';

    if (!dayKey) continue;

    for (let j = ROUTINE_CONFIG.timeColumn; j < row.length; j++) {
      const rawCell = row[j]?.v;
      const cellContent = rawCell != null ? String(rawCell).trim() : '';
      if (!cellContent || cellContent.length < 3) continue;

      const timeRange = times[j] || '';
      const timeParts = timeRange
        .split(/[-–—]/)
        .map((t) => t.trim())
        .filter(Boolean);
      const startTime = timeParts[0] || 'TBA';
      const endTime = timeParts[1] || 'TBA';

      let section = '';
      const lines = cellContent
        .split(/\n/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      if (lines.length === 0) continue;

      const codeLine = lines[0];
      const code = codeLine.split('(')[0].trim().toUpperCase();

      const sectionMatch =
        cellContent.match(/\(([A-F])\)/i) ||
        cellContent.match(/\bSec(?:tion)?\s*[-:]?\s*([A-F])\b/i) ||
        cellContent.match(/\b([A-F])\s+Sec\b/i);

      if (sectionMatch) {
        section = sectionMatch[1].toUpperCase();
        foundSections.add(section);
      }

      let room = 'TBA';
      let rIdx = -1;
      for (let k = 1; k < lines.length; k++) {
        const l = lines[k];
        const m =
          l.match(/(?:Room|Rm|Lab|R)[:.\s-]*([\w\d/-]+)/i) ||
          (l.length <= 8 && l.match(/\b\d{3,4}[A-Z]?\b/i));
        if (m) {
          room = m[0].trim();
          rIdx = k;
          break;
        }
      }

      const teacherCandidates = lines.filter((_, idx) => idx !== 0 && idx !== rIdx);
      const teacher = teacherCandidates[0] || 'Instructor TBA';
      let teacher2: string | undefined;
      let designation = 'Lecturer';

      if (
        teacherCandidates.length > 2 ||
        (teacherCandidates.length === 2 &&
          !teacherCandidates[1].toLowerCase().includes('lecturer') &&
          !teacherCandidates[1].toLowerCase().includes('prof') &&
          !teacherCandidates[1].toLowerCase().includes('assistant'))
      ) {
        teacher2 = teacherCandidates[1];
      } else if (teacherCandidates.length === 2) {
        designation = teacherCandidates[1];
      }

      processed[dayKey].push({
        code,
        title: codeLine,
        time: startTime,
        endTime,
        room,
        teacher,
        teacher2,
        designation,
        type: cellContent.toLowerCase().includes('lab') ? 'lab' : 'lecture',
        semester,
        section,
      });
    }
  }

  return {
    week: processed,
    sections: foundSections.size > 0 ? Array.from(foundSections).sort() : ROUTINE_CONFIG.sections,
  };
}

async function fetchSheetData(sheetName: string): Promise<{ rows: any[] | null; error?: string }> {
  const url = `/api/routine?sheet_ID=${ROUTINE_CONFIG.sheet_ID}&sheetName=${encodeURIComponent(sheetName)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) {
      return { rows: null, error: `Server returned HTTP ${response.status}` };
    }
    const text = await response.text();
    const rows = parseGvizPayload(text);
    if (!rows || rows.length === 0) {
      return { rows: null, error: 'Empty or invalid Google Sheets response' };
    }
    return { rows };
  } catch (err: any) {
    return { rows: null, error: err?.message || 'Network error fetching routine' };
  } finally {
    clearTimeout(timer);
  }
}

export async function getRoutineForSemester(
  semester: string,
  options: { forceRefresh?: boolean } = {}
): Promise<Record<string, RoutineItem[]>> {
  const normSem = normalizeSemester(semester) || semester;
  if (!options.forceRefresh && cachedRoutine[normSem]) {
    return cachedRoutine[normSem];
  }

  const cacheKey = `routine_${normSem}`;

  const fetchTask = async (): Promise<{ rows: any[]; fromNetwork: boolean }> => {
    const net = await fetchSheetData(normSem);
    if (net.rows && net.rows.length > 0) {
      await setCacheData(cacheKey, net.rows);
      setLastRoutineSyncTime(Date.now());
      return { rows: net.rows, fromNetwork: true };
    }

    // Offline / network failure fallback — never overwrite cache with empty data
    const offlineRows = await getCacheData<any[]>(cacheKey);
    if (offlineRows && offlineRows.length > 0) {
      return { rows: offlineRows, fromNetwork: false };
    }
    return { rows: [], fromNetwork: false };
  };

  let existingInflight = inflightFetches.get(`${normSem}:${Boolean(options.forceRefresh)}`);
  if (!existingInflight) {
    existingInflight = fetchTask().finally(() => {
      inflightFetches.delete(`${normSem}:${Boolean(options.forceRefresh)}`);
    });
    inflightFetches.set(`${normSem}:${Boolean(options.forceRefresh)}`, existingInflight);
  }

  const { rows } = await existingInflight;
  if (!rows || rows.length === 0) {
    return cachedRoutine[normSem] || createEmptyWeek();
  }

  const parsed = parseRoutineRows(rows, normSem);
  cachedRoutine[normSem] = parsed.week;
  cachedSections[normSem] = parsed.sections;
  return parsed.week;
}

export function getRoutineForDay(
  day: string,
  semester: string = '6th',
  section?: string
): RoutineItem[] {
  const normSem = normalizeSemester(semester) || semester;
  const normSec = section ? normalizeSection(section) : '';
  const fullDayMap: Record<string, string> = {
    Sun: 'Sunday',
    Mon: 'Monday',
    Tue: 'Tuesday',
    Wed: 'Wednesday',
    Thu: 'Thursday',
    Fri: 'Friday',
    Sat: 'Saturday',
  };

  const dayKey = fullDayMap[day] || day;
  const source = (cachedRoutine[normSem] && cachedRoutine[normSem][dayKey]) || EMPTY_WEEK[dayKey] || [];

  if (normSec) {
    return source.filter((item) => !item.section || item.section === normSec);
  }
  return source;
}

export function getTodayRoutine(semester: string = '6th', section?: string): RoutineItem[] {
  const { weekdayIndex } = getDhakaNowParts();
  const today = DAY_MAP[weekdayIndex] || 'Sunday';
  return getRoutineForDay(today, semester, section);
}

export interface SyncRoutineResult {
  ok: boolean;
  syncedSheets: string[];
  failedSheets: string[];
  syncedAt: number | null;
  error?: string;
}

/**
 * Real Google Sheets routine synchronization (replaces simulated 1.5s delay).
 */
export async function syncRoutine(targetSemester?: string): Promise<SyncRoutineResult> {
  const sheetsToSync = targetSemester
    ? [normalizeSemester(targetSemester) || targetSemester]
    : ROUTINE_CONFIG.sheetNames;

  const syncedSheets: string[] = [];
  const failedSheets: string[] = [];

  for (const sheet of sheetsToSync) {
    const net = await fetchSheetData(sheet);
    if (net.rows && net.rows.length > 0) {
      const parsed = parseRoutineRows(net.rows, sheet);
      cachedRoutine[sheet] = parsed.week;
      cachedSections[sheet] = parsed.sections;
      await setCacheData(`routine_${sheet}`, net.rows);
      syncedSheets.push(sheet);
    } else {
      failedSheets.push(sheet);
    }
  }

  if (syncedSheets.length === 0) {
    return {
      ok: false,
      syncedSheets,
      failedSheets,
      syncedAt: getLastRoutineSyncTime(),
      error: 'Could not reach the Google Sheets routine source. Showing saved offline routine.',
    };
  }

  const now = Date.now();
  setLastRoutineSyncTime(now);
  return {
    ok: true,
    syncedSheets,
    failedSheets,
    syncedAt: now,
  };
}
