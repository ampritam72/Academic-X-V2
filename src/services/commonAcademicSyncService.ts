/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { recordAuditLog } from '../lib/roleService';
import { SUMMER_2026_ROUTINE, SUMMER_2026_ROUTINE_META } from '../data/summer2026Routine';
import { applyRemoteRoutineWeek, ROUTINE_CONFIG } from './routineService';
import {
  applyRemoteFaculty,
  applyRemoteOfficers,
  getBundledFacultyList,
  getBundledOfficersList,
} from './facultyService';
import type {
  CommonDataSourceState,
  DepartmentOfficer,
  FacultyProfile,
} from '../types/faculty';

const FACULTY_COLLECTION = 'faculty_directory';
const OFFICERS_COLLECTION = 'department_officers';
const ROUTINES_COLLECTION = 'official_routines';
const SYNC_META_KEY = 'academicx_common_data_last_sync';
const HYDRATE_TTL_MS = 10 * 60 * 1000; // 10 min in-memory cache to protect Firestore read quotas

let lastHydratedAt = 0;
let currentSourceState: CommonDataSourceState = {
  facultySource: 'bundled',
  officersSource: 'bundled',
  routineSource: 'bundled',
  lastCloudSyncAt: readLastCloudSyncAt(),
};

function readLastCloudSyncAt(): number | null {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    return raw ? Number(raw) : null;
  } catch {
    return null;
  }
}

function saveLastCloudSyncAt(ts: number): void {
  try {
    localStorage.setItem(SYNC_META_KEY, String(ts));
  } catch {
    // ignore storage quota errors
  }
}

export function getCommonDataSourceState(): CommonDataSourceState {
  return currentSourceState;
}

export function mergeFacultyWithBundled(
  remote: FacultyProfile,
  bundled?: FacultyProfile
): FacultyProfile {
  if (!bundled) return remote;
  const remotePhones = remote.phones?.filter(Boolean);
  const phones =
    remotePhones && remotePhones.length > 0
      ? remotePhones
      : remote.phone
        ? [remote.phone]
        : bundled.phones?.length
          ? bundled.phones
          : bundled.phone
            ? [bundled.phone]
            : undefined;
  const phone = remote.phone || phones?.[0] || bundled.phone;
  return {
    ...remote,
    ...(phone ? { phone } : {}),
    ...(phones?.length ? { phones } : {}),
  };
}

export function mergeOfficerWithBundled(
  remote: DepartmentOfficer,
  bundled?: DepartmentOfficer
): DepartmentOfficer {
  if (!bundled) return remote;
  const remotePhones = remote.phones?.filter(Boolean);
  const phones =
    remotePhones && remotePhones.length > 0
      ? remotePhones
      : remote.phone
        ? [remote.phone]
        : bundled.phones?.length
          ? bundled.phones
          : bundled.phone
            ? [bundled.phone]
            : undefined;
  const phone = remote.phone || phones?.[0] || bundled.phone;
  const labs =
    remote.labs && remote.labs.length > 0
      ? remote.labs
      : bundled.labs?.length
        ? bundled.labs
        : undefined;
  return {
    ...remote,
    ...(phone ? { phone } : {}),
    ...(phones?.length ? { phones } : {}),
    ...(labs ? { labs } : {}),
  };
}

/**
 * Hydrates shared VU CSE faculty directory, officers, and official Summer 2026 routine
 * from Firestore with instant offline-first fallback to bundled datasets.
 * Uses bounded one-time getDocs reads (no duplicate live listeners) to minimize quota usage.
 */
