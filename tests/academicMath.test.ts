import { describe, it, expect } from 'vitest';
import {
  resolveGradePoint,
  calculateCreditWeightedCgpa,
  calculateTargetCgpaRequirement,
  calculateAttendanceStats,
  SemesterCourseRecord,
} from '../src/utils/academicCalc';

describe('Grade Point Resolution & Credit-Weighted CGPA', () => {
  it('resolves valid letter grades and numeric grade points cleanly', () => {
    expect(resolveGradePoint('A+')).toBe(4.0);
    expect(resolveGradePoint('a-')).toBe(3.5);
    expect(resolveGradePoint('C+')).toBe(2.5);
    expect(resolveGradePoint('F')).toBe(0.0);
    expect(resolveGradePoint('3.75')).toBe(3.75);
    expect(resolveGradePoint(3.25)).toBe(3.25);

    expect(resolveGradePoint('Z')).toBeNull();
    expect(resolveGradePoint('4.50')).toBeNull();
    expect(resolveGradePoint(-0.5)).toBeNull();
    expect(resolveGradePoint('')).toBeNull();
  });

  it('computes exact credit-weighted SGPA/CGPA and ignores zero-credit or invalid entries', () => {
    const semesters: SemesterCourseRecord[] = [
      {
        id: 'sem-1',
        name: '1st Semester',
        courses: [
          { id: 'c1', code: 'CSE 101', credits: 3.0, grade: 'A+' }, // 12.00 QP
          { id: 'c2', code: 'CSE 102', credits: 1.5, grade: 'B' },  //  4.50 QP
          { id: 'c3', code: 'BAD 000', credits: 0, grade: 'A+' },   // ignored
          { id: 'c4', code: 'BAD 001', credits: 3, grade: 'INVALID' }, // ignored
        ],
      },
      {
        id: 'sem-2',
        name: '2nd Semester',
        courses: [
          { id: 'c5', code: 'CSE 201', credits: 3.0, grade: 'A-' }, // 10.50 QP
        ],
      },
    ];

    const summary = calculateCreditWeightedCgpa(semesters);
    // Total QP = 12 + 4.5 + 10.5 = 27.0 ; Total credits = 3 + 1.5 + 3 = 7.5 => CGPA = 3.6
    expect(summary.totalCredits).toBe(7.5);
    expect(summary.totalQualityPoints).toBe(27.0);
    expect(summary.cgpa).toBeCloseTo(3.6, 4);
    expect(summary.countedCourseCount).toBe(3);
    expect(summary.ignoredInvalidCount).toBe(2);
    expect(summary.semesterResults[0].gpa).toBeCloseTo(16.5 / 4.5, 4);
    expect(summary.semesterResults[1].gpa).toBeCloseTo(3.5, 4);
  });

  it('respects provisional failed/retake policies without double-counting replaced attempts', () => {
    const semesters: SemesterCourseRecord[] = [
      {
        id: 'sem-1',
        name: '1st Semester',
        courses: [{ id: 'c1', code: 'CSE-211', credits: 3, grade: 'F' }],
      },
      {
        id: 'sem-2',
        name: '2nd Semester',
        courses: [{ id: 'c2', code: 'CSE211', credits: 3, grade: 'A' }],
      },
    ];

    const replaced = calculateCreditWeightedCgpa(semesters, 'exclude_if_retaken');
    expect(replaced.totalCredits).toBe(3);
    expect(replaced.cgpa).toBe(3.75);

    const includedAll = calculateCreditWeightedCgpa(semesters, 'include_zero');
    expect(includedAll.totalCredits).toBe(6);
    expect(includedAll.cgpa).toBeCloseTo(1.875, 3);
  });

  it('handles empty course lists cleanly without NaN or >4.00 overflow', () => {
    const empty = calculateCreditWeightedCgpa([{ id: 's1', name: '1st', courses: [] }]);
    expect(empty.cgpa).toBe(0);
    expect(empty.totalCredits).toBe(0);
    expect(Number.isNaN(empty.cgpa)).toBe(false);
  });
});

