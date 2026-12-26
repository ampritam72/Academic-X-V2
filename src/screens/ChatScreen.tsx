/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Send,
  Plus,
  User,
  Users,
  Smile,
  Paperclip,
  Mic,
  Check,
  CheckCheck,
  Image as ImageIcon,
  FileText,
  X,
  Camera,
  Info,
  Reply,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  serverTimestamp,
  getDoc,
  doc,
  updateDoc,
  arrayUnion,
  Timestamp,
} from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { ensureUserJoinedSectionGroup } from '../lib/chatService';
import {
  getCachedPublicDirectory,
  searchPublicDirectoryByStudentId,
} from '../lib/directoryCache';
import { useAuth } from '../context/AuthContext';
import { useUnread } from '../context/UnreadContext';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { ModalPortal } from '../components/ModalPortal';
import { isSafeChatMediaUrl } from '../utils/academicUtils';
import { showToast } from '../components/Toast';
import { ChatListSkeleton } from '../components/SkeletonLoaders';
import { DefaultAvatar } from '../components/DefaultAvatar';
import { ImagePreviewModal, type PreviewItem } from '../components/ImagePreviewModal';

interface Message {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: any;
  fileUrl?: string;
  fileType?: string;
  replyToText?: string;
  replyToSender?: string;
  deliveredTo?: string[];
  readBy?: string[];
}

interface Conversation {
  id: string;
  type: 'personal' | 'group';
  participants: string[];
  lastMessage: string;
  lastMessageAt: any;
  name?: string;
  section?: string;
  batch?: string;
  avatarUrl?: string;
}

interface ChatScreenProps {
  onBack?: () => void;
}

