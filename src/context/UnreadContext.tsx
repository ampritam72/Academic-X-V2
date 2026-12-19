/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
  ReactNode,
} from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from './AuthContext';
import { notifyNewChatMessage, notifyNewNotice } from '../services/notificationService';
import { normalizeSection, normalizeSemester } from '../utils/academicUtils';

export interface LatestNoticePreview {
  id: string;
  scope: 'Dept' | 'Section';
  title: string;
  subtitle?: string;
  ts: number;
  dateLabel?: string;
  authorId: string;
  isPinned?: boolean;
  isUnread: boolean;
}

interface UnreadContextType {
  unreadChatsCount: number;
  unreadNoticesCount: number;
  unreadByChatId: Record<string, boolean>;
  latestNotices: LatestNoticePreview[];
  markChatRead: (chatId: string) => void;
  markNoticesRead: () => void;
  setActiveChatId: (chatId: string | null) => void;
  setIsOnNoticesScreen: (active: boolean) => void;
}

const UnreadContext = createContext<UnreadContextType>({
  unreadChatsCount: 0,
  unreadNoticesCount: 0,
  unreadByChatId: {},
  latestNotices: [],
  markChatRead: () => {},
  markNoticesRead: () => {},
  setActiveChatId: () => {},
  setIsOnNoticesScreen: () => {},
});

function toMillis(ts: any): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  return 0;
}

