/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence } from 'motion/react';
import { ModalPortal } from '../components/ModalPortal';
import {
  ChevronLeft,
  Calendar,
  Send,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  Link as LinkIcon,
  AlertCircle,
  X,
} from 'lucide-react';
import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useUnread } from '../context/UnreadContext';
import { notifyNewNotice } from '../services/notificationService';
import { awardStudyPoints } from '../services/gamificationService';
import {
  collection,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  where,
  limit,
  deleteDoc,
  doc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { getCacheData, setCacheData } from '../lib/cacheDB';
import { loadUserCompletionsMap, saveUserCompletionFlag } from '../lib/directoryCache';
import { showToast } from '../components/Toast';
import { NoticeBoardSkeleton } from '../components/SkeletonLoaders';
import { isValidSafeExternalUrl } from '../utils/academicUtils';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';

interface NoticeBoardProps {
  onBack: () => void;
}

interface Message {
  id: string;
  sender: string;
  role: 'CR' | 'Student' | 'Admin';
  content: string;
  timestamp: string;
}

interface Assignment {
  id: string;
  title: string;
  course: string;
  deadline: string;
  status: 'pending' | 'done';
  completedBy?: string[];
  type?: 'assignment' | 'ct';
}

interface DeptNotice {
  id: string;
  title: string;
  date: string;
  link: string;
}

export function NoticeBoard({ onBack }: NoticeBoardProps) {
  const { user, hasRole } = useAuth();
  const [activeTab, setActiveTab] = useState<'section' | 'dept' | 'assignments'>('section');
  const [isEditMode, setIsEditMode] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [deptNotices, setDeptNotices] = useState<DeptNotice[]>([]);
  const [loadingSection, setLoadingSection] = useState(true);
  const [loadingAssignments, setLoadingAssignments] = useState(true);
  const [loadingDept, setLoadingDept] = useState(true);
  const [isPostingNotice, setIsPostingNotice] = useState(false);
  const [isAddingAssignment, setIsAddingAssignment] = useState(false);

  const [completionMap, setCompletionMap] = useState<Record<string, boolean>>({});
  const { markNoticesRead, setIsOnNoticesScreen } = useUnread();
  const isAdmin = hasRole('Admin');
  const isCR = hasRole('CR') || isAdmin;

  useEffect(() => {
    setIsOnNoticesScreen(true);
    markNoticesRead();
    return () => {
      setIsOnNoticesScreen(false);
    };
  }, [markNoticesRead, setIsOnNoticesScreen]);

  useEffect(() => {
    const cacheKey = `noticeboard_messages_${user?.semester || 'all'}_${user?.section || 'all'}`;
    getCacheData<Message[]>(cacheKey).then((data) => {
      if (data && data.length > 0) {
        setMessages((prev) => (prev.length === 0 ? data : prev));
        setLoadingSection(false);
      }
    });

    if (!user?.id) {
      setLoadingSection(false);
      return;
    }

    const userSection = String(user.section || '').trim();
    const userSemester = String(user.semester || '').trim();

    if (!isAdmin && (!userSection || !userSemester)) {
      setMessages([]);
      setLoadingSection(false);
      return;
    }

    const q = isAdmin
      ? query(collection(db, 'section_notices'), orderBy('createdAt', 'desc'), limit(50))
      : query(
          collection(db, 'section_notices'),
          where('section', '==', userSection),
          where('semester', '==', userSemester),
          limit(50)
        );

    let initialSectionLoaded = false;

    return onSnapshot(
      q,
      (snapshot) => {
        if (initialSectionLoaded) {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added' && !change.doc.metadata.hasPendingWrites) {
              const data = change.doc.data();
              if (data.authorId !== user.id) {
                notifyNewNotice(
                  `${String(data.role || 'CR')} ${String(data.sender || 'Class Rep')}`,
                  String(data.content || 'New section notice')
                );
              }
            }
          });
        }
        initialSectionLoaded = true;
        const data = snapshot.docs
          .map((docSnap) => {
            const raw = docSnap.data();
            const createdMs = raw.createdAt?.toMillis ? raw.createdAt.toMillis() : 0;
            return {
              id: docSnap.id,
              ...raw,
              _createdMs: createdMs,
              timestamp: raw.createdAt?.toDate
                ? raw.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Now',
            } as Message & { _createdMs: number };
          })
          .sort((a, b) => a._createdMs - b._createdMs);

        setMessages(data);
        setCacheData(cacheKey, data);
        setLoadingSection(false);
      },
      (err) => {
        console.error('Section notices listener error:', err);
        setLoadingSection(false);
      }
    );
  }, [user?.id, user?.section, user?.semester, isAdmin]);

  useEffect(() => {
    const userSection = String(user?.section || '').trim();
    const userSemester = String(user?.semester || '').trim();
    const assignmentsCacheKey = `noticeboard_assignments_${isAdmin ? 'admin' : `${userSemester || 'all'}_${userSection || 'all'}`}`;

    getCacheData<Assignment[]>(assignmentsCacheKey).then((data) => {
      if (data && data.length > 0) {
        setAssignments((prev) => (prev.length === 0 ? data : prev));
        setLoadingAssignments(false);
      }
    });

    let initialAssignmentsLoaded = false;

    const q = query(collection(db, 'assignments'), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(
      q,
      async (snapshot) => {
        if (initialAssignmentsLoaded) {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added' && !change.doc.metadata.hasPendingWrites) {
              const data = change.doc.data();
              const secOk = !data.section || !userSection || data.section === userSection;
              const semOk = !data.semester || !userSemester || data.semester === userSemester;
              if (data.authorId !== user?.id && (isAdmin || (secOk && semOk))) {
                notifyNewNotice(
                  `New Assignment: ${String(data.course || 'Course')}`,
                  String(data.title || 'New deadline')
                );
              }
            }
          });
        }
        initialAssignmentsLoaded = true;
        const allAsgns = snapshot.docs.map(
          (docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Assignment & { section?: string; semester?: string })
        );

        const scopedAsgns = isAdmin
          ? allAsgns
          : allAsgns.filter((a) => {
              const secOk = !a.section || !userSection || a.section === userSection;
              const semOk = !a.semester || !userSemester || a.semester === userSemester;
              return secOk && semOk;
            });

        setAssignments(scopedAsgns);
        setCacheData(assignmentsCacheKey, scopedAsgns);
        setLoadingAssignments(false);

        if (user?.id && scopedAsgns.length > 0) {
          try {
            const loadedMap = await loadUserCompletionsMap(
              user.id,
              scopedAsgns.map((a) => a.id)
            );
            setCompletionMap((prev) => ({ ...prev, ...loadedMap }));
          } catch (compErr) {
            console.warn('Could not load per-user completion states:', compErr);
          }
        }
      },
      () => {
        setLoadingAssignments(false);
      }
    );
  }, [user?.id, user?.section, user?.semester, isAdmin]);

  useEffect(() => {
    getCacheData<DeptNotice[]>('noticeboard_dept').then((data) => {
      if (data && data.length > 0) {
        setDeptNotices((prev) => (prev.length === 0 ? data : prev));
        setLoadingDept(false);
      }
    });

    const q = query(collection(db, 'dept_notices'), orderBy('createdAt', 'desc'), limit(40));
    return onSnapshot(
      q,
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added' && !change.doc.metadata.hasPendingWrites) {
            const data = change.doc.data();
            if (data.authorId !== user?.id) {
              notifyNewNotice(`Department Notice`, data.title);
            }
          }
        });
        const data = snapshot.docs.map(
          (docSnap) => ({ id: docSnap.id, ...docSnap.data() } as DeptNotice)
        );
        setDeptNotices(data);
        setCacheData('noticeboard_dept', data);
        setLoadingDept(false);
      },
      () => {
        setLoadingDept(false);
      }
    );
  }, [user?.id]);

  const handleSendMessage = async () => {
    if (isPostingNotice || !newMessage.trim() || !isCR || !user?.id) return;
    const userSection = String(user.section || '').trim();
    const userSemester = String(user.semester || '').trim();
    if (!isAdmin && (!userSection || !userSemester)) {
      showToast('Please set your Semester and Section in Profile before posting notices.', 'error');
      return;
    }

    const content = newMessage.trim().slice(0, 5000);
    setNewMessage('');
    setIsPostingNotice(true);
    try {
      await addDoc(collection(db, 'section_notices'), {
        sender: String((user as any)?.displayName || user?.fullName || 'CR').slice(0, 120),
        role: isAdmin ? 'Admin' : 'CR',
        content,
        authorId: user.id,
        semester: userSemester.slice(0, 20),
        section: userSection.slice(0, 10),
        batch: String(user.batch || '').trim().slice(0, 20),
        createdAt: serverTimestamp(),
      });
      showToast('Section notice posted!', 'success');
    } catch (error) {
      console.error(error);
      setNewMessage(content);
      showToast('Failed to send notice', 'error');
    } finally {
      setIsPostingNotice(false);
    }
  };

  const deleteSectionNotice = async (id: string) => {
    if (!isCR || !isEditMode) return;
    try {
      await deleteDoc(doc(db, 'section_notices', id));
      showToast('Section notice deleted', 'info');
    } catch (error) {
      console.error(error);
      showToast('Failed to delete notice', 'error');
    }
  };

  const isAssignmentDone = (asgn: Assignment) => {
    if (completionMap[asgn.id] !== undefined) {
      return completionMap[asgn.id];
    }
    if (Array.isArray(asgn.completedBy) && user?.id) {
      return asgn.completedBy.includes(user.id);
    }
    return false;
  };

  const toggleAssignmentStatus = async (id: string) => {
    const asgn = assignments.find((a) => a.id === id);
    if (!asgn || !user?.id) return;
    const currentlyDone = isAssignmentDone(asgn);
    const nextDone = !currentlyDone;

    setCompletionMap((prev) => ({ ...prev, [id]: nextDone }));
    try {
      await saveUserCompletionFlag(user.id, id, nextDone, completionMap);
      if (nextDone) {
        void awardStudyPoints(user.id, 10);
      }
    } catch (error) {
      console.error(error);
      setCompletionMap((prev) => ({ ...prev, [id]: currentlyDone }));
      showToast('Failed to update task status', 'error');
    }
  };

  const deleteAssignment = async (id: string) => {
    if (!isCR || !isEditMode) return;
    try {
      await deleteDoc(doc(db, 'assignments', id));
      showToast('Deadline removed', 'info');
    } catch (error) {
      console.error(error);
      showToast('Failed to delete deadline', 'error');
    }
  };

  const deleteNotice = async (id: string) => {
    if (!isCR || !isEditMode) return;
    try {
      await deleteDoc(doc(db, 'dept_notices', id));
      showToast('Notice removed', 'info');
    } catch (error) {
      console.error(error);
    }
  };

  const [showAddModal, setShowAddModal] = useState(false);
  const [newAssignment, setNewAssignment] = useState({
    title: '',
    course: '',
    deadline: '',
    type: 'assignment',
  });

  const handleAddAssignment = async () => {
    if (isAddingAssignment || !isCR) return;
    if (!newAssignment.title.trim() || !newAssignment.course.trim() || !newAssignment.deadline || !user?.id)
      return;
    setIsAddingAssignment(true);
    try {
      await addDoc(collection(db, 'assignments'), {
        title: newAssignment.title.trim().slice(0, 300),
        course: newAssignment.course.trim().slice(0, 50),
        deadline: String(newAssignment.deadline).trim().slice(0, 40),
        type: newAssignment.type === 'ct' ? 'ct' : 'assignment',
        status: 'pending',
        semester: String(user.semester || '').trim().slice(0, 20),
        section: String(user.section || '').trim().slice(0, 10),
        completedBy: [],
        authorId: user.id,
        createdAt: serverTimestamp(),
      });
      setShowAddModal(false);
      setNewAssignment({ title: '', course: '', deadline: '', type: 'assignment' });
      showToast('New deadline added!', 'success');
    } catch (error) {
      console.error(error);
      showToast('Failed to add deadline', 'error');
    } finally {
      setIsAddingAssignment(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors">
      {/* Sticky Academic X Brand Header */}
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
              aria-label="Go back"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
                Varendra Hub
              </h1>
              <p className="text-[11px] text-blue-100/90 font-medium mt-0.5 truncate">
                Notices &amp; CT
              </p>
            </div>
          </div>

          {isCR && (
            <button
              type="button"
              onClick={() => setIsEditMode(!isEditMode)}
              className="flex items-center gap-2 shrink-0 cursor-pointer"
              aria-label="Toggle Edit Mode"
            >
              <span className="text-[12px] font-semibold text-white">
                Edit Mode
              </span>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center border ${
                  isEditMode
                    ? 'bg-white border-white justify-end'
                    : 'bg-white/20 border-white/30 justify-start'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full shadow-sm transition-colors ${
                    isEditMode ? 'bg-[#1A64F0]' : 'bg-white'
                  }`}
                />
              </span>
            </button>
          )}
        </div>

        {/* 3-Tab Segmented Switcher with Sliding layoutId Pill */}
        <div className="bg-white/14 p-1 rounded-full border border-white/20 grid grid-cols-3 gap-1">
          {[
            { id: 'section' as const, label: 'Section Notice' },
            { id: 'dept' as const, label: 'Department' },
            { id: 'assignments' as const, label: 'Assignments' },
          ].map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-2 px-2 rounded-full text-[12px] font-bold whitespace-nowrap transition-colors min-h-[36px] cursor-pointer ${
                  isActive
                    ? 'text-[#1A64F0]'
                    : 'text-blue-100/90 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="noticeTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-full bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="flex-1 p-5 pb-[calc(10.5rem+env(safe-area-inset-bottom,0px))]">
        <PageFeatureBanner banner={PAGE_BANNERS.notices} className="mb-4" />
        <AnimatePresence mode="wait">
          {/* TAB 1: Section Notice Feed */}
          {activeTab === 'section' && (
            <motion.div
              key="section"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-3"
            >
              {loadingSection ? (
                <NoticeBoardSkeleton tab="section" count={3} />
              ) : messages.length > 0 ? (
                messages.map((msg, idx) => {
                  const isBadgeCR = msg.role === 'CR' || msg.role === 'Admin';
                  return (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ y: -2.5 }}
                      transition={{ type: 'spring', stiffness: 350, damping: 27, delay: Math.min(idx * 0.04, 0.22) }}
                      className="clay-glass clay-hover p-4 rounded-[20px]"
                    >
                      <div className="flex items-start justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-[12px] font-extrabold shrink-0 ${
                              isBadgeCR
                                ? 'bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0]'
                                : 'bg-slate-600'
                            }`}
                          >
                            {msg.role === 'CR' ? 'CR' : msg.sender?.[0] || 'U'}
                          </div>
                          <div>
                            <p className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-tight">
                              {msg.sender} ({msg.role})
                            </p>
                            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                              {msg.timestamp}
                            </p>
                          </div>
                        </div>

                        {isCR && isEditMode && (
                          <button
                            type="button"
                            onClick={() => deleteSectionNotice(msg.id)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                            aria-label="Delete notice"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>

                      <p className="text-[13px] text-[#1E293B] dark:text-slate-200 leading-relaxed font-medium">
                        {msg.content}
                      </p>
                    </motion.div>
                  );
                })
              ) : (
                <div className="py-14 text-center clay-glass rounded-[20px] p-6">
                  <p className="text-[13px] font-semibold text-[#64748B]">
                    No section notices posted yet.
                  </p>
                </div>
              )}

              {/* Bottom Composer for CR/Admin or Info Note (Lifted cleanly above BottomNav) */}
              {isCR && isEditMode ? (
                <div className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 w-[calc(100%-2.5rem)] max-w-[400px] flex items-center gap-2 p-2 clay-glass rounded-full z-30">
                  <input
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isPostingNotice) handleSendMessage();
                    }}
                    placeholder="Write a notice to your section..."
                    className="flex-1 bg-transparent pl-3 pr-1 text-[13px] font-medium text-[#0F172A] dark:text-slate-100 placeholder:text-[#64748B] outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSendMessage}
                    disabled={isPostingNotice || !newMessage.trim()}
                    className="w-10 h-10 clay-glass-blue rounded-full flex items-center justify-center text-white active:scale-90 transition-transform shrink-0 disabled:opacity-50"
                    aria-label="Send notice"
                  >
                    <Send size={16} />
                  </button>
                </div>
              ) : (
                <div className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 w-[calc(100%-2.5rem)] max-w-[400px] p-3 clay-glass rounded-full flex items-center justify-center gap-2 z-30">
                  <AlertCircle size={15} className="text-[#1A64F0] shrink-0" />
                  <p className="text-[11px] font-semibold text-[#0F172A] dark:text-slate-300">
                    {isCR
                      ? 'Toggle Edit Mode above to post or manage notices'
                      : 'Only CR or Admin can post section updates'}
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 2: Department Notices */}
          {activeTab === 'dept' && (
            <motion.div
              key="dept"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-3"
            >
              {loadingDept ? (
                <NoticeBoardSkeleton tab="dept" count={3} />
              ) : deptNotices.length > 0 ? (
                deptNotices.map((notice, idx) => (
                  <motion.div
                    key={notice.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={{ y: -2.5 }}
                    transition={{ type: 'spring', stiffness: 350, damping: 27, delay: Math.min(idx * 0.04, 0.22) }}
                    className="clay-glass clay-hover p-4 rounded-[20px]"
                  >
                    <div className="flex justify-between items-center mb-2.5">
                      <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] bg-[#EBF3FF] dark:bg-blue-950/40 px-2.5 py-0.5 rounded-md border border-[#DCE8FA] dark:border-blue-800">
                        Department Notice
                      </span>
                      <div className="flex items-center gap-2.5">
                        <span className="text-[11px] text-[#64748B] font-medium">
                          {notice.date}
                        </span>
                        {isCR && isEditMode && (
                          <button
                            type="button"
                            onClick={() => deleteNotice(notice.id)}
                            className="text-rose-500 p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                    {isValidSafeExternalUrl(notice.link || '') ? (
                      <a
                        href={notice.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block group"
                      >
                        <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-white leading-snug group-hover:text-[#1A64F0] transition-colors">
                          {notice.title}
                        </h4>
                        <div className="flex items-center gap-1.5 mt-3 text-[12px] text-[#1A64F0] dark:text-[#60A5FA] font-semibold">
                          <LinkIcon size={13} />
                          <span>View Attachment</span>
                        </div>
                      </a>
                    ) : (
                      <div className="block">
                        <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-white leading-snug">
                          {notice.title}
                        </h4>
                      </div>
                    )}
                  </motion.div>
                ))
              ) : (
                <div className="py-14 text-center clay-glass rounded-[20px] p-6">
                  <p className="text-[13px] font-semibold text-[#64748B]">
                    No department notices available.
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 3: Assignments & Class Tests */}
          {activeTab === 'assignments' && (
            <motion.div
              key="assignments"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-3.5"
            >
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                  Assignments &amp; CT Tracker
                </h3>
                {isCR && isEditMode && (
                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className="flex items-center gap-1.5 text-white font-bold text-[12px] bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] px-3.5 py-2 rounded-full shadow-sm active:scale-95 transition-transform"
                  >
                    <Plus size={14} /> Add New
                  </button>
                )}
              </div>

              {loadingAssignments ? (
                <NoticeBoardSkeleton tab="assignments" count={3} />
              ) : (
                [...assignments]
                  .sort((a, b) => Number(isAssignmentDone(a)) - Number(isAssignmentDone(b)))
                  .map((asgn, idx) => {
                  const isDone = isAssignmentDone(asgn);
                  return (
                    <motion.div
                      key={asgn.id}
                      layout
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ y: -2.5 }}
                      transition={{ type: 'spring', stiffness: 350, damping: 27, delay: Math.min(idx * 0.04, 0.22) }}
                      className={`clay-glass clay-hover p-4 rounded-[20px] ${
                        isDone
                          ? '!border-emerald-200 dark:!border-emerald-900/40 opacity-75'
                          : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] bg-[#EBF3FF] dark:bg-blue-950/40 px-2.5 py-0.5 rounded-md border border-[#DCE8FA] dark:border-blue-800">
                            {asgn.course}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold ${
                              asgn.type === 'ct'
                                ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/40'
                                : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] border border-[#C8DCFB] dark:border-[#1A64F0]/40'
                            }`}
                          >
                            {asgn.type === 'ct' ? 'Class Test' : 'Assignment'}
                          </span>
                        </div>

                        <div
                          className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            isDone
                              ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400'
                              : 'bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {isDone ? <CheckCircle2 size={12} /> : <Clock size={12} />}
                          <span>{isDone ? 'Done' : 'Pending'}</span>
                        </div>
                      </div>

                      <h4
                        className={`text-[15px] font-bold leading-snug mb-2 ${
                          isDone
                            ? 'text-[#94A3B8] line-through'
                            : 'text-[#0F172A] dark:text-white'
                        }`}
                      >
                        {asgn.title}
                      </h4>

                      <div className="flex items-center gap-1.5 text-[#64748B] dark:text-slate-400 text-[12px] font-medium mb-3.5">
                        <Calendar size={13} className="text-[#1A64F0]" />
                        <span>Due: {asgn.deadline}</span>
                      </div>

                      <div className="flex gap-2 pt-3 border-t border-[#E2E8F0] dark:border-[#1E2E52]">
                        <button
                          type="button"
                          onClick={() => toggleAssignmentStatus(asgn.id)}
                          className={`flex-1 py-2.5 rounded-xl text-[12px] font-bold transition-all active:scale-98 ${
                            isDone
                              ? 'bg-[#F5F8FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300 border border-[#E2E8F0] dark:border-slate-700'
                              : 'bg-[#10B981] text-white shadow-sm'
                          }`}
                        >
                          {isDone ? 'Reopen Task' : 'Mark as Done'}
                        </button>

                        {isCR && isEditMode && (
                          <button
                            type="button"
                            onClick={() => deleteAssignment(asgn.id)}
                            className="w-11 h-10 bg-rose-50 dark:bg-rose-950/30 text-rose-500 rounded-xl flex items-center justify-center active:scale-90 transition-transform"
                            aria-label="Delete assignment"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  );
                })
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Add Assignment / CT Modal */}
        <ModalPortal>
          <AnimatePresence>
            {showAddModal && (
              <div className="fixed inset-0 z-[100] flex items-center justify-center p-5 safe-top safe-bottom">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowAddModal(false)}
                className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 16 }}
                className="ax-modal-card w-full max-w-sm rounded-[24px] relative z-10 max-h-[88dvh] overflow-hidden flex flex-col"
              >
                <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                  <div>
                    <h3 className="text-[16px] font-extrabold text-white">
                      Add New Deadline
                    </h3>
                    <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                      Assignment &amp; Class Test Schedule
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    aria-label="Close deadline modal"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="p-5 overflow-y-auto no-scrollbar space-y-3.5">
                  <div>
                    <label className="text-[12px] font-semibold text-[#475569] dark:text-slate-400 mb-1.5 block">
                      Type
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 bg-[#EBF3FF] dark:bg-slate-800 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setNewAssignment({ ...newAssignment, type: 'assignment' })}
                        className={`py-2.5 rounded-lg text-[12px] font-bold transition-all ${
                          newAssignment.type === 'assignment'
                            ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                            : 'text-[#475569] dark:text-slate-300'
                        }`}
                      >
                        Assignment
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewAssignment({ ...newAssignment, type: 'ct' })}
                        className={`py-2.5 rounded-lg text-[12px] font-bold transition-all ${
                          newAssignment.type === 'ct'
                            ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                            : 'text-[#475569] dark:text-slate-300'
                        }`}
                      >
                        Class Test (CT)
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[#475569] dark:text-slate-400 mb-1.5 block">
                      Title
                    </label>
                    <input
                      placeholder="Assignment or CT Topic"
                      className="w-full h-[46px] bg-[#F5F8FF] dark:bg-slate-800 px-3.5 rounded-xl text-[13px] font-medium border border-[#DCE8FA] dark:border-slate-700 focus:border-[#1A64F0] outline-none dark:text-white"
                      value={newAssignment.title}
                      onChange={(e) => setNewAssignment({ ...newAssignment, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[#475569] dark:text-slate-400 mb-1.5 block">
                      Course Code
                    </label>
                    <input
                      placeholder="e.g. CSE-321"
                      className="w-full h-[46px] bg-[#F5F8FF] dark:bg-slate-800 px-3.5 rounded-xl text-[13px] font-medium border border-[#DCE8FA] dark:border-slate-700 focus:border-[#1A64F0] outline-none dark:text-white"
                      value={newAssignment.course}
                      onChange={(e) =>
                        setNewAssignment({ ...newAssignment, course: e.target.value })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-semibold text-[#475569] dark:text-slate-400 mb-1.5 block">
                      Deadline Date
                    </label>
                    <input
                      type="date"
                      className="w-full h-[46px] bg-[#F5F8FF] dark:bg-slate-800 px-3.5 rounded-xl text-[13px] font-medium border border-[#DCE8FA] dark:border-slate-700 focus:border-[#1A64F0] outline-none dark:text-white"
                      value={newAssignment.deadline}
                      onChange={(e) =>
                        setNewAssignment({ ...newAssignment, deadline: e.target.value })
                      }
                    />
                  </div>
                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddModal(false)}
                      className="flex-1 py-3 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[13px] font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleAddAssignment}
                      disabled={isAddingAssignment}
                      className="flex-1 py-3 rounded-xl gradient-btn text-white text-[13px] font-bold disabled:opacity-50"
                    >
                      {isAddingAssignment ? 'Saving...' : 'Save Deadline'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
          </AnimatePresence>
        </ModalPortal>
      </main>
    </div>
  );
}
