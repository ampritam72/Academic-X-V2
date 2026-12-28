/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getRoutineForDay, getTodayRoutine } from './routineService';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { loadUserCompletionsMap } from '../lib/directoryCache';
import { getDhakaNowParts, normalizeSection, normalizeSemester } from '../utils/academicUtils';
import type { UnifiedCalendarEvent } from '../types/calendar';
import { EVENT_CATEGORY_META } from '../types/calendar';
import { formatTime12h, getReminderTriggerEpochMs } from '../utils/calendarDateUtils';
import { showToast } from '../components/Toast';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

let classCheckInterval: ReturnType<typeof setInterval> | null = null;
let lastDeadlineCheck = 0;
let nativeChannelReady = false;
let nativeNotifSeq = 1000;
let lastScheduledClassDateKey = '';

const CLASS_NOTIF_ID_MIN = 100000;
const CLASS_NOTIF_ID_SPAN = 90000;
const CAL_NOTIF_ID_MIN = 200000;
const CAL_NOTIF_ID_SPAN = 90000;
const DHAKA_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function hashNamespacedId(key: string, min: number, span: number): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return min + (Math.abs(hash | 0) % span);
}

function dhakaDateMinutesToEpochMs(dateStr: string, totalMinutes: number): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  const ms = Date.parse(
    `${dateStr}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+06:00`
  );
  return Number.isFinite(ms) ? ms : null;
}

async function cancelPendingInRange(minId: number, maxIdExclusive: number): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const pending = await LocalNotifications.getPending();
    const toCancel = (pending?.notifications || [])
      .filter((n) => typeof n.id === 'number' && n.id >= minId && n.id < maxIdExclusive)
      .map((n) => ({ id: n.id }));
    if (toCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: toCancel });
    }
  } catch {
    // ignore cancellation errors on unsupported environments
  }
}

async function scheduleNativeClassReminders(userContext?: {
  semester?: string;
  section?: string;
}): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const settings = readSettings();
  if (!settings.classReminders) {
    await cancelPendingInRange(CLASS_NOTIF_ID_MIN, CLASS_NOTIF_ID_MIN + CLASS_NOTIF_ID_SPAN);
    lastScheduledClassDateKey = '';
    return;
  }

  const semester = normalizeSemester(userContext?.semester || localStorage.getItem('userSemester') || '');
  const section = normalizeSection(userContext?.section || localStorage.getItem('userSection') || '');
  if (!semester || !section) return;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    await ensureNativeHighPriorityChannel();

    await cancelPendingInRange(CLASS_NOTIF_ID_MIN, CLASS_NOTIF_ID_MIN + CLASS_NOTIF_ID_SPAN);

    const nowMs = Date.now();
    const todayParts = getDhakaNowParts(new Date(nowMs));
    const tomorrowParts = getDhakaNowParts(new Date(nowMs + 24 * 60 * 60 * 1000));
    const daysToSchedule: Array<{ dateStr: string; weekday: string }> = [
      { dateStr: todayParts.dateStr, weekday: DHAKA_WEEKDAYS[todayParts.weekdayIndex] },
      { dateStr: tomorrowParts.dateStr, weekday: DHAKA_WEEKDAYS[tomorrowParts.weekdayIndex] },
    ];

    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      channelId: string;
      smallIcon: string;
      iconColor: string;
      schedule: { at: Date; allowWhileIdle: boolean };
      extra: { tag: string; kind: string };
    }> = [];
    const seenIds = new Set<number>();

    for (const day of daysToSchedule) {
      const classes = getRoutineForDay(day.weekday, semester, section);
      if (!classes || classes.length === 0) continue;

      for (const cls of classes) {
        const startMins = parseStartMinutes(cls.time);
        if (startMins === null) continue;
        const triggerMins = startMins - 15;
        if (triggerMins < 0) continue;
        const triggerMs = dhakaDateMinutesToEpochMs(day.dateStr, triggerMins);
        if (triggerMs === null || triggerMs <= nowMs + 10_000) continue;

        const key = `class-${day.dateStr}-${cls.code}-${cls.time}-${cls.room}`;
        const id = hashNamespacedId(key, CLASS_NOTIF_ID_MIN, CLASS_NOTIF_ID_SPAN);
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        notifications.push({
          id,
          title: 'Class Reminder (15 min)',
          body: `${cls.title || cls.code} starts at ${cls.time} in Room ${cls.room || 'TBA'}.`,
          channelId: 'academicx_alerts',
          smallIcon: 'ic_launcher',
          iconColor: '#1A64F0',
          schedule: { at: new Date(triggerMs), allowWhileIdle: true },
          extra: { tag: key, kind: 'class' },
        });
      }
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
    lastScheduledClassDateKey = todayParts.dateStr;
  } catch {
    // non-fatal on native platforms without exact alarm permission
  }
}

