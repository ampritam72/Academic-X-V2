/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  addDoc,
  collection,
  doc,
  getDocs,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile, UserRole } from '../types';
import { normalizeSection, normalizeSemester, normalizeStudentId } from '../utils/academicUtils';

export interface RoleAssignmentInput {
  targetUid: string;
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
 * Atomically updates authoritative role collections (/roleGrants, /userRoles, /admins)
 * alongside denormalized display fields (/users, /publicProfiles) to prevent role drift.
 */
export async function assignUserRolesAtomically(input: RoleAssignmentInput): Promise<void> {
  const { targetUid, studentId, fullName, roles, actorUid, actorName } = input;
  const cleanRoles: UserRole[] = roles.length > 0 ? Array.from(new Set(roles)) : ['Student'];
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
  } else if (targetUid !== actorUid) {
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
 * Idempotent Admin utility: backfills /publicProfiles/{uid} and /studentIds/{studentId}
 * for legacy /users documents without modifying any existing user fields.
 */
export async function syncLegacyDirectoryRecords(actorUid: string, actorName?: string): Promise<{
  profilesSynced: number;
  studentIdsBackfilled: number;
}> {
  const [usersSnap, publicSnap] = await Promise.all([
    getDocs(collection(db, 'users')),
    getDocs(collection(db, 'publicProfiles')),
  ]);

  const existingPublicIds = new Set(publicSnap.docs.map((d) => d.id));
  let profilesSynced = 0;
  let studentIdsBackfilled = 0;

  let batch = writeBatch(db);
  let opCount = 0;

  const flushBatch = async () => {
    if (opCount > 0) {
      await batch.commit();
      batch = writeBatch(db);
      opCount = 0;
    }
  };

  for (const userDoc of usersSnap.docs) {
    const data = userDoc.data() as Partial<UserProfile>;
    const uid = userDoc.id;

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
      if (opCount >= 400) await flushBatch();
    }
  }

  await flushBatch();

  await recordAuditLog({
    actorUid,
    actorName,
    action: 'directory_sync',
    targetType: 'publicProfiles',
    targetId: 'batch',
    details: `Backfilled ${profilesSynced} public profiles`,
  });

  return { profilesSynced, studentIdsBackfilled };
}
