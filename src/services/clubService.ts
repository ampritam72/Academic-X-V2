/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { getCacheData, setCacheData } from '../lib/cacheDB';
import { recordAuditLog } from '../lib/roleService';
import type {
  Club,
  ClubAnnouncement,
  ClubAnnouncementCategory,
  ClubAnnouncementReactions,
  ClubApplication,
  ClubApplicationStatus,
  ClubCommitteeMember,
  ClubEvent,
  ClubEventCategory,
  ClubGalleryPhoto,
  ClubGalleryTag,
  ClubMember,
  ClubReactionKey,
  UserProfile,
} from '../types';
import { isValidSafeExternalUrl, isSafeImageUrl } from '../utils/academicUtils';
import {
  INITIAL_CLUBS,
  normalizeClubTags,
  parseClubEventDate,
  sanitizeCommitteeMembers,
} from '../utils/clubUtils';

export const CLUBS_CACHE_KEY = 'clubzone_clubs_v3';
export const CLUBS_IDS_CACHE_KEY = 'clubzone_firestore_ids_v2';
export const EVENTS_CACHE_KEY = 'clubzone_events_v2';

export interface ClubsSyncSnapshot {
  clubs: Club[];
  firestoreIds: Set<string>;
  eventsMap: Record<string, ClubEvent[]>;
}

export interface AssignableStudentOption {
  uid: string;
  fullName: string;
  studentId?: string;
  batch?: string;
  semester?: string;
  avatarUrl?: string;
  roles?: string[];
}

export async function fetchClubsAndEvents(forceRefresh = false): Promise<ClubsSyncSnapshot> {
  if (!forceRefresh) {
    const [cachedClubs, cachedIds, cachedEvents] = await Promise.all([
      getCacheData<Club[]>(CLUBS_CACHE_KEY, { maxAgeMs: 5 * 60 * 1000 }),
      getCacheData<string[]>(CLUBS_IDS_CACHE_KEY, { maxAgeMs: 5 * 60 * 1000 }),
      getCacheData<Record<string, ClubEvent[]>>(EVENTS_CACHE_KEY, { maxAgeMs: 5 * 60 * 1000 }),
    ]);
    if (cachedClubs && cachedClubs.length > 0 && cachedIds !== null) {
      return {
        clubs: cachedClubs,
        firestoreIds: new Set(cachedIds),
        eventsMap: cachedEvents || {},
      };
    }
  }

  try {
    const snapshot = await getDocs(query(collection(db, 'clubs'), limit(40)));
    const clubsData = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Club));
    const nextIds = new Set(clubsData.map((c) => c.id));

    const mergedClubs = [...INITIAL_CLUBS];
    clubsData.forEach((cloudClub) => {
      const index = mergedClubs.findIndex((c) => c.id === cloudClub.id);
      if (index !== -1) {
        mergedClubs[index] = { ...mergedClubs[index], ...cloudClub };
      } else {
        mergedClubs.push(cloudClub);
      }
    });

    const nextEventsMap: Record<string, ClubEvent[]> = {};
    const clubIdsToFetch = Array.from(nextIds);
    if (clubIdsToFetch.length > 0) {
      await Promise.allSettled(
        clubIdsToFetch.map(async (clubId) => {
          const evSnap = await getDocs(query(collection(db, 'clubs', clubId, 'events'), limit(30)));
          nextEventsMap[clubId] = evSnap.docs.map((d) => ({
            id: d.id,
            clubId,
            ...(d.data() as Omit<ClubEvent, 'id' | 'clubId'>),
          }));
        })
      );
    }

    await Promise.all([
      setCacheData(CLUBS_CACHE_KEY, mergedClubs),
      setCacheData(CLUBS_IDS_CACHE_KEY, Array.from(nextIds)),
      setCacheData(EVENTS_CACHE_KEY, nextEventsMap),
    ]);

    return {
      clubs: mergedClubs,
      firestoreIds: nextIds,
      eventsMap: nextEventsMap,
    };
  } catch (error) {
    handleFirestoreError(error, 'list', 'clubs');
    throw error;
  }
}