export function ChatScreen({ onBack: _onBack }: ChatScreenProps) {
  const [activeTab, setActiveTab] = useState<'Personal' | 'Group'>('Personal');
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedChat, setSelectedChat] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [convSearchQuery, setConvSearchQuery] = useState('');
  const [showConvSearch, setShowConvSearch] = useState(false);
  const [showUserSearch, setShowUserSearch] = useState(false);
  const [users, setUsers] = useState<any[]>([]);
  const [msgLimit, setMsgLimit] = useState(60);
  const [isSending, setIsSending] = useState(false);
  const sendingRef = useRef(false);
  const messageEndRef = useRef<HTMLDivElement>(null);

  const currentUser = auth.currentUser;
  const { user } = useAuth();
  const { unreadByChatId, markChatRead, setActiveChatId } = useUnread();
  const [, setIsJoiningGroup] = useState(false);

  const isInitialLoadRef = useRef(true);

  useEffect(() => {
    if (selectedChat?.id) {
      setActiveChatId(selectedChat.id);
      markChatRead(selectedChat.id);
    } else {
      setActiveChatId(null);
    }
    return () => {
      setActiveChatId(null);
    };
  }, [selectedChat?.id, markChatRead, setActiveChatId]);

  useEffect(() => {
    isInitialLoadRef.current = true;
    setMsgLimit(60);
    window.scrollTo({ top: 0, behavior: 'instant' as any });
    document.documentElement.scrollTo({ top: 0, behavior: 'instant' as any });
    document.body.scrollTo({ top: 0, behavior: 'instant' as any });
  }, [selectedChat?.id]);

  const [userProfiles, setUserProfiles] = useState<
    Record<
      string,
      {
        fullName: string;
        avatarUrl: string;
        studentId?: string;
        batch?: string;
        section?: string;
        semester?: string;
        roles?: string[];
      }
    >
  >({});

  const userProfilesRef = useRef(userProfiles);
  userProfilesRef.current = userProfiles;
  const processedReceiptIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!currentUser?.uid) return;
    const idsToFetch = new Set<string>();
    const validIdPattern = /^[a-zA-Z0-9_-]{1,128}$/;

    conversations.forEach((c) => {
      if (c.type === 'personal' && Array.isArray(c.participants)) {
        const recipientId = c.participants.find((id) => id !== currentUser.uid);
        if (recipientId && validIdPattern.test(recipientId)) idsToFetch.add(recipientId);
      }
    });

    if (selectedChat) {
      messages.forEach((m) => {
        if (m.senderId && validIdPattern.test(m.senderId)) idsToFetch.add(m.senderId);
      });
    }

    const cachedProfiles = userProfilesRef.current;
    const uniqueIds = Array.from(idsToFetch).filter((id) => !cachedProfiles[id]);
    if (uniqueIds.length === 0) return;

    let cancelled = false;
    const fetchUsers = async () => {
      const results = await Promise.allSettled(
        uniqueIds.map((uid) => getDoc(doc(db, 'publicProfiles', uid)))
      );
      if (cancelled) return;

      const fetchedBatch: typeof userProfiles = {};
      let updated = false;

      results.forEach((res, index) => {
        const uid = uniqueIds[index];
        if (res.status === 'fulfilled' && res.value.exists()) {
          const data = res.value.data();
          fetchedBatch[uid] = {
            fullName: data.fullName || 'User',
            avatarUrl: data.avatarUrl || '',
            studentId: data.studentId || '',
            batch: data.batch || '',
            section: data.section || '',
            semester: data.semester || '',
            roles: Array.isArray(data.roles) ? data.roles : [],
          };
          updated = true;
        }
      });

      if (updated) {
        setUserProfiles((prev) => ({ ...prev, ...fetchedBatch }));
      }
    };

    fetchUsers().catch(() => {
      // Gracefully ignore transient profile lookup errors
    });
    return () => {
      cancelled = true;
    };
  }, [conversations, selectedChat, messages, currentUser?.uid]);

  useEffect(() => {
    if (user?.id && user?.studentId) {
      setIsJoiningGroup(true);
      ensureUserJoinedSectionGroup(user.id, user.studentId, user).finally(() => setIsJoiningGroup(false));
    }
  }, [user?.id, user?.studentId, user?.batch, user?.semester, user?.section, user?.roles?.join(',')]);

  useEffect(() => {
    if (messages.length > 0) {
      if (isInitialLoadRef.current) {
        messageEndRef.current?.scrollIntoView({ behavior: 'instant' as any });
        isInitialLoadRef.current = false;
      } else {
        messageEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [messages]);

  useEffect(() => {
    if (!currentUser) return;

    setLoading(true);
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', currentUser.uid),
      limit(40)
    );

    const getTimeMs = (ts: any): number => {
      if (!ts) return 0;
      if (typeof ts.toMillis === 'function') return ts.toMillis();
      if (typeof ts.seconds === 'number') return ts.seconds * 1000;
      return 0;
    };

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const convs = snapshot.docs
          .map((docSnap) => {
            const raw = docSnap.data() as Partial<Conversation>;
            return {
              ...raw,
              id: docSnap.id,
              participants: Array.isArray(raw.participants) ? raw.participants : [],
              lastMessage: typeof raw.lastMessage === 'string' ? raw.lastMessage : '',
            } as Conversation;
          })
          .sort((a, b) => getTimeMs(b.lastMessageAt) - getTimeMs(a.lastMessageAt));
        setConversations(convs);
        setLoading(false);
      },
      (error) => {
        console.error('Conversations listener error:', error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [currentUser]);

  useEffect(() => {
    if (!selectedChat) return;

    const q = query(
      collection(db, 'chats', selectedChat.id, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(msgLimit)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const msgs = snapshot.docs
          .map(
            (docSnap) =>
              ({
                id: docSnap.id,
                ...docSnap.data(),
              } as Message)
          )
          .reverse();
        setMessages(msgs);
      },
      (error) => {
        console.error('Messages listener error:', error);
        showToast('Could not load conversation messages.', 'error');
      }
    );

    return () => unsubscribe();
  }, [selectedChat?.id, msgLimit]);

  // Mark incoming personal chat messages as delivered & seen (debounced + id-tracked)
  useEffect(() => {
    if (!selectedChat || selectedChat.type !== 'personal' || !currentUser?.uid || messages.length === 0) return;
    const chatId = selectedChat.id;
    const uid = currentUser.uid;
    const unreadIncoming = messages.filter((m) => {
      if (!m.id || m.senderId === uid) return false;
      const receiptKey = `${chatId}:${m.id}`;
      if (processedReceiptIdsRef.current.has(receiptKey)) return false;
      const delivered = Array.isArray(m.deliveredTo) && m.deliveredTo.includes(uid);
      const seen = Array.isArray(m.readBy) && m.readBy.includes(uid);
      return !delivered || !seen;
    });
    if (unreadIncoming.length === 0) return;

    const batch = unreadIncoming.slice(-15);
    const timer = setTimeout(() => {
      batch.forEach((m) => {
        const receiptKey = `${chatId}:${m.id}`;
        processedReceiptIdsRef.current.add(receiptKey);
        updateDoc(doc(db, 'chats', chatId, 'messages', m.id), {
          deliveredTo: arrayUnion(uid),
          readBy: arrayUnion(uid),
        }).catch(() => {
          // Non-critical if rules restrict or offline
        });
      });
    }, 300);

    return () => clearTimeout(timer);
  }, [messages, selectedChat?.id, selectedChat?.type, currentUser?.uid]);

  const [replyTo, setReplyTo] = useState<Message | null>(null);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingRef.current) return;
    const msgText = newMessage.trim();
    if (!msgText || !selectedChat || !currentUser) return;
    if (msgText.length > 5000) {
      showToast('Message exceeds maximum 5,000 characters.', 'error');
      return;
    }

    sendingRef.current = true;
    setIsSending(true);
    const currentReply = replyTo;
    setNewMessage('');
    setReplyTo(null);

    try {
      await addDoc(collection(db, 'chats', selectedChat.id, 'messages'), {
        senderId: currentUser.uid,
        senderName: (user?.fullName || currentUser.displayName || 'User').slice(0, 120),
        text: msgText,
        ...(currentReply
          ? {
              replyToText: String(currentReply.text || (currentReply.fileType ? `[${currentReply.fileType}]` : '')).slice(0, 120),
              replyToSender: String(currentReply.senderName || 'User').slice(0, 120),
            }
          : {}),
        deliveredTo: [],
        readBy: [],
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'chats', selectedChat.id), {
        lastMessage: msgText.slice(0, 480),
        lastMessageSenderId: currentUser.uid,
        lastMessageAt: serverTimestamp(),
      });
      markChatRead(selectedChat.id);
    } catch (err) {
      console.error('Error sending message', err);
      setNewMessage(msgText);
      showToast('Failed to send message.', 'error');
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  };

  const startPersonalChat = async (targetUser: any) => {
    if (!currentUser || targetUser.id === currentUser.uid) return;

    const existing = conversations.find(
      (c) => c.type === 'personal' && Array.isArray(c.participants) && c.participants.includes(targetUser.id)
    );

    if (existing) {
      setSelectedChat(existing);
      setShowUserSearch(false);
      return;
    }

    try {
      const newChatRef = await addDoc(collection(db, 'chats'), {
        type: 'personal',
        participants: [currentUser.uid, targetUser.id],
        lastMessage: 'Started a conversation',
        lastMessageSenderId: currentUser.uid,
        lastMessageAt: serverTimestamp(),
        name: String(targetUser.fullName || 'User').slice(0, 150),
        avatarUrl: targetUser.avatarUrl || '',
      });

      setSelectedChat({
        id: newChatRef.id,
        type: 'personal',
        participants: [currentUser.uid, targetUser.id],
        lastMessage: 'Started a conversation',
        lastMessageAt: Timestamp.now(),
        name: targetUser.fullName || 'User',
        avatarUrl: targetUser.avatarUrl || '',
      });
      setShowUserSearch(false);
    } catch (err) {
      console.error('Error starting chat', err);
      showToast('Unable to start chat right now.', 'error');
    }
  };

  const searchUsers = async (customQuery?: string) => {
    const rawTerm = (customQuery !== undefined ? customQuery : searchQuery).trim();
    const term = rawTerm.toLowerCase();
    try {
      const directory = await getCachedPublicDirectory();
      const allUsers = directory.filter((u) => u.id !== currentUser?.uid);

      if (!term) {
        setUsers(allUsers.slice(0, 15));
        return;
      }

      const matched = allUsers.filter((u) => {
        const nameMatch = String(u.fullName || '').toLowerCase().includes(term);
        const idMatch = String(u.studentId || '').toLowerCase().includes(term);
        return nameMatch || idMatch;
      });

      if (matched.length === 0 && /^[a-zA-Z0-9_-]{3,24}$/.test(rawTerm)) {
        const remote = await searchPublicDirectoryByStudentId(rawTerm);
        setUsers(remote.filter((u) => u.id !== currentUser?.uid).slice(0, 10));
        return;
      }

      setUsers(matched.slice(0, 20));
    } catch (err) {
      console.error('Error searching public profiles:', err);
      showToast('Could not load student directory.', 'error');
    }
  };

  const groupCount = conversations.filter((c) => c.type === 'group').length;

  const filteredConversations = conversations.filter((c) => {
    const matchesTab = activeTab === 'Personal' ? c.type === 'personal' : c.type === 'group';
    if (!matchesTab) return false;
    if (!convSearchQuery.trim()) return true;
    const q = convSearchQuery.trim().toLowerCase();
    const recipientId = c.type === 'personal' ? c.participants.find((id) => id !== currentUser?.uid) : null;
    const recipientProfile = recipientId ? userProfiles[recipientId] : null;
    const displayName = (recipientProfile?.fullName || c.name || '').toLowerCase();
    const lastMsg = (c.lastMessage || '').toLowerCase();
    return displayName.includes(q) || lastMsg.includes(q);
  });

  const openNewChatModal = () => {
    setShowUserSearch(true);
    searchUsers('');
  };

  return (
    <div className="h-[100dvh] bg-transparent flex flex-col transition-colors overflow-hidden relative">
      <AnimatePresence mode="wait" initial={false}>
        {!selectedChat ? (
          <motion.div
            key="chat-list"
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -16 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="h-full flex flex-col"
          >
            {/* Academic X Brand Inbox Header */}
            <header className="px-5 safe-top-header ax-brand-header text-white space-y-3.5 sticky top-0 z-30">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 bg-white/15 border border-white/25 rounded-[14px] flex items-center justify-center text-white shrink-0">
                    <MessageSquare size={20} fill="currentColor" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="text-[21px] font-extrabold text-white tracking-tight leading-tight truncate">
                      Chats
                    </h1>
                    <p className="text-[12px] font-medium text-blue-100 leading-tight mt-0.5 truncate">
                      Messages and community
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={openNewChatModal}
                    aria-label="Start new chat"
                    className="w-10 h-10 rounded-full bg-white text-[#1A64F0] flex items-center justify-center active:scale-90 transition-transform cursor-pointer shadow-sm"
                  >
                    <Plus size={19} strokeWidth={2.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowConvSearch((prev) => {
                        if (prev) setConvSearchQuery('');
                        return !prev;
                      });
                    }}
                    aria-label="Search conversations"
                    className={`w-10 h-10 rounded-full border flex items-center justify-center active:scale-90 transition-all cursor-pointer ${
                      showConvSearch
                        ? 'bg-white border-white text-[#1A64F0]'
                        : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                    }`}
                  >
                    <Search size={17} strokeWidth={2.2} />
                  </button>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {showConvSearch && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="overflow-hidden"
                  >
                    <div className="relative">
                      <Search
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-slate-400"
                        size={15}
                      />
                      <input
                        autoFocus
                        type="text"
                        value={convSearchQuery}
                        onChange={(e) => setConvSearchQuery(e.target.value)}
                        placeholder="Search messages or chats..."
                        className="w-full bg-white dark:bg-[#0F1B33] text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-slate-400 border border-white/20 rounded-2xl py-2.5 pl-10 pr-9 text-[13px] font-medium focus:outline-none focus:ring-2 focus:ring-white/40"
                      />
                      {convSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setConvSearchQuery('')}
                          aria-label="Clear search"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </header>

            {/* Main Conversations & Suggested Section */}
            <main className="flex-1 px-5 pt-4 space-y-4 overflow-y-auto no-scrollbar safe-bottom-scroll">
              {/* Personal / Group Segmented Toggle — directly below blue header */}
              <div className="ax-segment p-1 rounded-2xl grid grid-cols-2 gap-1">
                {(['Personal', 'Group'] as const).map((tab) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`relative py-2 rounded-xl text-[13px] font-extrabold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        isActive
                          ? 'text-white'
                          : 'text-[#475569] dark:text-slate-300 hover:text-[#1A64F0] dark:hover:text-white'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="chatTabPill"
                          transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                          className="absolute inset-0 rounded-xl bg-[#1A64F0] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{tab}</span>
                      {tab === 'Group' && groupCount > 0 && (
                        <span
                          className={`relative z-10 min-w-[18px] h-[18px] px-1 rounded-full text-[10.5px] font-extrabold inline-flex items-center justify-center tabular-nums ${
                            isActive
                              ? 'bg-white/25 text-white'
                              : 'bg-[#1A64F0]/15 text-[#1A64F0] dark:text-[#60A5FA]'
                          }`}
                        >
                          {groupCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {loading ? (
                <ChatListSkeleton count={4} />
              ) : (
                <>
                  {/* Conversations List Card */}
                  {filteredConversations.length === 0 ? (
                    <div className="ax-card rounded-[22px] py-12 px-6 flex flex-col items-center text-center space-y-3">
                      <div className="w-14 h-14 bg-[#EBF3FF] dark:bg-[#17264A] rounded-2xl flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA]">
                        <MessageSquare size={26} />
                      </div>
                      <div>
                        <p className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
                          No {activeTab.toLowerCase()} chats yet
                        </p>
                        <p className="text-[12px] text-[#64748B] dark:text-slate-400 mt-0.5">
                          {activeTab === 'Personal'
                            ? 'Tap + above to start messaging a classmate.'
                            : 'Your section group appears here automatically.'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="ax-card rounded-[22px] divide-y divide-[#EDF3FC] dark:divide-[#1B2A4A] overflow-hidden">
                      {filteredConversations.map((chat) => {
                        const recipientId =
                          chat.type === 'personal' && Array.isArray(chat.participants)
                            ? chat.participants.find((id) => id !== currentUser?.uid)
                            : null;
                        const recipientProfile = recipientId ? userProfiles[recipientId] : null;
                        const chatName = recipientProfile?.fullName || chat.name || 'Chat';
                        const chatAvatar = recipientProfile?.avatarUrl || chat.avatarUrl;
                        const isUnread = Boolean(unreadByChatId[chat.id]);

                        return (
                          <button
                            key={chat.id}
                            type="button"
                            onClick={() => {
                              markChatRead(chat.id);
                              setSelectedChat(chat);
                            }}
                            className="w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-[#F5F8FF] dark:hover:bg-[#152240] active:bg-[#EBF3FF] dark:active:bg-[#1A2A4D] transition-colors cursor-pointer"
                          >
                            <div className="relative shrink-0">
                              <div className="w-12 h-12 bg-[#EBF3FF] dark:bg-[#17264A] border border-[#DCE8FA] dark:border-[#243963] rounded-[15px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] font-bold overflow-hidden">
                                {chatAvatar ? (
                                  <img src={chatAvatar} alt={chatName} className="w-full h-full object-cover object-top" />
                                ) : chat.type === 'personal' ? (
                                  <DefaultAvatar className="w-full h-full" />
                                ) : (
                                  <Users size={21} />
                                )}
                              </div>
                              {isUnread && (
                                <span
                                  aria-label="Unread message"
                                  className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#1A64F0] ring-2 ring-white dark:ring-[#111B33]"
                                />
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <h4
                                  className={`text-[14.5px] truncate ${
                                    isUnread
                                      ? 'font-extrabold text-[#0F172A] dark:text-white'
                                      : 'font-bold text-[#0F172A] dark:text-white'
                                  }`}
                                >
                                  {chatName}
                                </h4>
                                <span
                                  className={`text-[11px] tabular-nums shrink-0 ${
                                    isUnread ? 'font-extrabold text-[#1A64F0] dark:text-[#60A5FA]' : 'font-semibold text-[#94A3B8]'
                                  }`}
                                >
                                  {chat.lastMessageAt?.toDate
                                    ? chat.lastMessageAt
                                        .toDate()
                                        .toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                    : 'Now'}
                                </span>
                              </div>
                              <p
                                className={`text-[12.5px] truncate mt-0.5 ${
                                  isUnread
                                    ? 'font-bold text-[#0F172A] dark:text-slate-100'
                                    : 'font-medium text-[#64748B] dark:text-slate-400'
                                }`}
                              >
                                {chat.lastMessage}
                              </p>
                            </div>
                          </button>
                        );
                      })}

                    </div>
                  )}

                  {/* Suggested Actions Section — shown in Personal tab only */}
                  {activeTab === 'Personal' && (
                    <section className="space-y-2.5 pb-2">
                      <h2 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white px-0.5">
                        Suggested
                      </h2>
                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={openNewChatModal}
                          className="w-full ax-card clay-hover rounded-[18px] px-4 py-3.5 flex items-center gap-3.5 text-left cursor-pointer"
                        >
                          <div className="w-10 h-10 rounded-xl bg-[#1A64F0] text-white flex items-center justify-center shrink-0 clay-icon-well">
                            <Users size={19} strokeWidth={2.1} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[14px] font-bold text-[#0F172A] dark:text-white leading-snug truncate">
                              Message a Classmate
                            </p>
                            <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 leading-snug truncate mt-0.5">
                              Find peers by name or student ID
                            </p>
                          </div>
                          <ChevronRight size={17} className="text-[#94A3B8] shrink-0" />
                        </button>
                      </div>
                    </section>
                  )}
                </>
              )}
            </main>
          </motion.div>
        ) : (
          <motion.div
            key={`chat-window-${selectedChat.id}`}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="h-full"
          >
            <ChatWindow
              chat={selectedChat}
              messages={messages}
              onSend={handleSendMessage}
              isSending={isSending}
              newMessage={newMessage}
              setNewMessage={setNewMessage}
              onBack={() => setSelectedChat(null)}
              currentUser={currentUser}
              messageEndRef={messageEndRef}
              userProfiles={userProfiles}
              replyTo={replyTo}
              setReplyTo={setReplyTo}
              canLoadOlder={messages.length >= msgLimit}
              onLoadOlder={() => setMsgLimit((prev) => prev + 60)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* User Search Modal */}
      <ModalPortal>
        <AnimatePresence>
          {showUserSearch && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowUserSearch(false)}
            className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-sm px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] flex flex-col items-center justify-center"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md ax-modal-card rounded-[24px] overflow-hidden text-[#0F172A] dark:text-slate-100 max-h-[86dvh] flex flex-col"
            >
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div>
                  <h2 className="text-[16px] font-extrabold text-white">Start New Chat</h2>
                  <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                    Message a classmate or senior
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowUserSearch(false)}
                  aria-label="Close student search"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-5 flex-1 overflow-hidden flex flex-col space-y-4">
              <div className="relative">
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    searchUsers(e.target.value);
                  }}
                  onKeyUp={(e) => e.key === 'Enter' && searchUsers()}
                  placeholder="Search by name or student ID..."
                  className="w-full ax-input rounded-2xl py-3 pl-4 pr-11 text-[13px] font-medium"
                />
                <button
                  type="button"
                  onClick={() => searchUsers()}
                  aria-label="Search students"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                >
                  <Search size={17} />
                </button>
              </div>

              <div className="space-y-2 flex-1 overflow-y-auto no-scrollbar">
                {users.length === 0 ? (
                  <p className="text-xs text-[#64748B] dark:text-slate-400 text-center py-8 font-medium">
                    No matching students found.
                  </p>
                ) : (
                  users.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => startPersonalChat(u)}
                      className="w-full p-3 bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] rounded-2xl flex items-center gap-3 text-left cursor-pointer hover:border-[#1A64F0]/40 transition-all"
                    >
                      <div className="w-10 h-10 bg-[#EBF3FF] dark:bg-[#17264A] rounded-full flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] font-extrabold text-xs overflow-hidden shrink-0">
                        {u.avatarUrl ? (
                          <img src={u.avatarUrl} alt={u.fullName} className="w-full h-full object-cover" />
                        ) : (
                          u.fullName?.charAt(0) || 'U'
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-bold truncate">{u.fullName}</p>
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 font-mono">
                          {u.studentId}
                        </p>
                      </div>
                      <ChevronRight size={15} className="text-[#94A3B8] shrink-0" />
                    </button>
                  ))
                )}
              </div>
              </div>
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}

interface ChatWindowProps {
  chat: Conversation;
  messages: Message[];
  onSend: (e: React.FormEvent) => void;
  isSending: boolean;
  newMessage: string;
  setNewMessage: (val: string) => void;
  onBack: () => void;
  currentUser: any;
  messageEndRef: React.RefObject<HTMLDivElement | null>;
  userProfiles: Record<
    string,
    {
      fullName: string;
      avatarUrl: string;
      studentId?: string;
      batch?: string;
      section?: string;
      semester?: string;
      roles?: string[];
    }
  >;
  replyTo: Message | null;
  setReplyTo: (msg: Message | null) => void;
  canLoadOlder: boolean;
  onLoadOlder: () => void;
}

function ChatWindow({
  chat,
  messages,
  onSend,
  isSending,
  newMessage,
  setNewMessage,
  onBack,
  currentUser,
  messageEndRef,
  userProfiles,
  replyTo,
  setReplyTo,
  canLoadOlder,
  onLoadOlder,
}: ChatWindowProps) {
  const { user } = useAuth();
  const [showMenu, setShowMenu] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [msgSearch, setMsgSearch] = useState('');
  const [showMsgSearch, setShowMsgSearch] = useState(false);
  const [previewItem, setPreviewItem] = useState<PreviewItem | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const emojis = ['😀', '😂', '🥰', '😎', '😭', '🥺', '🤔', '👍', '❤️', '🔥', '✨', '🎉'];

  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        const mimeType = mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunksRef.current, { type: mimeType });
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const result = ev.target?.result as string;
          if (!currentUser?.uid) return;
          if (!result || result.length > 740000 || !isSafeChatMediaUrl(result, 'audio')) {
            showToast('Voice message is too large or unsupported (max ~500KB). Please record a shorter clip.', 'error');
            return;
          }
          try {
            await addDoc(collection(db, 'chats', chat.id, 'messages'), {
              senderId: currentUser.uid,
              senderName: (user?.fullName || currentUser.displayName || 'User').slice(0, 120),
              text: 'Audio Message',
              fileUrl: result,
              fileType: 'audio',
              deliveredTo: [],
              readBy: [],
              createdAt: serverTimestamp(),
            });
            await updateDoc(doc(db, 'chats', chat.id), {
              lastMessage: 'Sent a voice message',
              lastMessageSenderId: currentUser.uid,
              lastMessageAt: serverTimestamp(),
            });
          } catch (err) {
            console.error('Error sending audio', err);
            showToast('Failed to send voice message.', 'error');
          }
        };
        reader.readAsDataURL(audioBlob);
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      };

      mediaRecorder.start();
      setIsRecording(true);
    } catch (err) {
      console.error('Error accessing mic', err);
      showToast('Could not access microphone', 'error');
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !currentUser?.uid || isUploadingFile) return;

    const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
    const ALLOWED_DOC_TYPES = new Set([
      'application/pdf',
      'text/plain',
      'application/zip',
      'application/x-zip-compressed',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ]);
    const normalizedMime = (file.type || '').toLowerCase();
    const isImage = ALLOWED_IMAGE_TYPES.has(normalizedMime);
    const isAllowedDoc = ALLOWED_DOC_TYPES.has(normalizedMime);

    if (!isImage && !isAllowedDoc) {
      showToast('Unsupported file type. Share PNG/JPG/WebP/GIF images, PDF, TXT, ZIP, or Office docs.', 'error');
      setShowAttach(false);
      return;
    }

    if (!isImage && file.size > 500 * 1024) {
      showToast('Document must be under 500KB for direct chat transfer.', 'error');
      setShowAttach(false);
      return;
    }

    setIsUploadingFile(true);
    try {
      let resultDataUrl: string;
      if (isImage) {
        const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.chatPhoto);
        resultDataUrl = compressed.dataUrl;
      } else {
        resultDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target?.result as string);
          reader.onerror = () => reject(new Error('File read failed'));
          reader.readAsDataURL(file);
        });
      }

      const targetType = isImage ? 'image' : 'doc';
      if (!resultDataUrl || resultDataUrl.length > 740000 || !isSafeChatMediaUrl(resultDataUrl, targetType)) {
        showToast('Encoded attachment exceeds safe transfer size (740KB) or format. Please choose another file.', 'error');
        return;
      }

      await addDoc(collection(db, 'chats', chat.id, 'messages'), {
        senderId: currentUser.uid,
        senderName: (user?.fullName || currentUser?.displayName || 'User').slice(0, 120),
        text: file.name.slice(0, 200),
        fileUrl: resultDataUrl,
        fileType: targetType,
        deliveredTo: [],
        readBy: [],
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'chats', chat.id), {
        lastMessage: isImage ? 'Sent an image' : 'Sent a file',
        lastMessageSenderId: currentUser.uid,
        lastMessageAt: serverTimestamp(),
      });
    } catch (err) {
      console.error(err);
      showToast('Error sending file', 'error');
    } finally {
      setIsUploadingFile(false);
      setShowAttach(false);
    }
  };

  const recipientId =
    chat.type === 'personal' && Array.isArray(chat.participants)
      ? chat.participants.find((id) => id !== currentUser?.uid)
      : null;
  const recipientProfile = recipientId ? userProfiles[recipientId] : null;
  const chatName = recipientProfile?.fullName || chat.name || 'Chat';
  const chatAvatar = recipientProfile?.avatarUrl || chat.avatarUrl;

  return (
    <div className="h-full flex flex-col bg-transparent transition-colors relative">
      {/* Chat Profile / Group Info Modal */}
      <ModalPortal>
        <AnimatePresence>
          {showProfileModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowProfileModal(false)}
            className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-sm px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] flex items-center justify-center"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm ax-modal-card rounded-[24px] overflow-hidden text-[#0F172A] dark:text-slate-100"
            >
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-[14.5px] font-extrabold text-white tracking-tight">
                    {chat.type === 'group' ? 'Group Details' : 'Student Profile'}
                  </h3>
                  <p className="text-[11px] font-semibold text-blue-100 mt-0.5 truncate">
                    {chatName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowProfileModal(false)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
                  aria-label="Close profile dialog"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-6 space-y-4">

              <div className="flex flex-col items-center text-center gap-2.5 pt-1">
                <div className="w-18 h-18 rounded-full bg-[#EBF3FF] dark:bg-[#17264A] border-2 border-[#DCE8FA] dark:border-[#243963] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] font-extrabold text-xl overflow-hidden shadow-md">
                  {chatAvatar ? (
                    <img src={chatAvatar} alt={chatName} className="w-full h-full object-cover" />
                  ) : chat.type === 'personal' ? (
                    chatName?.charAt(0) || 'U'
                  ) : (
                    <Users size={28} />
                  )}
                </div>
                <div>
                  <h4 className="text-base font-extrabold">{chatName}</h4>
                  {chat.type === 'personal' && recipientProfile?.studentId && (
                    <p className="text-xs font-mono font-bold text-[#64748B] dark:text-slate-400 mt-0.5">
                      ID: {recipientProfile.studentId}
                    </p>
                  )}
                  {chat.type === 'group' && (
                    <p className="text-xs font-semibold text-[#64748B] dark:text-slate-400 mt-0.5">
                      {chat.participants?.length || 0} Members
                    </p>
                  )}
                </div>
              </div>

              {chat.type === 'personal' ? (
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-center">
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">Batch</p>
                    <p className="text-xs font-extrabold mt-0.5">{recipientProfile?.batch || '—'}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-center">
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">Semester</p>
                    <p className="text-xs font-extrabold mt-0.5">{recipientProfile?.semester || '—'}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-center">
                    <p className="text-[10px] font-bold uppercase text-[#64748B]">Section</p>
                    <p className="text-xs font-extrabold mt-0.5">{recipientProfile?.section || '—'}</p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] space-y-1.5 text-xs">
                  {chat.batch && (
                    <div className="flex justify-between">
                      <span className="font-semibold text-[#64748B]">Batch</span>
                      <span className="font-extrabold">{chat.batch}</span>
                    </div>
                  )}
                  {chat.section && (
                    <div className="flex justify-between">
                      <span className="font-semibold text-[#64748B]">Section</span>
                      <span className="font-extrabold">{chat.section}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#64748B]">Channel Type</span>
                    <span className="font-extrabold">Section / Group Chat</span>
                  </div>
                </div>
              )}

              {chat.type === 'personal' && recipientProfile?.roles && recipientProfile.roles.length > 0 && (
                <div className="flex flex-wrap justify-center gap-1.5">
                  {recipientProfile.roles.map((role) => (
                    <span
                      key={role}
                      className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="w-full py-3 rounded-xl gradient-btn text-xs font-bold cursor-pointer"
              >
                Close
              </button>
              </div>
            </motion.div>
          </motion.div>
        )}
        </AnimatePresence>
      </ModalPortal>

      <header className="px-4 safe-top-header ax-brand-header text-white flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to chats"
            className="w-9 h-9 rounded-[12px] bg-white/15 hover:bg-white/25 border border-white/25 text-white active:scale-90 transition-all flex items-center justify-center shrink-0 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 bg-white/18 border border-white/30 rounded-[13px] flex items-center justify-center text-white font-extrabold overflow-hidden shrink-0 text-xs">
              {chatAvatar ? (
                <img src={chatAvatar} alt={chatName} className="w-full h-full object-cover object-top" />
              ) : chat.type === 'personal' ? (
                <DefaultAvatar className="w-full h-full" />
              ) : (
                <Users size={18} />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-extrabold text-white text-[14.5px] leading-tight truncate">{chatName}</h3>
              <p className="text-[11px] font-medium text-emerald-200 mt-0.5">
                {chat.type === 'group' ? `${chat.participants?.length || 0} members` : 'Active Now'}
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 relative">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowMenu(!showMenu)}
              aria-label="Conversation options"
              className={`w-9 h-9 rounded-[12px] flex items-center justify-center transition-colors cursor-pointer border ${
                showMenu
                  ? 'bg-white border-white text-[#1A64F0]'
                  : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
              }`}
            >
              <Info size={18} />
            </button>

            <AnimatePresence>
              {showMenu && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="absolute right-0 top-full mt-2 w-52 ax-card rounded-[16px] overflow-hidden z-50 text-xs font-bold"
                >
                  <div className="p-1.5 flex flex-col">
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileModal(true);
                        setShowMenu(false);
                      }}
                      className="flex items-center gap-2.5 w-full p-2.5 text-left hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-xl transition-colors text-[#0F172A] dark:text-slate-200 cursor-pointer"
                    >
                      {chat.type === 'group' ? (
                        <Users size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                      ) : (
                        <User size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                      )}
                      {chat.type === 'group' ? 'Group Info' : 'View Profile'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowMsgSearch(!showMsgSearch);
                        setShowMenu(false);
                      }}
                      className="flex items-center gap-2.5 w-full p-2.5 text-left hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-xl transition-colors text-[#0F172A] dark:text-slate-200 cursor-pointer"
                    >
                      <Search size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" /> Search in Conversation
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      {showMsgSearch && (
        <div className="px-4 py-2.5 bg-[#EBF3FF] dark:bg-[#0D162D] border-b border-[#DCE8FA] dark:border-[#1E2E52] flex items-center gap-2">
          <Search size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />
          <input
            value={msgSearch}
            onChange={(e) => setMsgSearch(e.target.value)}
            placeholder="Filter messages in this chat..."
            className="flex-1 bg-transparent text-xs font-semibold text-[#0F172A] dark:text-white outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setShowMsgSearch(false);
              setMsgSearch('');
            }}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      )}

      <main className="flex-1 p-4 overflow-y-auto space-y-4 no-scrollbar bg-transparent relative">
        {canLoadOlder && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              onClick={onLoadOlder}
              className="px-4 py-1.5 rounded-full ax-card text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
            >
              Load older messages
            </button>
          </div>
        )}
        <div className="flex items-center justify-center my-2 relative z-10">
          <div className="h-[1px] flex-1 bg-[#E6EEF9] dark:bg-[#1B2A4A]" />
          <span className="px-3 text-[10px] font-bold text-[#64748B] uppercase tracking-wider">Messages</span>
          <div className="h-[1px] flex-1 bg-[#E6EEF9] dark:bg-[#1B2A4A]" />
        </div>

        {messages
          .filter((m) => !msgSearch.trim() || (m.text || '').toLowerCase().includes(msgSearch.toLowerCase()))
          .map((msg, idx) => {
            const isMe = msg.senderId === currentUser?.uid;
            const senderProfile = msg.senderId ? userProfiles[msg.senderId] : null;
            const senderAvatar = senderProfile?.avatarUrl || (msg as any).senderAvatarUrl || '';
            const senderName = senderProfile?.fullName || msg.senderName || 'User';

            return (
              <div key={msg.id || idx} className={`flex ${isMe ? 'justify-end' : 'justify-start'} relative z-10 group`}>
                <div className={`max-w-[82%] flex items-end gap-2 ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                  {!isMe && (
                    <div className="w-7 h-7 rounded-full bg-[#EBF3FF] dark:bg-[#17264A] shrink-0 overflow-hidden mb-1 border border-[#DCE8FA] dark:border-[#243963] select-none">
                      <img
                        src={
                          senderAvatar ||
                          `https://ui-avatars.com/api/?name=${encodeURIComponent(senderName)}&background=1A64F0&color=fff`
                        }
                        alt="User"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex flex-col">
                    {!isMe && <span className="text-[11px] font-bold text-[#64748B] mb-1 ml-1">{senderName}</span>}
                    <div
                      className={`py-2.5 px-3.5 rounded-[18px] text-[13px] leading-relaxed shadow-sm max-w-full break-words ${
                        isMe
                          ? 'bg-[#1A64F0] text-white rounded-br-[6px]'
                          : 'ax-card text-[#0F172A] dark:text-slate-100 rounded-bl-[6px]'
                      }`}
                    >
                      {msg.replyToText && (
                        <div
                          className={`mb-1.5 px-2.5 py-1 rounded-[10px] text-[11px] border-l-2 ${
                            isMe
                              ? 'bg-white/15 border-white/80 text-white'
                              : 'bg-[#EBF3FF] dark:bg-[#17264A] border-[#1A64F0] text-[#475569] dark:text-slate-300'
                          }`}
                        >
                          <p className="font-extrabold text-[10px]">{msg.replyToSender}</p>
                          <p className="truncate">{msg.replyToText}</p>
                        </div>
                      )}
                      {msg.fileUrl && isSafeChatMediaUrl(msg.fileUrl, msg.fileType) ? (
                        msg.fileType === 'image' ? (
                          <div className="flex flex-col gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewItem({
                                  url: msg.fileUrl!,
                                  title: msg.text || 'Photo',
                                  type: 'image',
                                  fileName: msg.text || 'photo.png',
                                })
                              }
                              className="block rounded-xl overflow-hidden cursor-zoom-in text-left"
                            >
                              <img
                                src={msg.fileUrl}
                                alt="attachment"
                                className="max-w-[200px] max-h-[200px] rounded-xl object-cover"
                              />
                            </button>
                            <span className="opacity-85 text-xs break-all">{msg.text}</span>
                          </div>
                        ) : msg.fileType === 'audio' ? (
                          <audio controls src={msg.fileUrl} className="max-w-[200px]" />
                        ) : (msg.text || '').toLowerCase().endsWith('.pdf') || msg.fileUrl.startsWith('data:application/pdf') ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewItem({
                                url: msg.fileUrl!,
                                title: msg.text || 'PDF Document',
                                type: 'pdf',
                                fileName: msg.text || 'document.pdf',
                              })
                            }
                            className="flex items-center gap-2.5 bg-white/15 p-2.5 rounded-[10px] hover:bg-white/25 transition-colors text-left cursor-pointer"
                          >
                            <FileText size={20} className="shrink-0" />
                            <span className="break-all text-xs underline">{msg.text || 'PDF Document'}</span>
                          </button>
                        ) : (
                          <a
                            href={msg.fileUrl}
                            download={msg.text || 'attachment'}
                            {...(msg.fileUrl.startsWith('data:')
                              ? {}
                              : { target: '_blank', rel: 'noopener noreferrer' })}
                            className="flex items-center gap-2.5 bg-white/15 p-2 rounded-[10px] hover:bg-white/25 transition-colors"
                          >
                            <FileText size={20} className="shrink-0" />
                            <span className="break-all text-xs underline">{msg.text || 'Attachment'}</span>
                          </a>
                        )
                      ) : (
                        <span>{msg.text}</span>
                      )}
                    </div>
                    <div className={`flex items-center gap-1.5 mt-1 ${isMe ? 'justify-end pr-1' : 'justify-start pl-1'}`}>
                      <span className="text-[10px] font-semibold text-[#94A3B8] tabular-nums">
                        {msg.createdAt?.toDate
                          ? msg.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : 'Now'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setReplyTo(msg)}
                        className="text-slate-400 hover:text-[#1A64F0] transition-colors cursor-pointer"
                        title="Reply"
                      >
                        <Reply size={12} />
                      </button>
                      {isMe && (() => {
                        const otherSeen =
                          Array.isArray(msg.readBy) &&
                          msg.readBy.some((id) => id && id !== currentUser?.uid);
                        const otherDelivered =
                          Array.isArray(msg.deliveredTo) &&
                          msg.deliveredTo.some((id) => id && id !== currentUser?.uid);
                        if (otherSeen) {
                          return (
                            <span title="Seen" className="inline-flex items-center">
                              <CheckCheck size={13} className="text-[#0EA5E9]" />
                            </span>
                          );
                        }
                        if (otherDelivered) {
                          return (
                            <span title="Delivered" className="inline-flex items-center">
                              <CheckCheck size={13} className="text-slate-400" />
                            </span>
                          );
                        }
                        return (
                          <span title="Sent" className="inline-flex items-center">
                            <Check size={13} className="text-slate-400" />
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        <div ref={messageEndRef} />
      </main>

      <ImagePreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />

      <footer className="px-3 pt-2.5 pb-[calc(5.85rem+env(safe-area-inset-bottom,0px))] bg-white/95 dark:bg-[#0B1328]/95 backdrop-blur-xl border-t border-[#E6EEF9] dark:border-[#1A2947] relative z-20">
        {replyTo && (
          <div className="mb-2 px-3.5 py-2 rounded-xl bg-[#EBF3FF] dark:bg-[#17264A] border border-[#DCE8FA] dark:border-[#243963] flex items-center justify-between text-xs">
            <div className="truncate pr-2">
              <span className="font-extrabold text-[#1A64F0] dark:text-[#60A5FA]">
                Replying to {replyTo.senderName}:{' '}
              </span>
              <span className="text-[#475569] dark:text-slate-300">{replyTo.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setReplyTo(null)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 shrink-0 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}
        <div className="flex items-center gap-1.5 w-full relative">
          <div className="flex items-center text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              aria-label="Take photo"
              className="p-2 hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-full transition-colors cursor-pointer"
            >
              <Camera size={19} />
            </button>
            <input type="file" accept="image/*" capture="environment" hidden ref={cameraInputRef} onChange={handleFileUpload} />
            <input type="file" accept="image/*" hidden ref={imageInputRef} onChange={handleFileUpload} />
            <input
              type="file"
              accept=".pdf,.doc,.docx,.txt,.zip,.pptx,.xlsx"
              hidden
              ref={docInputRef}
              onChange={handleFileUpload}
            />

            <div className="relative">
              <button
                type="button"
                id="chat-attach-btn"
                onClick={() => setShowAttach(!showAttach)}
                aria-label="Attach file"
                className="p-2 hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-full transition-colors relative cursor-pointer"
              >
                <Paperclip size={19} />
              </button>
              <AnimatePresence>
                {showAttach && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.95 }}
                    className="fixed z-[999] ax-card rounded-[18px] p-2 flex flex-col gap-1 w-44"
                    style={{
                      bottom: 'calc(9.5rem + env(safe-area-inset-bottom, 0px))',
                      left: 'max(1rem, env(safe-area-inset-left, 0px))',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="flex items-center gap-2.5 w-full p-2.5 text-left hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-xl transition-colors text-xs font-bold text-[#0F172A] dark:text-slate-200 cursor-pointer"
                    >
                      <ImageIcon size={16} className="text-[#1A64F0] dark:text-[#60A5FA]" /> Send Image
                    </button>
                    <button
                      type="button"
                      onClick={() => docInputRef.current?.click()}
                      className="flex items-center gap-2.5 w-full p-2.5 text-left hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-xl transition-colors text-xs font-bold text-[#0F172A] dark:text-slate-200 cursor-pointer"
                    >
                      <FileText size={16} className="text-[#1A64F0] dark:text-[#60A5FA]" /> Send Document
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              aria-label={isRecording ? 'Stop recording' : 'Record voice message'}
              className={`p-2 hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-full transition-colors cursor-pointer ${
                isRecording ? 'text-rose-500 animate-pulse' : ''
              }`}
            >
              <Mic size={19} />
            </button>
          </div>

          <form
            onSubmit={onSend}
            className="flex-1 ax-input rounded-full pl-3.5 pr-1.5 py-1 flex items-center gap-1.5 min-w-0"
          >
            <input
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Write a message..."
              className="flex-1 bg-transparent border-none outline-none text-[13px] font-medium py-1.5 text-[#0F172A] dark:text-slate-100 placeholder-[#64748B] min-w-0"
            />
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                aria-label="Emoji picker"
                className="p-1.5 text-[#1A64F0] dark:text-[#60A5FA] transition-colors cursor-pointer"
              >
                <Smile size={19} />
              </button>
              {showEmojiPicker && (
                <div className="absolute bottom-[120%] right-0 ax-card p-2.5 rounded-[18px] flex flex-wrap gap-1.5 w-[210px] z-50">
                  {emojis.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => {
                        setNewMessage(newMessage + em);
                        setShowEmojiPicker(false);
                      }}
                      className="text-xl hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] p-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                      {em}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </form>

          {newMessage.trim() && (
            <button
              type="button"
              onClick={onSend}
              disabled={isSending}
              aria-label="Send message"
              className="w-10 h-10 rounded-full bg-[#1A64F0] hover:bg-[#1555D4] text-white flex items-center justify-center active:scale-90 transition-transform shrink-0 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Send size={16} />
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
