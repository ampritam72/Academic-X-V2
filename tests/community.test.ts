import { describe, expect, it } from 'bun:test';
import {
  formatRelativeTime,
  getDeadlineStatus,
  isValidEmailAddress,
  parseSkillsList,
  resolvePrimaryAuthorRole,
  validateJobPostInput,
  validateStudentPostInput,
  type JobPostInput,
  type StudentPostInput,
} from '../src/types/community';

describe('Students Corner & Job Corner helpers', () => {
  it('resolves highest-priority author role cleanly', () => {
    expect(resolvePrimaryAuthorRole(['Student', 'Admin', 'CR'])).toBe('Admin');
    expect(resolvePrimaryAuthorRole(['Student', 'CR'])).toBe('CR');
    expect(resolvePrimaryAuthorRole(['Club Leader'])).toBe('Club Leader');
    expect(resolvePrimaryAuthorRole([])).toBe('Student');
    expect(resolvePrimaryAuthorRole(undefined)).toBe('Student');
  });

  it('parses, deduplicates, and caps skills lists', () => {
    expect(parseSkillsList('React, TypeScript, react,  Git , , Node.js')).toEqual([
      'React',
      'TypeScript',
      'Git',
      'Node.js',
    ]);
    const fifteen = Array.from({ length: 15 }, (_, i) => `Skill${i}`).join(',');
    expect(parseSkillsList(fifteen)).toHaveLength(12);
  });

  it('computes deadline status accurately including expired and urgent states', () => {
    expect(getDeadlineStatus('', '2026-05-10')).toEqual({
      expired: false,
      label: 'Open until filled',
      urgent: false,
    });
    expect(getDeadlineStatus('2026-05-09', '2026-05-10')).toEqual({
      expired: true,
      label: 'Expired',
      urgent: false,
    });
    expect(getDeadlineStatus('2026-05-10', '2026-05-10')).toEqual({
      expired: false,
      label: 'Ends today',
      urgent: true,
    });
    expect(getDeadlineStatus('2026-05-11', '2026-05-10')).toEqual({
      expired: false,
      label: '1 day left',
      urgent: true,
    });
    expect(getDeadlineStatus('2026-05-13', '2026-05-10')).toEqual({
      expired: false,
      label: '3 days left',
      urgent: true,
    });
    const far = getDeadlineStatus('2026-05-25', '2026-05-10');
    expect(far.expired).toBe(false);
    expect(far.urgent).toBe(false);
    expect(far.label).toContain('Due');
  });

  it('validates email addresses correctly', () => {
    expect(isValidEmailAddress('')).toBe(true);
    expect(isValidEmailAddress('hr@company.com')).toBe(true);
    expect(isValidEmailAddress('not-an-email')).toBe(false);
    expect(isValidEmailAddress('bad@domain')).toBe(false);
  });

  it('validates student post inputs', () => {
    const valid: StudentPostInput = {
      category: 'Lost & Found',
      title: 'Lost blue Casio calculator in Room 402',
      content: 'Left it after CSE 311 lab around 2 PM. Please contact me if found.',
      contactInfo: '017XXXXXXXX',
    };
    expect(validateStudentPostInput(valid)).toBeNull();
    expect(validateStudentPostInput({ ...valid, title: 'A' })).toBeTruthy();
    expect(validateStudentPostInput({ ...valid, content: 'Hi' })).toBeTruthy();
  });

  it('validates job post inputs and enforces apply URL or email', () => {
    const valid: JobPostInput = {
      role: 'Junior React Intern',
      company: 'Tech Studio BD',
      jobType: 'Internship',
      workMode: 'Hybrid',
      location: 'Rajshahi',
      salary: '15,000 BDT/month',
      deadline: '2026-06-30',
      skills: ['React', 'TypeScript'],
      description: 'Work alongside senior engineers building modern web dashboards.',
      requirements: '6th+ semester CSE student with strong JavaScript fundamentals.',
      applyUrl: 'https://careers.techstudio.bd/intern',
      applyEmail: '',
    };
    expect(validateJobPostInput(valid)).toBeNull();
    expect(validateJobPostInput({ ...valid, applyUrl: '', applyEmail: '' })).toBeTruthy();
    expect(
      validateJobPostInput({ ...valid, applyUrl: 'javascript:alert(1)', applyEmail: '' })
    ).toBeTruthy();
    expect(
      validateJobPostInput({ ...valid, applyUrl: '', applyEmail: 'hr@techstudio.bd' })
    ).toBeNull();
    expect(validateJobPostInput({ ...valid, deadline: '30-06-2026' })).toBeTruthy();
  });

  it('formats relative timestamps gracefully', () => {
    expect(formatRelativeTime(null)).toBe('Just now');
    expect(formatRelativeTime(Date.now() - 30 * 1000)).toBe('Just now');
    expect(formatRelativeTime(Date.now() - 5 * 60 * 1000)).toBe('5m ago');
    expect(formatRelativeTime(Date.now() - 3 * 3600 * 1000)).toBe('3h ago');
  });
});