export async function updateCachedEventsMap(eventsMap: Record<string, ClubEvent[]>): Promise<void> {
  try {
    await setCacheData(EVENTS_CACHE_KEY, eventsMap);
  } catch {
    // Non-fatal cache write failure
  }
}

export async function updateCachedClubs(clubs: Club[]): Promise<void> {
  try {
    await setCacheData(CLUBS_CACHE_KEY, clubs);
  } catch {
    // Non-fatal cache write failure
  }
}

export function buildFirestoreClubPayload(
  base: Club,
  draft: Partial<Club>,
  isAdmin: boolean
): Record<string, any> {
  const rawBannerUrl = String(draft.bannerUrl ?? base.bannerUrl ?? '').trim();
  const rawLogoUrl = String(draft.logoUrl ?? base.logoUrl ?? '').trim();
  const rawFbUrl = String(draft.fbPageUrl ?? base.fbPageUrl ?? '').trim();
  const rawWebUrl = String(draft.websiteUrl ?? base.websiteUrl ?? '').trim();
  const rawCommUrl = String(draft.communityLinkUrl ?? base.communityLinkUrl ?? '').trim();
  const rawRecruitUrl = String(draft.recruitmentUrl ?? base.recruitmentUrl ?? '').trim();

  if (rawBannerUrl && !isSafeImageUrl(rawBannerUrl)) {
    throw new Error('Banner URL must be a valid https:// image link or uploaded photo.');
  }
  if (rawLogoUrl && !isSafeImageUrl(rawLogoUrl)) {
    throw new Error('Logo URL must be a valid https:// image link or uploaded photo.');
  }
  if (rawFbUrl && !isValidSafeExternalUrl(rawFbUrl)) {
    throw new Error('Facebook URL must start with https:// or http://.');
  }
  if (rawWebUrl && !isValidSafeExternalUrl(rawWebUrl)) {
    throw new Error('Website URL must start with https:// or http://.');
  }
  if (rawCommUrl && !isValidSafeExternalUrl(rawCommUrl)) {
    throw new Error('Community Group URL must start with https:// or http://.');
  }
  if (rawRecruitUrl && !isValidSafeExternalUrl(rawRecruitUrl)) {
    throw new Error('Recruitment Apply URL must start with https:// or http://.');
  }

  const mentorSource = draft.mentor ?? base.mentor ?? { name: '', designation: '', imageUrl: '' };
  const mentorImg = String(mentorSource.imageUrl || '').trim();
  if (mentorImg && !isSafeImageUrl(mentorImg)) {
    throw new Error('Mentor photo must be a valid https:// image or uploaded file.');
  }

  const tags = normalizeClubTags(draft.tags ?? base.tags ?? []);
  const committee = sanitizeCommitteeMembers(draft.committee ?? base.committee ?? []);

  const payload: Record<string, any> = {
    name: String(draft.name ?? base.name).trim().slice(0, 120) || base.name,
    description: String(draft.description ?? base.description).trim().slice(0, 1000) || base.description,
    about: String(draft.about ?? base.about ?? '').trim().slice(0, 5000),
    category: String(draft.category ?? base.category ?? 'Campus Club').trim().slice(0, 60),
    tags,
    bannerUrl: rawBannerUrl.slice(0, 200000),
    logoUrl: rawLogoUrl.slice(0, 200000),
    mentor: {
      name: String(mentorSource.name || '').trim().slice(0, 120),
      designation: String(mentorSource.designation || 'Club Mentor').trim().slice(0, 80),
      imageUrl: mentorImg.slice(0, 200000),
    },
    committee,
    fbPageUrl: rawFbUrl.slice(0, 1000),
    websiteUrl: rawWebUrl.slice(0, 1000),
    communityLinkUrl: rawCommUrl.slice(0, 1000),
    contactEmail: String(draft.contactEmail ?? base.contactEmail ?? '').trim().slice(0, 140),
    foundedYear: String(draft.foundedYear ?? base.foundedYear ?? '').trim().slice(0, 16),
    recruitmentOpen: Boolean(draft.recruitmentOpen ?? base.recruitmentOpen ?? false),
    recruitmentUrl: rawRecruitUrl.slice(0, 1000),
    updatedAt: serverTimestamp(),
  };

  if (isAdmin) {
    const leaderSource = draft.leader ?? base.leader ?? { name: '', role: 'President', imageUrl: '' };
    const leaderImg = String(leaderSource.imageUrl || '').trim();
    if (leaderImg && !isSafeImageUrl(leaderImg)) {
      throw new Error('Leader photo must be a valid https:// image or uploaded file.');
    }
    const resolvedLeaderUid = String(
      draft.leaderUid ?? draft.leader?.leaderUid ?? base.leaderUid ?? base.leader?.leaderUid ?? ''
    )
      .trim()
      .slice(0, 128);

    payload.leader = {
      name: String(leaderSource.name || '').trim().slice(0, 120),
      role: String(leaderSource.role || 'President').trim().slice(0, 60),
      imageUrl: leaderImg.slice(0, 200000),
      ...(resolvedLeaderUid ? { leaderUid: resolvedLeaderUid } : {}),
    };
    payload.leaderUid = resolvedLeaderUid;
    payload.iconColor = String(draft.iconColor ?? base.iconColor ?? 'bg-[#EBF3FF] text-[#1A64F0]').slice(0, 120);
  }

  return payload;
}