async function scheduleNativeCalendarReminders(events: UnifiedCalendarEvent[]): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const settings = readSettings();
  if (!settings.deadlineReminders && !settings.classReminders) {
    await cancelPendingInRange(CAL_NOTIF_ID_MIN, CAL_NOTIF_ID_MIN + CAL_NOTIF_ID_SPAN);
    return;
  }

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return;
    await ensureNativeHighPriorityChannel();

    await cancelPendingInRange(CAL_NOTIF_ID_MIN, CAL_NOTIF_ID_MIN + CAL_NOTIF_ID_SPAN);

    const nowMs = Date.now();
    const maxHorizonMs = nowMs + 30 * 24 * 60 * 60 * 1000;
    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      channelId: string;
      smallIcon: string;
      iconColor: string;
      schedule: { at: Date; allowWhileIdle: boolean };
      extra: { tag: string; kind: string };
    }> = [];
    const seenIds = new Set<number>();

    for (const evt of events) {
      if (evt.source === 'routine' || evt.source === 'notice') continue;
      if (evt.completed || evt.reminder === 'none') continue;
      const triggerMs = getReminderTriggerEpochMs(evt.date, evt.startTime, evt.allDay, evt.reminder);
      if (triggerMs === null || triggerMs <= nowMs + 10_000 || triggerMs > maxHorizonMs) continue;

      const key = getCalendarNotifiedKey(evt);
      const id = hashNamespacedId(key, CAL_NOTIF_ID_MIN, CAL_NOTIF_ID_SPAN);
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const categoryLabel = EVENT_CATEGORY_META[evt.type].label;
      const timeLabel = evt.allDay ? 'All Day' : formatTime12h(evt.startTime) || 'Scheduled';
      const body = [evt.course, timeLabel, evt.room ? `Room ${evt.room}` : '']
        .filter(Boolean)
        .join(' · ');

      notifications.push({
        id,
        title: `${categoryLabel} Reminder: ${evt.title}`,
        body: body || `Scheduled for ${evt.date}`,
        channelId: 'academicx_alerts',
        smallIcon: 'ic_launcher',
        iconColor: '#1A64F0',
        schedule: { at: new Date(triggerMs), allowWhileIdle: true },
        extra: { tag: key, kind: 'calendar' },
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications: notifications.slice(0, 40) });
    }
  } catch {
    // non-fatal on native platforms without exact alarm permission
  }
}

export const NOTIFICATION_SETTINGS_EVENT = 'academicx-notification-settings-changed';

export type NotificationSettings = {
  classReminders: boolean;
  deadlineReminders: boolean;
  noticeAlerts: boolean;
  chatAlerts: boolean;
};

