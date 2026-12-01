/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import {
  addDays,
  addMonths,
  formatReadableDate,
  formatTime12h,
  getDaysInMonth,
  getMonthMatrix,
  getReminderTriggerEpochMs,
  getWeekDates,
  isLeapYear,
  normalizeTimeTo24h,
  parseStrictDateString,
} from '../src/utils/calendarDateUtils';
import { validateCalendarEventInput } from '../src/services/calendarService';

describe('Calendar Date Utilities & Month Matrix', () => {
  it('computes exact month lengths including leap years (28, 29, 30, 31)', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2026)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);

    expect(getDaysInMonth(2024, 2)).toBe(29);
    expect(getDaysInMonth(2026, 2)).toBe(28);
    expect(getDaysInMonth(2026, 4)).toBe(30);
    expect(getDaysInMonth(2026, 12)).toBe(31);
  });

  it('generates a complete Sun-Sat monthly matrix covering all dates 1..N with muted adjacent cells', () => {
    // December 2026 starts on Tuesday (weekdayIndex = 2) and has 31 days
    const dec2026 = getMonthMatrix(2026, 12, '2026-12-01');
    expect(dec2026.length % 7).toBe(0);
    expect(dec2026[0].dateStr).toBe('2026-11-29');
    expect(dec2026[0].isCurrentMonth).toBe(false);
    expect(dec2026[2].dateStr).toBe('2026-12-01');
    expect(dec2026[2].isCurrentMonth).toBe(true);
    expect(dec2026[2].isToday).toBe(true);

    const currentMonthCells = dec2026.filter((c) => c.isCurrentMonth);
    expect(currentMonthCells.length).toBe(31);
    expect(currentMonthCells[0].day).toBe(1);
    expect(currentMonthCells[30].day).toBe(31);

    // Leap year February 2024 has 29 current-month days
    const feb2024 = getMonthMatrix(2024, 2, '2024-02-29');
    expect(feb2024.filter((c) => c.isCurrentMonth).length).toBe(29);
  });

  it('handles year rollovers cleanly with addMonths and addDays', () => {
    expect(addMonths(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('builds a 7-day Sun-Sat week slice across month boundaries', () => {
    const week = getWeekDates('2026-12-01', '2026-12-01');
    expect(week.length).toBe(7);
    expect(week[0].dateStr).toBe('2026-11-29');
    expect(week[0].weekdayShort).toBe('Sun');
    expect(week[6].dateStr).toBe('2026-12-05');
    expect(week[6].weekdayShort).toBe('Sat');
  });

  it('strictly parses valid structured dates and rejects incomplete or fabricated ones', () => {
    expect(parseStrictDateString('2026-12-11')).toBe('2026-12-11');
    expect(parseStrictDateString('2026-12-11T10:30:00Z')).toBe('2026-12-11');
    expect(parseStrictDateString('11/12/2026')).toBe('2026-12-11');
    expect(parseStrictDateString('2026-02-29')).toBeNull(); // 2026 is not leap year
    expect(parseStrictDateString('Next Friday')).toBeNull();
    expect(parseStrictDateString('')).toBeNull();
    expect(parseStrictDateString(null)).toBeNull();
  });

  it('normalizes 12h/24h times and computes Asia/Dhaka reminder trigger epochs accurately', () => {
    expect(normalizeTimeTo24h('12:15 PM')).toBe('12:15');
    expect(normalizeTimeTo24h('12:00 AM')).toBe('00:00');
    expect(normalizeTimeTo24h('2:30 PM')).toBe('14:30');
    expect(normalizeTimeTo24h('TBA')).toBe('');
    expect(formatTime12h('23:59')).toBe('11:59 PM');
    expect(formatReadableDate('2026-12-11')).toBe('Fri, Dec 11, 2026');

    // 2026-12-11 10:00 Asia/Dhaka == 2026-12-11 04:00:00 UTC
    const expectedAtTime = Date.UTC(2026, 11, 11, 4, 0, 0, 0);
    expect(getReminderTriggerEpochMs('2026-12-11', '10:00', false, 'at_time')).toBe(expectedAtTime);
    expect(getReminderTriggerEpochMs('2026-12-11', '10:00', false, '30m')).toBe(
      expectedAtTime - 30 * 60 * 1000
    );
    expect(getReminderTriggerEpochMs('2026-12-11', '10:00', false, 'none')).toBeNull();
  });
});

describe('Calendar Event Input Validation', () => {
  it('validates required fields and chronological time ordering', () => {
    const emptyErrors = validateCalendarEventInput({
      type: 'assignment',
      title: '   ',
      course: 'CSE-321',
      date: 'invalid',
      startTime: '14:00',
      endTime: '12:00',
      allDay: false,
      room: '',
      teacher: '',
      description: '',
      submissionInstructions: '',
      examSubtype: '',
      presentationMode: '',
      classType: '',
      priority: '',
      reminder: '1d',
    });

    expect(emptyErrors.title).toBeTruthy();
    expect(emptyErrors.date).toBeTruthy();
    expect(emptyErrors.endTime).toBeTruthy();

    const validErrors = validateCalendarEventInput({
      type: 'exam',
      title: 'DBMS Class Test 2',
      course: 'CSE-321',
      date: '2026-12-11',
      startTime: '10:00',
      endTime: '11:00',
      allDay: false,
      room: 'Room 402',
      teacher: '',
      description: 'Chapters 1-3',
      submissionInstructions: '',
      examSubtype: 'Class Test (CT)',
      presentationMode: '',
      classType: '',
      priority: '',
      reminder: '1d',
    });

    expect(Object.keys(validErrors).length).toBe(0);
  });
});
