/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  addDoc,
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  startAfter,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile, UserRole } from '../types';
import { normalizeSection, normalizeSemester, normalizeStudentId } from '../utils/academicUtils';

export const PROTECTED_LIFETIME_ADMIN_EMAILS = new Set([
  'abirmahmudpritam001@gmail.com',
  'admin@academicx.tech',
]);

export function isProtectedLifetimeAdminEmail(email?: string): boolean {
  if (!email) return false;
  return PROTECTED_LIFETIME_ADMIN_EMAILS.has(email.trim().toLowerCase());
}

export interface RoleAssignmentInput {
  targetUid: string;
  targetEmail?: string;
  studentId: string;
  fullName: string;
  roles: UserRole[];
  actorUid: string;
  actorName?: string;
}

/**
 * Records non-sensitive administrative actions in /auditLogs.
 * Fails silently with warning so audit write issues do not crash primary flow if permissions disallow.
 */
export async function recordAuditLog(params: {
  actorUid: string;
  actorName?: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'auditLogs'), {
      actorUid: params.actorUid,
      actorName: String(params.actorName || 'Admin').slice(0, 120),
      action: String(params.action).slice(0, 120),
      targetType: String(params.targetType).slice(0, 60),
      targetId: String(params.targetId).slice(0, 128),
      details: String(params.details || '').slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Audit log write skipped:', err);
  }
}

/**
 * Cursor-paginated /users fetch for Admin directories (zero unbounded collection reads).
 */
export async function fetchUsersDirectoryPage(options: {
  cursor?: QueryDocumentSnapshot<DocumentData> | null;
  pageSize?: number;
} = {}): Promise<{
  users: UserProfile[];
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
}> {
  const size = Math.max(1, Math.min(200, options.pageSize || 50));
  const q = options.cursor
    ? query(
        collection(db, 'users'),
        orderBy(documentId()),
        startAfter(options.cursor),
        limit(size)
      )
    : query(collection(db, 'users'), orderBy(documentId()), limit(size));

  const snap = await getDocs(q);
  const users = snap.docs.map(
    (docSnap) => ({ id: docSnap.id, ...docSnap.data() } as UserProfile)
  );
  const lastDoc = snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
  return {
    users,
    lastDoc,
    hasMore: snap.docs.length === size,
  };
}

/**
 * Exact server-side total user count via Firestore aggregation (falls back cleanly if offline).
 */
export async function fetchTotalUsersCount(): Promise<number | null> {
  try {
    const snap = await getCountFromServer(collection(db, 'users'));
    return snap.data().count;
  } catch {
    return null;
  }
}

/**
 * Direct indexed Admin search across the full cloud database by Student ID or Email.
 */
export async function searchUsersForAdmin(rawTerm: string): Promise<UserProfile[]> {
  const clean = rawTerm.trim();
  if (!clean) return [];

  const lower = clean.toLowerCase();
  const cleanId = normalizeStudentId(clean);

  const queries: Promise<any>[] = [];
  if (clean.includes('@')) {
    queries.push(getDocs(query(collection(db, 'users'), where('email', '==', lower), limit(10))));
  }
  if (/^[a-zA-Z0-9_-]{3,24}$/.test(cleanId)) {
    queries.push(
      getDocs(query(collection(db, 'users'), where('studentId', '==', cleanId), limit(10)))
    );
  }

  if (queries.length === 0) return [];

  const snaps = await Promise.allSettled(queries);
  const byId = new Map<string, UserProfile>();
  for (const res of snaps) {
    if (res.status !== 'fulfilled') continue;
    for (const d of res.value.docs) {
      byId.set(d.id, { id: d.id, ...d.data() } as UserProfile);
    }
  }
  return Array.from(byId.values());
}

/**
 * Cursor-paginated loader for authoritative /roleGrants records.
 */
export async function fetchRoleGrantsMap(): Promise<{
  grantsByUid: Record<string, UserRole[]>;
  grantDetails: Array<{ uid: string; studentId?: string; fullName?: string; roles: UserRole[] }>;
}> {
  const grantsByUid: Record<string, UserRole[]> = {};
  const grantDetails: Array<{ uid: string; studentId?: string; fullName?: string; roles: UserRole[] }> = [];

  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  const PAGE_SIZE = 150;
  for (let page = 0; page < 15; page++) {
    const q: Query<DocumentData> = cursor
      ? query(
          collection(db, 'roleGrants'),
          orderBy(documentId()),
          startAfter(cursor),
          limit(PAGE_SIZE)
        )
      : query(collection(db, 'roleGrants'), orderBy(documentId()), limit(PAGE_SIZE));

    const snap: QuerySnapshot<DocumentData> = await getDocs(q);
    for (const docSnap of snap.docs) {
      const data = docSnap.data();
      if (Array.isArray(data.roles) && data.roles.length > 0) {
        const roles = data.roles as UserRole[];
        grantsByUid[docSnap.id] = roles;
        grantDetails.push({
          uid: docSnap.id,
          studentId: data.studentId ? String(data.studentId) : '',
          fullName: data.fullName ? String(data.fullName) : 'Student',
          roles,
        });
      }
    }
    if (snap.docs.length < PAGE_SIZE) break;
    cursor = snap.docs[snap.docs.length - 1];
  }

  return { grantsByUid, grantDetails };
}

/**
 * Atomically updates authoritative role collections (/roleGrants, /userRoles, /admins)
 * alongside denormalized display fields (/users, /publicProfiles) to prevent role drift.
 */