function readSettings(): NotificationSettings {
  try {
    const settingsStr = localStorage.getItem('userSettings');
    if (!settingsStr) {
      return {
        classReminders: true,
        deadlineReminders: true,
        noticeAlerts: true,
        chatAlerts: true,
      };
    }
    const parsed = JSON.parse(settingsStr);
    return {
      classReminders: parsed.classReminders !== false,
      deadlineReminders: parsed.deadlineReminders !== false,
      noticeAlerts: parsed.noticeAlerts !== false,
      chatAlerts: parsed.chatAlerts !== false,
    };
  } catch {
    return {
      classReminders: true,
      deadlineReminders: true,
      noticeAlerts: true,
      chatAlerts: true,
    };
  }
}

export function saveNotificationSettings(next: NotificationSettings): void {
  try {
    localStorage.setItem('userSettings', JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(NOTIFICATION_SETTINGS_EVENT, { detail: next }));
  } catch {
    // ignore storage errors
  }
}

async function ensureNativeHighPriorityChannel(): Promise<void> {
  if (!Capacitor.isNativePlatform() || nativeChannelReady) return;
  try {
    await LocalNotifications.createChannel({
      id: 'academicx_alerts',
      name: 'Academic X Alerts',
      description: 'Heads-up alerts for classes, deadlines, notices, and chats',
      importance: 5,
      visibility: 1,
      vibration: true,
      lights: true,
      lightColor: '#1A64F0',
    });
    nativeChannelReady = true;
  } catch {
    // Ignore on platforms where channels are unsupported
  }
}

export function getNotificationPermissionStatus(): 'granted' | 'denied' | 'default' | 'unsupported' {
  if (typeof window === 'undefined') return 'unsupported';
  if (Capacitor.isNativePlatform()) {
    try {
      const cached = localStorage.getItem('ax_native_notif_perm');
      if (cached === 'granted' || cached === 'denied' || cached === 'default') return cached;
      return 'default';
    } catch {
      return 'default';
    }
  }
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function refreshNativeNotificationPermissionStatus(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  if (!Capacitor.isNativePlatform()) return getNotificationPermissionStatus();
  try {
    const status = await LocalNotifications.checkPermissions();
    const mapped: 'granted' | 'denied' | 'default' =
      status.display === 'granted'
        ? 'granted'
        : status.display === 'denied'
          ? 'denied'
          : 'default';
    try {
      localStorage.setItem('ax_native_notif_perm', mapped);
    } catch {}
    return mapped;
  } catch {
    return 'default';
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  if (Capacitor.isNativePlatform()) {
    try {
      await ensureNativeHighPriorityChannel();
      const status = await LocalNotifications.requestPermissions();
      const granted = status.display === 'granted';
      try {
        localStorage.setItem('ax_native_notif_perm', granted ? 'granted' : 'denied');
      } catch {}
      return granted;
    } catch {
      return false;
    }
  }

  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission !== 'denied') {
    const permission = await Notification.requestPermission();
    return permission === 'granted';
  }
  return false;
}

export function showNotification(title: string, options?: NotificationOptions): void {
  if (typeof window === 'undefined') return;

  // Native Capacitor APK: real Android/iOS heads-up popup notification (like WhatsApp / Alarm)
  if (Capacitor.isNativePlatform()) {
    void (async () => {
      try {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') return;
        await ensureNativeHighPriorityChannel();
        const id = (nativeNotifSeq = (nativeNotifSeq % 2000000000) + 1);
        await LocalNotifications.schedule({
          notifications: [
            {
              id,
              title,
              body: options?.body || '',
              channelId: 'academicx_alerts',
              smallIcon: 'ic_launcher',
              iconColor: '#1A64F0',
              schedule: { at: new Date(Date.now() + 150) },
              extra: { tag: options?.tag || '' },
            },
          ],
        });
      } catch {
        // Fallback to in-app toast if native notification scheduling fails
        showToast(`${title}${options?.body ? `: ${options.body}` : ''}`, 'info');
      }
    })();
    return;
  }

  if (!('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const mergedOptions: NotificationOptions = {
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    ...options,
  };

  // Prefer Service Worker registration.showNotification so background PWA tabs & Android Chrome work reliably
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.ready
      .then((registration) => {
        if (registration && typeof registration.showNotification === 'function') {
          return registration.showNotification(title, mergedOptions);
        }
        new Notification(title, mergedOptions);
      })
      .catch(() => {
        try {
          new Notification(title, mergedOptions);
        } catch {
          // ignore environments where direct Notification constructor is restricted
        }
      });
    return;
  }

  try {
    new Notification(title, mergedOptions);
  } catch {
    // ignore restricted browser contexts
  }
}

function parseStartMinutes(timeStr: string): number | null {
  if (!timeStr || timeStr.toUpperCase() === 'TBA') return null;
  const match = timeStr.trim().toUpperCase().match(/(\d{1,2})[:.](\d{2})\s*(AM|PM)?/);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const modifier = match[3] || '';
  if (hours === 12 && modifier === 'AM') hours = 0;
  else if (hours < 12 && modifier === 'PM') hours += 12;
  else if (!modifier && hours >= 1 && hours <= 6) hours += 12;
  return hours * 60 + mins;
}

function cleanupOldDeadlineNotifications(todayStr: string, tomorrowStr: string) {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('notified-deadline-') && !k.endsWith(`-${todayStr}`) && !k.endsWith(`-${tomorrowStr}`)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage errors
  }
}

