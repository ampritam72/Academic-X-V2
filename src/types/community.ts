/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const STUDENT_POST_CATEGORIES = [
  'Help',
  'Inquiry',
  'Lost & Found',
  'Suggestions',
  'Buy/Sell',
  'Tuition/Team',
] as const;

export type StudentPostCategory = (typeof STUDENT_POST_CATEGORIES)[number];

export type StudentPostStatus = 'open' | 'solved' | 'found';

export type CommunityAuthorRole = 'Student' | 'CR' | 'Club Leader' | 'Admin';

export interface StudentPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorBatch: string;
  authorRole: CommunityAuthorRole;
  category: StudentPostCategory;
  title: string;
  content: string;
  imageUrl: string;
  contactInfo: string;
  status: StudentPostStatus;
  isPinned: boolean;
  likedBy: string[];
  likeCount: number;
  commentCount: number;
  bestCommentId: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface StudentPostInput {
  category: StudentPostCategory;
  title: string;
  content: string;
  imageUrl?: string;
  contactInfo?: string;
}

export interface StudentPostComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorBatch: string;
  authorRole: CommunityAuthorRole;
  text: string;
  createdAt?: any;
}

export const JOB_TYPES = [
  'Internship',
  'Full-Time',
  'Part-Time',
  'Remote',
  'Campus Ambassador',
  'Freelance',
] as const;

export type JobType = (typeof JOB_TYPES)[number];

export const WORK_MODES = ['On-site', 'Remote', 'Hybrid'] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export type JobPostStatus = 'approved' | 'pending';

export interface JobPost {
  id: string;
  role: string;
  company: string;
  jobType: JobType;
  workMode: WorkMode;
  location: string;
  salary: string;
  deadline: string; // YYYY-MM-DD or ''
  skills: string[];
  description: string;
  requirements: string;
  applyUrl: string;
  applyEmail: string;
  imageUrl: string;
  status: JobPostStatus;
  isVerified: boolean;
  isPinned: boolean;
  authorId: string;
  authorName: string;
  authorRole: CommunityAuthorRole;
  createdAt?: any;
  updatedAt?: any;
}

export interface JobPostInput {
  role: string;
  company: string;
  jobType: JobType;
  workMode: WorkMode;
  location: string;
  salary: string;
  deadline: string;
  skills: string[];
  description: string;
  requirements: string;
  applyUrl: string;
  applyEmail: string;
  imageUrl?: string;
}

export interface PostReport {
  id: string;
  targetType: 'student_post' | 'job_post';
  targetId: string;
  targetTitle: string;
  reason: string;
  reportedBy: string;
  reporterName: string;
  status: 'open' | 'resolved';
  createdAt?: any;
}

export function resolvePrimaryAuthorRole(roles?: string[]): CommunityAuthorRole {
  if (!roles || roles.length === 0) return 'Student';
  if (roles.includes('Admin')) return 'Admin';
  if (roles.includes('CR')) return 'CR';
  if (roles.includes('Club Leader')) return 'Club Leader';
  return 'Student';
}

export function formatRelativeTime(timestamp: any): string {
  if (!timestamp) return 'Just now';
  let ms = 0;
  if (typeof timestamp?.toMillis === 'function') {
    ms = timestamp.toMillis();
  } else if (typeof timestamp?.seconds === 'number') {
    ms = timestamp.seconds * 1000;
  } else if (typeof timestamp === 'number') {
    ms = timestamp;
  } else {
    const parsed = Date.parse(String(timestamp));
    ms = Number.isNaN(parsed) ? 0 : parsed;
  }
  if (!ms) return 'Just now';

  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function getDeadlineStatus(
  deadlineIso: string,
  todayIso: string
): { expired: boolean; label: string; urgent: boolean } {
  const clean = (deadlineIso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    return { expired: false, label: 'Open until filled', urgent: false };
  }
  const [dy, dm, dd] = clean.split('-').map(Number);
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const dUtc = Date.UTC(dy, dm - 1, dd);
  const tUtc = Date.UTC(ty, tm - 1, td);
  const daysLeft = Math.round((dUtc - tUtc) / 86400000);

  if (daysLeft < 0) {
    return { expired: true, label: 'Expired', urgent: false };
  }
  if (daysLeft === 0) {
    return { expired: false, label: 'Ends today', urgent: true };
  }
  if (daysLeft === 1) {
    return { expired: false, label: '1 day left', urgent: true };
  }
  if (daysLeft <= 4) {
    return { expired: false, label: `${daysLeft} days left`, urgent: true };
  }
  const formatted = new Date(dUtc).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
  return { expired: false, label: `Due ${formatted}`, urgent: false };
}

export function parseSkillsList(raw: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim().slice(0, 32);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= 12) break;
  }
  return result;
}

export function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  if (!trimmed) return true;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed) && trimmed.length <= 160;
}

export function validateStudentPostInput(input: StudentPostInput): string | null {
  if (!STUDENT_POST_CATEGORIES.includes(input.category)) {
    return 'Please select a valid post category.';
  }
  const title = input.title.trim();
  if (title.length < 2 || title.length > 160) {
    return 'Title must be between 2 and 160 characters.';
  }
  const content = input.content.trim();
  if (content.length < 5 || content.length > 4000) {
    return 'Post details must be between 5 and 4000 characters.';
  }
  if (input.contactInfo && input.contactInfo.trim().length > 160) {
    return 'Contact details must be 160 characters or fewer.';
  }
  return null;
}

export function validateJobPostInput(input: JobPostInput): string | null {
  const role = input.role.trim();
  if (role.length < 2 || role.length > 160) {
    return 'Job role must be between 2 and 160 characters.';
  }
  const company = input.company.trim();
  if (company.length < 2 || company.length > 120) {
    return 'Company or organization name must be between 2 and 120 characters.';
  }
  if (!JOB_TYPES.includes(input.jobType)) {
    return 'Please choose a valid job type.';
  }
  if (!WORK_MODES.includes(input.workMode)) {
    return 'Please choose a valid work mode.';
  }
  const desc = input.description.trim();
  if (desc.length < 10 || desc.length > 4000) {
    return 'Role description must be at least 10 characters.';
  }
  const reqs = input.requirements.trim();
  if (reqs.length < 5 || reqs.length > 3000) {
    return 'Please include key requirements (at least 5 characters).';
  }
  if (input.deadline.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(input.deadline.trim())) {
    return 'Deadline must be a valid YYYY-MM-DD date.';
  }
  const applyUrl = input.applyUrl.trim();
  const applyEmail = input.applyEmail.trim();
  if (!applyUrl && !applyEmail) {
    return 'Provide either an Apply URL or an HR / Application email.';
  }
  if (applyUrl && !/^https?:\/\/.+/i.test(applyUrl)) {
    return 'Apply URL must start with https:// or http://.';
  }
  if (applyEmail && !isValidEmailAddress(applyEmail)) {
    return 'Please enter a valid application email address.';
  }
  return null;
}
