/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GradeScaleEntry {
  letter: string;
  point: number;
  minPercent?: number;
}

/**
 * Provisional Bangladesh UGC 4.00-scale grading table.
 * Note: Official university repeat/retake, F-grade replacement, or honors transcript
 * rules are determined by the Varendra University Controller of Examinations.
 */
export const PROVISIONAL_GRADING_SCALE: GradeScaleEntry[] = [
  { letter: 'A+', point: 4.0, minPercent: 80 },
  { letter: 'A', point: 3.75, minPercent: 75 },
  { letter: 'A-', point: 3.5, minPercent: 70 },
  { letter: 'B+', point: 3.25, minPercent: 65 },
  { letter: 'B', point: 3.0, minPercent: 60 },
  { letter: 'B-', point: 2.75, minPercent: 55 },
  { letter: 'C+', point: 2.5, minPercent: 50 },
  { letter: 'C', point: 2.25, minPercent: 45 },
  { letter: 'D', point: 2.0, minPercent: 40 },
  { letter: 'F', point: 0.0, minPercent: 0 },
];

export const VALID_GRADE_MAP: Record<string, number> = Object.fromEntries(
  PROVISIONAL_GRADING_SCALE.map((g) => [g.letter, g.point])
);

export interface CourseGradeEntry {
  id: string;
  code: string;
  title?: string;
  credits: number;
  grade: string;
  isRetake?: boolean;
}

export interface SemesterCourseRecord {
  id: string;
  name: string;
  courses: CourseGradeEntry[];
}

export interface LegacyGpaSemesterRecord {
  id: number | string;
  name: string;
  gpa: string;
}

export type FailedCoursePolicy = 'include_zero' | 'exclude_if_retaken';

export interface CgpaSummary {
  cgpa: number;
  totalCredits: number;
  totalQualityPoints: number;
  countedCourseCount: number;
  ignoredInvalidCount: number;
  semesterResults: {
    id: string;
    name: string;
    gpa: number;
    credits: number;
    qualityPoints: number;
  }[];
}

export function resolveGradePoint(gradeOrPoint: string | number): number | null {
  if (typeof gradeOrPoint === 'number') {
    if (!Number.isFinite(gradeOrPoint) || gradeOrPoint < 0 || gradeOrPoint > 4.0) {
      return null;
    }
    return gradeOrPoint;
  }
  const clean = String(gradeOrPoint || '').trim().toUpperCase();
  if (!clean) return null;
  if (Object.prototype.hasOwnProperty.call(VALID_GRADE_MAP, clean)) {
    return VALID_GRADE_MAP[clean];
  }
  if (/^\d+(\.\d+)?$/.test(clean)) {
    const parsed = parseFloat(clean);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 4.0) {
      return parsed;
    }
  }
  return null;
}

export function calculateCreditWeightedCgpa(
  semesters: SemesterCourseRecord[],
  policy: FailedCoursePolicy = 'exclude_if_retaken'
): CgpaSummary {
  let ignoredInvalidCount = 0;

  // Track best attempt per normalized course code when retake policy is active
  const allIndexedCourses: Array<{
    semIdx: number;
    course: CourseGradeEntry;
    point: number;
    normalizedCode: string;
  }> = [];

  semesters.forEach((sem, semIdx) => {
    sem.courses.forEach((course) => {
      const point = resolveGradePoint(course.grade);
      const credits = Number(course.credits);
      if (point === null || !Number.isFinite(credits) || credits <= 0) {
        ignoredInvalidCount += 1;
        return;
      }
      const normalizedCode = (course.code || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '');
      allIndexedCourses.push({ semIdx, course, point, normalizedCode });
    });
  });

  // Determine which entry is superseded if repeated (same non-empty code or flagged retake)
  const supersededIds = new Set<string>();
  if (policy === 'exclude_if_retaken') {
    const bestByCode = new Map<string, { point: number; semIdx: number; id: string }>();
    for (const item of allIndexedCourses) {
      if (!item.normalizedCode) continue;
      const existing = bestByCode.get(item.normalizedCode);
      if (!existing) {
        bestByCode.set(item.normalizedCode, {
          point: item.point,
          semIdx: item.semIdx,
          id: item.course.id,
        });
      } else if (
        item.point > existing.point ||
        (item.point === existing.point && item.semIdx > existing.semIdx)
      ) {
        supersededIds.add(existing.id);
        bestByCode.set(item.normalizedCode, {
          point: item.point,
          semIdx: item.semIdx,
          id: item.course.id,
        });
      } else {
        supersededIds.add(item.course.id);
      }
    }
  }

  let totalCredits = 0;
  let totalQualityPoints = 0;
  let countedCourseCount = 0;

  const semesterResults = semesters.map((sem) => {
    let semCredits = 0;
    let semQP = 0;
    for (const course of sem.courses) {
      const point = resolveGradePoint(course.grade);
      const credits = Number(course.credits);
      if (point === null || !Number.isFinite(credits) || credits <= 0) {
        continue;
      }
      semCredits += credits;
      semQP += point * credits;

      if (!supersededIds.has(course.id)) {
        totalCredits += credits;
        totalQualityPoints += point * credits;
        countedCourseCount += 1;
      }
    }
    const rawSemGpa = semCredits > 0 ? semQP / semCredits : 0;
    const gpa = Math.min(4.0, Math.max(0, Number(rawSemGpa.toFixed(4))));
    return {
      id: sem.id,
      name: sem.name,
      gpa,
      credits: semCredits,
      qualityPoints: semQP,
    };
  });

  const rawCgpa = totalCredits > 0 ? totalQualityPoints / totalCredits : 0;
  const cgpa = Math.min(4.0, Math.max(0, Number(rawCgpa.toFixed(4))));

  return {
    cgpa,
    totalCredits,
    totalQualityPoints,
    countedCourseCount,
    ignoredInvalidCount,
    semesterResults,
  };
}