/**
 * Checks assignments/CTs due tomorrow (Asia/Dhaka date) and skips items completed by the current student.
 */
export async function checkUpcomingDeadlines(userContext?: { semester?: string; section?: string }) {
  const currentUser = auth.currentUser;
  if (!currentUser) return;

  const settings = readSettings();
  if (!settings.deadlineReminders) return;

  try {
    const { dateStr, tomorrowStr } = getDhakaNowParts();
    cleanupOldDeadlineNotifications(dateStr, tomorrowStr);

    const userSem = normalizeSemester(userContext?.semester || '');
    const userSec = normalizeSection(userContext?.section || '');

    const q = query(
      collection(db, 'assignments'),
      where('deadline', '==', tomorrowStr),
      limit(25)
    );
    const querySnapshot = await getDocs(q);
    if (querySnapshot.empty) return;

    const matchingDocs = querySnapshot.docs.filter((docSnap) => {
      const data = docSnap.data();
      if (data.status === 'done') return false;
      if (data.section && userSec && normalizeSection(data.section) !== userSec) return false;
      if (data.semester && userSem && normalizeSemester(data.semester) !== userSem) return false;
      return true;
    });
    if (matchingDocs.length === 0) return;

    const completionsMap = await loadUserCompletionsMap(
      currentUser.uid,
      matchingDocs.map((d) => d.id)
    );

    for (const docSnap of matchingDocs) {
      const data = docSnap.data();
      const isCompletedByMe =
        completionsMap[docSnap.id] !== undefined
          ? Boolean(completionsMap[docSnap.id])
          : Array.isArray(data.completedBy) && data.completedBy.includes(currentUser.uid);

      if (isCompletedByMe) continue;

      const typeLabel = data.type === 'ct' ? 'Class Test (CT)' : 'Assignment';
      const notifiedKey = `notified-deadline-${currentUser.uid}-${docSnap.id}-${tomorrowStr}`;

      if (!localStorage.getItem(notifiedKey)) {
        showNotification(`Upcoming ${typeLabel}!`, {
          body: `1 day left! "${data.title}" for ${data.course} is due tomorrow (${data.deadline}).`,
        });
        localStorage.setItem(notifiedKey, 'true');
      }
    }
  } catch (error) {
    console.error('Error checking upcoming deadlines:', error);
  }
}

/**
 * Starts active-app reminder loop (15-minute window before classes in Asia/Dhaka + 30-min deadline check).
 * Note: Web intervals fire while the app tab/PWA is active; true closed-app push requires VAPID Web Push.
 */