export async function ensureClubInFirestore(club: Club, isAdmin: boolean): Promise<boolean> {
  const clubRef = doc(db, 'clubs', club.id);
  const snap = await getDoc(clubRef);
  if (snap.exists()) return true;
  if (!isAdmin) return false;

  const payload = buildFirestoreClubPayload(club, club, true);
  payload.memberCount = typeof club.memberCount === 'number' ? Math.max(0, Math.floor(club.memberCount)) : 0;
  await setDoc(clubRef, payload, { merge: true });
  return true;
}

export async function seedStarterClubsToFirestore(actorUid: string, actorName: string): Promise<number> {
  const existingSnap = await getDocs(query(collection(db, 'clubs'), limit(40)));
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));
  const missing = INITIAL_CLUBS.filter((c) => !existingIds.has(c.id));
  if (missing.length === 0) return 0;

  const batch = writeBatch(db);
  for (const club of missing) {
    const payload = buildFirestoreClubPayload(club, club, true);
    payload.memberCount = 0;
    batch.set(doc(db, 'clubs', club.id), payload);
  }
  await batch.commit();

  await recordAuditLog({
    actorUid,
    actorName,
    action: 'clubs_starter_seeded',
    targetType: 'club',
    targetId: 'starter_clubs',
    details: `Synced ${missing.length} official VU clubs to Firestore`,
  });

  return missing.length;
}

export async function createNewClub(input: {
  name: string;
  description: string;
  about?: string;
  category?: string;
  tags?: string[];
  actorUid: string;
  actorName: string;
}): Promise<string> {
  const trimmedName = input.name.trim().slice(0, 120);
  const trimmedDesc = input.description.trim().slice(0, 1000) || 'Official campus club at Varendra University.';
  const trimmedAbout = (input.about || '').trim().slice(0, 5000) || trimmedDesc;

  try {
    const created = await addDoc(collection(db, 'clubs'), {
      name: trimmedName,
      description: trimmedDesc,
      about: trimmedAbout,
      category: (input.category || 'Campus Club').trim().slice(0, 60),
      tags: normalizeClubTags(input.tags || []),
      iconColor: 'bg-[#EBF3FF] text-[#1A64F0]',
      bannerUrl: '',
      logoUrl: '',
      mentor: { name: '', designation: 'Club Mentor', imageUrl: '' },
      leader: { name: '', role: 'President', imageUrl: '' },
      leaderUid: '',
      committee: [],
      fbPageUrl: '',
      websiteUrl: '',
      communityLinkUrl: '',
      contactEmail: '',
      foundedYear: String(new Date().getFullYear()),
      recruitmentOpen: false,
      recruitmentUrl: '',
      memberCount: 0,
      updatedAt: serverTimestamp(),
    });

    await recordAuditLog({
      actorUid: input.actorUid,
      actorName: input.actorName,
      action: 'club_created',
      targetType: 'club',
      targetId: created.id,
      details: trimmedName,
    });

    return created.id;
  } catch (error) {
    handleFirestoreError(error, 'create', 'clubs');
    throw error;
  }
}

