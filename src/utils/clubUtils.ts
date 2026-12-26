/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  Club,
  ClubAnnouncementCategory,
  ClubCommitteeMember,
  ClubEvent,
  ClubEventCategory,
  ClubGalleryTag,
  ClubMember,
  UserProfile,
} from '../types';
import { getDhakaNowParts, isValidSafeExternalUrl, isSafeImageUrl } from './academicUtils';

export type ClubCoverPattern = 'grid' | 'circuit' | 'nodes' | 'rings' | 'waves';
export type ClubSortOption = 'popular' | 'recruiting' | 'active' | 'az';

export interface ClubMeta {
  category: string;
  tags: string[];
  bannerGradient: string;
  monogram: string;
  pattern: ClubCoverPattern;
}

export const CLUB_CATEGORIES = [
  'All',
  'Technology',
  'Robotics & AI',
  'Competitive Coding',
  'Research',
  'Sports & Fitness',
  'Science & Tech',
  'Entrepreneurship',
  'Mobile Apps',
  'IT & Industry',
  'Community',
] as const;

export const CLUB_EVENT_CATEGORIES: ClubEventCategory[] = [
  'Workshop',
  'Seminar',
  'Contest',
  'Meetup',
  'Recruitment',
  'Tournament',
  'General',
];

export const CLUB_ANNOUNCEMENT_CATEGORIES: ClubAnnouncementCategory[] = [
  'Announcement',
  'Recruitment',
  'Workshop',
  'Achievement',
  'Notice',
];

export const CLUB_GALLERY_TAGS: ClubGalleryTag[] = [
  'Workshop',
  'Event',
  'Achievement',
  'Team',
  'Campus',
];

export const CLUB_APPLICATION_ROLES = [
  'General Member',
  'Executive Member',
  'Technical / Dev Team',
  'Design & Media',
  'Event Operations',
  'Content & PR',
] as const;

export const CLUB_METADATA: Record<string, ClubMeta> = {
  '1': {
    category: 'Technology',
    tags: ['Applied Computing', 'Web & App', 'Workshops'],
    bannerGradient: 'from-[#0D3A9C] via-[#1A64F0] to-[#2B7BFF]',
    monogram: 'ACC',
    pattern: 'grid',
  },
  '2': {
    category: 'Sports & Fitness',
    tags: ['Football', 'Cricket', 'Tournament'],
    bannerGradient: 'from-[#065F46] via-[#059669] to-[#10B981]',
    monogram: 'CSES',
    pattern: 'waves',
  },
  '3': {
    category: 'Robotics & AI',
    tags: ['Hardware', 'AI', 'Automation'],
    bannerGradient: 'from-[#0C2D75] via-[#1552D4] to-[#0284C7]',
    monogram: 'RSVU',
    pattern: 'circuit',
  },
  '4': {
    category: 'Community',
    tags: ['Volunteering', 'Education', 'Social'],
    bannerGradient: 'from-[#9F1239] via-[#E11D48] to-[#F43F5E]',
    monogram: 'CS',
    pattern: 'rings',
  },
  '5': {
    category: 'Competitive Coding',
    tags: ['Algorithms', 'ICPC', 'Workshops'],
    bannerGradient: 'from-[#0B235A] via-[#134AC0] to-[#1A64F0]',
    monogram: 'VUPC',
    pattern: 'circuit',
  },
  '6': {
    category: 'Research',
    tags: ['Papers', 'Thesis', 'Innovation'],
    bannerGradient: 'from-[#0A296B] via-[#1552D4] to-[#2563EB]',
    monogram: 'VURC',
    pattern: 'nodes',
  },
  '7': {
    category: 'Science & Tech',
    tags: ['Science Fair', 'Projects', 'Talks'],
    bannerGradient: 'from-[#0B2D6E] via-[#1A64F0] to-[#3B82F6]',
    monogram: 'VUSC',
    pattern: 'nodes',
  },
  '8': {
    category: 'Entrepreneurship',
    tags: ['Startups', 'Pitching', 'Impact'],
    bannerGradient: 'from-[#102A63] via-[#1D4ED8] to-[#2B7BFF]',
    monogram: 'HPVU',
    pattern: 'rings',
  },
  '9': {
    category: 'Mobile Apps',
    tags: ['App Dev', 'Mentorship', 'Launch'],
    bannerGradient: 'from-[#0D367F] via-[#1A64F0] to-[#0284C7]',
    monogram: 'BDA',
    pattern: 'grid',
  },
  '10': {
    category: 'IT & Industry',
    tags: ['Networking', 'Careers', 'Tech Talks'],
    bannerGradient: 'from-[#0F2C6B] via-[#1555D4] to-[#2563EB]',
    monogram: 'BSF',
    pattern: 'waves',
  },
  '11': {
    category: 'Community',
    tags: ['Alumni', 'Networking', 'Mentorship'],
    bannerGradient: 'from-[#0B2264] via-[#1552D4] to-[#0284C7]',
    monogram: 'CSEAA',
    pattern: 'nodes',
  },
};