export function startClassReminderService(userContext?: { semester?: string; section?: string }) {
  if (classCheckInterval) {
    clearInterval(classCheckInterval);
    classCheckInterval = null;
  }

  const runClassCheck = () => {
    const settings = readSettings();
    if (!settings.classReminders) return;

    const semester = normalizeSemester(userContext?.semester || localStorage.getItem('userSemester') || '');
    const section = normalizeSection(userContext?.section || localStorage.getItem('userSection') || '');
    if (!semester || !section) return;

    const todayClasses = getTodayRoutine(semester, section);
    if (!todayClasses || todayClasses.length === 0) return;

    const { dateStr, totalMinutes } = getDhakaNowParts();

    for (const cls of todayClasses) {
      const startMins = parseStartMinutes(cls.time);
      if (startMins === null) continue;
      const diffMinutes = startMins - totalMinutes;

      // Bounded 15-minute window (1..15 min before class) so 60s interval drift never misses 15m notice
      if (diffMinutes > 0 && diffMinutes <= 15) {
        const notifiedKey = `notified-class-${dateStr}-${cls.code}-${cls.time}`;
        if (!sessionStorage.getItem(notifiedKey)) {
          showNotification('Class Reminder (15 min)', {
            body: `${cls.title || cls.code} starts in ${diffMinutes} min at Room ${cls.room}.`,
          });
          sessionStorage.setItem(notifiedKey, 'true');
        }
      }
    }
  };

  runClassCheck();
  void scheduleNativeClassReminders(userContext);
  checkUpcomingDeadlines(userContext);
  lastDeadlineCheck = Date.now();

  classCheckInterval = setInterval(() => {
    runClassCheck();
    const todayKey = getDhakaNowParts().dateStr;
    if (Capacitor.isNativePlatform() && todayKey !== lastScheduledClassDateKey) {
      void scheduleNativeClassReminders(userContext);
    }
    const nowTime = Date.now();
    if (nowTime - lastDeadlineCheck > 30 * 60 * 1000) {
      lastDeadlineCheck = nowTime;
      checkUpcomingDeadlines(userContext);
    }
  }, 60000);
}

export function stopClassReminderService() {
  if (classCheckInterval) {
    clearInterval(classCheckInterval);
    classCheckInterval = null;
  }
  lastScheduledClassDateKey = '';
  void cancelPendingInRange(CLASS_NOTIF_ID_MIN, CLASS_NOTIF_ID_MIN + CLASS_NOTIF_ID_SPAN);
}

export function notifyNewNotice(title: string, body: string, tag?: string) {
  const settings = readSettings();
  if (!settings.noticeAlerts) return;
  showNotification('New Notice: ' + title, {
    body: body.slice(0, 180),
    tag: tag || `notice-${Date.now()}`,
  });
}

export function notifyNewChatMessage(senderName: string, messagePreview: string, chatId: string) {
  const settings = readSettings();
  if (!settings.chatAlerts) return;
  showNotification(senderName || 'New Message', {
    body: (messagePreview || 'Sent an attachment').slice(0, 160),
    tag: `chat-${chatId}`,
  });
}

/**
 * Registers Firebase Cloud Messaging (Web Push) token if VITE_FIREBASE_VAPID_KEY is configured
 * and the browser supports Push API + Service Workers. Fails gracefully when unconfigured.
 */
export async function registerWebPushIfConfigured(uid: string): Promise<string | null> {
  const vapidKey = (import.meta as any).env?.VITE_FIREBASE_VAPID_KEY as string | undefined;
  if (!uid || !vapidKey || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const permitted = await requestNotificationPermission();
    if (!permitted) return null;
    const { isSupported, getMessaging, getToken } = await import('firebase/messaging');
    const supported = await isSupported();
    if (!supported) return null;
    const registration = await navigator.serviceWorker.ready;
    const messaging = getMessaging();
    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });
    if (!token) return null;
    const { doc, setDoc, serverTimestamp } = await import('firebase/firestore');
    const tokenDocId = token.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'web_push';
    await setDoc(doc(db, 'users', uid, 'pushTokens', tokenDocId), {
      userId: uid,
      token,
      platform: 'web',
      updatedAt: serverTimestamp(),
    });
    return token;
  } catch {
    return null;
  }
}