export async function saveClubProfile(
  club: Club,
  draft: Partial<Club>,
  isAdmin: boolean,
  existsInFirestore: boolean
): Promise<Club> {
  const payload = buildFirestoreClubPayload(club, draft, isAdmin);
  const clubRef = doc(db, 'clubs', club.id);

  try {
    if (existsInFirestore) {
      await updateDoc(clubRef, payload);
    } else if (isAdmin) {
      payload.memberCount = typeof club.memberCount === 'number' ? Math.max(0, Math.floor(club.memberCount)) : 0;
      await setDoc(clubRef, payload, { merge: true });
    } else {
      throw new Error('Only an Admin can initialize this club profile first.');
    }

    return {
      ...club,
      ...payload,
      updatedAt: undefined,
    } as Club;
  } catch (error) {
    handleFirestoreError(error, 'update', `clubs/${club.id}`);
    throw error;
  }
}

export async function toggleClubMembershipInFirestore(params: {
  clubId: string;
  user: UserProfile;
  joining: boolean;
  isInFirestore: boolean;
}): Promise<{ syncedMemberDoc: boolean; delta: number }> {
  const { clubId, user, joining, isInFirestore } = params;
  if (!isInFirestore) {
    return { syncedMemberDoc: false, delta: 0 };
  }

  const clubRef = doc(db, 'clubs', clubId);
  const memberRef = doc(db, 'clubs', clubId, 'members', user.id);

  try {
    const [clubSnap, memberSnap] = await Promise.all([getDoc(clubRef), getDoc(memberRef)]);
    if (!clubSnap.exists()) {
      return { syncedMemberDoc: false, delta: 0 };
    }

    const currentCount = Math.max(0, Number(clubSnap.data()?.memberCount || 0));

    if (joining) {
      if (memberSnap.exists()) {
        return { syncedMemberDoc: true, delta: 0 };
      }
      const batch = writeBatch(db);
      batch.set(memberRef, {
        uid: user.id,
        fullName: (user.fullName || 'Student').slice(0, 120),
        studentId: (user.studentId || '').slice(0, 24),
        batch: (user.batch || '').slice(0, 20),
        semester: (user.semester || '').slice(0, 20),
        section: (user.section || '').slice(0, 10),
        avatarUrl: isSafeImageUrl(user.avatarUrl || '') ? (user.avatarUrl || '').slice(0, 200000) : '',
        joinedAt: serverTimestamp(),
      });
      batch.update(clubRef, { memberCount: increment(1) });
      await batch.commit();
      return { syncedMemberDoc: true, delta: 1 };
    } else {
      if (!memberSnap.exists()) {
        return { syncedMemberDoc: true, delta: 0 };
      }
      const batch = writeBatch(db);
      batch.delete(memberRef);
      if (currentCount > 0) {
        batch.update(clubRef, { memberCount: increment(-1) });
      }
      await batch.commit();
      return { syncedMemberDoc: true, delta: currentCount > 0 ? -1 : 0 };
    }
  } catch (error) {
    console.warn('Could not sync club member subcollection:', error);
    return { syncedMemberDoc: false, delta: 0 };
  }
}

export async function fetchClubMembers(clubId: string): Promise<ClubMember[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'clubs', clubId, 'members'), orderBy('joinedAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<ClubMember, 'uid'>) }));
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'clubs', clubId, 'members'), limit(60)));
      return snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<ClubMember, 'uid'>) }));
    } catch {
      return [];
    }
  }
}

export async function fetchClubAnnouncements(clubId: string): Promise<ClubAnnouncement[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'clubs', clubId, 'announcements'), orderBy('createdAt', 'desc'), limit(40))
    );
    const items = snap.docs.map((d) => ({
      id: d.id,
      clubId,
      ...(d.data() as Omit<ClubAnnouncement, 'id' | 'clubId'>),
    }));
    // Keep pinned announcements at the top while preserving newest-first ordering
    return items.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'clubs', clubId, 'announcements'), limit(40)));
      const items = snap.docs.map((d) => ({
        id: d.id,
        clubId,
        ...(d.data() as Omit<ClubAnnouncement, 'id' | 'clubId'>),
      }));
      return items.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    } catch {
      return [];
    }
  }
}

