/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from './firebase';
import { getCacheData, setCacheData } from './cacheDB';
import { normalizeStudentId } from '../utils/academicUtils';

export interface PublicDirectoryUser {
  id: string;
  uid: string;
  studentId?: string;
  fullName: string;
  avatarUrl?: string;
  batch?: string;
  section?: string;
  semester?: string;
  roles?: string[];
}

const DIRECTORY_CACHE_KEY = 'public_directory_v2';
const DIRECTORY_TTL_MS = 10 * 60 * 1000; // 10 minutes
const DIRECTORY_PAGE_SIZE = 150;
const DIRECTORY_MAX_PAGES = 10; // Caps total cached reads safely at 1,500 docs

let memDirectory: PublicDirectoryUser[] | null = null;
let memDirectoryLoadedAt = 0;

function mapPublicProfileDoc(d: QueryDocumentSnapshot<DocumentData>): PublicDirectoryUser {
  const data = d.data() as Record<string, any>;
  return {
    id: d.id,
    uid: String(data.uid || d.id),
    studentId: String(data.studentId || ''),
    fullName: String(data.fullName || 'Student'),
    avatarUrl: String(data.avatarUrl || ''),
    batch: String(data.batch || ''),
    section: String(data.section || ''),
    semester: String(data.semester || ''),
    roles: Array.isArray(data.roles) ? data.roles : ['Student'],
  };
}

/**
 * Fetches a single cursor-paginated slice of /publicProfiles ordered deterministically by documentId().
 */
export async function fetchPublicDirectoryPage(options: {
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  pageSize?: number;
} = {}): Promise<{
  users: PublicDirectoryUser[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const size = Math.max(1, Math.min(200, options.pageSize || DIRECTORY_PAGE_SIZE));
  const q = options.cursor
    ? query(
        collection(db, 'publicProfiles'),
        orderBy(documentId()),
        startAfter(options.cursor),
        limit(size)
      )
    : query(collection(db, 'publicProfiles'), orderBy(documentId()), limit(size));

  const snap = await getDocs(q);
  const users = snap.docs.map(mapPublicProfileDoc);
  const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return {
    users,
    lastDoc,
    hasMore: snap.docs.length === size,
  };
}

/**
 * Indexed lookup by exact Student ID for directories exceeding the cached window.
 */
export async function searchPublicDirectoryByStudentId(
  rawStudentId: string
): Promise<PublicDirectoryUser[]> {
  const cleanId = normalizeStudentId(rawStudentId);
  if (!cleanId || cleanId.length < 3) return [];
  const snap = await getDocs(
    query(collection(db, 'publicProfiles'), where('studentId', '==', cleanId), limit(5))
  );
  return snap.docs.map(mapPublicProfileDoc);
}

/**
 * Fetches /publicProfiles using cursor pagination + memory/IndexedDB TTL caching.
 * Scales past 150 users without unbounded single-shot collection scans.
 */
export async function getCachedPublicDirectory(options: { forceRefresh?: boolean } = {}): Promise<PublicDirectoryUser[]> {
  const now = Date.now();
  if (!options.forceRefresh && memDirectory && now - memDirectoryLoadedAt < DIRECTORY_TTL_MS) {
    return memDirectory;
  }

  if (!options.forceRefresh) {
    const idbCached = await getCacheData<PublicDirectoryUser[]>(DIRECTORY_CACHE_KEY, {
      maxAgeMs: DIRECTORY_TTL_MS,
    });
    if (idbCached && Array.isArray(idbCached) && idbCached.length > 0) {
      memDirectory = idbCached;
      memDirectoryLoadedAt = now;
      return idbCached;
    }
  }

  const collected: PublicDirectoryUser[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;

  for (let page = 0; page < DIRECTORY_MAX_PAGES; page++) {
    const res = await fetchPublicDirectoryPage({ cursor, pageSize: DIRECTORY_PAGE_SIZE });
    collected.push(...res.users);
    if (!res.hasMore || !res.lastDoc) break;
    cursor = res.lastDoc;
  }

  collected.sort((a, b) => a.fullName.localeCompare(b.fullName));
  memDirectory = collected;
  memDirectoryLoadedAt = now;
  await setCacheData(DIRECTORY_CACHE_KEY, collected);
  return collected;
}

/**
 * Consolidated single-doc assignment completion loader.
 * Falls back gracefully to legacy per-assignment subcollection docs only if the consolidated doc does not exist yet.
 */
export async function loadUserCompletionsMap(
  userId: string,
  assignmentIds: string[]
): Promise<Record<string, boolean>> {
  if (!userId) return {};
  try {
    const consolidatedRef = doc(db, 'users', userId, 'academicRecords', 'completions');
    const consolidatedSnap = await getDoc(consolidatedRef);
    if (consolidatedSnap.exists()) {
      const map = consolidatedSnap.data()?.completedMap;
      if (map && typeof map === 'object') {
        return map as Record<string, boolean>;
      }
    }
  } catch {
    // Fall through to legacy check if consolidated doc rule is unavailable
  }

  if (assignmentIds.length === 0) return {};

  // Bounded legacy fallback (max 15 recent assignments)
  const limitedIds = assignmentIds.slice(0, 15);
  const results = await Promise.allSettled(
    limitedIds.map((aid) => getDoc(doc(db, 'assignments', aid, 'completions', userId)))
  );

  const map: Record<string, boolean> = {};
  results.forEach((res, idx) => {
    if (res.status === 'fulfilled' && res.value.exists()) {
      map[limitedIds[idx]] = Boolean(res.value.data().completed);
    }
  });

  // Best-effort backfill into single consolidated doc so future reads cost 1 read instead of N
  if (Object.keys(map).length > 0) {
    setDoc(
      doc(db, 'users', userId, 'academicRecords', 'completions'),
      { completedMap: map, updatedAt: serverTimestamp() },
      { merge: true }
    ).catch(() => {});
  }

  return map;
}

/**
 * Updates both the consolidated user completion doc (1-read optimization)
 * and the per-assignment completion doc (for CR/legacy compatibility).
 */
export async function saveUserCompletionFlag(
  userId: string,
  assignmentId: string,
  completed: boolean,
  currentMap: Record<string, boolean>
): Promise<void> {
  const nextMap = { ...currentMap, [assignmentId]: completed };
  await Promise.all([
    setDoc(
      doc(db, 'assignments', assignmentId, 'completions', userId),
      { completed, updatedAt: serverTimestamp() },
      { merge: true }
    ),
    setDoc(
      doc(db, 'users', userId, 'academicRecords', 'completions'),
      { completedMap: nextMap, updatedAt: serverTimestamp() },
      { merge: true }
    ).catch(() => {}),
  ]);
}