/* -------------------------------------------------------------------------- */
/* Calendar Schedule Event Reminders (Active-PWA / In-Session Scheduler)      */
/* -------------------------------------------------------------------------- */

let calendarReminderTimer: ReturnType<typeof setInterval> | null = null;
let activeCalendarEventsRef: UnifiedCalendarEvent[] = [];

function getCalendarNotifiedKey(evt: UnifiedCalendarEvent): string {
  return `notified-cal-${evt.id}-${evt.date}-${evt.startTime || 'allday'}-${evt.reminder}`;
}

function cleanupOldCalendarReminderKeys(validKeys: Set<string>) {
  try {
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('notified-cal-') && !validKeys.has(k)) {
        toRemove.push(k);
      }
    }
    toRemove.slice(0, 60).forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore storage quota/privacy mode errors
  }
}

function evaluateCalendarReminders() {
  const settings = readSettings();
  if (!settings.deadlineReminders && !settings.classReminders) return;

  const now = Date.now();
  const LOOKBACK_WINDOW_MS = 3 * 60 * 1000; // 3-minute tolerance for timer jitter

  for (const evt of activeCalendarEventsRef) {
    // Routine classes & NoticeBoard deadlines are already handled by startClassReminderService;
    // handle personal & section_official reminders here to avoid duplicate notifications.
    if (evt.source === 'routine' || evt.source === 'notice') continue;
    if (evt.completed || evt.reminder === 'none') continue;

    const triggerMs = getReminderTriggerEpochMs(evt.date, evt.startTime, evt.allDay, evt.reminder);
    if (triggerMs === null) continue;

    const delta = now - triggerMs;
    if (delta >= 0 && delta <= LOOKBACK_WINDOW_MS) {
      const key = getCalendarNotifiedKey(evt);
      try {
        if (localStorage.getItem(key)) continue;
        localStorage.setItem(key, String(now));
      } catch {
        continue;
      }

      const categoryLabel = EVENT_CATEGORY_META[evt.type].label;
      const timeLabel = evt.allDay ? 'All Day' : formatTime12h(evt.startTime) || 'Scheduled';
      const body = [evt.course, timeLabel, evt.room ? `Room ${evt.room}` : '']
        .filter(Boolean)
        .join(' · ');

      showNotification(`${categoryLabel} Reminder: ${evt.title}`, {
        body: body || `Scheduled for ${evt.date}`,
        tag: key,
      });
      showToast(`Reminder: ${evt.title}${body ? ` (${body})` : ''}`, 'info');
    }
  }
}

/**
 * Keeps in-session calendar event reminders synchronized with live CalendarContext state.
 * Note: Web timers only execute while the PWA/tab is active; closed-app push notifications
 * require a server-side Web Push / FCM backend.
 */
export function syncCalendarEventReminders(events: UnifiedCalendarEvent[]) {
  activeCalendarEventsRef = events;

  const validKeys = new Set(
    events
      .filter((e) => e.source !== 'routine' && e.source !== 'notice' && e.reminder !== 'none')
      .map(getCalendarNotifiedKey)
  );
  cleanupOldCalendarReminderKeys(validKeys);

  evaluateCalendarReminders();
  void scheduleNativeCalendarReminders(events);

  if (!calendarReminderTimer) {
    calendarReminderTimer = setInterval(evaluateCalendarReminders, 30000);
  }
}

export function stopCalendarEventReminders() {
  activeCalendarEventsRef = [];
  if (calendarReminderTimer) {
    clearInterval(calendarReminderTimer);
    calendarReminderTimer = null;
  }
  void cancelPendingInRange(CAL_NOTIF_ID_MIN, CAL_NOTIF_ID_MIN + CAL_NOTIF_ID_SPAN);
}

