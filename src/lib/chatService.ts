/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { db } from './firebase';
import {
  serverTimestamp,
  updateDoc,
  doc,
  arrayUnion,
  getDoc,
  setDoc,
} from 'firebase/firestore';

/**
 * Ensures a user is joined to their section-specific group chat based on their profile.
 * Matches firestore.rules isAllowedToJoinGroupChat() strictly so missing semester/section
 * never triggers permission-denied writes.
 */
export async function ensureUserJoinedSectionGroup(userId: string, studentId: string, profile?: any) {
  if (!userId || !studentId || !profile) return;

  const sem = String(profile.semester || '').trim();
  const sec = String(profile.section || '').trim();
  let groupChatId: string | undefined;

  // 1. Join Semester + Section group only when both semester and section exist on user doc
  if (sem && sec) {
    try {
      const groupName = `${sem} Semester - Section ${sec}`;
      groupChatId = `group_sem_${sem}_sec_${sec}`;

      const groupRef = doc(db, 'chats', groupChatId);
      const groupSnap = await getDoc(groupRef);

      if (!groupSnap.exists()) {
        await setDoc(groupRef, {
          type: 'group',
          participants: [userId],
          name: groupName,
          section: sec,
          semester: sem,
          lastMessage: 'Welcome to your section group!',
          lastMessageAt: serverTimestamp(),
        });
      } else {
        const data = groupSnap.data();
        if (!Array.isArray(data.participants) || !data.participants.includes(userId)) {
          await updateDoc(groupRef, { participants: arrayUnion(userId) });
        }
      }
    } catch (err) {
      console.warn('Could not sync section group chat:', err);
    }
  }

  // 2. Join "All CR's" if CR
  if (Array.isArray(profile.roles) && profile.roles.includes('CR')) {
    try {
      const crRef = doc(db, 'chats', 'group_all_crs');
      const crSnap = await getDoc(crRef);
      if (!crSnap.exists()) {
        await setDoc(crRef, {
          type: 'group',
          participants: [userId],
          name: "All CR's",
          lastMessage: 'Welcome to CR discussion!',
          lastMessageAt: serverTimestamp(),
        });
      } else {
        const data = crSnap.data();
        if (!Array.isArray(data.participants) || !data.participants.includes(userId)) {
          await updateDoc(crRef, { participants: arrayUnion(userId) });
        }
      }
    } catch (err) {
      console.warn('Could not sync CR group chat:', err);
    }
  }

  // 3. Join "All Club Leaders" if Club Leader
  if (Array.isArray(profile.roles) && profile.roles.includes('Club Leader')) {
    try {
      const leaderRef = doc(db, 'chats', 'group_all_club_leaders');
      const leaderSnap = await getDoc(leaderRef);
      if (!leaderSnap.exists()) {
        await setDoc(leaderRef, {
          type: 'group',
          participants: [userId],
          name: 'All Club Leaders',
          lastMessage: 'Welcome to Club Leaders discussion!',
          lastMessageAt: serverTimestamp(),
        });
      } else {
        const data = leaderSnap.data();
        if (!Array.isArray(data.participants) || !data.participants.includes(userId)) {
          await updateDoc(leaderRef, { participants: arrayUnion(userId) });
        }
      }
    } catch (err) {
      console.warn('Could not sync Club Leaders group chat:', err);
    }
  }

  return groupChatId;
}

/**
 * Assigns student ID ranges to sections in the database (Admin only)
 */
export async function setupSectionConfigs() {
  const configs = [
    { section: 'A', batch: '60', semester: '1st', minId: '100', maxId: '200' },
    { section: 'B', batch: '60', semester: '1st', minId: '201', maxId: '300' },
    { section: 'C', batch: '60', semester: '1st', minId: '301', maxId: '400' },
  ];

  for (const config of configs) {
    const id = `${config.batch}_${config.section}`;
    await setDoc(doc(db, 'sectionConfigs', id), config);
  }
}

/**
 * Default baseline role for all newly registered students.
 * Elevated roles (CR, Club Leader, Admin) must be granted explicitly via Admin Terminal (/roleGrants).
 */
export function getRolesForStudent(_studentId: string): string[] {
  return ['Student'];
}