export async function createClubAnnouncement(params: {
  club: Club;
  isAdmin: boolean;
  title: string;
  content: string;
  category: ClubAnnouncementCategory;
  imageUrl?: string;
  linkUrl?: string;
  pinned?: boolean;
  authorUid: string;
  authorName: string;
  authorRole?: string;
}): Promise<ClubAnnouncement> {
  const ready = await ensureClubInFirestore(params.club, params.isAdmin);
  if (!ready) {
    throw new Error('This club must be published to Firestore by an Admin first.');
  }

  const payload = {
    clubId: params.club.id,
    clubName: params.club.name.slice(0, 120),
    title: params.title.trim().slice(0, 200),
    content: params.content.trim().slice(0, 4000),
    category: params.category,
    imageUrl: (params.imageUrl || '').trim().slice(0, 200000),
    linkUrl: (params.linkUrl || '').trim().slice(0, 1000),
    pinned: Boolean(params.pinned),
    authorUid: params.authorUid,
    authorName: params.authorName.trim().slice(0, 120),
    authorRole: (params.authorRole || 'Club Leader').trim().slice(0, 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const created = await addDoc(collection(db, 'clubs', params.club.id, 'announcements'), payload);
    return {
      id: created.id,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, 'create', `clubs/${params.club.id}/announcements`);
    throw error;
  }
}

export async function updateClubAnnouncement(params: {
  clubId: string;
  postId: string;
  existing: ClubAnnouncement;
  patch: Partial<Pick<ClubAnnouncement, 'title' | 'content' | 'category' | 'imageUrl' | 'linkUrl' | 'pinned'>>;
}): Promise<ClubAnnouncement> {
  const merged = {
    clubId: params.clubId,
    clubName: (params.existing.clubName || '').slice(0, 120),
    title: String(params.patch.title ?? params.existing.title).trim().slice(0, 200),
    content: String(params.patch.content ?? params.existing.content).trim().slice(0, 4000),
    category: (params.patch.category ?? params.existing.category) as ClubAnnouncementCategory,
    imageUrl: String(params.patch.imageUrl ?? params.existing.imageUrl ?? '').trim().slice(0, 200000),
    linkUrl: String(params.patch.linkUrl ?? params.existing.linkUrl ?? '').trim().slice(0, 1000),
    pinned: Boolean(params.patch.pinned ?? params.existing.pinned ?? false),
    reactions: params.existing.reactions || { thumbsUp: [], fire: [], celebrate: [] },
    authorUid: params.existing.authorUid,
    authorName: params.existing.authorName,
    authorRole: params.existing.authorRole || 'Club Leader',
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'clubs', params.clubId, 'announcements', params.postId), merged);
    return {
      ...params.existing,
      ...merged,
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, 'update', `clubs/${params.clubId}/announcements/${params.postId}`);
    throw error;
  }
}

export async function deleteClubAnnouncement(clubId: string, postId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'announcements', postId));
  } catch (error) {
    handleFirestoreError(error, 'delete', `clubs/${clubId}/announcements/${postId}`);
    throw error;
  }
}

export interface SaveClubEventInput {
  title: string;
  description: string;
  date: string;
  location: string;
  category: ClubEventCategory;
  imageUrl?: string;
  registrationUrl?: string;
  deadline?: string;
  details?: string;
  guests?: string[];
}