export async function hydrateCommonAcademicData(options?: {
  force?: boolean;
}): Promise<CommonDataSourceState> {
  const now = Date.now();
  if (!options?.force && lastHydratedAt > 0 && now - lastHydratedAt < HYDRATE_TTL_MS) {
    return currentSourceState;
  }

  let facultySource: 'cloud' | 'bundled' = currentSourceState.facultySource;
  let officersSource: 'cloud' | 'bundled' = currentSourceState.officersSource;
  let routineSource: 'cloud' | 'bundled' = currentSourceState.routineSource;

  try {
    const [facSnap, offSnap, routSnap] = await Promise.all([
      getDocs(query(collection(db, FACULTY_COLLECTION), limit(100))),
      getDocs(query(collection(db, OFFICERS_COLLECTION), limit(30))),
      getDocs(query(collection(db, ROUTINES_COLLECTION), limit(12))),
    ]);

    if (!facSnap.empty) {
      const bundledById = new Map(getBundledFacultyList().map((f) => [f.id, f]));
      const list: FacultyProfile[] = facSnap.docs.map((d) => {
        const raw = d.data() as Omit<FacultyProfile, 'id'>;
        const bundled = bundledById.get(d.id);
        return mergeFacultyWithBundled({ ...raw, id: d.id }, bundled);
      });
      list.sort((a, b) => {
        const rank = (f: FacultyProfile) => {
          const desig = (f.designation || '').toLowerCase();
          if (desig.includes('head')) return 0;
          if (desig.includes('coordinator')) return 1;
          if (desig === 'professor') return 2;
          if (desig.includes('associate')) return 3;
          if (desig.includes('assistant')) return 4;
          if (desig.includes('senior lecturer')) return 5;
          return 6;
        };
        return (
          (a.faculty_type === 'Adjunct' ? 1 : 0) - (b.faculty_type === 'Adjunct' ? 1 : 0) ||
          rank(a) - rank(b) ||
          a.name.localeCompare(b.name)
        );
      });
      applyRemoteFaculty(list);
      facultySource = 'cloud';
    }

    if (!offSnap.empty) {
      const bundledById = new Map(getBundledOfficersList().map((o) => [o.id, o]));
      const list: DepartmentOfficer[] = offSnap.docs.map((d) => {
        const raw = d.data() as Omit<DepartmentOfficer, 'id'>;
        const bundled = bundledById.get(d.id);
        return mergeOfficerWithBundled({ ...raw, id: d.id }, bundled);
      });
      list.sort((a, b) => a.name.localeCompare(b.name));
      applyRemoteOfficers(list);
      officersSource = 'cloud';
    }

    if (!routSnap.empty) {
      let appliedAny = false;
      for (const d of routSnap.docs) {
        const data = d.data() as {
          semester?: string;
          sections?: string[];
          days?: Record<string, any[]>;
        };
        if (data?.days && typeof data.days === 'object') {
          applyRemoteRoutineWeek(data.semester || d.id, data.days, data.sections);
          appliedAny = true;
        }
      }
      if (appliedAny) routineSource = 'cloud';
    }

    lastHydratedAt = now;
    currentSourceState = {
      facultySource,
      officersSource,
      routineSource,
      lastCloudSyncAt:
        facultySource === 'cloud' || officersSource === 'cloud' || routineSource === 'cloud'
          ? now
          : currentSourceState.lastCloudSyncAt,
    };
    if (currentSourceState.lastCloudSyncAt) {
      saveLastCloudSyncAt(currentSourceState.lastCloudSyncAt);
    }
  } catch (err) {
    console.warn('Common academic data cloud read fallback to bundled JSON:', err);
  }

  return currentSourceState;
}

export interface PublishCommonDataResult {
  facultyCount: number;
  officerCount: number;
  semesterCount: number;
  publishedAt: number;
}

function sanitizeUrl(url: string | undefined): string {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed.slice(0, 1000) : '';
}

function sanitizeFacultyPayload(f: FacultyProfile, actorUid: string) {
  return {
    category: 'Faculty' as const,
    faculty_type: f.faculty_type === 'Adjunct' ? 'Adjunct' : 'Regular',
    name: String(f.name || '').trim().slice(0, 120),
    designation: String(f.designation || '').trim().slice(0, 120),
    degree: String(f.degree || '').trim().slice(0, 300),
    email: String(f.email || '').trim().slice(0, 160),
    ...(f.phone ? { phone: String(f.phone).trim().slice(0, 30) } : {}),
    ...(f.phones?.length
      ? { phones: f.phones.slice(0, 5).map((p) => String(p).trim().slice(0, 30)).filter(Boolean) }
      : {}),
    status: f.status === 'On Study Leave' ? 'On Study Leave' : 'Active',
    has_real_photo: Boolean(f.has_real_photo),
    local_photo_file: String(f.local_photo_file || '').slice(0, 200),
    photo_url: sanitizeUrl(f.photo_url),
    profile_url: sanitizeUrl(f.profile_url),
    publication_section_url: sanitizeUrl(f.publication_section_url),
    google_scholar: sanitizeUrl(f.google_scholar),
    orcid: sanitizeUrl(f.orcid),
    research_fields: (f.research_fields || []).slice(0, 20).map((s) => String(s).slice(0, 100)),
    top_research_fields: (f.top_research_fields || []).slice(0, 6).map((s) => String(s).slice(0, 100)),
    field_counts: f.field_counts || {},
    field_source: String(f.field_source || 'none').slice(0, 40),
    publication_count: Math.round(Math.max(0, Math.min(500, Number(f.publication_count) || 0))),
    publication_types: f.publication_types || {},
    publications: (f.publications || []).slice(0, 250).map((p) => ({
      type: String(p.type || 'Publication').slice(0, 60),
      title: String(p.title || '').slice(0, 400),
      published_date: String(p.published_date || '').slice(0, 60),
      external_link: sanitizeUrl(p.external_link),
      fields: (p.fields || []).slice(0, 12).map((s) => String(s).slice(0, 100)),
      citation: String(p.citation || '').slice(0, 1200),
    })),
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  };
}