export interface TargetCgpaResult {
  status:
    | 'achieved'
    | 'achievable'
    | 'impossible'
    | 'invalid_target'
    | 'zero_remaining'
    | 'insufficient_data';
  requiredGpa: number | null;
  message: string;
}

export function calculateTargetCgpaRequirement(params: {
  accumulatedCredits: number;
  accumulatedQualityPoints: number;
  targetCgpa: number;
  remainingCredits: number;
}): TargetCgpaResult {
  const { accumulatedCredits, accumulatedQualityPoints, targetCgpa, remainingCredits } = params;

  if (!Number.isFinite(targetCgpa) || targetCgpa <= 0 || targetCgpa > 4.0) {
    return {
      status: 'invalid_target',
      requiredGpa: null,
      message: 'Enter a valid target CGPA between 0.01 and 4.00.',
    };
  }

  if (!Number.isFinite(accumulatedCredits) || accumulatedCredits <= 0) {
    if (remainingCredits > 0) {
      return {
        status: 'achievable',
        requiredGpa: Number(targetCgpa.toFixed(2)),
        message: `Add completed courses or score ${targetCgpa.toFixed(2)} across ${remainingCredits} credits.`,
      };
    }
    return {
      status: 'insufficient_data',
      requiredGpa: null,
      message: 'Add completed courses with credits and remaining credits to run simulation.',
    };
  }

  const currentCgpa = accumulatedQualityPoints / accumulatedCredits;

  if (!Number.isFinite(remainingCredits) || remainingCredits <= 0) {
    if (currentCgpa >= targetCgpa - 1e-6) {
      return {
        status: 'achieved',
        requiredGpa: 0,
        message: `Target CGPA of ${targetCgpa.toFixed(2)} is already achieved (Current: ${currentCgpa.toFixed(2)}).`,
      };
    }
    return {
      status: 'zero_remaining',
      requiredGpa: null,
      message: 'Enter positive remaining credits to calculate required future GPA.',
    };
  }

  const totalCreditsAfter = accumulatedCredits + remainingCredits;
  const requiredTotalQP = targetCgpa * totalCreditsAfter;
  const neededQP = requiredTotalQP - accumulatedQualityPoints;
  const requiredGpa = neededQP / remainingCredits;

  if (requiredGpa <= 0) {
    return {
      status: 'achieved',
      requiredGpa: 0,
      message: `Target CGPA of ${targetCgpa.toFixed(2)} is already achieved even at 0.00.`,
    };
  }

  if (requiredGpa > 4.0 + 1e-6) {
    return {
      status: 'impossible',
      requiredGpa: Number(requiredGpa.toFixed(2)),
      message: `Need ${requiredGpa.toFixed(2)} GPA over ${remainingCredits} credits (maximum possible is 4.00).`,
    };
  }

  return {
    status: 'achievable',
    requiredGpa: Math.min(4.0, Number(requiredGpa.toFixed(2))),
    message: `Average ${Math.min(4.0, requiredGpa).toFixed(2)} GPA across ${remainingCredits} remaining credits to reach ${targetCgpa.toFixed(2)}.`,
  };
}

export interface AttendanceStats {
  attended: number;
  total: number;
  percentage: number | null;
  status: 'empty' | 'safe' | 'border' | 'warning';
  safeAbsencesRemaining: number;
  classesNeededFor75: number;
  advice: string;
}

/**
 * Exact 75% collegiate threshold calculations using integer algebra:
 * - Safe misses x: A / (T + x) >= 3/4  =>  4A >= 3T + 3x  =>  x = floor((4A - 3T) / 3)
 * - Recovery x:    (A + x) / (T + x) >= 3/4  =>  4A + 4x >= 3T + 3x  =>  x = max(0, 3T - 4A)
 */
export function calculateAttendanceStats(rawAttended: number, rawTotal: number): AttendanceStats {
  const total = Math.max(0, Math.floor(Number.isFinite(rawTotal) ? rawTotal : 0));
  const attended = Math.min(total, Math.max(0, Math.floor(Number.isFinite(rawAttended) ? rawAttended : 0)));

  if (total === 0) {
    return {
      attended: 0,
      total: 0,
      percentage: null,
      status: 'empty',
      safeAbsencesRemaining: 0,
      classesNeededFor75: 0,
      advice: 'No classes recorded yet',
    };
  }

  const percentage = Math.round((attended / total) * 100);
  const diff = 4 * attended - 3 * total;

  if (diff >= 0) {
    const canMiss = Math.floor(diff / 3);
    return {
      attended,
      total,
      percentage,
      status: canMiss > 0 ? 'safe' : 'border',
      safeAbsencesRemaining: canMiss,
      classesNeededFor75: 0,
      advice:
        canMiss > 0
          ? `Safe! You can miss up to ${canMiss} more class${canMiss > 1 ? 'es' : ''}.`
          : 'On the 75% border — attend next class!',
    };
  }

  const needed = 3 * total - 4 * attended;
  return {
    attended,
    total,
    percentage,
    status: 'warning',
    safeAbsencesRemaining: 0,
    classesNeededFor75: needed,
    advice: `Attend next ${needed} class${needed > 1 ? 'es' : ''} consecutively to reach 75%.`,
  };
}