function loadChatReadMap(uid: string): Record<string, number> {
  try {
    const raw = localStorage.getItem(`academicx_chat_reads_${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveChatReadMap(uid: string, map: Record<string, number>) {
  try {
    localStorage.setItem(`academicx_chat_reads_${uid}`, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function loadNoticeReadAt(uid: string): number {
  try {
    const raw = localStorage.getItem(`academicx_notice_read_at_${uid}`);
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return n;
    }
    // First-time baseline: mark older historical notices as already seen so new users don't get flooded
    const baseline = Date.now() - 24 * 60 * 60 * 1000;
    localStorage.setItem(`academicx_notice_read_at_${uid}`, String(baseline));
    return baseline;
  } catch {
    return Date.now();
  }
}

export function UnreadProvider({ children }: { children: ReactNode }) {
  const { user, hasRole } = useAuth();
  const isAdmin = hasRole('Admin');

  const [chatReads, setChatReads] = useState<Record<string, number>>({});
  const [noticeReadAt, setNoticeReadAt] = useState<number>(Date.now());
  const [chatItems, setChatItems] = useState<
    Array<{ id: string; lastMessageAt: number; lastMessageSenderId: string; name: string; lastMessage: string }>
  >([]);
  const [globalNoticeTimestamps, setGlobalNoticeTimestamps] = useState<
    Array<{
      id: string;
      ts: number;
      authorId: string;
      title: string;
      subtitle?: string;
      dateLabel?: string;
      isPinned?: boolean;
      scope: 'Dept';
    }>
  >([]);
  const [deptNoticeTimestamps, setDeptNoticeTimestamps] = useState<
    Array<{
      id: string;
      ts: number;
      authorId: string;
      title: string;
      subtitle?: string;
      dateLabel?: string;
      isPinned?: boolean;
      scope: 'Dept';
    }>
  >([]);
  const [sectionNoticeTimestamps, setSectionNoticeTimestamps] = useState<
    Array<{
      id: string;
      ts: number;
      authorId: string;
      title: string;
      subtitle?: string;
      dateLabel?: string;
      isPinned?: boolean;
      scope: 'Section';
    }>
  >([]);

  const activeChatIdRef = useRef<string | null>(null);
  const isOnNoticesRef = useRef<boolean>(false);

  const setActiveChatId = useCallback((chatId: string | null) => {
    activeChatIdRef.current = chatId;
  }, []);

  const setIsOnNoticesScreen = useCallback((active: boolean) => {
    isOnNoticesRef.current = active;
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setChatReads({});
      setChatItems([]);
      setGlobalNoticeTimestamps([]);
      setDeptNoticeTimestamps([]);
      setSectionNoticeTimestamps([]);
      return;
    }
    setChatReads(loadChatReadMap(user.id));
    setNoticeReadAt(loadNoticeReadAt(user.id));
  }, [user?.id]);

  const markChatRead = useCallback(
    (chatId: string) => {
      if (!user?.id || !chatId) return;
      const now = Date.now();
      setChatReads((prev) => {
        const next = { ...prev, [chatId]: now };
        saveChatReadMap(user.id, next);
        return next;
      });
    },
    [user?.id]
  );

  const markNoticesRead = useCallback(() => {
    if (!user?.id) return;
    const now = Date.now();
    setNoticeReadAt(now);
    try {
      localStorage.setItem(`academicx_notice_read_at_${user.id}`, String(now));
    } catch {
      // ignore
    }
  }, [user?.id]);

  // 1. Live Chats Listener (unread counts + background push alerts)
  useEffect(() => {
    if (!user?.id) return;
    let initialLoaded = false;
    const seenMsgTimestamps = new Map<string, number>();

    const chatsQuery = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', user.id),
      limit(40)
    );

    return onSnapshot(
      chatsQuery,
      (snapshot) => {
        const mapped = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            lastMessageAt: toMillis(data.lastMessageAt),
            lastMessageSenderId: String(data.lastMessageSenderId || ''),
            name: String(data.name || 'Academic X Chat'),
            lastMessage: String(data.lastMessage || ''),
          };
        });

        if (initialLoaded) {
          for (const item of mapped) {
            const prevTs = seenMsgTimestamps.get(item.id) || 0;
            if (
              item.lastMessageAt > prevTs &&
              item.lastMessageAt > 0 &&
              item.lastMessageSenderId !== user.id
            ) {
              if (activeChatIdRef.current === item.id && document.visibilityState === 'visible') {
                markChatRead(item.id);
              } else {
                notifyNewChatMessage(item.name, item.lastMessage, item.id);
              }
            }
          }
        }

        mapped.forEach((item) => {
          seenMsgTimestamps.set(item.id, item.lastMessageAt);
        });
        initialLoaded = true;
        setChatItems(mapped);
      },
      (err) => {
        console.warn('Unread chat listener fallback:', err);
      }
    );
  }, [user?.id, markChatRead]);

  // 2. Live Global Notices Listener
  useEffect(() => {
    if (!user?.id) return;
    let initialLoaded = false;
    const seenIds = new Set<string>();

    const noticesQuery = query(collection(db, 'notices'), orderBy('createdAt', 'desc'), limit(20));

    return onSnapshot(
      noticesQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ts: toMillis(data.createdAt),
            authorId: String(data.authorId || ''),
            title: String(data.title || 'Department Notice'),
            content: String(data.content || ''),
            isPinned: Boolean(data.isPinned || data.pinned),
          };
        });

        if (initialLoaded) {
          for (const item of list) {
            if (!seenIds.has(item.id) && item.authorId !== user.id) {
              if (isOnNoticesRef.current && document.visibilityState === 'visible') {
                markNoticesRead();
              } else {
                notifyNewNotice(item.title, item.content, `global-notice-${item.id}`);
              }
            }
          }
        }

        list.forEach((item) => seenIds.add(item.id));
        initialLoaded = true;
        setGlobalNoticeTimestamps(
          list.map(({ id, ts, authorId, title, content, isPinned }) => ({
            id: `notice-${id}`,
            ts,
            authorId,
            title,
            subtitle: content ? content.slice(0, 80) : undefined,
            isPinned,
            scope: 'Dept',
          }))
        );
      },
      (err) => {
        console.warn('Global notice unread listener fallback:', err);
      }
    );
  }, [user?.id, markNoticesRead]);

  // 2b. Live Department Notices Listener (NoticeBoard Department Tab)
  useEffect(() => {
    if (!user?.id) return;
    const deptQuery = query(collection(db, 'dept_notices'), orderBy('createdAt', 'desc'), limit(10));
    return onSnapshot(
      deptQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: `dept-${d.id}`,
            ts: toMillis(data.createdAt),
            authorId: String(data.authorId || ''),
            title: String(data.title || 'Department Notice'),
            dateLabel: data.date ? String(data.date) : undefined,
            isPinned: Boolean(data.isPinned || data.pinned),
            scope: 'Dept' as const,
          };
        });
        setDeptNoticeTimestamps(list);
      },
      (err) => {
        console.warn('Dept notice preview listener fallback:', err);
      }
    );
  }, [user?.id]);

  // 3. Live Section Notices Listener
  useEffect(() => {
    if (!user?.id) return;
    const userSection = normalizeSection(user.section || '');
    const userSemester = normalizeSemester(user.semester || '');
    if (!isAdmin && (!userSection || !userSemester)) {
      setSectionNoticeTimestamps([]);
      return;
    }

    let initialLoaded = false;
    const seenIds = new Set<string>();

    const sectionQuery = isAdmin
      ? query(collection(db, 'section_notices'), orderBy('createdAt', 'desc'), limit(20))
      : query(
          collection(db, 'section_notices'),
          where('section', '==', userSection),
          where('semester', '==', userSemester),
          limit(20)
        );

    return onSnapshot(
      sectionQuery,
      (snapshot) => {
        const list = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ts: toMillis(data.createdAt),
            authorId: String(data.authorId || ''),
            sender: String(data.sender || 'CR'),
            role: String(data.role || 'CR'),
            content: String(data.content || ''),
          };
        });

        if (initialLoaded) {
          for (const item of list) {
            if (!seenIds.has(item.id) && item.authorId !== user.id) {
              if (isOnNoticesRef.current && document.visibilityState === 'visible') {
                markNoticesRead();
              } else {
                notifyNewNotice(
                  `${item.role} ${item.sender}`,
                  item.content,
                  `section-notice-${item.id}`
                );
              }
            }
          }
        }

        list.forEach((item) => seenIds.add(item.id));
        initialLoaded = true;
        setSectionNoticeTimestamps(
          list.map(({ id, ts, authorId, sender, role, content }) => ({
            id: `sec-${id}`,
            ts,
            authorId,
            title: content || 'New section announcement',
            subtitle: sender ? `${role || 'CR'} · ${sender}` : undefined,
            scope: 'Section',
          }))
        );
      },
      (err) => {
        console.warn('Section notice unread listener fallback:', err);
      }
    );
  }, [user?.id, user?.section, user?.semester, isAdmin, markNoticesRead]);

  const unreadByChatId = useMemo(() => {
    const map: Record<string, boolean> = {};
    if (!user?.id) return map;
    for (const chat of chatItems) {
      if (!chat.lastMessageAt || !chat.lastMessage) continue;
      if (chat.lastMessageSenderId && chat.lastMessageSenderId === user.id) continue;
      const lastRead = chatReads[chat.id] || 0;
      if (chat.lastMessageAt > lastRead) {
        map[chat.id] = true;
      }
    }
    return map;
  }, [chatItems, chatReads, user?.id]);

  const unreadChatsCount = useMemo(
    () => Object.values(unreadByChatId).filter(Boolean).length,
    [unreadByChatId]
  );

  const unreadNoticesCount = useMemo(() => {
    if (!user?.id) return 0;
    const all = [...globalNoticeTimestamps, ...deptNoticeTimestamps, ...sectionNoticeTimestamps];
    return all.filter((n) => n.ts > noticeReadAt && n.authorId !== user.id).length;
  }, [globalNoticeTimestamps, deptNoticeTimestamps, sectionNoticeTimestamps, noticeReadAt, user?.id]);

  const latestNotices = useMemo<LatestNoticePreview[]>(() => {
    const merged = [
      ...globalNoticeTimestamps,
      ...deptNoticeTimestamps,
      ...sectionNoticeTimestamps,
    ].map((n) => ({
      id: n.id,
      scope: n.scope,
      title: n.title,
      subtitle: n.subtitle,
      ts: n.ts,
      dateLabel: n.dateLabel,
      authorId: n.authorId,
      isPinned: n.isPinned,
      isUnread: Boolean(user?.id && n.ts > noticeReadAt && n.authorId !== user.id),
    }));

    merged.sort((a, b) => {
      if (Boolean(b.isPinned) !== Boolean(a.isPinned)) {
        return Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
      }
      return b.ts - a.ts;
    });

    const deduped: LatestNoticePreview[] = [];
    const seenTitle = new Set<string>();
    for (const item of merged) {
      const key = `${item.scope}:${item.title.trim().toLowerCase()}`;
      if (seenTitle.has(key)) continue;
      seenTitle.add(key);
      deduped.push(item);
      if (deduped.length >= 2) break;
    }
    return deduped;
  }, [globalNoticeTimestamps, deptNoticeTimestamps, sectionNoticeTimestamps, noticeReadAt, user?.id]);

  const value = useMemo<UnreadContextType>(
    () => ({
      unreadChatsCount,
      unreadNoticesCount,
      unreadByChatId,
      latestNotices,
      markChatRead,
      markNoticesRead,
      setActiveChatId,
      setIsOnNoticesScreen,
    }),
    [
      unreadChatsCount,
      unreadNoticesCount,
      unreadByChatId,
      latestNotices,
      markChatRead,
      markNoticesRead,
      setActiveChatId,
      setIsOnNoticesScreen,
    ]
  );

  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

export function useUnread() {
  return useContext(UnreadContext);
}