function sanitizeOfficerPayload(o: DepartmentOfficer, actorUid: string) {
  return {
    category: 'Officer' as const,
    officer_roles: (o.officer_roles || []).slice(0, 5).map((r) => String(r).slice(0, 60)),
    name: String(o.name || '').trim().slice(0, 120),
    designation: String(o.designation || '').trim().slice(0, 120),
    degree: String(o.degree || '').trim().slice(0, 300),
    email: String(o.email || '').trim().slice(0, 160),
    emails: (o.emails || []).slice(0, 5).map((e) => String(e).slice(0, 160)),
    ...(o.phone ? { phone: String(o.phone).trim().slice(0, 30) } : {}),
    ...(o.phones?.length
      ? { phones: o.phones.slice(0, 5).map((p) => String(p).trim().slice(0, 30)).filter(Boolean) }
      : {}),
    ...(o.labs?.length
      ? {
          labs: o.labs.slice(0, 10).map((lab) => ({
            shortName: String(lab.shortName || '').trim().slice(0, 20),
            fullName: String(lab.fullName || '').trim().slice(0, 120),
            room: String(lab.room || '').trim().slice(0, 40),
          })),
        }
      : {}),
    status: String(o.status || 'Active').slice(0, 40),
    has_real_photo: Boolean(o.has_real_photo),
    local_photo_file: String(o.local_photo_file || '').slice(0, 200),
    photo_url: sanitizeUrl(o.photo_url),
    profile_url: sanitizeUrl(o.profile_url),
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  };
}

/**
 * Explicit Admin-only action that publishes the full official VU CSE dataset
 * (71 faculty + 9 officers + 8 Summer 2026 semester routine docs) to Firestore.
 * Uses chunked batches so every commit stays safely within Firestore limits.
 */
export async function publishCommonDataToFirestore(
  actorUid: string,
  actorName?: string
): Promise<PublishCommonDataResult> {
  const faculty = getBundledFacultyList();
  const officers = getBundledOfficersList();
  const semesters = ROUTINE_CONFIG.sheetNames;

  // Chunk faculty writes (25 docs per batch keeps total request payload well under 10 MB limit)
  const CHUNK_SIZE = 25;
  for (let i = 0; i < faculty.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = faculty.slice(i, i + CHUNK_SIZE);
    for (const f of slice) {
      batch.set(doc(db, FACULTY_COLLECTION, f.id), sanitizeFacultyPayload(f, actorUid));
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, 'write', FACULTY_COLLECTION);
    }
  }

  // Publish officers + all 8 semester routine docs in one small batch (17 docs total)
  const metaBatch = writeBatch(db);
  for (const o of officers) {
    metaBatch.set(doc(db, OFFICERS_COLLECTION, o.id), sanitizeOfficerPayload(o, actorUid));
  }
  for (const sem of semesters) {
    const week = SUMMER_2026_ROUTINE[sem];
    if (!week) continue;
    const sections = SUMMER_2026_ROUTINE_META.sectionsBySemester[sem] || [];
    const safeDays: Record<string, any[]> = {};
    for (const day of ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday']) {
      safeDays[day] = (week[day] || []).slice(0, 60).map((it) => ({
        code: String(it.code || '').slice(0, 40),
        title: String(it.title || '').slice(0, 140),
        time: String(it.time || '').slice(0, 20),
        endTime: String(it.endTime || '').slice(0, 20),
        room: String(it.room || '').slice(0, 40),
        type: it.type === 'lab' ? 'lab' : 'lecture',
        teacher: String(it.teacher || '').slice(0, 120),
        ...(it.teacher2 ? { teacher2: String(it.teacher2).slice(0, 120) } : {}),
        semester: String(it.semester || sem).slice(0, 10),
        section: String(it.section || '').slice(0, 10),
        ...(it.combinedWith ? { combinedWith: String(it.combinedWith).slice(0, 40) } : {}),
      }));
    }
    metaBatch.set(doc(db, ROUTINES_COLLECTION, sem), {
      routineName: SUMMER_2026_ROUTINE_META.routineName,
      semester: sem,
      sections,
      days: safeDays,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await metaBatch.commit();
  } catch (err) {
    handleFirestoreError(err, 'write', `${OFFICERS_COLLECTION}+${ROUTINES_COLLECTION}`);
  }

  const publishedAt = Date.now();
  lastHydratedAt = publishedAt;
  currentSourceState = {
    facultySource: 'cloud',
    officersSource: 'cloud',
    routineSource: 'cloud',
    lastCloudSyncAt: publishedAt,
  };
  saveLastCloudSyncAt(publishedAt);

  await recordAuditLog({
    actorUid,
    actorName,
    action: 'publish_common_academic_data',
    targetType: 'faculty_and_routine',
    targetId: SUMMER_2026_ROUTINE_META.routineName,
    details: `Published ${faculty.length} faculty, ${officers.length} officers, and ${semesters.length} semester routine docs`,
  });

  return {
    facultyCount: faculty.length,
    officerCount: officers.length,
    semesterCount: semesters.length,
    publishedAt,
  };
}