export async function createClubEventInFirestore(params: {
  club: Club;
  isAdmin: boolean;
  authorUid: string;
  input: SaveClubEventInput;
}): Promise<ClubEvent> {
  const ready = await ensureClubInFirestore(params.club, params.isAdmin);
  if (!ready) {
    throw new Error('This club must be published to Firestore by an Admin first.');
  }

  const parsedDate = parseClubEventDate(params.input.date);
  const eventType: 'Upcoming' | 'Previous' = parsedDate.isUpcoming ? 'Upcoming' : 'Previous';
  const guests = (params.input.guests || [])
    .map((g) => g.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 20);

  const payload = {
    clubId: params.club.id,
    clubName: params.club.name.slice(0, 120),
    title: params.input.title.trim().slice(0, 200),
    description: params.input.description.trim().slice(0, 4000),
    date: params.input.date.trim().slice(0, 60),
    location: params.input.location.trim().slice(0, 200),
    imageUrl: (params.input.imageUrl || '').trim().slice(0, 200000),
    type: eventType,
    category: params.input.category || 'General',
    registrationUrl: (params.input.registrationUrl || '').trim().slice(0, 1000),
    deadline: (params.input.deadline || '').trim().slice(0, 60),
    details: (params.input.details || '').trim().slice(0, 4000),
    guests,
    interestedUids: [] as string[],
    authorUid: params.authorUid,
    updatedAt: serverTimestamp(),
  };

  try {
    const created = await addDoc(collection(db, 'clubs', params.club.id, 'events'), payload);
    return {
      id: created.id,
      ...payload,
    };
  } catch (error) {
    handleFirestoreError(error, 'create', `clubs/${params.club.id}/events`);
    throw error;
  }
}

export async function updateClubEventInFirestore(params: {
  existing: ClubEvent;
  input: SaveClubEventInput;
}): Promise<ClubEvent> {
  const parsedDate = parseClubEventDate(params.input.date);
  const eventType: 'Upcoming' | 'Previous' = parsedDate.isUpcoming ? 'Upcoming' : 'Previous';
  const guests = (params.input.guests || [])
    .map((g) => g.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 20);

  const payload = {
    clubId: params.existing.clubId,
    clubName: params.existing.clubName.slice(0, 120),
    title: params.input.title.trim().slice(0, 200),
    description: params.input.description.trim().slice(0, 4000),
    date: params.input.date.trim().slice(0, 60),
    location: params.input.location.trim().slice(0, 200),
    imageUrl: (params.input.imageUrl || '').trim().slice(0, 200000),
    type: eventType,
    category: params.input.category || 'General',
    registrationUrl: (params.input.registrationUrl || '').trim().slice(0, 1000),
    deadline: (params.input.deadline || '').trim().slice(0, 60),
    details: (params.input.details || '').trim().slice(0, 4000),
    guests,
    interestedUids: params.existing.interestedUids || [],
    authorUid: params.existing.authorUid || '',
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'clubs', params.existing.clubId, 'events', params.existing.id), payload);
    return {
      ...params.existing,
      ...payload,
    };
  } catch (error) {
    handleFirestoreError(error, 'update', `clubs/${params.existing.clubId}/events/${params.existing.id}`);
    throw error;
  }
}

export async function deleteClubEventInFirestore(clubId: string, eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, 'delete', `clubs/${clubId}/events/${eventId}`);
    throw error;
  }
}

export async function toggleClubEventInterestInFirestore(
  event: ClubEvent,
  uid: string
): Promise<string[]> {
  const prevUids = event.interestedUids || [];
  const alreadyInterested = prevUids.includes(uid);
  const nextUids = alreadyInterested
    ? prevUids.filter((id) => id !== uid)
    : Array.from(new Set([...prevUids, uid]));

  try {
    await updateDoc(doc(db, 'clubs', event.clubId, 'events', event.id), {
      interestedUids: alreadyInterested ? arrayRemove(uid) : arrayUnion(uid),
    });
    return nextUids;
  } catch (error) {
    handleFirestoreError(error, 'update', `clubs/${event.clubId}/events/${event.id}`);
    throw error;
  }
}

export async function fetchAssignableStudents(): Promise<AssignableStudentOption[]> {
  try {
    const snap = await getDocs(query(collection(db, 'publicProfiles'), limit(150)));
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, any>;
        return {
          uid: data.uid || d.id,
          fullName: String(data.fullName || 'Student'),
          studentId: data.studentId ? String(data.studentId) : '',
          batch: data.batch ? String(data.batch) : '',
          semester: data.semester ? String(data.semester) : '',
          avatarUrl: data.avatarUrl ? String(data.avatarUrl) : '',
          roles: Array.isArray(data.roles) ? data.roles : ['Student'],
        };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  } catch (error) {
    console.warn('Could not load student directory for leader assignment:', error);
    return [];
  }
}

