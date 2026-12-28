/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Bell,
  ChevronRight,
  ChevronDown,
  BookOpen,
  AlertTriangle,
  FileText,
  ArrowRight,
  FileEdit,
  ListTodo,
  Users,
  Briefcase,
  Mic,
  Camera,
  Search,
  Building2,
  Pin,
  FlaskConical,
  CalendarClock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUnread } from '../context/UnreadContext';
import { usePlanner } from '../context/PlannerContext';
import { getRoutineForDay, getRoutineForSemester } from '../services/routineService';
import { collection, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { loadUserCompletionsMap } from '../lib/directoryCache';
import {
  AnimatedCounter,
  RadialGauge,
  TapRippleButton,
  TiltCard,
} from '../components/InteractivePrimitives';
import { NextClassCountdown } from '../components/NextClassCountdown';
import { SkeletonBone } from '../components/SkeletonLoaders';
import { DashboardCalendarSection } from '../components/calendar/DashboardCalendarSection';
import { DashboardBannerCarousel } from '../components/DashboardBannerCarousel';
import { getDhakaNowParts, normalizeSection, normalizeSemester } from '../utils/academicUtils';
import { loadLocalWorkspaces } from '../services/researchHubService';
import { computeRoadmapProgress, getDateCountdownLabel } from '../utils/researchUtils';
import { RESEARCH_PROJECT_TYPE_LABELS, type ResearchWorkspace } from '../types/research';
import { DefaultAvatar } from '../components/DefaultAvatar';

const DASHBOARD_STAGGER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
      delayChildren: 0.02,
    },
  },
};

const DASHBOARD_REVEAL = {
  hidden: { opacity: 0, y: 12, scale: 0.99 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 350,
      damping: 28,
      mass: 0.72,
    },
  },
};

interface DashboardProps {
  onNavigate: (path: string) => void;
}

function getGreeting(): string {
  const hour = getDhakaNowParts().hours;
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getFormattedDhakaDate(): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Dhaka',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toDateString();
  }
}

