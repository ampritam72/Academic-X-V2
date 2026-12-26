/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'Student' | 'CR' | 'Club Leader' | 'Admin';

export interface UserProfile {
  id: string;
  studentId: string;
  fullName: string;
  email: string;
  roles: UserRole[];
  batch?: string;
  section?: string;
  semester?: string;
  department?: string;
  phone?: string;
  cgpa?: number;
  avatarUrl?: string;
  streakDays?: number;
  savedNotesCount?: number;
  points?: number;
  lastActiveDate?: string;
  myClubs?: string[];
}

export type ScreenId = 
  | 'splash'
  | 'login'
  | 'register'
  | 'home'
  | 'study'
  | 'clubs'
  | 'chat'
  | 'profile'
  | 'slide-analyzer'
  | 'code-explainer'
  | 'cgpa-calculator'
  | 'all-slides'
  | 'routine'
  | 'paper-finder'
  | 'lr-cover'
  | 'notices'
  | 'smart-study'
  | 'smart-navigation'
  | 'resume-builder';

export type ClubEventCategory =
  | 'Workshop'
  | 'Seminar'
  | 'Contest'
  | 'Meetup'
  | 'Recruitment'
  | 'Tournament'
  | 'General';

export interface ClubEvent {
  id: string;
  clubId: string;
  clubName: string;
  title: string;
  description: string;
  date: string; // ISO or YYYY-MM-DDTHH:mm
  location: string;
  imageUrl?: string;
  type: 'Upcoming' | 'Previous';
  category?: ClubEventCategory;
  registrationUrl?: string;
  deadline?: string;
  details?: string;
  guests?: string[];
  interestedUids?: string[];
  authorUid?: string;
}

export interface ClubCommitteeMember {
  name: string;
  role: string;
  batch?: string;
  imageUrl?: string;
}

export interface ClubMember {
  uid: string;
  fullName: string;
  studentId?: string;
  batch?: string;
  semester?: string;
  section?: string;
  avatarUrl?: string;
  joinedAt?: any;
}

export type ClubAnnouncementCategory =
  | 'Announcement'
  | 'Recruitment'
  | 'Workshop'
  | 'Achievement'
  | 'Notice';

export type ClubReactionKey = 'thumbsUp' | 'fire' | 'celebrate';

export interface ClubAnnouncementReactions {
  thumbsUp?: string[];
  fire?: string[];
  celebrate?: string[];
}

export interface ClubAnnouncement {
  id: string;
  clubId: string;
  clubName: string;
  title: string;
  content: string;
  category: ClubAnnouncementCategory;
  imageUrl?: string;
  linkUrl?: string;
  pinned?: boolean;
  reactions?: ClubAnnouncementReactions;
  authorUid: string;
  authorName: string;
  authorRole?: string;
  createdAt?: any;
  updatedAt?: any;
}

export type ClubGalleryTag = 'Workshop' | 'Event' | 'Achievement' | 'Team' | 'Campus';

export interface ClubGalleryPhoto {
  id: string;
  clubId: string;
  imageUrl: string;
  caption: string;
  tag: ClubGalleryTag;
  authorUid: string;
  authorName: string;
  createdAt?: any;
}

export type ClubApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface ClubApplication {
  id: string;
  uid: string;
  clubId: string;
  clubName: string;
  fullName: string;
  studentId?: string;
  batch?: string;
  semester?: string;
  avatarUrl?: string;
  preferredRole: string;
  skills: string;
  motivation: string;
  portfolioUrl?: string;
  status: ClubApplicationStatus;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface Club {
  id: string;
  name: string;
  description: string;
  about?: string;
  category?: string;
  tags?: string[];
  iconColor: string;
  bannerUrl?: string;
  logoUrl?: string;
  mentor?: {
    name: string;
    designation: string;
    imageUrl?: string;
  };
  leader?: {
    name: string;
    role: string; // CA/CD/President
    imageUrl?: string;
    leaderUid?: string;
  };
  leaderUid?: string;
  committee?: ClubCommitteeMember[];
  fbPageUrl?: string;
  websiteUrl?: string;
  communityLinkUrl?: string;
  contactEmail?: string;
  foundedYear?: string;
  recruitmentOpen?: boolean;
  recruitmentUrl?: string;
  memberCount?: number;
}

export interface ClubFeedPost {
  id: string;
  clubId?: string;
  clubName?: string;
  clubLogoUrl?: string;
  text: string;
  imageUrl?: string;
  postUrl: string;
  publishedAt?: string;
  publishedAtMs?: number;
  reactionsCount?: number;
  commentsCount?: number;
  sharesCount?: number;
}

export interface ClubFbSyncMeta {
  clubId: string;
  lastSyncedAtMs: number;
  lastPostDate?: string;
  lastPostMs?: number;
  sourceUrl?: string;
  lastStatus: 'ok' | 'empty' | 'error';
  lastCount?: number;
  updatedBy: string;
}