export async function toggleAnnouncementReactionInFirestore(params: {
  clubId: string;
  postId: string;
  existingReactions?: ClubAnnouncementReactions;
  reactionKey: ClubReactionKey;
  uid: string;
}): Promise<ClubAnnouncementReactions> {
  const base: Required<ClubAnnouncementReactions> = {
    thumbsUp: [...(params.existingReactions?.thumbsUp || [])],
    fire: [...(params.existingReactions?.fire || [])],
    celebrate: [...(params.existingReactions?.celebrate || [])],
  };

  const current = base[params.reactionKey];
  const exists = current.includes(params.uid);
  base[params.reactionKey] = exists
    ? current.filter((id) => id !== params.uid)
    : Array.from(new Set([...current, params.uid]));

  try {
    await updateDoc(doc(db, 'clubs', params.clubId, 'announcements', params.postId), {
      reactions: base,
    });
    return base;
  } catch (error) {
    handleFirestoreError(error, 'update', `clubs/${params.clubId}/announcements/${params.postId}`);
    throw error;
  }
}

export async function fetchClubGallery(clubId: string): Promise<ClubGalleryPhoto[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'clubs', clubId, 'gallery'), orderBy('createdAt', 'desc'), limit(24))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      clubId,
      ...(d.data() as Omit<ClubGalleryPhoto, 'id' | 'clubId'>),
    }));
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'clubs', clubId, 'gallery'), limit(24)));
      return snap.docs.map((d) => ({
        id: d.id,
        clubId,
        ...(d.data() as Omit<ClubGalleryPhoto, 'id' | 'clubId'>),
      }));
    } catch {
      return [];
    }
  }
}

export async function addClubGalleryPhoto(params: {
  club: Club;
  isAdmin: boolean;
  imageUrl: string;
  caption: string;
  tag: ClubGalleryTag;
  authorUid: string;
  authorName: string;
}): Promise<ClubGalleryPhoto> {
  const ready = await ensureClubInFirestore(params.club, params.isAdmin);
  if (!ready) {
    throw new Error('This club is not ready in Firestore yet.');
  }

  const payload = {
    clubId: params.club.id,
    imageUrl: params.imageUrl.trim().slice(0, 200000),
    caption: params.caption.trim().slice(0, 220),
    tag: params.tag,
    authorUid: params.authorUid,
    authorName: params.authorName.trim().slice(0, 120),
    createdAt: serverTimestamp(),
  };

  try {
    const created = await addDoc(collection(db, 'clubs', params.club.id, 'gallery'), payload);
    return {
      id: created.id,
      ...payload,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, 'create', `clubs/${params.club.id}/gallery`);
    throw error;
  }
}

export async function deleteClubGalleryPhoto(clubId: string, photoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'gallery', photoId));
  } catch (error) {
    handleFirestoreError(error, 'delete', `clubs/${clubId}/gallery/${photoId}`);
    throw error;
  }
}

export async function fetchMyClubApplication(
  clubId: string,
  uid: string
): Promise<ClubApplication | null> {
  try {
    const snap = await getDoc(doc(db, 'clubs', clubId, 'applications', uid));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<ClubApplication, 'id'>) };
  } catch {
    return null;
  }
}

export async function fetchClubApplications(clubId: string): Promise<ClubApplication[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'clubs', clubId, 'applications'), orderBy('createdAt', 'desc'), limit(60))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ClubApplication, 'id'>),
    }));
  } catch {
    try {
      const snap = await getDocs(query(collection(db, 'clubs', clubId, 'applications'), limit(60)));
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ClubApplication, 'id'>),
      }));
    } catch {
      return [];
    }
  }
}

