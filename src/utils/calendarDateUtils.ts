/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getDhakaNowParts } from './academicUtils';
import type { ReminderOption } from '../types/calendar';

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export type WeekdayShort = (typeof WEEKDAY_HEADERS)[number];

const MONTH_NAMES_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const WEEKDAY_NAMES_FULL = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export interface CalendarDayCell {
  dateStr: string; // YYYY-MM-DD
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  weekdayIndex: number; // 0=Sun..6=Sat
  weekdayShort: WeekdayShort;
  isCurrentMonth: boolean;
  isToday: boolean;
}

export function getDhakaTodayDateStr(): string {
  return getDhakaNowParts().dateStr;
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  if ([4, 6, 9, 11].includes(month)) return 30;
  return 31;
}

export function formatDateStr(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateStr(dateStr: string): { year: number; month: number; day: number } | null {
  if (typeof dateStr !== 'string') return null;
  const match = dateStr.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (month < 1 || month > 12) return null;
  const maxDay = getDaysInMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

export function getDayOfWeekIndex(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function getDayOfWeekShort(dateStr: string): WeekdayShort {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return 'Sun';
  return WEEKDAY_HEADERS[getDayOfWeekIndex(parsed.year, parsed.month, parsed.day)];
}

export function addMonths(year: number, month: number, delta: number): { year: number; month: number } {
  const total = year * 12 + (month - 1) + delta;
  const nextYear = Math.floor(total / 12);
  const nextMonth = ((total % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

export function addDays(dateStr: string, deltaDays: number): string {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return dateStr;
  const utc = Date.UTC(parsed.year, parsed.month - 1, parsed.day + deltaDays);
  const d = new Date(utc);
  return formatDateStr(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/**
 * Generates a complete Sun-Sat monthly calendar matrix covering all days (1..28/29/30/31)
 * of the target month plus leading/trailing muted adjacent-month cells.
 */
export function getMonthMatrix(year: number, month: number, todayStr?: string): CalendarDayCell[] {
  const resolvedToday = todayStr || getDhakaTodayDateStr();
  const daysInCurrent = getDaysInMonth(year, month);
  const firstWeekday = getDayOfWeekIndex(year, month, 1);

  const prev = addMonths(year, month, -1);
  const daysInPrev = getDaysInMonth(prev.year, prev.month);
  const next = addMonths(year, month, 1);

  const cells: CalendarDayCell[] = [];

  // Leading adjacent-month cells
  for (let i = firstWeekday - 1; i >= 0; i--) {
    const day = daysInPrev - i;
    const weekdayIndex = getDayOfWeekIndex(prev.year, prev.month, day);
    const dateStr = formatDateStr(prev.year, prev.month, day);
    cells.push({
      dateStr,
      year: prev.year,
      month: prev.month,
      day,
      weekdayIndex,
      weekdayShort: WEEKDAY_HEADERS[weekdayIndex],
      isCurrentMonth: false,
      isToday: dateStr === resolvedToday,
    });
  }

  // Current month days (1..28/29/30/31)
  for (let day = 1; day <= daysInCurrent; day++) {
    const weekdayIndex = getDayOfWeekIndex(year, month, day);
    const dateStr = formatDateStr(year, month, day);
    cells.push({
      dateStr,
      year,
      month,
      day,
      weekdayIndex,
      weekdayShort: WEEKDAY_HEADERS[weekdayIndex],
      isCurrentMonth: true,
      isToday: dateStr === resolvedToday,
    });
  }

  // Trailing adjacent-month cells to complete the final 7-day row
  const remainder = cells.length % 7;
  const trailingCount = remainder === 0 ? 0 : 7 - remainder;
  for (let day = 1; day <= trailingCount; day++) {
    const weekdayIndex = getDayOfWeekIndex(next.year, next.month, day);
    const dateStr = formatDateStr(next.year, next.month, day);
    cells.push({
      dateStr,
      year: next.year,
      month: next.month,
      day,
      weekdayIndex,
      weekdayShort: WEEKDAY_HEADERS[weekdayIndex],
      isCurrentMonth: false,
      isToday: dateStr === resolvedToday,
    });
  }

  return cells;
}

/**
 * Returns the 7 cells (Sun..Sat) of the week containing anchorDateStr.
 */
export function getWeekDates(anchorDateStr: string, todayStr?: string): CalendarDayCell[] {
  const resolvedToday = todayStr || getDhakaTodayDateStr();
  const parsed = parseDateStr(anchorDateStr);
  if (!parsed) return [];
  const weekday = getDayOfWeekIndex(parsed.year, parsed.month, parsed.day);
  const sundayStr = addDays(anchorDateStr, -weekday);

  const cells: CalendarDayCell[] = [];
  for (let offset = 0; offset < 7; offset++) {
    const dateStr = addDays(sundayStr, offset);
    const p = parseDateStr(dateStr)!;
    cells.push({
      dateStr,
      year: p.year,
      month: p.month,
      day: p.day,
      weekdayIndex: offset,
      weekdayShort: WEEKDAY_HEADERS[offset],
      isCurrentMonth: p.month === parsed.month && p.year === parsed.year,
      isToday: dateStr === resolvedToday,
    });
  }
  return cells;
}

export function formatMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES_FULL[month - 1] || ''} ${year}`;
}

export function formatShortMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES_SHORT[month - 1] || ''} ${year}`;
}

export function formatReadableDate(dateStr: string): string {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return dateStr;
  const wd = WEEKDAY_HEADERS[getDayOfWeekIndex(parsed.year, parsed.month, parsed.day)];
  const mon = MONTH_NAMES_SHORT[parsed.month - 1];
  return `${wd}, ${mon} ${parsed.day}, ${parsed.year}`;
}

export function formatLongReadableDate(dateStr: string): string {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return dateStr;
  const wd = WEEKDAY_NAMES_FULL[getDayOfWeekIndex(parsed.year, parsed.month, parsed.day)];
  const mon = MONTH_NAMES_FULL[parsed.month - 1];
  return `${wd}, ${mon} ${parsed.day}, ${parsed.year}`;
}

export function formatDayHeading(dateStr: string, todayStr?: string): string {
  const resolvedToday = todayStr || getDhakaTodayDateStr();
  const tomorrow = addDays(resolvedToday, 1);
  const yesterday = addDays(resolvedToday, -1);
  const base = formatReadableDate(dateStr);
  if (dateStr === resolvedToday) return `Today · ${base}`;
  if (dateStr === tomorrow) return `Tomorrow · ${base}`;
  if (dateStr === yesterday) return `Yesterday · ${base}`;
  return base;
}

/**
 * Normalizes various routine / user time inputs ("12:15 PM", "9.00 AM", "14:30") to 24-hour "HH:mm".
 * Returns '' if invalid or TBA.
 */
export function normalizeTimeTo24h(raw: string): string {
  if (!raw) return '';
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned || cleaned === 'TBA') return '';
  const match = cleaned.match(/^(\d{1,2})[:.](\d{2})\s*(AM|PM)?$/);
  if (!match) {
    // Also handle range strings like "10:15 AM - 11:30 AM" by taking start time
    const rangeMatch = cleaned.match(/(\d{1,2})[:.](\d{2})\s*(AM|PM)?/);
    if (!rangeMatch) return '';
    let h = parseInt(rangeMatch[1], 10);
    const m = parseInt(rangeMatch[2], 10);
    const mer = rangeMatch[3] || '';
    if (m < 0 || m > 59 || h < 0 || h > 23) return '';
    if (mer === 'PM' && h < 12) h += 12;
    else if (mer === 'AM' && h === 12) h = 0;
    else if (!mer && h >= 1 && h <= 6) h += 12;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const mer = match[3] || '';
  if (mins < 0 || mins > 59 || hours < 0 || hours > 23) return '';
  if (mer === 'PM' && hours < 12) hours += 12;
  else if (mer === 'AM' && hours === 12) hours = 0;
  else if (!mer && hours >= 1 && hours <= 6) hours += 12;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  if (!hhmm) return '';
  const normalized = normalizeTimeTo24h(hhmm);
  if (!normalized) return hhmm;
  const [hStr, mStr] = normalized.split(':');
  const h24 = parseInt(hStr, 10);
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function timeToMinutes(raw: string): number | null {
  const normalized = normalizeTimeTo24h(raw);
  if (!normalized) return null;
  const [hStr, mStr] = normalized.split(':');
  return parseInt(hStr, 10) * 60 + parseInt(mStr, 10);
}

/**
 * Strictly parses structured date strings from NoticeBoard / Assignments without fabricating dates.
 * Supports:
 * - "YYYY-MM-DD"
 * - ISO timestamps starting with "YYYY-MM-DDT..."
 * - "DD/MM/YYYY" or "DD-MM-YYYY"
 */
export function parseStrictDateString(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isoPrefix = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/);
  if (isoPrefix) {
    const candidate = `${isoPrefix[1]}-${isoPrefix[2]}-${isoPrefix[3]}`;
    return parseDateStr(candidate) ? candidate : null;
  }

  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    const year = parseInt(dmy[3], 10);
    const candidate = formatDateStr(year, month, day);
    return parseDateStr(candidate) ? candidate : null;
  }

  return null;
}

export function compareDateStr(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

export function getEventSortKey(event: {
  date: string;
  allDay: boolean;
  startTime?: string;
  title: string;
}): string {
  const timePart = event.allDay ? '00:00' : normalizeTimeTo24h(event.startTime || '') || '23:59';
  return `${event.date}|${event.allDay ? '0' : '1'}|${timePart}|${event.title.toLowerCase()}`;
}

/**
 * Computes exact UTC epoch milliseconds for an Asia/Dhaka event's reminder trigger.
 * Returns null if reminder is 'none' or date is invalid.
 */
export function getReminderTriggerEpochMs(
  dateStr: string,
  startTime: string,
  allDay: boolean,
  reminder: ReminderOption
): number | null {
  if (reminder === 'none') return null;
  const parsed = parseDateStr(dateStr);
  if (!parsed) return null;

  let hours = 9; // Default 09:00 AM Dhaka time for all-day events
  let mins = 0;
  if (!allDay && startTime) {
    const norm = normalizeTimeTo24h(startTime);
    if (norm) {
      const parts = norm.split(':');
      hours = parseInt(parts[0], 10);
      mins = parseInt(parts[1], 10);
    }
  }

  // Convert Asia/Dhaka wall time to UTC epoch ms
  const eventUtcMs =
    Date.UTC(parsed.year, parsed.month - 1, parsed.day, hours, mins, 0, 0) - DHAKA_OFFSET_MS;

  const offsetMap: Record<ReminderOption, number> = {
    none: 0,
    at_time: 0,
    '15m': 15 * 60 * 1000,
    '30m': 30 * 60 * 1000,
    '1h': 60 * 60 * 1000,
    '1d': 24 * 60 * 60 * 1000,
  };

  return eventUtcMs - offsetMap[reminder];
}
