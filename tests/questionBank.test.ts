import { describe, expect, it } from 'vitest';
import {
  buildMergedSessionOptions,
  buildSessionKey,
  detectQuestionFileType,
  extractGoogleDriveFileId,
  filterQuestionPapers,
  formatSessionLabel,
  generateAcademicSessions,
  getEmbedPreviewUrl,
  parseSessionKey,
  validateQuestionPaperInput,
} from '../src/utils/questionBankUtils';
import { getCoursesForSemester, SEMESTER_LIST } from '../src/data/cseCourses';
import type { QuestionPaper, QuestionPaperInput } from '../src/types/questionBank';

function makePaper(overrides: Partial<QuestionPaper> = {}): QuestionPaper {
  return {
    id: 'qp_1',
    title: 'Computer Networks Midterm (Spring 2026)',
    semester: '6th',
    courseCode: 'CSE 321',
    courseTitle: 'Computer Networks',
    sessionTerm: 'Spring',
    sessionYear: 2026,
    sessionKey: 'Spring-2026',
    examType: 'Midterm',
    paperLabel: 'Set A',
    fileUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view?usp=sharing',
    fileType: 'drive',
    driveFileId: '1AbCdEfGhIjKlMnOpQr',
    teacherName: 'Dr. Rahman',
    notes: '',
    status: 'approved',
    uploadedBy: 'u1',
    uploaderName: 'CR Abir',
    uploaderRole: 'CR',
    createdAtMs: 1700000000000,
    ...overrides,
  };
}

