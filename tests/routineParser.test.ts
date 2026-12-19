import { describe, it, expect } from 'vitest';
import {
  parseGvizPayload,
  parseRoutineRows,
  ROUTINE_CONFIG,
  getAvailableSections,
  getRoutineForDay,
  getRoutineForSemester,
  syncRoutine,
} from '../src/services/routineService';
import { SUMMER_2026_ROUTINE, SUMMER_2026_ROUTINE_META } from '../src/data/summer2026Routine';
import { parseTimeToMinutes } from '../src/components/NextClassCountdown';

describe('Google Sheets Routine Parser', () => {
  it('supports all configured semesters and sections', () => {
    expect(ROUTINE_CONFIG.routine_name).toBe('Summer 2026');
    expect(ROUTINE_CONFIG.sheetNames).toEqual([
      '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th',
    ]);
    expect(ROUTINE_CONFIG.sections).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  });

  it('extracts rows from wrapped google.visualization.Query.setResponse JSONP payload', () => {
    const payload = `/*O_o*/\ngoogle.visualization.Query.setResponse({"version":"0.6","status":"ok","table":{"cols":[],"rows":[{"c":[{"v":"Day"},{"v":"08:30 AM - 09:50 AM"}]}]}});`;
    const rows = parseGvizPayload(payload);
    expect(rows).toHaveLength(1);
    expect(parseGvizPayload('invalid-payload-without-table')).toBeNull();
  });

  it('parses labs, lectures, multi-faculty, missing teachers, and varied room formats', () => {
    const rows = [
      {
        c: [
          { v: 'Day' },
          { v: '08:30 AM - 09:50 AM' },
          { v: '11:30 AM - 01:00 PM' },
          { v: '02:00 PM - 04:30 PM' },
        ],
      },
      {
        c: [
          { v: 'Sunday' },
          { v: 'CSE-311 (B)\nRoom: 405\nMd. Tariqul Islam\nLecturer' },
          { v: 'CSE-312 Lab Sec-F\nLab 204\nAyesha Siddika\nFarhan Ahmed' },
          { v: 'MAT-201 (A)\n502B' },
        ],
      },
      {
        c: [
          { v: 'Tuesday' },
          { v: 'No Class' },
          null,
          { v: '' },
        ],
      },
    ];

    const { week, sections } = parseRoutineRows(rows, '6th');
    expect(sections).toEqual(['A', 'B', 'F']);

    expect(week.Sunday).toHaveLength(3);
    expect(week.Sunday[0]).toMatchObject({
      code: 'CSE-311',
      time: '08:30 AM',
      endTime: '09:50 AM',
      room: 'Room: 405',
      teacher: 'Md. Tariqul Islam',
      designation: 'Lecturer',
      type: 'lecture',
      section: 'B',
      semester: '6th',
    });

    expect(week.Sunday[1]).toMatchObject({
      code: 'CSE-312 LAB SEC-F',
      type: 'lab',
      room: 'Lab 204',
      teacher: 'Ayesha Siddika',
      teacher2: 'Farhan Ahmed',
      section: 'F',
    });

    // Missing teacher falls back cleanly to Instructor TBA
    expect(week.Sunday[2]).toMatchObject({
      code: 'MAT-201',
      room: '502B',
      teacher: 'Instructor TBA',
      section: 'A',
    });

    // Friday and Tuesday non-class cells stay empty safely
    expect(week.Friday).toHaveLength(0);
    expect(week.Tuesday).toHaveLength(1); // 'No Class' has length >= 3; empty/null skipped
  });
});

describe('NextClassCountdown Time Parsing', () => {
  it('parses AM/PM, daytime un-suffixed slots, TBA, and computes fallback end offsets', () => {
    expect(parseTimeToMinutes('08:30 AM')).toBe(8 * 60 + 30);
    expect(parseTimeToMinutes('12:00 PM')).toBe(12 * 60);
    expect(parseTimeToMinutes('02:15 PM')).toBe(14 * 60 + 15);
    // University daytime heuristic: 2:00 without AM/PM assumes 14:00
    expect(parseTimeToMinutes('2:00')).toBe(14 * 60);
    // If parsed end <= start (e.g., 12:30 start, 01:50 unlabelled end), falls back cleanly or resolves PM
    expect(parseTimeToMinutes('01:50', 12 * 60 + 30)).toBe(13 * 60 + 50);
    expect(parseTimeToMinutes('08:00 AM', 10 * 60)).toBe(10 * 60 + 80);

    expect(parseTimeToMinutes('TBA')).toBeNull();
    expect(parseTimeToMinutes('')).toBeNull();
  });
});

describe('Summer 2026 Official CSE Routine Dataset', () => {
  it('contains all 38 semester-sections and 550 scheduled class entries', () => {
    expect(SUMMER_2026_ROUTINE_META.totalSections).toBe(38);
    expect(SUMMER_2026_ROUTINE_META.totalClasses).toBe(550);

    const semesterKeys = Object.keys(SUMMER_2026_ROUTINE);
    expect(semesterKeys).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']);

    let sectionCount = 0;
    let totalClasses = 0;

    for (const sem of semesterKeys) {
      const week = SUMMER_2026_ROUTINE[sem];
      const allSemItems = Object.values(week).flat();
      const uniqueSections = new Set(allSemItems.map((item) => item.section));
      sectionCount += uniqueSections.size;
      totalClasses += allSemItems.length;

      for (const item of allSemItems) {
        expect(item.code.trim().length).toBeGreaterThan(0);
        expect(item.title.trim().length).toBeGreaterThan(0);
        expect(item.teacher.trim().length).toBeGreaterThan(0);
        expect(item.room.trim().length).toBeGreaterThan(0);
        expect(item.time.trim().length).toBeGreaterThan(0);
        expect(item.endTime.trim().length).toBeGreaterThan(0);
        expect(item.title).not.toContain('/');
        expect(item.teacher).not.toContain('/');
      }
    }

    expect(sectionCount).toBe(38);
    expect(totalClasses).toBe(550);
  });

  it('exposes accurate per-semester sections including Section G for 3rd and 5th', () => {
    expect(getAvailableSections('1st')).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(getAvailableSections('2nd')).toEqual(['A', 'B', 'C']);
    expect(getAvailableSections('3rd')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(getAvailableSections('4th')).toEqual(['A', 'B', 'C']);
    expect(getAvailableSections('5th')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
    expect(getAvailableSections('6th')).toEqual(['A', 'B', 'C', 'D']);
    expect(getAvailableSections('7th')).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
    expect(getAvailableSections('8th')).toEqual(['A', 'B']);
  });

  it('serves routine entries synchronously and refreshes cleanly via syncRoutine', async () => {
    const sun1A = getRoutineForDay('Sun', '1st', 'A');
    expect(sun1A.map((item) => item.code)).toEqual(['ENG 0002', 'CHE 1161', 'MAT 1141']);

    const sem3 = await getRoutineForSemester('3rd');
    expect(Object.values(sem3).flat().some((item) => item.section === 'G')).toBe(true);

    const syncResult = await syncRoutine('3rd');
    expect(syncResult.ok).toBe(true);
    expect(syncResult.syncedSheets).toEqual(['3rd']);
    expect(syncResult.failedSheets).toEqual([]);
  });
});