describe('Target CGPA Simulator', () => {
  it('computes accurate required GPA for achievable, achieved, impossible, and invalid cases', () => {
    const achievable = calculateTargetCgpaRequirement({
      accumulatedCredits: 60,
      accumulatedQualityPoints: 210, // 3.50 CGPA
      targetCgpa: 3.65,
      remainingCredits: 30,
    });
    // (3.65 * 90 - 210) / 30 = (328.5 - 210)/30 = 118.5/30 = 3.95
    expect(achievable.status).toBe('achievable');
    expect(achievable.requiredGpa).toBe(3.95);

    const impossible = calculateTargetCgpaRequirement({
      accumulatedCredits: 90,
      accumulatedQualityPoints: 270, // 3.00 CGPA
      targetCgpa: 3.8,
      remainingCredits: 15,
    });
    expect(impossible.status).toBe('impossible');
    expect((impossible.requiredGpa || 0) > 4.0).toBe(true);

    const achieved = calculateTargetCgpaRequirement({
      accumulatedCredits: 60,
      accumulatedQualityPoints: 234, // 234 / 90 = 2.60 >= 2.50 even at 0.00 GPA
      targetCgpa: 2.5,
      remainingCredits: 30,
    });
    expect(achieved.status).toBe('achieved');
    expect(achieved.requiredGpa).toBe(0);

    expect(
      calculateTargetCgpaRequirement({
        accumulatedCredits: 30,
        accumulatedQualityPoints: 100,
        targetCgpa: 4.5,
        remainingCredits: 30,
      }).status
    ).toBe('invalid_target');

    expect(
      calculateTargetCgpaRequirement({
        accumulatedCredits: 30,
        accumulatedQualityPoints: 90,
        targetCgpa: 3.5,
        remainingCredits: 0,
      }).status
    ).toBe('zero_remaining');
  });
});

describe('Exact Integer 75% Attendance Calculator', () => {
  it('handles zero-class empty state honestly', () => {
    const res = calculateAttendanceStats(0, 0);
    expect(res.status).toBe('empty');
    expect(res.percentage).toBeNull();
    expect(res.safeAbsencesRemaining).toBe(0);
    expect(res.classesNeededFor75).toBe(0);
  });

  it('computes exact border, safe absence budget, and recovery classes', () => {
    // 15/20 = 75% exact border -> can miss 0
    const border = calculateAttendanceStats(15, 20);
    expect(border.percentage).toBe(75);
    expect(border.status).toBe('border');
    expect(border.safeAbsencesRemaining).toBe(0);
    expect(border.classesNeededFor75).toBe(0);

    // 16/20 = 80% -> 16 / (20 + x) >= 0.75 => x = floor((64 - 60)/3) = 1
    const safe = calculateAttendanceStats(16, 20);
    expect(safe.percentage).toBe(80);
    expect(safe.status).toBe('safe');
    expect(safe.safeAbsencesRemaining).toBe(1);
    expect(16 / (20 + 1)).toBeGreaterThanOrEqual(0.75);
    expect(16 / (20 + 2)).toBeLessThan(0.75);

    // 13/20 = 65% -> (13 + x)/(20 + x) >= 0.75 => x = 60 - 52 = 8 -> 21/28 = 75%
    const warn = calculateAttendanceStats(13, 20);
    expect(warn.status).toBe('warning');
    expect(warn.classesNeededFor75).toBe(8);
    expect((13 + 8) / (20 + 8)).toBe(0.75);
  });

  it('clamps attended > total cleanly', () => {
    const clamped = calculateAttendanceStats(25, 10);
    expect(clamped.attended).toBe(10);
    expect(clamped.total).toBe(10);
    expect(clamped.percentage).toBe(100);
  });
});
