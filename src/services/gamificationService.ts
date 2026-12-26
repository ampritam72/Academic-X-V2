/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { doc, getDoc, serverTimestamp, updateDoc, type FieldValue } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getDhakaNowParts } from '../utils/academicUtils';

const syncedSessions = new Set<string>();

function getDhakaYesterdayStr(todayStr: string): string {
  const [y, m, d] = todayStr.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

export interface StreakSyncResult {
  updated: boolean;
  streakDays: number;
  pointsAwarded: number;
}

/**
 * Tracks a user's daily Academic X study streak (Asia/Dhaka calendar day)
 * and awards daily check-in XP (+5 first/comeback day, +10 consecutive streak day).
 * Safe against duplicate calls within the same day.
 */
export async function syncDailyStudyStreak(
  uid: string,
  profileData: {
    streakDays?: number;
    points?: number;
    lastActiveDate?: string;
  }
): Promise<StreakSyncResult | null> {
  if (!uid) return null;

  const { dateStr: todayStr } = getDhakaNowParts();
  const sessionGuardKey = `${uid}:${todayStr}`;
  if (profileData.lastActiveDate === todayStr || syncedSessions.has(sessionGuardKey)) {
    return {
      updated: false,
      streakDays: Math.max(1, Number(profileData.streakDays || 1)),
      pointsAwarded: 0,
    };
  }

  syncedSessions.add(sessionGuardKey);
  const yesterdayStr = getDhakaYesterdayStr(todayStr);
  const prevStreak = Math.max(0, Math.round(Number(profileData.streakDays || 0)));
  const prevPoints = Math.max(0, Math.round(Number(profileData.points || 0)));

  const isConsecutive = Boolean(profileData.lastActiveDate && profileData.lastActiveDate === yesterdayStr);
  const nextStreak = isConsecutive ? prevStreak + 1 : 1;
  const pointsAwarded = isConsecutive ? 10 : 5;
  const nextPoints = prevPoints + pointsAwarded;

  try {
    await updateDoc(doc(db, 'users', uid), {
      streakDays: nextStreak,
      points: nextPoints,
      lastActiveDate: todayStr,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      updated: true,
      streakDays: nextStreak,
      pointsAwarded,
    };
  } catch (err) {
    syncedSessions.delete(sessionGuardKey);
    console.warn('Could not sync daily study streak:', err);
    return null;
  }
}

/**
 * Awards bounded Academic XP points (1..20 per action) for productive study milestones
 * such as saving AI study notes, analyzing slides, or completing assignments/CTs.
 */
export async function awardStudyPoints(
  uid: string,
  delta: number,
  options?: { incrementNotes?: boolean }
): Promise<void> {
  if (!uid) return;
  const safeDelta = Math.max(1, Math.min(20, Math.round(delta)));

  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) return;
    const data = snap.data();
    const currentPoints = Math.max(0, Math.round(Number(data.points || 0)));
    const payload: Record<string, number | FieldValue> = {
      points: currentPoints + safeDelta,
      updatedAt: serverTimestamp(),
    };

    if (options?.incrementNotes) {
      const currentNotes = Math.max(0, Math.round(Number(data.savedNotesCount || 0)));
      payload.savedNotesCount = currentNotes + 1;
    }

    await updateDoc(userRef, payload);
  } catch (err) {
    console.warn('Could not award study points:', err);
  }
}