function formatNoticeRelativeTime(ts: number, fallbackDate?: string): string {
  if (!ts) return fallbackDate || 'Recent';
  const diffMs = Date.now() - ts;
  if (diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  try {
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return fallbackDate || 'Recent';
  }
}

const TYPEWRITER_TARGET = 'Ask Xyra AI anything...';

function useTypewriterText(text: string, disabled: boolean): string {
  const [charCount, setCharCount] = useState<number>(() => (disabled ? text.length : 0));
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (disabled) {
      setCharCount(text.length);
      return;
    }

    let delay = isDeleting ? 30 : 58;
    if (!isDeleting && charCount === text.length) {
      delay = 2200;
    } else if (isDeleting && charCount === 0) {
      delay = 380;
    }

    const timer = window.setTimeout(() => {
      if (!isDeleting) {
        if (charCount < text.length) {
          setCharCount((c) => c + 1);
        } else {
          setIsDeleting(true);
        }
      } else {
        if (charCount > 0) {
          setCharCount((c) => c - 1);
        } else {
          setIsDeleting(false);
        }
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [charCount, isDeleting, text, disabled]);

  return disabled ? text : text.slice(0, charCount);
}

export function Dashboard({ onNavigate }: DashboardProps) {
  const { user } = useAuth();
  const { unreadNoticesCount, latestNotices } = useUnread();
  const { stats: plannerStats } = usePlanner();
  const prefersReduced = useReducedMotion();
  const typedPrompt = useTypewriterText(TYPEWRITER_TARGET, Boolean(prefersReduced));
  const [todayClasses, setTodayClasses] = useState<any[]>([]);
  const [expandedActivity, setExpandedActivity] = useState<number | null>(null);
  const [upcomingReminders, setUpcomingReminders] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [showAllLogs, setShowAllLogs] = useState<boolean>(false);
  const [loadingRoutine, setLoadingRoutine] = useState<boolean>(true);
  const [loadingNotes, setLoadingNotes] = useState<boolean>(true);
  const [activeResearchWs, setActiveResearchWs] = useState<ResearchWorkspace | null>(null);
  const [dhakaTomorrowStr, setDhakaTomorrowStr] = useState<string>(() => getDhakaNowParts().tomorrowStr);

  useEffect(() => {
    const syncDateKey = () => {
      const next = getDhakaNowParts().tomorrowStr;
      setDhakaTomorrowStr((prev) => (prev === next ? prev : next));
    };
    const timer = window.setInterval(syncDateKey, 60_000);
    document.addEventListener('visibilitychange', syncDateKey);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncDateKey);
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setActiveResearchWs(null);
      return;
    }
    loadLocalWorkspaces(user.id)
      .then((list) => {
        if (!active || list.length === 0) {
          if (active) setActiveResearchWs(null);
          return;
        }
        const sorted = [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        const activeFirst = sorted.find((w) => (w.status || 'active') === 'active') || sorted[0];
        setActiveResearchWs(activeFirst);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    let snapshotSeq = 0;
    const q = query(
      collection(db, 'assignments'),
      where('deadline', '==', dhakaTomorrowStr),
      limit(25)
    );
    const unsub = onSnapshot(
      q,
      async (snapshot) => {
        const mySeq = ++snapshotSeq;
        const userSection = normalizeSection(user.section);
        const userSemester = normalizeSemester(user.semester);

        const dueTomorrowDocs = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((asgn: any) => {
            if (asgn.status === 'done') return false;
            const secOk =
              !asgn.section || !userSection || normalizeSection(asgn.section) === userSection;
            const semOk =
              !asgn.semester || !userSemester || normalizeSemester(asgn.semester) === userSemester;
            return secOk && semOk;
          });

        if (dueTomorrowDocs.length === 0) {
          if (!cancelled && mySeq === snapshotSeq) setUpcomingReminders([]);
          return;
        }

        const completionsMap = await loadUserCompletionsMap(
          user.id,
          dueTomorrowDocs.map((a) => a.id)
        );
        if (cancelled || mySeq !== snapshotSeq) return;

        const pendingReminders = dueTomorrowDocs.filter((asgn) => {
          const done =
            completionsMap[asgn.id] !== undefined
              ? Boolean(completionsMap[asgn.id])
              : Array.isArray(asgn.completedBy) && asgn.completedBy.includes(user.id);
          return !done;
        });

        setUpcomingReminders(pendingReminders);
      },
      (err) => {
        console.warn('Upcoming assignments listener error:', err);
      }
    );
    return () => {
      cancelled = true;
      unsub();
    };
  }, [user?.id, user?.section, user?.semester, dhakaTomorrowStr]);

  useEffect(() => {
    if (!user?.id) {
      setLoadingNotes(false);
      return;
    }
    setLoadingNotes(true);
    const notesQuery = query(
      collection(db, 'users', user.id, 'studyNotes'),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    return onSnapshot(
      notesQuery,
      (snapshot) => {
        if (!snapshot.empty) {
          const liveNotes = snapshot.docs.map((docSnap) => {
            const data = docSnap.data();
            const title = String(data.title || 'AI Study Note');
            return {
              title,
              shortTitle: title.length > 32 ? title.slice(0, 32) + '...' : title,
              type: data.type || 'AI Note',
              time: data.createdAt?.toDate ? data.createdAt.toDate().toLocaleDateString() : 'Recent',
              icon: 'file',
              details:
                String(data.content || '').slice(0, 260) +
                (String(data.content || '').length > 260 ? '...' : ''),
            };
          });
          setRecentActivities(liveNotes);
        } else {
          setRecentActivities([]);
        }
        setLoadingNotes(false);
      },
      () => {
        setLoadingNotes(false);
      }
    );
  }, [user?.id]);

  useEffect(() => {
    let active = true;
    async function loadTodayRoutine() {
      if (!user) return;
      setLoadingRoutine(true);
      try {
        const sem = normalizeSemester(user.semester) || '7th';
        const sec = normalizeSection(user.section) || 'B';

        let todayStr = getDhakaNowParts().weekday;
        if (todayStr === 'Fri' || todayStr === 'Sat') todayStr = 'Sun';

        await getRoutineForSemester(sem);
        const classes = getRoutineForDay(todayStr, sem, sec);
        if (active) setTodayClasses(classes);
      } finally {
        if (active) setLoadingRoutine(false);
      }
    }
    loadTodayRoutine();
    return () => {
      active = false;
    };
  }, [user?.id, user?.semester, user?.section]);

  if (!user) return null;

  const firstName = user.fullName?.split(' ')[0] || 'Student';
  const formattedDate = getFormattedDhakaDate();
  const semLabel = normalizeSemester(user?.semester);
  const secLabel = normalizeSection(user?.section);

  return (
    <motion.div
      variants={DASHBOARD_STAGGER}
      initial={prefersReduced ? false : 'hidden'}
      animate="visible"
      className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors"
    >
      {/* Academic X Brand Top Bar: Logo + Wordmark + Bell + Profile Avatar */}
      <header className="sticky top-0 z-30 px-5 pt-[calc(0.85rem+env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between gap-3 ax-brand-header text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-[11px] overflow-hidden border border-white/25 shadow-sm shrink-0 bg-[#060B28]">
            <img
              src="/assets/images/logo.png"
              alt="Academic X"
              className="w-full h-full object-cover"
            />
          </div>
          <span className="text-[17px] font-extrabold text-white tracking-tight whitespace-nowrap">
            Academic <span className="text-[#22D3EE]">X</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <TapRippleButton
            onClick={() => onNavigate('/notices')}
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/22 border border-white/20 flex items-center justify-center text-white relative"
            title="Notices"
            aria-label="Open Notices"
          >
            <Bell size={18} strokeWidth={2.1} />
            {unreadNoticesCount + upcomingReminders.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#143FA8] tabular-nums">
                {unreadNoticesCount + upcomingReminders.length > 9
                  ? '9+'
                  : unreadNoticesCount + upcomingReminders.length}
              </span>
            )}
          </TapRippleButton>

          <motion.button
            type="button"
            whileHover={prefersReduced ? undefined : { scale: 1.08 }}
            whileTap={prefersReduced ? undefined : { scale: 0.91 }}
            transition={{ type: 'spring', stiffness: 460, damping: 24 }}
            onClick={() => onNavigate('/profile')}
            aria-label="Open Profile"
            className="w-10 h-10 rounded-[13px] overflow-hidden border-2 border-white/75 bg-white/20 shadow-xs shrink-0 cursor-pointer"
          >
            {user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <DefaultAvatar className="w-full h-full" />
            )}
          </motion.button>
        </div>
      </header>

      {/* Clean Editorial Greeting & Academic Context */}
      <motion.div variants={DASHBOARD_REVEAL} className="px-5 pt-4 pb-3">
        <h1 className="text-[22px] font-extrabold text-[#0B1228] dark:text-white tracking-tight leading-snug truncate">
          {getGreeting()}, {firstName}
        </h1>
        <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
          {formattedDate}
          {semLabel ? ` · ${semLabel} Sem` : ''}
          {secLabel ? ` · Sec ${secLabel}` : ''}
        </p>
      </motion.div>

      <div className="px-5 space-y-5 pb-4">
        {/* 1. Primary Carousel Banner — Directly below Greeting & Date */}
        <motion.div variants={DASHBOARD_REVEAL}>
          <DashboardBannerCarousel onNavigate={onNavigate} />
        </motion.div>

        {/* 2. Today's Schedule (Next Class Countdown) */}
        <motion.section variants={DASHBOARD_REVEAL}>
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <h2 className="text-[15px] font-extrabold text-[#0B1228] dark:text-white tracking-tight">
              Today&apos;s Class
            </h2>
            <motion.button
              type="button"
              whileHover={prefersReduced ? undefined : { x: 2 }}
              whileTap={prefersReduced ? undefined : { scale: 0.94 }}
              onClick={() => onNavigate('/routine')}
              className="text-[12px] font-bold text-[#1A64F0] dark:text-[#38BDF8] hover:underline cursor-pointer"
            >
              Full Routine →
            </motion.button>
          </div>
          {loadingRoutine ? (
            <div className="ax-card rounded-[20px] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <SkeletonBone className="h-3.5 w-24 rounded-md" />
                <SkeletonBone className="h-5 w-16 rounded-full" />
              </div>
              <SkeletonBone className="h-5 w-3/4 rounded-md" />
              <SkeletonBone className="h-3.5 w-1/2 rounded-md" />
            </div>
          ) : (
            <NextClassCountdown
              todayClasses={todayClasses}
              onOpenRoutine={() => onNavigate('/routine')}
            />
          )}
        </motion.section>

        {/* 3. Highlighted Animated AI Hero — Xyra AI Command Card */}
        <motion.div variants={DASHBOARD_REVEAL} className="relative">
          {/* Animated ambient cyan-indigo halo behind card */}
          {!prefersReduced && (
            <motion.div
              aria-hidden="true"
              animate={{ opacity: [0.45, 0.88, 0.45], scale: [0.99, 1.01, 0.99] }}
              transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -inset-2.5 rounded-[28px] will-change-transform transform-gpu bg-[radial-gradient(ellipse_at_center,rgba(34,211,238,0.34)_0%,rgba(26,100,240,0.28)_44%,rgba(124,58,237,0.22)_66%,transparent_80%)]"
            />
          )}

          <TiltCard maxTilt={2.5}>
            {/* Luminous cyan-blue-indigo rim frame */}
            <div className="relative rounded-[23px] p-[1.5px] bg-gradient-to-br from-[#22D3EE]/75 via-[#2B7BFF]/65 to-[#8B5CF6]/75 shadow-[0_14px_34px_-8px_rgba(26,100,240,0.48),0_0_24px_-6px_rgba(34,211,238,0.34)]">
              <motion.div
                onClick={() => onNavigate('/ask-ai')}
                role="button"
                tabIndex={0}
                whileTap={prefersReduced ? undefined : { scale: 0.99 }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onNavigate('/ask-ai');
                  }
                }}
                className="rounded-[21.5px] ax-hero-blue after:hidden text-white cursor-pointer relative overflow-hidden"
              >
                {/* Specular light sweep across the card */}
                {!prefersReduced && (
                  <motion.div
                    aria-hidden="true"
                    animate={{ x: ['-130%', '240%'] }}
                    transition={{
                      duration: 2.2,
                      repeat: Infinity,
                      repeatDelay: 3.4,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/14 to-transparent z-10"
                  />
                )}

                {/* Top Ask Xyra AI Visual Banner Inside the Card */}
                <div className="relative w-full aspect-[16/9] overflow-hidden bg-[#060B28] border-b border-white/15">
                  <img
                    src="/assets/images/banner_xyra_ai.webp"
                    alt="Ask Xyra AI — Instant answers, PDF analysis, code help & 24/7 academic study assistant"
                    decoding="async"
                    loading="eager"
                    draggable={false}
                    className="w-full h-full object-cover object-center pointer-events-none"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0E266E]/80 to-transparent"
                  />
                </div>

                <div className="relative z-10 p-4">
                  <div className="flex items-center justify-between gap-3 mb-3.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <motion.div
                        animate={prefersReduced ? undefined : { y: [0, -2.5, 0] }}
                        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                        className="w-11 h-11 rounded-[14px] p-0.5 bg-gradient-to-br from-[#22D3EE]/60 via-white/30 to-[#8B5CF6]/60 border border-white/35 shadow-[0_8px_20px_rgba(34,211,238,0.28)] shrink-0"
                      >
                        <img
                          src="/assets/images/xyra-ai-logo.png"
                          alt="Xyra AI"
                          className="w-full h-full rounded-[12px] object-cover"
                        />
                      </motion.div>
                      <div className="min-w-0">
                        <h2 className="text-[17px] font-extrabold text-white tracking-tight leading-tight">
                          Xyra AI
                        </h2>
                        <p className="text-[11.5px] font-medium text-white/85 leading-snug mt-0.5 truncate">
                          Study assistant for doubts, PDFs &amp; code
                        </p>
                      </div>
                    </div>
                    <motion.span
                      animate={prefersReduced ? undefined : { x: [0, 3, 0] }}
                      transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                      className="w-8 h-8 rounded-full bg-white/16 border border-[#22D3EE]/35 flex items-center justify-center text-white shrink-0 shadow-[0_0_12px_rgba(34,211,238,0.25)]"
                    >
                      <ArrowRight size={15} />
                    </motion.span>
                  </div>

                  {/* ChatGPT-Style Interactive Prompt Bar with Typewriter Animation */}
                  <div className="flex items-center gap-2 bg-white dark:bg-[#09122B] border border-[#22D3EE]/40 dark:border-[#22D3EE]/30 rounded-[15px] pl-3.5 pr-1.5 py-1.5 shadow-[0_8px_22px_rgba(6,182,212,0.22)]">
                    <Search size={15} className="text-[#1A64F0] dark:text-[#38BDF8] shrink-0" />
                    <div className="flex-1 min-w-0 flex items-center">
                      <span
                        className="text-[13px] font-semibold text-[#334155] dark:text-slate-200 truncate"
                        aria-label={TYPEWRITER_TARGET}
                      >
                        {typedPrompt}
                      </span>
                      {!prefersReduced && (
                        <motion.span
                          aria-hidden="true"
                          animate={{ opacity: [1, 0, 1] }}
                          transition={{ duration: 0.85, repeat: Infinity, ease: 'linear' }}
                          className="inline-block w-[2px] h-[15px] ml-0.5 rounded-full bg-[#1A64F0] dark:bg-[#22D3EE] shrink-0"
                        />
                      )}
                    </div>

                    <button
                      type="button"
                      aria-label="Ask Xyra AI by voice"
                      title="Voice input"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate('/ask-ai?action=voice');
                      }}
                      className="w-9 h-9 rounded-[11px] bg-[#EEF4FF] hover:bg-[#DCE9FF] dark:bg-[#14224A] dark:hover:bg-[#1C3066] text-[#1A64F0] dark:text-[#38BDF8] flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0"
                    >
                      <Mic size={16} strokeWidth={2.2} />
                    </button>

                    <button
                      type="button"
                      aria-label="Scan photo with Xyra AI"
                      title="Ask with photo"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigate('/ask-ai?action=photo');
                      }}
                      className="w-9 h-9 rounded-[11px] gradient-btn text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0"
                    >
                      <Camera size={16} strokeWidth={2.2} />
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          </TiltCard>
        </motion.div>

        {/* Urgent Tomorrow-Deadline Alert (when active) */}
        <AnimatePresence>
          {upcomingReminders.length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
            >
              <TapRippleButton
                onClick={() => onNavigate('/notices')}
                className="w-full bg-[#FFF8EB] dark:bg-amber-950/35 border border-[#FCD34D]/80 dark:border-amber-500/30 rounded-[18px] p-3.5 flex items-center gap-3 text-left"
              >
                <div className="w-9 h-9 rounded-full bg-[#FEF3C7] dark:bg-amber-500/20 border border-[#F59E0B]/30 flex items-center justify-center text-[#D97706] shrink-0">
                  <AlertTriangle size={17} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-[13px] font-bold text-[#B91C1C] dark:text-amber-300 leading-snug truncate">
                    Tomorrow: {upcomingReminders[0].type === 'ct' ? 'Class Test' : 'Assignment'} Due
                  </h4>
                  <p className="text-[11px] font-medium text-[#7F1D1D] dark:text-amber-200/80 truncate mt-0.5">
                    {upcomingReminders[0].course}: {upcomingReminders[0].title}
                  </p>
                </div>
                <ChevronRight size={17} className="text-[#DC2626] dark:text-amber-400 shrink-0" />
              </TapRippleButton>
            </motion.div>
          )}
        </AnimatePresence>

        {/* 3a. Research Hub Quick Card (read strictly from IndexedDB — ZERO Firestore) */}
        {activeResearchWs && (() => {
          const prog = computeRoadmapProgress(activeResearchWs.roadmap);
          const urgentTasks = activeResearchWs.tasks.filter(
            (t) => !t.completed && t.priority === 'high'
          ).length;
          return (
            <motion.section variants={DASHBOARD_REVEAL}>
              <div className="flex items-center justify-between mb-2 px-0.5">
                <h2 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                  Research Hub
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('/research-hub')}
                  className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Open Hub →
                </button>
              </div>
              <TapRippleButton
                onClick={() => onNavigate('/research-hub')}
                className="w-full ax-card clay-hover rounded-[20px] p-3.5 flex items-center gap-3 text-left group"
              >
                <div className="w-10 h-10 rounded-[12px] bg-[#1A64F0] clay-icon-well text-white shadow-sm flex items-center justify-center shrink-0">
                  <FlaskConical size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="text-[9.5px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border border-[#D4E4FC] dark:border-[#3B82F6]/35 shrink-0">
                      {RESEARCH_PROJECT_TYPE_LABELS[activeResearchWs.type]}
                    </span>
                    {urgentTasks > 0 && (
                      <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 shrink-0">
                        {urgentTasks} urgent
                      </span>
                    )}
                  </div>
                  <h4 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate leading-snug">
                    {activeResearchWs.title}
                  </h4>
                  {activeResearchWs.upcomingDeadlineDate ? (
                    <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#93C5FD] truncate mt-0.5 inline-flex items-center gap-1">
                      <CalendarClock size={11} className="shrink-0" />
                      <span>
                        {activeResearchWs.upcomingDeadlineTitle || 'Next deadline'} ·{' '}
                        {getDateCountdownLabel(activeResearchWs.upcomingDeadlineDate).label}
                      </span>
                    </p>
                  ) : (
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                      {activeResearchWs.papers.length} papers · {activeResearchWs.files.length} files ·{' '}
                      {activeResearchWs.experiments.length} runs
                    </p>
                  )}
                </div>
                <RadialGauge
                  progress={prog.pct}
                  size={44}
                  strokeWidth={4.5}
                  fromColor="#1A64F0"
                  toColor="#3B82F6"
                >
                  <span className="text-[10px] font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                    {prog.pct}%
                  </span>
                </RadialGauge>
              </TapRippleButton>
            </motion.section>
          );
        })()}

        {/* 3b. Latest Notice Preview (1–2 newest/pinned notices with unread blue dot) */}
        <motion.section variants={DASHBOARD_REVEAL}>
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <h2 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white tracking-tight flex items-center gap-2">
              <span>Latest Notice</span>
              {unreadNoticesCount > 0 && (
                <span className="w-2 h-2 rounded-full bg-[#1A64F0] dark:bg-[#38BDF8] shadow-[0_0_8px_rgba(26,100,240,0.6)]" />
              )}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('/notices')}
              className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline cursor-pointer"
            >
              See All →
            </button>
          </div>

          {latestNotices.length > 0 ? (
            <div className="space-y-2">
              {latestNotices.map((notice) => (
                <TapRippleButton
                  key={notice.id}
                  onClick={() => onNavigate('/notices')}
                  className="w-full ax-card clay-hover rounded-[18px] p-3.5 flex items-center gap-3 text-left group"
                >
                  <div className="relative w-9 h-9 rounded-[11px] bg-[#1A64F0] clay-icon-well text-white flex items-center justify-center shrink-0">
                    {notice.isPinned ? <Pin size={15} /> : <Bell size={15} />}
                    {notice.isUnread && (
                      <span
                        aria-label="Unread notice"
                        className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#1A64F0] dark:bg-[#38BDF8] ring-2 ring-white dark:ring-[#0F172A]"
                      />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <span
                        className={`text-[9.5px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0 ${
                          notice.scope === 'Dept'
                            ? 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#D4E4FC] dark:border-[#3B82F6]/35'
                            : 'bg-[#ECFDF5] dark:bg-[#10B981]/20 text-[#059669] dark:text-[#6EE7B7] border-[#A7F3D0] dark:border-[#10B981]/35'
                        }`}
                      >
                        {notice.scope}
                      </span>
                      <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                        {formatNoticeRelativeTime(notice.ts, notice.dateLabel)}
                      </span>
                    </div>
                    <h4 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate leading-snug">
                      {notice.title}
                    </h4>
                  </div>
                  <ChevronRight
                    size={15}
                    className="text-[#94A3B8] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-[#1A64F0]"
                  />
                </TapRippleButton>
              ))}
            </div>
          ) : (
            <TapRippleButton
              onClick={() => onNavigate('/notices')}
              className="w-full ax-card clay-hover rounded-[18px] p-3.5 flex items-center gap-3 text-left group"
            >
              <div className="w-9 h-9 rounded-[11px] bg-[#1A64F0] clay-icon-well text-white flex items-center justify-center shrink-0">
                <Bell size={15} />
              </div>
              <div className="flex-1 min-w-0">
                <h4 className="text-[13px] font-bold text-[#0F172A] dark:text-white truncate">
                  No new notices yet
                </h4>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                  Tap to open Section, Dept &amp; Assignment updates
                </p>
              </div>
              <ChevronRight size={15} className="text-[#94A3B8] shrink-0" />
            </TapRippleButton>
          )}
        </motion.section>

        {/* 4. Weekly Academic Calendar (Non-class items + Next 7 Days Countdown) */}
        <motion.div variants={DASHBOARD_REVEAL}>
          <DashboardCalendarSection
            onOpenFullCalendar={() => onNavigate('/calendar-schedule')}
          />
        </motion.div>

        {/* 4b. My Workspace (Notepad, Tasks, Resource Hub & Faculty & Labs) */}
        <motion.section variants={DASHBOARD_REVEAL}>
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <h2 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
              My Workspace
            </h2>
            <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
              {plannerStats.pendingTasks} active task{plannerStats.pendingTasks === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Personal Notepad Card */}
            <TapRippleButton
              onClick={() => onNavigate('/notepad')}
              className="w-full relative overflow-hidden ax-glaze-surface clay-hover rounded-[20px] p-3.5 text-left flex flex-col justify-between min-h-[112px] bg-gradient-to-br from-[#0B2264] via-[#1A64F0] to-[#2563EB] dark:from-[#081746] dark:via-[#134AC0] dark:to-[#1D4ED8] border border-[#60A5FA]/40 dark:border-[#60A5FA]/30 text-white group"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.40)_0%,rgba(96,165,250,0.14)_46%,transparent_72%)] transition-transform duration-300 group-hover:scale-125"
              />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3">
                    <FileEdit size={16} strokeWidth={2.1} />
                  </span>
                  <span className="text-[13.5px] font-extrabold text-white truncate">
                    Notepad
                  </span>
                </div>
                <ArrowRight size={14} className="text-[#BFDBFE] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
              </div>

              <div className="relative z-10 flex items-end justify-between gap-2 mt-3">
                <span className="text-[24px] font-extrabold text-white leading-none font-mono tabular-nums">
                  <AnimatedCounter value={plannerStats.totalNotes} />
                </span>
                <span className="text-[11px] font-bold whitespace-nowrap text-[#BFDBFE]">
                  {plannerStats.pinnedNotes > 0
                    ? `${plannerStats.pinnedNotes} Pinned`
                    : plannerStats.totalNotes === 0
                    ? 'New Note'
                    : plannerStats.totalNotes === 1
                    ? 'Saved Note'
                    : 'Saved Notes'}
                </span>
              </div>
            </TapRippleButton>

            {/* Personal Task Planner Card */}
            <TapRippleButton
              onClick={() => onNavigate('/task-planner')}
              className="w-full relative overflow-hidden ax-glaze-surface clay-hover rounded-[20px] p-3.5 text-left flex flex-col justify-between min-h-[112px] bg-gradient-to-br from-[#0B2264] via-[#1A64F0] to-[#2563EB] dark:from-[#081746] dark:via-[#134AC0] dark:to-[#1D4ED8] border border-[#60A5FA]/40 dark:border-[#60A5FA]/30 text-white group"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.40)_0%,rgba(96,165,250,0.14)_46%,transparent_72%)] transition-transform duration-300 group-hover:scale-125"
              />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3">
                    <ListTodo size={16} strokeWidth={2.1} />
                  </span>
                  <span className="text-[13.5px] font-extrabold text-white truncate">
                    Tasks
                  </span>
                </div>
                <ArrowRight size={14} className="text-[#BFDBFE] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
              </div>

              <div className="relative z-10 flex items-center justify-between gap-2 mt-2.5">
                <div className="flex items-baseline gap-1.5 min-w-0">
                  <span className="text-[24px] font-extrabold text-white leading-none font-mono tabular-nums">
                    <AnimatedCounter value={plannerStats.pendingTasks} />
                  </span>
                  <span className="text-[11px] font-bold text-[#BFDBFE] truncate">
                    {plannerStats.todayPendingTasks > 0
                      ? `· ${plannerStats.todayPendingTasks} Today`
                      : 'Pending'}
                  </span>
                </div>
                {plannerStats.totalTasks > 0 ? (
                  <RadialGauge
                    progress={plannerStats.completionPct}
                    size={32}
                    strokeWidth={4}
                    fromColor="#67E8F9"
                    toColor="#FFFFFF"
                    trackClassName="text-white/20"
                  />
                ) : (
                  <span className="text-[11px] font-bold whitespace-nowrap text-[#BFDBFE]">
                    Plan Tasks
                  </span>
                )}
              </div>
            </TapRippleButton>

            {/* Resource Hub Card */}
            <TapRippleButton
              onClick={() => onNavigate('/all-slides')}
              className="w-full relative overflow-hidden ax-glaze-surface clay-hover rounded-[20px] p-3.5 text-left flex flex-col justify-between min-h-[112px] bg-gradient-to-br from-[#0B2264] via-[#1A64F0] to-[#2563EB] dark:from-[#081746] dark:via-[#134AC0] dark:to-[#1D4ED8] border border-[#60A5FA]/40 dark:border-[#60A5FA]/30 text-white group"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.40)_0%,rgba(96,165,250,0.14)_46%,transparent_72%)] transition-transform duration-300 group-hover:scale-125"
              />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3">
                  <FileText size={16} strokeWidth={2.1} />
                </span>
                <ArrowRight
                  size={14}
                  className="text-[#BFDBFE] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </div>
              <div className="relative z-10 mt-2.5">
                <h3 className="text-[13.5px] font-extrabold text-white leading-tight truncate">
                  Resource Hub
                </h3>
                <p className="text-[11px] font-medium text-white/80 truncate mt-0.5">
                  Slides &amp; Q-Bank
                </p>
              </div>
            </TapRippleButton>

            {/* Faculty & Labs Card */}
            <TapRippleButton
              onClick={() => onNavigate('/smart-navigation')}
              className="w-full relative overflow-hidden ax-glaze-surface clay-hover rounded-[20px] p-3.5 text-left flex flex-col justify-between min-h-[112px] bg-gradient-to-br from-[#0B2264] via-[#1A64F0] to-[#2563EB] dark:from-[#081746] dark:via-[#134AC0] dark:to-[#1D4ED8] border border-[#60A5FA]/40 dark:border-[#60A5FA]/30 text-white group"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.40)_0%,rgba(96,165,250,0.14)_46%,transparent_72%)] transition-transform duration-300 group-hover:scale-125"
              />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3">
                  <Building2 size={16} strokeWidth={2.1} />
                </span>
                <ArrowRight
                  size={14}
                  className="text-[#BFDBFE] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </div>
              <div className="relative z-10 mt-2.5">
                <h3 className="text-[13.5px] font-extrabold text-white leading-tight truncate">
                  Faculty &amp; Labs
                </h3>
                <p className="text-[11px] font-medium text-white/80 truncate mt-0.5">
                  VU CSE Directory
                </p>
              </div>
            </TapRippleButton>
          </div>
        </motion.section>

        {/* 5. Campus & Career Hub — Exact Notepad Brand Theme Cards */}
        <motion.section variants={DASHBOARD_REVEAL}>
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <h2 className="text-[15px] font-extrabold text-[#0B1228] dark:text-white tracking-tight">
              Campus &amp; Career
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Students Corner */}
            <TapRippleButton
              onClick={() => onNavigate('/students-corner')}
              className="w-full relative overflow-hidden ax-glaze-surface clay-hover rounded-[20px] p-3.5 text-left flex flex-col justify-between min-h-[112px] bg-gradient-to-br from-[#0B2264] via-[#1A64F0] to-[#2563EB] dark:from-[#081746] dark:via-[#134AC0] dark:to-[#1D4ED8] border border-[#60A5FA]/40 dark:border-[#60A5FA]/30 text-white group"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.40)_0%,rgba(96,165,250,0.14)_46%,transparent_72%)] transition-transform duration-300 group-hover:scale-125"
              />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-3">
                  <Users size={16} strokeWidth={2.1} />
                </div>
                <ArrowRight size={14} className="text-[#BFDBFE] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
              </div>
              <div className="relative z-10 mt-2.5">
                <h3 className="text-[13.5px] font-extrabold text-white leading-tight truncate">
                  Students Corner
                </h3>
                <p className="text-[11px] font-medium text-white/80 truncate mt-0.5">
                  Posts, lost &amp; found, feed
                </p>
              </div>
            </TapRippleButton>

            {/* Job & Hiring Corner */}
            <TapRippleButton
              onClick={() => onNavigate('/job-corner')}
              className="w-full relative overflow-hidden ax-glaze-surface clay-hover rounded-[20px] p-3.5 text-left flex flex-col justify-between min-h-[112px] bg-gradient-to-br from-[#0B2264] via-[#1A64F0] to-[#2563EB] dark:from-[#081746] dark:via-[#134AC0] dark:to-[#1D4ED8] border border-[#60A5FA]/40 dark:border-[#60A5FA]/30 text-white group"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 rounded-full bg-[radial-gradient(circle,rgba(96,165,250,0.40)_0%,rgba(96,165,250,0.14)_46%,transparent_72%)] transition-transform duration-300 group-hover:scale-125"
              />
              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-3">
                  <Briefcase size={16} strokeWidth={2.1} />
                </div>
                <ArrowRight size={14} className="text-[#BFDBFE] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" />
              </div>
              <div className="relative z-10 mt-2.5">
                <h3 className="text-[13.5px] font-extrabold text-white leading-tight truncate">
                  Job &amp; Hiring
                </h3>
                <p className="text-[11px] font-medium text-white/80 truncate mt-0.5">
                  Internships &amp; tech roles
                </p>
              </div>
            </TapRippleButton>
          </div>
        </motion.section>

        {/* 6. Recent Log — Below Campus & Career, showing 3 items + Show All toggle */}
        <motion.section variants={DASHBOARD_REVEAL} className="pb-1">
          <div className="flex items-center justify-between mb-2.5 px-0.5">
            <h2 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
              Recent Log
            </h2>
            {recentActivities.length > 3 ? (
              <button
                type="button"
                onClick={() => setShowAllLogs((prev) => !prev)}
                className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                {showAllLogs ? 'Show Less' : `Show All (${recentActivities.length})`}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('/recent-activities')}
                className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                Show All →
              </button>
            )}
          </div>

          {!loadingNotes && recentActivities.length > 0 ? (
            <div className="space-y-2.5">
              {(showAllLogs ? recentActivities : recentActivities.slice(0, 3)).map((activity, idx) => (
                <motion.div
                  layout
                  key={idx}
                  whileHover={prefersReduced ? undefined : { y: -2, scale: 1.005 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                  onClick={() => setExpandedActivity(expandedActivity === idx ? null : idx)}
                  className="relative ax-card clay-hover rounded-[18px] p-3.5 flex flex-col cursor-pointer overflow-hidden group"
                >
                  <div className="flex items-center gap-3 w-full pr-8">
                    <div className="w-9 h-9 bg-[#1A64F0] clay-icon-well rounded-[11px] flex shrink-0 items-center justify-center text-white transition-transform duration-200 group-hover:scale-110">
                      {activity.icon === 'file' ? <FileText size={16} /> : <BookOpen size={16} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h4 className="font-bold text-[#0F172A] dark:text-white text-[13px] truncate">
                        {expandedActivity === idx ? activity.title : activity.shortTitle}
                      </h4>
                      <p className="text-[#64748B] dark:text-slate-400 text-[11px] font-medium mt-0.5">
                        {activity.type} · {activity.time}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setExpandedActivity(expandedActivity === idx ? null : idx);
                    }}
                    className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white rounded-full cursor-pointer"
                    aria-label="Toggle note preview"
                  >
                    <ChevronDown
                      className={`transition-transform duration-200 ${
                        expandedActivity === idx ? 'rotate-180' : ''
                      }`}
                      size={16}
                    />
                  </button>

                  <AnimatePresence>
                    {expandedActivity === idx && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="mt-3 border-t border-[#E6EEF9] dark:border-[#1E2E52] pt-3"
                      >
                        <p className="text-[12px] font-medium leading-relaxed text-[#475569] dark:text-slate-300">
                          {activity.details}
                        </p>
                        <div className="mt-2.5 flex justify-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigate('/recent-activities');
                            }}
                            className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                          >
                            Open Full Note →
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))}

              {recentActivities.length > 3 && !showAllLogs && (
                <button
                  type="button"
                  onClick={() => setShowAllLogs(true)}
                  className="w-full py-2.5 rounded-[14px] ax-card clay-hover text-[12px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                >
                  Show All Logs ({recentActivities.length})
                </button>
              )}
              {showAllLogs && recentActivities.length > 3 && (
                <button
                  type="button"
                  onClick={() => onNavigate('/recent-activities')}
                  className="w-full py-2.5 rounded-[14px] ax-card clay-hover text-[12px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                >
                  Open Full Activity History →
                </button>
              )}
            </div>
          ) : loadingNotes ? (
            <div className="ax-card rounded-[18px] p-4 space-y-2.5">
              <SkeletonBone className="h-4 w-2/3 rounded-md" />
              <SkeletonBone className="h-3 w-1/2 rounded-md" />
            </div>
          ) : (
            <div className="ax-card rounded-[18px] p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-[11px] bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <BookOpen size={16} />
              </div>
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-[#0F172A] dark:text-white">No recent logs yet</p>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  Your saved AI study notes and activity logs will appear here.
                </p>
              </div>
            </div>
          )}
        </motion.section>
      </div>
    </motion.div>
  );
}
