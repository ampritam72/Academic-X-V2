/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, test } from 'bun:test';
import {
  ACTIVE_ROUTINE_DAYS,
  ROUTINE_TIME_SLOTS,
  buildThesisEmailTemplate,
  findFreeTeachers,
  getAllFaculty,
  getAllOfficers,
  getFacultyById,
  getFacultyInitials,
  getResearchFilterChips,
  getTeacherLiveStatus,
  getTeacherSchedule,
  resolveSlotIndex,
  resolveTeacherFromRoutine,
} from '../src/services/facultyService';
import { SUMMER_2026_ROUTINE } from '../src/data/summer2026Routine';

describe('VU CSE Faculty Directory & Dataset', () => {
  test('loads all 71 faculty (61 Regular, 10 Adjunct), 511 publications, and 9 officers', () => {
    const faculty = getAllFaculty();
    const officers = getAllOfficers();
    const chips = getResearchFilterChips();

    expect(faculty.length).toBe(71);
    expect(faculty.filter((f) => f.faculty_type === 'Regular').length).toBe(61);
    expect(faculty.filter((f) => f.faculty_type === 'Adjunct').length).toBe(10);
    expect(faculty.filter((f) => f.has_real_photo).length).toBe(55);
    expect(faculty.reduce((sum, f) => sum + (f.publications?.length || 0), 0)).toBe(511);
    expect(officers.length).toBe(9);
    expect(chips.length).toBe(11);
  });

  test('reconciles all 5 routine-vs-JSON spelling aliases cleanly', () => {
    expect(resolveTeacherFromRoutine('Anupoma Barman Shetu').id).toBe('anupoma-barmon-shetu');
    expect(resolveTeacherFromRoutine('Md. Nour Nabi').id).toBe('md-nour-noby');
    expect(resolveTeacherFromRoutine('Shamim Ahmed').id).toBe('shamim-ahmad');
    expect(resolveTeacherFromRoutine('Shorav Paul').id).toBe('shourav-paul');
    expect(resolveTeacherFromRoutine('Sumaiya Tasnim Dristi').id).toBe('sumaiya-tasnim');
  });

  test('keeps Mohd Ruhul Ameen (EEE) distinct from Md. Ruhul Amin (CSE)', () => {
    const cse = resolveTeacherFromRoutine('Md. Ruhul Amin (CSE)');
    const eee = resolveTeacherFromRoutine('Mohd Ruhul Ameen');
    expect(cse.id).toBe('md-ruhul-amin');
    expect(cse.isExternal).toBeUndefined();
    expect(eee.isExternal).toBe(true);
    expect(eee.id.startsWith('ext-')).toBe(true);
  });

  test('matches at least 55 of the 74 unique Summer 2026 routine teachers to JSON profiles', () => {
    const uniqueNames = new Set<string>();
    for (const week of Object.values(SUMMER_2026_ROUTINE)) {
      for (const items of Object.values(week)) {
        for (const it of items) {
          if (it.teacher) uniqueNames.add(it.teacher);
          if (it.teacher2) uniqueNames.add(it.teacher2);
        }
      }
    }
    const matched = [...uniqueNames].filter((n) => !resolveTeacherFromRoutine(n).isExternal);
    expect(uniqueNames.size).toBe(74);
    expect(matched.length).toBe(55);
  });

  test('generates clean initials and thesis email templates', () => {
    expect(getFacultyInitials('Prof. A.H.M. Rahmatullah Imon, Ph.D.')).toBe('AI');
    expect(getFacultyInitials('Shamim Ahmad')).toBe('SA');

    const prof = getFacultyById('dr-ahammad-hossain');
    expect(prof).not.toBeNull();
    const email = buildThesisEmailTemplate(prof!, {
      fullName: 'Test Student',
      studentId: '231311001',
      semester: '7th',
    });
    expect(email).toContain('Test Student');
    expect(email).toContain('231311001');
    expect(email).toContain(prof!.name);
  });
});

