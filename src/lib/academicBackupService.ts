/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError } from './firebase';
import { UserProfile } from '../types';

export interface AcademicBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  student: {
    uid: string;
    fullName: string;
    studentId: string;
    batch: string;
    semester: string;
    section: string;
  };
  cgpa: {
    semesters: any[];
    retakePolicy: 'exclude_if_retaken' | 'include_zero';
    cgpa?: number;
    totalCredits?: number;
  };
  attendance: {
    courses: any[];
  };
  studyNotes: Array<{
    title: string;
    content: string;
    type: string;
  }>;
  offlineSlideIds: string[];
  settings: Record<string, any>;
}

export async function collectAcademicBackupPayload(user: UserProfile): Promise<AcademicBackupPayload> {
  const uid = user.id;

  // 1. CGPA data (prefer localStorage v2, merge with Firestore academicRecords/cgpa)
  let semesters: any[] = [];
  let retakePolicy: 'exclude_if_retaken' | 'include_zero' = 'exclude_if_retaken';
  let cgpaVal = Number(user.cgpa || 0);
  let totalCredits = 0;

  try {
    const rawCgpa = localStorage.getItem(`academicx_cgpa_v2_${uid}`);
    if (rawCgpa) {
      const parsed = JSON.parse(rawCgpa);
      if (Array.isArray(parsed?.semesters)) semesters = parsed.semesters;
      if (parsed?.retakePolicy === 'include_zero') retakePolicy = 'include_zero';
    }
  } catch {
    // ignore
  }

  try {
    const cgpaSnap = await getDoc(doc(db, 'users', uid, 'academicRecords', 'cgpa'));
    if (cgpaSnap.exists()) {
      const remote = cgpaSnap.data();
      if (semesters.length === 0 && Array.isArray(remote.semesters)) {
        semesters = remote.semesters;
      }
      if (remote.retakePolicy === 'include_zero') retakePolicy = 'include_zero';
      if (typeof remote.cgpa === 'number') cgpaVal = remote.cgpa;
      if (typeof remote.totalCredits === 'number') totalCredits = remote.totalCredits;
    }
  } catch {
    // non-fatal
  }

  // 2. Attendance data
  let attendanceCourses: any[] = [];
  try {
    const rawAtt = localStorage.getItem(`academicx_attendance_${uid}`);
    if (rawAtt) {
      const parsed = JSON.parse(rawAtt);
      if (Array.isArray(parsed)) attendanceCourses = parsed;
    }
  } catch {
    // ignore
  }

  try {
    const attSnap = await getDoc(doc(db, 'users', uid, 'academicRecords', 'attendance'));
    if (attSnap.exists() && attendanceCourses.length === 0 && Array.isArray(attSnap.data()?.courses)) {
      attendanceCourses = attSnap.data().courses;
    }
  } catch {
    // non-fatal
  }

  // 3. Study Notes (bounded to latest 50)
  const studyNotes: Array<{ title: string; content: string; type: string }> = [];
  try {
    const notesSnap = await getDocs(
      query(collection(db, 'users', uid, 'studyNotes'), orderBy('createdAt', 'desc'), limit(50))
    );
    notesSnap.docs.forEach((d) => {
      const data = d.data();
      studyNotes.push({
        title: String(data.title || 'Saved Study Note').slice(0, 180),
        content: String(data.content || '').slice(0, 45000),
        type: String(data.type || 'AI Study Note').slice(0, 50),
      });
    });
  } catch (err) {
    handleFirestoreError(err, 'list', `users/${uid}/studyNotes`);
  }

  // 4. Offline Bookmarks & Preferences
  let offlineSlideIds: string[] = [];
  try {
    const rawOffline = localStorage.getItem('academicx_offline_slides');
    if (rawOffline) {
      const parsed = JSON.parse(rawOffline);
      if (Array.isArray(parsed)) offlineSlideIds = parsed.filter((x) => typeof x === 'string');
    }
  } catch {
    // ignore
  }

  let settings: Record<string, any> = {};
  try {
    const rawSettings = localStorage.getItem('userSettings');
    if (rawSettings) settings = JSON.parse(rawSettings);
  } catch {
    // ignore
  }

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    student: {
      uid,
      fullName: user.fullName || 'Student',
      studentId: user.studentId || '',
      batch: user.batch || '',
      semester: user.semester || '',
      section: user.section || '',
    },
    cgpa: {
      semesters: semesters.slice(0, 20),
      retakePolicy,
      cgpa: cgpaVal,
      totalCredits,
    },
    attendance: {
      courses: attendanceCourses.slice(0, 30),
    },
    studyNotes,
    offlineSlideIds,
    settings,
  };
}