export async function assignUserRolesAtomically(input: RoleAssignmentInput): Promise<void> {
  const { targetUid, targetEmail, studentId, fullName, roles, actorUid, actorName } = input;
  const cleanRoles: UserRole[] = roles.length > 0 ? Array.from(new Set(roles)) : ['Student'];

  if (isProtectedLifetimeAdminEmail(targetEmail) && !cleanRoles.includes('Admin')) {
    throw new Error('Cannot revoke Admin access from a protected lifetime administrator.');
  }

  const cleanStudentId = normalizeStudentId(studentId);
  const cleanName = String(fullName || 'Student').trim().slice(0, 120) || 'Student';
  const isAdmin = cleanRoles.includes('Admin');

  const batch = writeBatch(db);

  // 1. Authoritative UID-keyed role grant
  batch.set(doc(db, 'roleGrants', targetUid), {
    uid: targetUid,
    studentId: cleanStudentId,
    fullName: cleanName,
    roles: cleanRoles,
    updatedBy: actorUid,
    updatedAt: serverTimestamp(),
  });

  // 2. Legacy Student-ID indexed role record
  if (cleanStudentId) {
    batch.set(doc(db, 'userRoles', cleanStudentId), {
      uid: targetUid,
      studentId: cleanStudentId,
      fullName: cleanName,
      roles: cleanRoles,
      updatedAt: serverTimestamp(),
    });
  }

  // 3. Authoritative /admins/{uid} marker
  const adminDocRef = doc(db, 'admins', targetUid);
  if (isAdmin) {
    batch.set(adminDocRef, {
      uid: targetUid,
      studentId: cleanStudentId,
      grantedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } else if (targetUid !== actorUid && !isProtectedLifetimeAdminEmail(targetEmail)) {
    batch.delete(adminDocRef);
  }

  // 4. Sync denormalized profile & public directory roles
  batch.update(doc(db, 'users', targetUid), {
    roles: cleanRoles,
    updatedAt: serverTimestamp(),
  });

  batch.set(
    doc(db, 'publicProfiles', targetUid),
    {
      uid: targetUid,
      fullName: cleanName,
      studentId: cleanStudentId,
      roles: cleanRoles,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();

  await recordAuditLog({
    actorUid,
    actorName,
    action: 'role_assigned',
    targetType: 'user',
    targetId: targetUid,
    details: `Assigned roles [${cleanRoles.join(', ')}] to ${cleanStudentId || targetUid}`,
  });
}

/**
 * Cursor-paginated, batched Admin utility: backfills /publicProfiles/{uid}
 * for legacy /users documents in bounded chunks without full-collection reads.
 */
export async function syncLegacyDirectoryRecords(
  actorUid: string,
  actorName?: string,
  options: {
    pageSize?: number;
    maxPages?: number;
    cursor?: QueryDocumentSnapshot<DocumentData> | null;
    onProgress?: (stats: { scannedUsers: number; profilesSynced: number }) => void;
  } = {}
): Promise<{
  profilesSynced: number;
  studentIdsBackfilled: number;
  scannedUsers: number;
  hasMore: boolean;
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
}> {
  const pageSize = Math.max(30, Math.min(120, options.pageSize || 90));
  const maxPages = Math.max(1, Math.min(40, options.maxPages || 25));

  let cursor: QueryDocumentSnapshot<DocumentData> | null = options.cursor || null;
  let profilesSynced = 0;
  const studentIdsBackfilled = 0;
  let scannedUsers = 0;
  let hasMore = false;

  for (let page = 0; page < maxPages; page++) {
    const pageRes = await fetchUsersDirectoryPage({ cursor, pageSize });
    const usersPage = pageRes.users;
    if (usersPage.length === 0) {
      hasMore = false;
      break;
    }

    scannedUsers += usersPage.length;
    cursor = pageRes.lastDoc;
    hasMore = pageRes.hasMore;

    // Look up matching /publicProfiles docs strictly in chunks of 30 IDs (Firestore `in` limit)
    const uids = usersPage.map((u) => u.id).filter(Boolean);
    const existingPublicIds = new Set<string>();

    for (let i = 0; i < uids.length; i += 30) {
      const chunk = uids.slice(i, i + 30);
      const existingSnap = await getDocs(
        query(collection(db, 'publicProfiles'), where(documentId(), 'in', chunk))
      );
      existingSnap.docs.forEach((d) => existingPublicIds.add(d.id));
    }

    let batch = writeBatch(db);
    let opCount = 0;

    for (const data of usersPage) {
      const uid = data.id;
      if (!existingPublicIds.has(uid)) {
        batch.set(
          doc(db, 'publicProfiles', uid),
          {
            uid,
            fullName: String(data.fullName || 'Student').trim().slice(0, 120) || 'Student',
            studentId: normalizeStudentId(data.studentId),
            avatarUrl: String(data.avatarUrl || '').slice(0, 200000),
            batch: String(data.batch || '').trim().slice(0, 20),
            section: normalizeSection(data.section),
            semester: normalizeSemester(data.semester),
            roles: Array.isArray(data.roles) && data.roles.length > 0 ? data.roles : ['Student'],
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
        profilesSynced++;
        opCount++;
        if (opCount >= 350) {
          await batch.commit();
          batch = writeBatch(db);
          opCount = 0;
        }
      }
    }

    if (opCount > 0) {
      await batch.commit();
    }

    options.onProgress?.({ scannedUsers, profilesSynced });
    if (!hasMore || !cursor) break;
  }

  await recordAuditLog({
    actorUid,
    actorName,
    action: 'directory_sync',
    targetType: 'publicProfiles',
    targetId: 'batch',
    details: `Scanned ${scannedUsers} users; backfilled ${profilesSynced} public profiles`,
  });

  return { profilesSynced, studentIdsBackfilled, scannedUsers, hasMore, lastDoc: cursor };
}
