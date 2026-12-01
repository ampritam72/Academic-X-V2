/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import { getCacheData, setCacheData } from './cacheDB';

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

const DIRECTORY_CACHE_KEY = 'public_directory_v1';
const DIRECTORY_TTL_MS = 10 * 60 * 1000; // 10 minutes

let memDirectory: PublicDirectoryUser[] | null = null;
let memDirectoryLoadedAt = 0;

/**
 * Fetches /publicProfiles once with memory + IndexedDB TTL caching and a bounded query limit.
 * Prevents repeated collection scans during live search typing.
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

  const snap = await getDocs(query(collection(db, 'publicProfiles'), limit(150)));
  const list: PublicDirectoryUser[] = snap.docs.map((d) => {
    const data = d.data() as any;
    return {
      id: d.id,
      uid: data.uid || d.id,
      studentId: data.studentId || '',
      fullName: data.fullName || 'Student',
      avatarUrl: data.avatarUrl || '',
      batch: data.batch || '',
      section: data.section || '',
      semester: data.semester || '',
      roles: Array.isArray(data.roles) ? data.roles : ['Student'],
    };
  });

  memDirectory = list;
  memDirectoryLoadedAt = now;
  await setCacheData(DIRECTORY_CACHE_KEY, list);
  return list;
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