export async function restoreAcademicBackupPayload(
  userId: string,
  backup: AcademicBackupPayload
): Promise<{
  semestersRestored: number;
  coursesRestored: number;
  notesAdded: number;
}> {
  if (!backup || backup.schemaVersion !== 1) {
    throw new Error('Unsupported or corrupted Academic X backup file.');
  }

  const nowMs = Date.now();
  const semesters = Array.isArray(backup.cgpa?.semesters) ? backup.cgpa.semesters.slice(0, 20) : [];
  const retakePolicy = backup.cgpa?.retakePolicy === 'include_zero' ? 'include_zero' : 'exclude_if_retaken';
  const courses = Array.isArray(backup.attendance?.courses) ? backup.attendance.courses.slice(0, 30) : [];

  // 1. Restore CGPA locally + Firestore
  if (semesters.length > 0) {
    try {
      localStorage.setItem(
        `academicx_cgpa_v2_${userId}`,
        JSON.stringify({ semesters, retakePolicy, updatedAt: nowMs })
      );
    } catch {
      // ignore storage quota errors
    }

    try {
      await setDoc(
        doc(db, 'users', userId, 'academicRecords', 'cgpa'),
        {
          semesters,
          retakePolicy,
          cgpa: Number(backup.cgpa?.cgpa || 0),
          totalCredits: Number(backup.cgpa?.totalCredits || 0),
          clientUpdatedAt: nowMs,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, 'write', `users/${userId}/academicRecords/cgpa`);
    }
  }

  // 2. Restore Attendance locally + Firestore
  if (courses.length > 0) {
    try {
      localStorage.setItem(`academicx_attendance_${userId}`, JSON.stringify(courses));
      localStorage.setItem(
        `academicx_attendance_meta_${userId}`,
        JSON.stringify({ updatedAt: nowMs })
      );
    } catch {
      // ignore
    }

    try {
      await setDoc(
        doc(db, 'users', userId, 'academicRecords', 'attendance'),
        {
          courses,
          clientUpdatedAt: nowMs,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, 'write', `users/${userId}/academicRecords/attendance`);
    }
  }

  // 3. Restore Offline Bookmarks & Settings
  if (Array.isArray(backup.offlineSlideIds)) {
    try {
      localStorage.setItem('academicx_offline_slides', JSON.stringify(backup.offlineSlideIds));
    } catch {
      // ignore
    }
  }
  if (backup.settings && typeof backup.settings === 'object') {
    try {
      localStorage.setItem('userSettings', JSON.stringify(backup.settings));
    } catch {
      // ignore
    }
  }

  // 4. Merge Study Notes cleanly without creating duplicates by title+type
  let notesAdded = 0;
  const incomingNotes = Array.isArray(backup.studyNotes) ? backup.studyNotes.slice(0, 50) : [];
  if (incomingNotes.length > 0) {
    const existingSnap = await getDocs(
      query(collection(db, 'users', userId, 'studyNotes'), orderBy('createdAt', 'desc'), limit(100))
    );
    const existingKeys = new Set(
      existingSnap.docs.map((d) => `${d.data().type || ''}::${d.data().title || ''}`)
    );

    for (const note of incomingNotes) {
      const title = String(note.title || '').trim().slice(0, 180);
      const content = String(note.content || '').slice(0, 45000);
      const type = String(note.type || 'Restored Note').slice(0, 50);
      if (!title || !content) continue;
      if (existingKeys.has(`${type}::${title}`)) continue;

      await addDoc(collection(db, 'users', userId, 'studyNotes'), {
        userId,
        title,
        content,
        type,
        createdAt: serverTimestamp(),
      });
      existingKeys.add(`${type}::${title}`);
      notesAdded++;
    }
  }

  return {
    semestersRestored: semesters.length,
    coursesRestored: courses.length,
    notesAdded,
  };
}