export async function submitClubApplication(params: {
  club: Club;
  user: UserProfile;
  preferredRole: string;
  skills: string;
  motivation: string;
  portfolioUrl?: string;
  isUpdate?: boolean;
}): Promise<ClubApplication> {
  const ref = doc(db, 'clubs', params.club.id, 'applications', params.user.id);
  const cleanPortfolio = (params.portfolioUrl || '').trim().slice(0, 1000);
  if (cleanPortfolio && !isValidSafeExternalUrl(cleanPortfolio)) {
    throw new Error('Portfolio URL must start with https:// or http://.');
  }

  try {
    if (params.isUpdate) {
      await updateDoc(ref, {
        preferredRole: params.preferredRole.trim().slice(0, 80),
        skills: params.skills.trim().slice(0, 300),
        motivation: params.motivation.trim().slice(0, 1500),
        portfolioUrl: cleanPortfolio,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: params.user.id,
        clubId: params.club.id,
        clubName: params.club.name.slice(0, 120),
        fullName: (params.user.fullName || 'Student').slice(0, 120),
        studentId: (params.user.studentId || '').slice(0, 24),
        batch: (params.user.batch || '').slice(0, 20),
        semester: (params.user.semester || '').slice(0, 20),
        avatarUrl: isSafeImageUrl(params.user.avatarUrl || '')
          ? (params.user.avatarUrl || '').slice(0, 200000)
          : '',
        preferredRole: params.preferredRole.trim().slice(0, 80),
        skills: params.skills.trim().slice(0, 300),
        motivation: params.motivation.trim().slice(0, 1500),
        portfolioUrl: cleanPortfolio,
        status: 'pending' as ClubApplicationStatus,
        reviewedBy: '',
        reviewNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id: params.user.id,
      uid: params.user.id,
      clubId: params.club.id,
      clubName: params.club.name,
      fullName: params.user.fullName || 'Student',
      studentId: params.user.studentId || '',
      batch: params.user.batch || '',
      semester: params.user.semester || '',
      avatarUrl: params.user.avatarUrl || '',
      preferredRole: params.preferredRole.trim().slice(0, 80),
      skills: params.skills.trim().slice(0, 300),
      motivation: params.motivation.trim().slice(0, 1500),
      portfolioUrl: cleanPortfolio,
      status: 'pending',
      reviewedBy: '',
      reviewNote: '',
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, params.isUpdate ? 'update' : 'create', `clubs/${params.club.id}/applications/${params.user.id}`);
    throw error;
  }
}

export async function reviewClubApplication(params: {
  clubId: string;
  applicantUid: string;
  status: 'approved' | 'rejected';
  reviewerName: string;
  reviewNote?: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'clubs', params.clubId, 'applications', params.applicantUid), {
      status: params.status,
      reviewedBy: params.reviewerName.trim().slice(0, 120),
      reviewNote: (params.reviewNote || '').trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      'update',
      `clubs/${params.clubId}/applications/${params.applicantUid}`
    );
    throw error;
  }
}

export async function withdrawClubApplication(clubId: string, uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'applications', uid));
  } catch (error) {
    handleFirestoreError(error, 'delete', `clubs/${clubId}/applications/${uid}`);
    throw error;
  }
}

export async function fetchJoinedClubsRecentUpdates(
  clubIds: string[]
): Promise<ClubAnnouncement[]> {
  const bounded = clubIds.slice(0, 5);
  if (bounded.length === 0) return [];
  const results = await Promise.allSettled(
    bounded.map(async (clubId) => {
      const snap = await getDocs(
        query(collection(db, 'clubs', clubId, 'announcements'), orderBy('createdAt', 'desc'), limit(2))
      );
      return snap.docs.map((d) => ({
        id: d.id,
        clubId,
        ...(d.data() as Omit<ClubAnnouncement, 'id' | 'clubId'>),
      }));
    })
  );

  const combined: ClubAnnouncement[] = [];
  for (const res of results) {
    if (res.status === 'fulfilled') combined.push(...res.value);
  }
  return combined
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      const ta = typeof a.createdAt?.toMillis === 'function' ? a.createdAt.toMillis() : 0;
      const tb = typeof b.createdAt?.toMillis === 'function' ? b.createdAt.toMillis() : 0;
      return tb - ta;
    })
    .slice(0, 6);
}