describe('Academic X Question Bank Utilities', () => {
  it('covers all 8 semesters (1st through 8th) with official CSE courses', () => {
    expect(SEMESTER_LIST).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']);
    for (const sem of SEMESTER_LIST) {
      const courses = getCoursesForSemester(sem);
      expect(courses.length).toBeGreaterThanOrEqual(4);
      courses.forEach((c) => {
        expect(c.code.trim().length).toBeGreaterThanOrEqual(5);
        expect(c.title.trim().length).toBeGreaterThanOrEqual(3);
      });
    }
  });

  it('generates only Spring and Summer sessions newest-first (Summer before Spring per year)', () => {
    const sessions = generateAcademicSessions(2024, 2026);
    expect(sessions.map((s) => s.key)).toEqual([
      'Summer-2026',
      'Spring-2026',
      'Summer-2025',
      'Spring-2025',
      'Summer-2024',
      'Spring-2024',
    ]);
    expect(sessions.every((s) => s.term === 'Spring' || s.term === 'Summer')).toBe(true);
    expect(sessions.some((s) => s.label.includes('Fall'))).toBe(false);
  });

  it('merges historical paper sessions without duplicates and keeps chronological order', () => {
    const extraOld = makePaper({
      id: 'qp_old',
      sessionTerm: 'Spring',
      sessionYear: 2021,
      sessionKey: 'Spring-2021',
    });
    const duplicateCurrent = makePaper({
      id: 'qp_cur',
      sessionTerm: 'Summer',
      sessionYear: 2026,
      sessionKey: 'Summer-2026',
    });
    const merged = buildMergedSessionOptions([extraOld, duplicateCurrent]);
    const keys = merged.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys[keys.length - 1]).toBe('Spring-2021');
    expect(keys.indexOf('Summer-2026')).toBeLessThan(keys.indexOf('Spring-2026'));
  });

  it('parses and formats Spring/Summer session keys while rejecting Fall', () => {
    expect(buildSessionKey('Spring', 2026)).toBe('Spring-2026');
    expect(formatSessionLabel('Summer', 2026)).toBe('Summer 2026');
    expect(parseSessionKey('Spring-2026')).toEqual({ term: 'Spring', year: 2026 });
    expect(parseSessionKey('Summer-2025')).toEqual({ term: 'Summer', year: 2025 });
    expect(parseSessionKey('Fall-2025')).toBeNull();
  });

  it('extracts Google Drive IDs and produces safe embed/download URLs', () => {
    const viewUrl = 'https://drive.google.com/file/d/1XyZ9876543210AbCdEf/view?usp=sharing';
    expect(extractGoogleDriveFileId(viewUrl)).toBe('1XyZ9876543210AbCdEf');
    expect(detectQuestionFileType(viewUrl)).toBe('drive');

    const embed = getEmbedPreviewUrl(viewUrl, 'drive');
    expect(embed.mode).toBe('iframe');
    expect(embed.src).toBe('https://drive.google.com/file/d/1XyZ9876543210AbCdEf/preview');
    expect(embed.downloadUrl).toBe(
      'https://drive.google.com/uc?export=download&id=1XyZ9876543210AbCdEf'
    );

    const openQueryUrl = 'https://drive.google.com/open?id=9QwErTyUiOpAsDfGhJk';
    expect(extractGoogleDriveFileId(openQueryUrl)).toBe('9QwErTyUiOpAsDfGhJk');

    const directPdf = 'https://example.edu/archive/cse321-mid-spring2026.pdf';
    expect(detectQuestionFileType(directPdf)).toBe('pdf');
    expect(getEmbedPreviewUrl(directPdf, 'pdf').mode).toBe('iframe');

    const directImg = 'https://example.edu/archive/page1.jpg?v=2';
    expect(detectQuestionFileType(directImg)).toBe('image');
    expect(getEmbedPreviewUrl(directImg, 'image').mode).toBe('image');

    const genericLink = 'https://example.edu/portal/paper/42';
    expect(detectQuestionFileType(genericLink)).toBe('link');
    expect(getEmbedPreviewUrl(genericLink, 'link').mode).toBe('external');
  });

  it('filters papers accurately by semester, Spring/Summer session, Midterm/Final, and search', () => {
    const list: QuestionPaper[] = [
      makePaper({
        id: 'p1',
        semester: '6th',
        courseCode: 'CSE 321',
        sessionTerm: 'Spring',
        sessionYear: 2026,
        sessionKey: 'Spring-2026',
        examType: 'Midterm',
      }),
      makePaper({
        id: 'p2',
        semester: '6th',
        courseCode: 'CSE 321',
        sessionTerm: 'Summer',
        sessionYear: 2026,
        sessionKey: 'Summer-2026',
        examType: 'Final',
        title: 'Computer Networks Final (Summer 2026)',
      }),
      makePaper({
        id: 'p3',
        semester: '1st',
        courseCode: 'CSE 112',
        courseTitle: 'Structured Programming (C)',
        sessionTerm: 'Spring',
        sessionYear: 2026,
        sessionKey: 'Spring-2026',
        examType: 'Final',
        title: 'Structured Programming Final (Spring 2026)',
      }),
    ];

    // All filters open -> sorted newest session first (Summer 2026 before Spring 2026)
    const allSorted = filterQuestionPapers(list, {
      semester: 'All',
      sessionKey: 'All',
      examType: 'All',
      courseCode: 'All',
      search: '',
    });
    expect(allSorted.map((p) => p.id)).toEqual(['p2', 'p3', 'p1']);

    // Filter 6th semester + Summer-2026 + Final
    const summerFinal = filterQuestionPapers(list, {
      semester: '6th',
      sessionKey: 'Summer-2026',
      examType: 'Final',
      courseCode: 'All',
      search: '',
    });
    expect(summerFinal.map((p) => p.id)).toEqual(['p2']);

    // Search by course code across all semesters
    const searchC = filterQuestionPapers(list, {
      semester: 'All',
      sessionKey: 'All',
      examType: 'All',
      courseCode: 'All',
      search: 'cse 112',
    });
    expect(searchC.map((p) => p.id)).toEqual(['p3']);
  });

  it('validates question paper input strictly', () => {
    const valid: QuestionPaperInput = {
      title: 'CSE 321 Midterm — Spring 2026',
      semester: '6th',
      courseCode: 'CSE 321',
      courseTitle: 'Computer Networks',
      sessionTerm: 'Spring',
      sessionYear: 2026,
      examType: 'Midterm',
      fileUrl: 'https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQr/view',
    };
    expect(Object.keys(validateQuestionPaperInput(valid))).toHaveLength(0);

    const invalid = validateQuestionPaperInput({
      ...valid,
      title: 'A',
      sessionYear: 2010,
      fileUrl: 'http://insecure.example.com/paper.pdf',
    });
    expect(invalid.title).toBeDefined();
    expect(invalid.sessionYear).toBeDefined();
    expect(invalid.fileUrl).toBeDefined();
  });
});