export const INITIAL_CLUBS: Club[] = [
  {
    id: '1',
    name: 'CSE Applied Computing Club (CSE ACC)',
    description: 'Empowering students through applied computing, web & software engineering projects.',
    about:
      'CSE Applied Computing Club (CSE ACC) brings together builders and problem-solvers to master practical software engineering, full-stack web & app development, AI applications, and hands-on workshops.',
    category: 'Technology',
    tags: ['Applied Computing', 'Web & App', 'Workshops'],
    iconColor: 'bg-[#EBF3FF] text-[#1A64F0]',
    bannerUrl: '',
    logoUrl: '',
    fbPageUrl: 'https://www.facebook.com/cse.acc.vu.0',
    leader: { name: 'Sabbir Hossain Refat', role: 'CD', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Md. Nour Noby', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2021',
  },
  {
    id: '2',
    name: 'CSE Sports Club',
    description: 'Promoting physical activities and organizing sports events.',
    about:
      'The CSE Sports Club brings students together through inter-semester football, cricket, badminton, and indoor tournaments while promoting campus fitness and team spirit.',
    category: 'Sports & Fitness',
    tags: ['Football', 'Cricket', 'Tournament'],
    iconColor: 'bg-emerald-100 text-emerald-600',
    bannerUrl: '/assets/images/banner.csesc.webp',
    logoUrl: '/assets/images/logo.csesc.png',
    fbPageUrl: 'https://www.facebook.com/cse.sc.vu/',
    leader: { name: 'Abu Raihan Kawsar', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Md. Nour Noby', designation: 'Club Advisor', imageUrl: '' },
    foundedYear: '2019',
  },
  {
    id: '3',
    name: 'Robotics Society, Varendra University (RSVU)',
    description: 'Innovating the future through robotics and automation.',
    about:
      'RSVU is the home for hardware builders, embedded engineers, and AI enthusiasts at Varendra University. We build line-followers, autonomous rovers, IoT prototypes, and compete nationwide.',
    category: 'Robotics & AI',
    tags: ['Hardware', 'AI', 'Automation'],
    iconColor: 'bg-[#EBF3FF] text-[#1A64F0]',
    bannerUrl: '/assets/images/banner.rsvu.webp',
    logoUrl: '/assets/images/logo.rsvu.png',
    fbPageUrl: 'https://www.facebook.com/robotics.society.vu',
    leader: { name: 'Mobashshir Shahriar Arnab', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Alamin Hossain Pappu', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2018',
  },
  {
    id: '4',
    name: 'Chhotto Swapna',
    description: 'Empowering dreams and creating opportunities for all.',
    about:
      'Working towards a brighter future for underprivileged children and our community through weekend teaching drives, charity campaigns, and student volunteer programs.',
    category: 'Community',
    tags: ['Volunteering', 'Education', 'Social'],
    iconColor: 'bg-rose-100 text-rose-600',
    bannerUrl: '',
    logoUrl: '',
    leader: { name: 'Nur A Zannat Puli', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Umme Salma Nahida', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2019',
  },
  {
    id: '5',
    name: 'Varendra University Programming Club (VUPC)',
    description: 'Coding the future, one algorithm at a time.',
    about:
      'VUPC fosters competitive programming and algorithmic problem-solving through weekly training sessions, mock ICPC contests, senior mentorship, and national contest preparation.',
    category: 'Competitive Coding',
    tags: ['Algorithms', 'ICPC', 'Workshops'],
    iconColor: 'bg-[#EBF3FF] text-[#134AC0]',
    bannerUrl: '',
    logoUrl: '',
    fbPageUrl: 'https://www.facebook.com/people/Varendra-University-Programming-Club/61576290690283/',
    leader: { name: 'Iskiak Ahmed', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Tanveer Ahmed Likhon', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2017',
  },
  {
    id: '6',
    name: 'Varendra University Research Club (VURC)',
    description: 'Fostering a culture of academic and applied research.',
    about:
      'A collaborative platform for students and faculty to publish IEEE/Scopus papers, practice thesis methodology, explore machine learning & systems research, and attend research seminars.',
    category: 'Research',
    tags: ['Papers', 'Thesis', 'Innovation'],
    iconColor: 'bg-[#EBF3FF] text-[#1552D4]',
    bannerUrl: '',
    logoUrl: '',
    fbPageUrl: 'https://www.facebook.com/vurclub/',
    leader: { name: 'Sadekatul Shihab', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Dr. A.H.M. Rahmatullah Imon', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2020',
  },
  {
    id: '7',
    name: 'Varendra University Science Club (VUSC)',
    description: 'Exploring the wonders of science and its applications.',
    about:
      'VUSC spreads scientific curiosity across campus through annual science fairs, hands-on engineering showcases, symposiums, and interdisciplinary project exhibitions.',
    category: 'Science & Tech',
    tags: ['Science Fair', 'Projects', 'Talks'],
    iconColor: 'bg-[#EBF3FF] text-[#1A64F0]',
    bannerUrl: '/assets/images/banner.vusc.webp',
    logoUrl: '/assets/images/logo.vusc.png',
    fbPageUrl: 'https://www.facebook.com/people/Varendra-University-Science-Club-VUSC/61562186162655/',
    leader: { name: 'Mobashshir Shahriar Arnab', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Umme Salma Nahida', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2019',
  },
  {
    id: '8',
    name: 'Hult Prize at Varendra University',
    description: 'Leading a generation to change the world.',
    about:
      'Organizing the annual Hult Prize on-campus competition to challenge VU students to build high-impact social startups, pitch to industry judges, and represent VU globally.',
    category: 'Entrepreneurship',
    tags: ['Startups', 'Pitching', 'Impact'],
    iconColor: 'bg-[#EBF3FF] text-[#1555D4]',
    bannerUrl: '/assets/images/banner.hpvu.webp',
    logoUrl: '/assets/images/logo.hpvu.png',
    fbPageUrl: 'https://www.facebook.com/HultPrizeVU',
    leader: { name: 'Md. Sohel Parvez', role: 'Campus Director', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Zuairia Raisa Bintay Makin', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2019',
  },
  {
    id: '9',
    name: 'BDapps Varendra University Chapter',
    description: 'Creating the next big mobile applications.',
    about:
      'A vibrant chapter for student developers to build, launch, and monetize mobile and digital services using BDapps APIs, developer bootcamps, and hands-on mentorship.',
    category: 'Mobile Apps',
    tags: ['App Dev', 'Mentorship', 'Launch'],
    iconColor: 'bg-[#EBF3FF] text-[#1A64F0]',
    bannerUrl: '/assets/images/banner.bdapps.webp',
    logoUrl: '/assets/images/logo.bdapps.png',
    fbPageUrl: 'https://www.facebook.com/bdappsvu',
    leader: { name: 'Farhan Ahmed', role: 'Campus Ambassador', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Mafikul Islam', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2020',
  },
  {
    id: '10',
    name: 'BASIS Students’ Forum – Varendra University Chapter',
    description: 'Bridging the gap between academia and the IT industry.',
    about:
      'Empowering VU CSE students with industry-ready skills, tech career talks, software firm networking, and direct mentorship from Bangladesh IT industry leaders.',
    category: 'IT & Industry',
    tags: ['Networking', 'Careers', 'Tech Talks'],
    iconColor: 'bg-[#EBF3FF] text-[#134AC0]',
    bannerUrl: '/assets/images/banner.basis.webp',
    logoUrl: '/assets/images/logo.basis.png',
    fbPageUrl: 'https://www.facebook.com/BSFVUchapter',
    leader: { name: 'Md. Manowar Hossain Saykat', role: 'Lead', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Md. Nour Noby', designation: 'Club Mentor', imageUrl: '' },
    foundedYear: '2020',
  },
  {
    id: '11',
    name: 'CSE Alumni Association (CSEAA)',
    description: 'Connecting Varendra University CSE graduates, students, and industry mentors.',
    about:
      'The CSE Alumni Association (CSEAA) builds a lifelong bridge between Varendra University CSE alumni and current students through career guidance, mentorship programs, networking meetups, and community initiatives.',
    category: 'Community',
    tags: ['Alumni', 'Networking', 'Mentorship'],
    iconColor: 'bg-[#EBF3FF] text-[#1A64F0]',
    bannerUrl: '',
    logoUrl: '',
    fbPageUrl: 'https://www.facebook.com/vucseaa',
    foundedYear: '2020',
  },
];

export function deriveClubMonogram(name: string): string {
  const parenMatch = name.match(/\(([A-Za-z0-9]{2,5})\)/);
  if (parenMatch) return parenMatch[1].toUpperCase();
  const words = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['of', 'at', 'the', 'and', 'for'].includes(w.toLowerCase()));
  if (words.length >= 2) {
    return words
      .slice(0, 3)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  }
  return (words[0] || 'VU').slice(0, 3).toUpperCase();
}

export function getClubMeta(club: Club): ClubMeta {
  const fallback = CLUB_METADATA[club.id] || {
    category: 'Campus Club',
    tags: ['Community', 'Events'],
    bannerGradient: 'from-[#0D367F] via-[#1A64F0] to-[#2B7BFF]',
    monogram: deriveClubMonogram(club.name),
    pattern: 'grid' as ClubCoverPattern,
  };
  return {
    category: club.category?.trim() || fallback.category,
    tags: Array.isArray(club.tags) && club.tags.length > 0 ? club.tags : fallback.tags,
    bannerGradient: fallback.bannerGradient,
    monogram: fallback.monogram || deriveClubMonogram(club.name),
    pattern: fallback.pattern,
  };
}

export function normalizeClubTags(raw: string | string[]): string[] {
  const parts = Array.isArray(raw) ? raw : raw.split(/[,|#\n]/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const clean = part.trim().slice(0, 28);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

export function sanitizeCommitteeMembers(members: ClubCommitteeMember[]): ClubCommitteeMember[] {
  return members
    .map((m) => ({
      name: String(m.name || '').trim().slice(0, 100),
      role: String(m.role || '').trim().slice(0, 60),
      batch: String(m.batch || '').trim().slice(0, 24),
      imageUrl: isSafeImageUrl(String(m.imageUrl || '').trim())
        ? String(m.imageUrl || '').trim().slice(0, 200000)
        : '',
    }))
    .filter((m) => m.name.length > 0 && m.role.length > 0)
    .slice(0, 20);
}

export interface ParsedClubEventDate {
  valid: boolean;
  dateObj: Date | null;
  dayNum: string;
  monthShort: string;
  dateLabel: string;
  timeLabel: string;
  isoDateStr: string; // YYYY-MM-DD for CalendarContext
  startTime24: string; // HH:mm for CalendarContext
  isUpcoming: boolean;
}

const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function parseClubEventDate(rawDate: string, nowDate: Date = new Date()): ParsedClubEventDate {
  const trimmed = String(rawDate || '').trim();
  if (!trimmed) {
    return {
      valid: false,
      dateObj: null,
      dayNum: '--',
      monthShort: 'TBA',
      dateLabel: 'Date TBA',
      timeLabel: 'Time TBA',
      isoDateStr: getDhakaNowParts(nowDate).dateStr,
      startTime24: '10:00',
      isUpcoming: true,
    };
  }

  const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
  const parsed = isDateOnly ? new Date(`${trimmed}T12:00:00`) : new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return {
      valid: false,
      dateObj: null,
      dayNum: '--',
      monthShort: 'TBA',
      dateLabel: trimmed,
      timeLabel: 'Time TBA',
      isoDateStr: getDhakaNowParts(nowDate).dateStr,
      startTime24: '10:00',
      isUpcoming: true,
    };
  }

  const year = parsed.getFullYear();
  const monthIdx = parsed.getMonth();
  const day = parsed.getDate();
  const mm = String(monthIdx + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const isoDateStr = `${year}-${mm}-${dd}`;

  const hh = String(parsed.getHours()).padStart(2, '0');
  const min = String(parsed.getMinutes()).padStart(2, '0');

  const dateLabel = parsed.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const timeLabel = isDateOnly
    ? 'All Day'
    : parsed.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });

  const todayDhaka = getDhakaNowParts(nowDate).dateStr;
  const isUpcoming = isDateOnly ? isoDateStr >= todayDhaka : parsed.getTime() >= nowDate.getTime();

  return {
    valid: true,
    dateObj: parsed,
    dayNum: dd,
    monthShort: MONTHS_SHORT[monthIdx] || 'TBA',
    dateLabel,
    timeLabel,
    isoDateStr,
    startTime24: isDateOnly ? '10:00' : `${hh}:${min}`,
    isUpcoming,
  };
}

export function isClubLeaderForClub(user: UserProfile | null | undefined, club: Club | null | undefined): boolean {
  if (!user || !club) return false;
  const roles = user.roles || [];
  if (roles.includes('Admin')) return true;
  if (!roles.includes('Club Leader')) return false;
  return club.leaderUid === user.id || club.leader?.leaderUid === user.id;
}

export function validateClubEventInput(input: {
  title: string;
  description: string;
  date: string;
  location: string;
  imageUrl?: string;
  registrationUrl?: string;
}): string | null {
  if (!input.title.trim()) return 'Event title is required.';
  if (!input.description.trim()) return 'Event description is required.';
  if (!input.date.trim()) return 'Event date and time is required.';
  if (!input.location.trim()) return 'Event location / venue is required.';
  if (input.imageUrl && input.imageUrl.trim() && !isSafeImageUrl(input.imageUrl.trim())) {
    return 'Event poster must be a valid https:// image link or uploaded photo.';
  }
  if (input.registrationUrl && input.registrationUrl.trim() && !isValidSafeExternalUrl(input.registrationUrl.trim())) {
    return 'Registration URL must start with https:// or http://.';
  }
  return null;
}

export function validateClubAnnouncementInput(input: {
  title: string;
  content: string;
  imageUrl?: string;
  linkUrl?: string;
}): string | null {
  if (!input.title.trim()) return 'Announcement headline is required.';
  if (!input.content.trim()) return 'Announcement content is required.';
  if (input.imageUrl && input.imageUrl.trim() && !isSafeImageUrl(input.imageUrl.trim())) {
    return 'Attachment photo must be a valid https:// image or uploaded file.';
  }
  if (input.linkUrl && input.linkUrl.trim() && !isValidSafeExternalUrl(input.linkUrl.trim())) {
    return 'Link URL must start with https:// or http://.';
  }
  return null;
}

export function sortClubEvents(events: ClubEvent[], nowDate: Date = new Date()): {
  upcoming: ClubEvent[];
  previous: ClubEvent[];
} {
  const upcoming: ClubEvent[] = [];
  const previous: ClubEvent[] = [];

  for (const ev of events) {
    const parsed = parseClubEventDate(ev.date, nowDate);
    if (parsed.isUpcoming) {
      upcoming.push(ev);
    } else {
      previous.push(ev);
    }
  }

  upcoming.sort((a, b) => {
    const ta = parseClubEventDate(a.date, nowDate).dateObj?.getTime() ?? Number.MAX_SAFE_INTEGER;
    const tb = parseClubEventDate(b.date, nowDate).dateObj?.getTime() ?? Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });

  previous.sort((a, b) => {
    const ta = parseClubEventDate(a.date, nowDate).dateObj?.getTime() ?? 0;
    const tb = parseClubEventDate(b.date, nowDate).dateObj?.getTime() ?? 0;
    return tb - ta;
  });

  return { upcoming, previous };
}

export interface EventCountdownBadge {
  label: string;
  tone: 'live' | 'soon' | 'upcoming' | 'past';
}

export function getEventCountdownBadge(
  rawDate: string,
  nowDate: Date = new Date()
): EventCountdownBadge | null {
  const parsed = parseClubEventDate(rawDate, nowDate);
  if (!parsed.valid || !parsed.dateObj) return null;
  if (!parsed.isUpcoming) {
    return { label: 'Past', tone: 'past' };
  }

  const todayStr = getDhakaNowParts(nowDate).dateStr;
  const tomorrowStr = getDhakaNowParts(nowDate).tomorrowStr;

  if (parsed.isoDateStr === todayStr) {
    return { label: 'Today', tone: 'live' };
  }
  if (parsed.isoDateStr === tomorrowStr) {
    return { label: 'Tomorrow', tone: 'soon' };
  }

  const todayMidnight = Date.parse(`${todayStr}T00:00:00Z`);
  const eventMidnight = Date.parse(`${parsed.isoDateStr}T00:00:00Z`);
  const diffDays = Math.max(1, Math.round((eventMidnight - todayMidnight) / (24 * 60 * 60 * 1000)));
  if (diffDays <= 7) {
    return { label: `In ${diffDays}d`, tone: 'soon' };
  }
  return { label: `In ${diffDays}d`, tone: 'upcoming' };
}

export function sortClubsList(
  clubs: Club[],
  sortBy: ClubSortOption,
  upcomingCountByClub: Record<string, number> = {}
): Club[] {
  const copy = [...clubs];
  if (sortBy === 'az') {
    return copy.sort((a, b) => a.name.localeCompare(b.name));
  }
  if (sortBy === 'recruiting') {
    return copy.sort((a, b) => {
      const recDiff = Number(Boolean(b.recruitmentOpen)) - Number(Boolean(a.recruitmentOpen));
      if (recDiff !== 0) return recDiff;
      const memDiff = (b.memberCount || 0) - (a.memberCount || 0);
      if (memDiff !== 0) return memDiff;
      return a.name.localeCompare(b.name);
    });
  }
  if (sortBy === 'active') {
    return copy.sort((a, b) => {
      const evDiff = (upcomingCountByClub[b.id] || 0) - (upcomingCountByClub[a.id] || 0);
      if (evDiff !== 0) return evDiff;
      const memDiff = (b.memberCount || 0) - (a.memberCount || 0);
      if (memDiff !== 0) return memDiff;
      return a.name.localeCompare(b.name);
    });
  }
  // default: popular (members desc -> upcoming events -> A-Z)
  return copy.sort((a, b) => {
    const memDiff = (b.memberCount || 0) - (a.memberCount || 0);
    if (memDiff !== 0) return memDiff;
    const evDiff = (upcomingCountByClub[b.id] || 0) - (upcomingCountByClub[a.id] || 0);
    if (evDiff !== 0) return evDiff;
    return a.name.localeCompare(b.name);
  });
}

export function validateClubApplicationInput(input: {
  preferredRole: string;
  motivation: string;
  portfolioUrl?: string;
}): string | null {
  if (!input.preferredRole.trim()) return 'Please choose a preferred role or track.';
  if (input.motivation.trim().length < 5) {
    return 'Please write a short note (at least 5 characters) about why you want to join.';
  }
  if (input.portfolioUrl && input.portfolioUrl.trim() && !isValidSafeExternalUrl(input.portfolioUrl.trim())) {
    return 'Portfolio / GitHub URL must start with https:// or http://.';
  }
  return null;
}

export function validateClubGalleryInput(input: {
  imageUrl: string;
  caption: string;
}): string | null {
  if (!input.imageUrl.trim() || !isSafeImageUrl(input.imageUrl.trim())) {
    return 'Please upload a valid photo or paste an https:// image URL.';
  }
  if (!input.caption.trim()) {
    return 'Please add a short caption for this highlight photo.';
  }
  return null;
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '').replace(/"/g, '""');
  return /[",\r\n]/.test(safe) ? `"${safe}"` : safe;
}

export function buildMembersCsv(clubName: string, members: ClubMember[]): string {
  const header = ['Club', 'Full Name', 'Student ID', 'Batch', 'Semester', 'Section', 'Joined Date'];
  const rows = members.map((m) => {
    let joinedStr = '';
    if (m.joinedAt) {
      const d = typeof m.joinedAt?.toDate === 'function' ? m.joinedAt.toDate() : new Date(m.joinedAt);
      if (!Number.isNaN(d.getTime())) joinedStr = d.toISOString().slice(0, 10);
    }
    return [
      clubName,
      m.fullName || '',
      m.studentId || '',
      m.batch || '',
      m.semester || '',
      m.section || '',
      joinedStr,
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  return [header.join(','), ...rows].join('\n');
}
