/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'bun:test';
import {
  INITIAL_CLUBS,
  buildMembersCsv,
  deriveClubMonogram,
  getClubMeta,
  getEventCountdownBadge,
  isClubLeaderForClub,
  normalizeClubTags,
  parseClubEventDate,
  sanitizeCommitteeMembers,
  sortClubEvents,
  sortClubsList,
  validateClubAnnouncementInput,
  validateClubApplicationInput,
  validateClubEventInput,
  validateClubGalleryInput,
} from '../src/utils/clubUtils';
import type { Club, ClubEvent, ClubMember, UserProfile } from '../src/types';

describe('Club System Utilities', () => {
  it('resolves club metadata using custom overrides when provided and starter fallbacks otherwise', () => {
    const starter = INITIAL_CLUBS[0];
    const metaDefault = getClubMeta(starter);
    expect(metaDefault.category).toBe('Technology');
    expect(metaDefault.tags).toContain('Applied Computing');
    expect(metaDefault.monogram).toBe('ACC');

    const custom: Club = {
      ...starter,
      category: 'Cybersecurity',
      tags: ['CTF', 'Pentesting'],
    };
    const metaCustom = getClubMeta(custom);
    expect(metaCustom.category).toBe('Cybersecurity');
    expect(metaCustom.tags).toEqual(['CTF', 'Pentesting']);
  });

  it('derives crisp monograms from parenthetical acronyms or word initials', () => {
    expect(deriveClubMonogram('Web Development Club (VUWDC)')).toBe('VUWDC');
    expect(deriveClubMonogram('Chhotto Swapna')).toBe('CS');
    expect(deriveClubMonogram('Varendra University Cyber Lab')).toBe('VUC');
    expect(deriveClubMonogram('Robotics')).toBe('ROB');
  });

  it('normalizes, deduplicates, and caps club topic tags at 8 items', () => {
    const tags = normalizeClubTags('Web Dev, web dev, React | Firebase #AI, ML, Cloud, UI, UX, Extra');
    expect(tags).toEqual(['Web Dev', 'React', 'Firebase', 'AI', 'ML', 'Cloud', 'UI', 'UX']);
    expect(tags.length).toBe(8);
  });

  it('sanitizes executive committee members and strips unsafe image URLs', () => {
    const cleaned = sanitizeCommitteeMembers([
      { name: '  Nabil Hasan ', role: ' General Secretary ', batch: ' 60th ', imageUrl: 'https://example.com/p.jpg' },
      { name: 'Bad Image', role: 'Treasurer', batch: '61st', imageUrl: 'javascript:alert(1)' },
      { name: '', role: 'Empty Name', batch: '60th' },
    ]);
    expect(cleaned.length).toBe(2);
    expect(cleaned[0]).toEqual({
      name: 'Nabil Hasan',
      role: 'General Secretary',
      batch: '60th',
      imageUrl: 'https://example.com/p.jpg',
    });
    expect(cleaned[1].imageUrl).toBe('');
  });

  it('parses event dates and classifies upcoming vs previous events accurately', () => {
    const refNow = new Date('2026-06-15T12:00:00Z');
    const future = parseClubEventDate('2026-06-20T15:30', refNow);
    expect(future.valid).toBe(true);
    expect(future.isUpcoming).toBe(true);
    expect(future.isoDateStr).toBe('2026-06-20');
    expect(future.startTime24).toBe('15:30');
    expect(future.monthShort).toBe('JUN');
    expect(future.dayNum).toBe('20');

    const past = parseClubEventDate('2026-06-01T10:00', refNow);
    expect(past.valid).toBe(true);
    expect(past.isUpcoming).toBe(false);

    const invalid = parseClubEventDate('', refNow);
    expect(invalid.valid).toBe(false);
    expect(invalid.monthShort).toBe('TBA');
  });

  it('computes live countdown badges for Today, Tomorrow, In Xd, and Past events', () => {
    const refNow = new Date('2026-06-15T06:00:00Z'); // 12:00 PM Asia/Dhaka on 2026-06-15
    expect(getEventCountdownBadge('2026-06-15', refNow)).toEqual({ label: 'Today', tone: 'live' });
    expect(getEventCountdownBadge('2026-06-16', refNow)).toEqual({ label: 'Tomorrow', tone: 'soon' });
    expect(getEventCountdownBadge('2026-06-19', refNow)).toEqual({ label: 'In 4d', tone: 'soon' });
    expect(getEventCountdownBadge('2026-06-30', refNow)).toEqual({ label: 'In 15d', tone: 'upcoming' });
    expect(getEventCountdownBadge('2026-06-01', refNow)).toEqual({ label: 'Past', tone: 'past' });
    expect(getEventCountdownBadge('', refNow)).toBeNull();
  });

  it('sorts upcoming events chronologically ascending and past events newest first', () => {
    const refNow = new Date('2026-06-15T12:00:00Z');
    const base: Omit<ClubEvent, 'id' | 'date'> = {
      clubId: '1',
      clubName: 'VUWDC',
      title: 'Event',
      description: 'Desc',
      location: 'Auditorium',
      type: 'Upcoming',
    };
    const { upcoming, previous } = sortClubEvents(
      [
        { ...base, id: 'u2', date: '2026-07-05T10:00' },
        { ...base, id: 'p1', date: '2026-05-01T10:00' },
        { ...base, id: 'u1', date: '2026-06-20T10:00' },
        { ...base, id: 'p2', date: '2026-06-10T10:00' },
      ],
      refNow
    );
    expect(upcoming.map((e) => e.id)).toEqual(['u1', 'u2']);
    expect(previous.map((e) => e.id)).toEqual(['p2', 'p1']);
  });

  it('sorts clubs by Popular, Recruiting, Most Active, and A-Z', () => {
    const clubs: Club[] = [
      { ...INITIAL_CLUBS[0], id: 'a', name: 'Zeta Club', memberCount: 20, recruitmentOpen: false },
      { ...INITIAL_CLUBS[1], id: 'b', name: 'Alpha Club', memberCount: 5, recruitmentOpen: true },
      { ...INITIAL_CLUBS[2], id: 'c', name: 'Middle Club', memberCount: 12, recruitmentOpen: false },
    ];
    const counts = { a: 0, b: 1, c: 3 };

    expect(sortClubsList(clubs, 'popular', counts).map((c) => c.id)).toEqual(['a', 'c', 'b']);
    expect(sortClubsList(clubs, 'recruiting', counts).map((c) => c.id)).toEqual(['b', 'a', 'c']);
    expect(sortClubsList(clubs, 'active', counts).map((c) => c.id)).toEqual(['c', 'b', 'a']);
    expect(sortClubsList(clubs, 'az', counts).map((c) => c.id)).toEqual(['b', 'c', 'a']);
  });

  it('enforces club management authorization for Admin and assigned Club Leader only', () => {
    const club: Club = {
      ...INITIAL_CLUBS[0],
      leaderUid: 'uid-leader-1',
    };

    const adminUser = { id: 'uid-admin', roles: ['Admin'] } as UserProfile;
    const assignedLeader = { id: 'uid-leader-1', roles: ['Student', 'Club Leader'] } as UserProfile;
    const otherLeader = { id: 'uid-leader-2', roles: ['Student', 'Club Leader'] } as UserProfile;
    const regularStudent = { id: 'uid-leader-1', roles: ['Student'] } as UserProfile;

    expect(isClubLeaderForClub(adminUser, club)).toBe(true);
    expect(isClubLeaderForClub(assignedLeader, club)).toBe(true);
    expect(isClubLeaderForClub(otherLeader, club)).toBe(false);
    expect(isClubLeaderForClub(regularStudent, club)).toBe(false);
  });

  it('validates event, announcement, recruitment application, and gallery payloads safely', () => {
    expect(
      validateClubEventInput({
        title: 'Hackathon',
        description: 'Build apps',
        date: '2026-07-10T09:00',
        location: 'VU Lab 402',
        registrationUrl: 'https://forms.gle/abc123',
      })
    ).toBeNull();

    expect(
      validateClubEventInput({
        title: 'Hackathon',
        description: 'Build apps',
        date: '2026-07-10T09:00',
        location: 'VU Lab 402',
        registrationUrl: 'javascript:alert(1)',
      })
    ).toContain('https://');

    expect(
      validateClubAnnouncementInput({
        title: 'Recruitment Open',
        content: 'Apply before Friday',
        linkUrl: 'https://forms.gle/join',
      })
    ).toBeNull();

    expect(
      validateClubAnnouncementInput({
        title: '',
        content: 'Missing title',
      })
    ).toContain('headline');

    expect(
      validateClubApplicationInput({
        preferredRole: 'Technical / Dev Team',
        motivation: 'I want to build open-source apps with the club.',
        portfolioUrl: 'https://github.com/student',
      })
    ).toBeNull();

    expect(
      validateClubApplicationInput({
        preferredRole: 'General Member',
        motivation: 'Hi',
      })
    ).toContain('at least 5');

    expect(
      validateClubApplicationInput({
        preferredRole: 'General Member',
        motivation: 'Very excited to join this club!',
        portfolioUrl: 'javascript:alert(1)',
      })
    ).toContain('https://');

    expect(
      validateClubGalleryInput({
        imageUrl: 'https://example.com/highlight.jpg',
        caption: 'Hackathon winners 2026',
      })
    ).toBeNull();

    expect(
      validateClubGalleryInput({
        imageUrl: 'javascript:alert(1)',
        caption: 'Bad photo',
      })
    ).toContain('valid photo');
  });

  it('exports club member roster to properly escaped CSV', () => {
    const members: ClubMember[] = [
      {
        uid: 'u1',
        fullName: 'Rahman, "Abir"',
        studentId: '231311001',
        batch: '60th',
        semester: '5th',
        section: 'A',
        joinedAt: '2026-05-12T08:00:00Z',
      },
    ];
    const csv = buildMembersCsv('VUWDC', members);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('Club,Full Name,Student ID,Batch,Semester,Section,Joined Date');
    expect(lines[1]).toBe('VUWDC,"Rahman, ""Abir""",231311001,60th,5th,A,2026-05-12');
  });
});