describe('Teacher Schedule & Free-Time Finder Engine', () => {
  test('maps all 6 Summer 2026 fixed time slots accurately', () => {
    expect(ROUTINE_TIME_SLOTS.length).toBe(6);
    expect(resolveSlotIndex('09:00 AM', '10:15 AM')).toBe(0);
    expect(resolveSlotIndex('10:15 AM', '11:30 AM')).toBe(1);
    expect(resolveSlotIndex('11:30 AM', '12:45 PM')).toBe(2);
    expect(resolveSlotIndex('01:15 PM', '02:30 PM')).toBe(3);
    expect(resolveSlotIndex('02:30 PM', '03:45 PM')).toBe(4);
    expect(resolveSlotIndex('03:45 PM', '05:00 PM')).toBe(5);
  });

  test('computes weekly schedule and guarantees classes + free slots = 30 slots/week (without conflicts)', () => {
    const schedule = getTeacherSchedule('sumaiya-tasnim', SUMMER_2026_ROUTINE);
    expect(schedule.totalWeeklyClasses).toBeGreaterThan(0);
    let occupiedSlots = 0;
    for (const day of ACTIVE_ROUTINE_DAYS) {
      for (let i = 0; i < ROUTINE_TIME_SLOTS.length; i++) {
        if (schedule.slotGrid[day][i].length > 0) occupiedSlots++;
      }
    }
    expect(occupiedSlots + schedule.totalFreeSlots).toBe(ACTIVE_ROUTINE_DAYS.length * ROUTINE_TIME_SLOTS.length);
  });

  test('guarantees free and busy teachers are strictly disjoint for every day and slot', () => {
    for (const day of ACTIVE_ROUTINE_DAYS) {
      for (const slot of ROUTINE_TIME_SLOTS) {
        const res = findFreeTeachers({
          useNow: false,
          day,
          slotIndex: slot.index,
          activeOnly: true,
        });
        const freeIds = new Set(res.free.map((e) => e.profile.id));
        const busyIds = new Set(res.busy.map((e) => e.profile.id));
        const leaveIds = new Set(res.onLeave.map((f) => f.id));

        for (const id of freeIds) {
          expect(busyIds.has(id)).toBe(false);
          expect(leaveIds.has(id)).toBe(false);
        }
        expect(res.free.length + res.busy.length + res.onLeave.length + res.noRoutine.length).toBeGreaterThanOrEqual(71);
      }
    }
  });

  test('filters free teachers by research field and regular type accurately', () => {
    const res = findFreeTeachers({
      useNow: false,
      day: 'Monday',
      slotIndex: 1,
      researchField: 'Machine Learning & AI',
      regularOnly: true,
    });
    for (const entry of res.free) {
      expect(entry.profile.faculty_type).toBe('Regular');
      expect(entry.profile.research_fields).toContain('Machine Learning & AI');
    }
  });

  test('detects On Study Leave, break time, and weekend correctly in live status', () => {
    const onLeaveStatus = getTeacherLiveStatus('monika-kabir', SUMMER_2026_ROUTINE);
    expect(onLeaveStatus.state).toBe('on_leave');

    // Friday 11:00 AM Dhaka (UTC+6) => 05:00 UTC on 2026-07-03 (Friday)
    const fridayDhaka = new Date('2026-07-03T05:00:00Z');
    const weekendStatus = getTeacherLiveStatus('sumaiya-tasnim', SUMMER_2026_ROUTINE, getAllFaculty(), fridayDhaka);
    expect(weekendStatus.state).toBe('off_hours');
    expect(weekendStatus.headline).toContain('Weekend');

    // Sunday 01:00 PM Dhaka (UTC+6) => 07:00 UTC on 2026-07-05 (Sunday) -> Break Time
    const sundayBreak = new Date('2026-07-05T07:00:00Z');
    const breakStatus = getTeacherLiveStatus('sumaiya-tasnim', SUMMER_2026_ROUTINE, getAllFaculty(), sundayBreak);
    expect(breakStatus.state).toBe('break');
  });
});
