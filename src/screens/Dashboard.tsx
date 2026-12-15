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
  GraduationCap,
  CalendarCheck,
  Flame,
  Zap,
  Users,
  Briefcase,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useUnread } from '../context/UnreadContext';
import { getRoutineForDay, getRoutineForSemester } from '../services/routineService';
import { collection, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { loadUserCompletionsMap } from '../lib/directoryCache';
import { PWAInstallBanner } from '../components/PWAInstallBanner';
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

const DASHBOARD_STAGGER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.055,
      delayChildren: 0.02,
    },
  },
};

const DASHBOARD_REVEAL = {
  hidden: { opacity: 0, y: 14, scale: 0.985 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 340,
      damping: 26,
      mass: 0.75,
    },
  },
};

interface DashboardProps {
  onNavigate: (path: string) => void;
  onOpenAI?: () => void;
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
      year: 'numeric',
    }).format(new Date());
  } catch {
    return new Date().toDateString();
  }
}

export function Dashboard({ onNavigate, onOpenAI }: DashboardProps) {
  const { user } = useAuth();
  const { unreadNoticesCount } = useUnread();
  const prefersReduced = useReducedMotion();
  const [todayClasses, setTodayClasses] = useState<any[]>([]);
  const [expandedActivity, setExpandedActivity] = useState<number | null>(null);
  const [upcomingReminders, setUpcomingReminders] = useState<any[]>([]);
  const [recentActivities, setRecentActivities] = useState<any[]>([]);
  const [attendancePct, setAttendancePct] = useState<number>(0);
  const [loadingRoutine, setLoadingRoutine] = useState<boolean>(true);
  const [loadingNotes, setLoadingNotes] = useState<boolean>(true);

  useEffect(() => {
    if (!user?.id) return;
    try {
      const raw = localStorage.getItem(`academicx_attendance_${user.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const att = parsed.reduce((a: number, c: any) => a + (Number(c.attended) || 0), 0);
          const tot = parsed.reduce((a: number, c: any) => a + (Number(c.total) || 0), 0);
          if (tot > 0) {
            setAttendancePct(Math.round((att / tot) * 100));
            return;
          }
        }
      }
      setAttendancePct(0);
    } catch {
      setAttendancePct(0);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const { tomorrowStr } = getDhakaNowParts();
    const q = query(
      collection(db, 'assignments'),
      where('deadline', '==', tomorrowStr),
      limit(25)
    );
    return onSnapshot(
      q,
      async (snapshot) => {
        const userSection = normalizeSection(user.section);
        const userSemester = normalizeSemester(user.semester);

        const dueTomorrowDocs = snapshot.docs
          .map((d) => ({ id: d.id, ...(d.data() as any) }))
          .filter((asgn: any) => {
            if (asgn.status === 'done') return false;
            const secOk = !asgn.section || !userSection || normalizeSection(asgn.section) === userSection;
            const semOk = !asgn.semester || !userSemester || normalizeSemester(asgn.semester) === userSemester;
            return secOk && semOk;
          });

        if (dueTomorrowDocs.length === 0) {
          setUpcomingReminders([]);
          return;
        }

        const completionsMap = await loadUserCompletionsMap(
          user.id,
          dueTomorrowDocs.map((a) => a.id)
        );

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
  }, [user?.id, user?.section, user?.semester]);

  useEffect(() => {
    if (!user?.id) {
      setLoadingNotes(false);
      return;
    }
    setLoadingNotes(true);
    const notesQuery = query(
      collection(db, 'users', user.id, 'studyNotes'),
      orderBy('createdAt', 'desc'),
      limit(3)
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
              shortTitle: title.length > 30 ? title.slice(0, 30) + '...' : title,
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
  }, [user]);

  if (!user) return null;

  const cgpaNum = user.cgpa && Number(user.cgpa) > 0 ? Number(user.cgpa) : 0;
  const firstName = user.fullName?.split(' ')[0] || 'Student';
  const formattedDate = getFormattedDhakaDate();

  const cgpaStatus =
    cgpaNum >= 3.75
      ? { label: "Dean's List", cls: 'text-emerald-600 dark:text-emerald-400' }
      : cgpaNum >= 3.0
      ? { label: 'On Track', cls: 'text-[#1A64F0] dark:text-[#60A5FA]' }
      : cgpaNum > 0
      ? { label: 'Keep Going', cls: 'text-amber-600 dark:text-amber-400' }
      : { label: 'Calculate', cls: 'text-[#1A64F0] dark:text-[#60A5FA]' };

  return (
    <motion.div
      variants={DASHBOARD_STAGGER}
      initial={prefersReduced ? false : 'hidden'}
      animate="visible"
      className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors"
    >
      {/* Solid Brand Cobalt Top Bar: Academic X Logo + Wordmark + Xyra AI + Bell + Profile Avatar */}
      <header className="sticky top-0 z-30 px-5 pt-[calc(0.85rem+env(safe-area-inset-top,0px))] pb-3 flex items-center justify-between gap-3 bg-[#1A64F0] dark:bg-[#134AC0] text-white border-b border-[#1552D4] dark:border-[#1E3F8A] shadow-[0_4px_14px_-4px_rgba(26,100,240,0.42)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-[11px] overflow-hidden border border-white/30 shadow-sm shrink-0">
            <img
              src="/assets/images/logo.png"
              alt="Academic X"
              className="w-full h-full object-cover"
            />
          </div>
          <span className="text-[17px] font-extrabold text-white tracking-tight whitespace-nowrap">
            Academic X
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenAI && (
            <button
              type="button"
              onClick={onOpenAI}
              title="Open Xyra AI"
              aria-label="Open Xyra AI"
              className="w-10 h-10 rounded-full overflow-hidden border-2 border-white/60 shadow-sm active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              <img
                src="/assets/images/xyra-ai-logo.png"
                alt="Xyra AI"
                className="w-full h-full object-cover"
              />
            </button>
          )}

          <TapRippleButton
            onClick={() => onNavigate('/notices')}
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/22 border border-white/20 flex items-center justify-center text-white relative"
            title="Notices"
            aria-label="Open Notices"
          >
            <Bell size={18} strokeWidth={2.1} />
            {(unreadNoticesCount + upcomingReminders.length) > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-[#1A64F0] dark:ring-[#134AC0] tabular-nums">
                {unreadNoticesCount + upcomingReminders.length > 9
                  ? '9+'
                  : unreadNoticesCount + upcomingReminders.length}
              </span>
            )}
          </TapRippleButton>

          <button
            type="button"
            onClick={() => onNavigate('/profile')}
            aria-label="Open Profile"
            className="w-10 h-10 rounded-full overflow-hidden border-2 border-white/75 bg-white/20 shadow-xs active:scale-95 transition-transform shrink-0"
          >
            <img
              src={user.avatarUrl || '/assets/images/profile.png'}
              alt={user.fullName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.src.includes('ui-avatars.com')) {
                  target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                    user.fullName || 'Student'
                  )}&background=1A64F0&color=fff`;
                }
              }}
            />
          </button>
        </div>
      </header>

      {/* Greeting, Date & Student Context */}
      <motion.div variants={DASHBOARD_REVEAL} className="px-5 pt-3.5 pb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-snug truncate">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-[12.5px] font-medium text-[#475569] dark:text-slate-400 mt-0.5 truncate">
            {formattedDate}
            {normalizeSemester(user?.semester) ? ` · ${normalizeSemester(user?.semester)} Sem` : ''}
            {normalizeSection(user?.section) ? ` · Sec ${normalizeSection(user?.section)}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('/profile')}
          title="Study Streak & Academic XP"
          className="shrink-0 mt-0.5 flex items-center gap-1.5 px-2.5 py-1.5 rounded-full ax-card text-[11px] font-extrabold tabular-nums active:scale-95 transition-transform"
        >
          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
            <Flame size={13} className="fill-amber-500/20" />
            {Math.max(1, Number(user.streakDays || 0))}d
          </span>
          <span className="text-[#CBD5E1] dark:text-slate-600">·</span>
          <span className="inline-flex items-center gap-0.5 text-[#1A64F0] dark:text-[#60A5FA]">
            <Zap size={12} className="fill-[#1A64F0]/20" />
            {Math.max(0, Number(user.points || 0))}
          </span>
        </button>
      </motion.div>

      {/* Dismissible PWA Install Banner */}
      <PWAInstallBanner />

      <div className="px-5 space-y-4">
        {/* 1. Next Class Cobalt Hero Card */}
        <motion.div variants={DASHBOARD_REVEAL}>
          {loadingRoutine ? (
            <div className="ax-card rounded-[22px] p-4.5 space-y-3">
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
        </motion.div>

        {/* Urgent Tomorrow-Deadline Alert Banner (Conditional) */}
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
                    Tomorrow: {upcomingReminders[0].type === 'ct' ? 'Class Test' : 'Assignment'} Due!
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

        {/* 2. Spacious 2-Column Academic Stat Cards (CGPA & Attendance) */}
        <motion.div variants={DASHBOARD_REVEAL} className="grid grid-cols-2 gap-3">
          {/* CGPA Card */}
          <TapRippleButton
            onClick={() => onNavigate('/cgpa-calculator')}
            className="w-full ax-card clay-hover rounded-[20px] p-4 text-left flex flex-col justify-between min-h-[104px]"
          >
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <GraduationCap size={15} />
              </span>
              <span className="text-[13px] font-bold text-[#334155] dark:text-slate-200">
                CGPA
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 mt-3">
              <span className="text-[24px] font-extrabold text-[#0F172A] dark:text-white leading-none font-mono tabular-nums">
                <AnimatedCounter value={cgpaNum} decimals={2} />
              </span>
              <span
                className={`text-[11px] font-bold whitespace-nowrap ${cgpaStatus.cls}`}
              >
                {cgpaStatus.label}
              </span>
            </div>
          </TapRippleButton>

          {/* Attendance Card */}
          <TapRippleButton
            onClick={() => onNavigate('/attendance')}
            className="w-full ax-card clay-hover rounded-[20px] p-4 text-left flex flex-col justify-between min-h-[104px]"
          >
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <CalendarCheck size={15} />
              </span>
              <span className="text-[13px] font-bold text-[#334155] dark:text-slate-200 truncate">
                Attendance
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 mt-2.5">
              <span className="text-[24px] font-extrabold text-[#0F172A] dark:text-white leading-none font-mono tabular-nums">
                <AnimatedCounter value={attendancePct} suffix="%" />
              </span>
              <RadialGauge
                progress={attendancePct}
                size={38}
                strokeWidth={4.5}
                fromColor={attendancePct >= 75 ? '#10B981' : '#F59E0B'}
                toColor={attendancePct >= 75 ? '#059669' : '#EF4444'}
                trackClassName="text-[#E2ECF9] dark:text-[#1D2D50]"
              />
            </div>
          </TapRippleButton>
        </motion.div>

        {/* 2.5. 4-Slide Featured Highlights Carousel Banner */}
        <motion.div variants={DASHBOARD_REVEAL}>
          <DashboardBannerCarousel onNavigate={onNavigate} />
        </motion.div>

        {/* 3. Smart Study Suite Flagship Hero Banner */}
        <motion.div variants={DASHBOARD_REVEAL}>
          <TiltCard maxTilt={3.5}>
            <motion.div
              onClick={() => onNavigate('/smart-study')}
              role="button"
              tabIndex={0}
              whileTap={prefersReduced ? undefined : { scale: 0.985 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onNavigate('/smart-study');
              }}
              className="rounded-[20px] p-5 ax-hero-blue text-white flex items-center justify-between gap-3 cursor-pointer relative overflow-hidden"
            >
              <div className="flex-1 min-w-0 relative z-10">
                <div className="flex items-center gap-1.5 mb-1">
                  <h2 className="text-[18px] font-extrabold text-white tracking-tight leading-tight">
                    Smart Study Suite
                  </h2>
                  <BookOpen size={15} className="text-blue-200 shrink-0" />
                </div>
                <p className="text-[12px] font-medium text-white/88 leading-relaxed mb-3.5 max-w-[205px]">
                  AI notes, quiz, mock viva &amp; planner for smarter preparation.
                </p>
                <TapRippleButton
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('/smart-study');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[36px] rounded-full bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-[12.5px] font-extrabold shadow-[0_6px_16px_rgba(0,0,0,0.16)]"
                >
                  <span>Open Suite</span>
                  <ArrowRight size={14} />
                </TapRippleButton>
              </div>

              {/* Layered Laptop + Study Notes Vector Illustration with Gentle Float */}
              <motion.div
                animate={prefersReduced ? undefined : { y: [0, -4.5, 0] }}
                transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                className="w-[84px] h-[78px] shrink-0 relative z-10 flex items-center justify-center pointer-events-none will-change-transform"
              >
                <svg viewBox="0 0 96 86" className="w-full h-full drop-shadow-[0_8px_14px_rgba(8,26,81,0.34)]" fill="none">
                  {/* Laptop Screen Frame */}
                  <rect x="20" y="12" width="60" height="40" rx="6" fill="#0F172A" stroke="#93C5FD" strokeWidth="1.8" />
                  <rect x="24" y="16" width="52" height="32" rx="3" fill="#EBF3FF" />
                  {/* Screen Content Lines */}
                  <rect x="29" y="21" width="22" height="4" rx="2" fill="#1A64F0" />
                  <rect x="29" y="28" width="40" height="3" rx="1.5" fill="#93C5FD" />
                  <rect x="29" y="34" width="32" height="3" rx="1.5" fill="#BFDBFE" />
                  <rect x="29" y="40" width="26" height="3" rx="1.5" fill="#BFDBFE" />
                  {/* Laptop Base */}
                  <path d="M12 53H84L89 62C89.5 63 88.8 64 87.6 64H8.4C7.2 64 6.5 63 7 62L12 53Z" fill="#DBEAFE" />
                  <rect x="39" y="56" width="18" height="2.5" rx="1.25" fill="#93C5FD" />
                  {/* Floating Stylus Pen */}
                  <path d="M68 48L84 22L88 24.5L72 50.5L66.5 53L68 48Z" fill="#FBBF24" />
                  <path d="M68 48L72 50.5L66.5 53L68 48Z" fill="#0F172A" />
                </svg>
              </motion.div>
            </motion.div>
          </TiltCard>
        </motion.div>

        {/* 4. Complete Monthly Academic Calendar + Merged Selected-Date Schedule */}
        <motion.div variants={DASHBOARD_REVEAL}>
          <DashboardCalendarSection
            onOpenFullCalendar={() => onNavigate('/calendar-schedule')}
          />
        </motion.div>

        {/* 5. Recent AI Study Notes (Compact, shown cleanly when user has notes) */}
        {!loadingNotes && recentActivities.length > 0 && (
          <motion.section variants={DASHBOARD_REVEAL} className="pb-2">
            <div className="flex items-center justify-between mb-2.5">
              <h2 className="text-[16px] font-bold text-[#0F172A] dark:text-white tracking-tight">
                Recent AI Notes
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('/recent-activities')}
                className="text-[12.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline"
              >
                View All →
              </button>
            </div>

            <div className="space-y-2.5">
              {recentActivities.map((activity, idx) => (
                <motion.div
                  layout
                  key={idx}
                  onClick={() => setExpandedActivity(expandedActivity === idx ? null : idx)}
                  className="relative ax-card clay-hover rounded-[18px] p-3.5 flex flex-col cursor-pointer overflow-hidden"
                >
                  <div className="flex items-center gap-3 w-full pr-8">
                    <div className="w-9 h-9 bg-[#EBF3FF] dark:bg-[#1A64F0]/20 rounded-[11px] flex shrink-0 items-center justify-center text-[#1A64F0] dark:text-[#60A5FA]">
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
                    className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white rounded-full"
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
                            className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA]"
                          >
                            Open Full Note →
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))}
            </div>
          </motion.section>
        )}

        {/* 6. Students Corner Flagship Hero Banner (Matches Smart Study Suite Style) */}
        <motion.div variants={DASHBOARD_REVEAL}>
          <TiltCard maxTilt={3.5}>
            <motion.div
              onClick={() => onNavigate('/students-corner')}
              role="button"
              tabIndex={0}
              whileTap={prefersReduced ? undefined : { scale: 0.985 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onNavigate('/students-corner');
              }}
              className="rounded-[20px] p-5 ax-hero-blue text-white flex items-center justify-between gap-3 cursor-pointer relative overflow-hidden"
            >
              <div className="flex-1 min-w-0 relative z-10">
                <div className="flex items-center gap-1.5 mb-1">
                  <h2 className="text-[18px] font-extrabold text-white tracking-tight leading-tight">
                    Students Corner
                  </h2>
                  <Users size={15} className="text-blue-200 shrink-0" />
                </div>
                <p className="text-[12px] font-medium text-white/88 leading-relaxed mb-3.5 max-w-[205px]">
                  Help posts, inquiries, lost &amp; found, buy/sell &amp; campus suggestions.
                </p>
                <TapRippleButton
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('/students-corner');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[36px] rounded-full bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-[12.5px] font-extrabold shadow-[0_6px_16px_rgba(0,0,0,0.16)]"
                >
                  <span>Open Feed</span>
                  <ArrowRight size={14} />
                </TapRippleButton>
              </div>

              {/* Layered Campus Community Feed Vector Illustration with Gentle Float */}
              <motion.div
                animate={prefersReduced ? undefined : { y: [0, -4.5, 0] }}
                transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                className="w-[84px] h-[78px] shrink-0 relative z-10 flex items-center justify-center pointer-events-none will-change-transform"
              >
                <svg viewBox="0 0 96 86" className="w-full h-full drop-shadow-[0_8px_14px_rgba(8,26,81,0.34)]" fill="none">
                  {/* Back Community Card */}
                  <rect x="26" y="10" width="56" height="38" rx="9" fill="#0F172A" stroke="#93C5FD" strokeWidth="1.6" />
                  <circle cx="38" cy="24" r="5" fill="#60A5FA" />
                  <rect x="47" y="20" width="26" height="3.5" rx="1.75" fill="#EBF3FF" />
                  <rect x="47" y="27" width="18" height="3" rx="1.5" fill="#93C5FD" />
                  <rect x="33" y="36" width="40" height="3" rx="1.5" fill="#3B82F6" />
                  {/* Front Active Post Bubble */}
                  <rect x="12" y="34" width="60" height="36" rx="10" fill="#EBF3FF" />
                  <circle cx="24" cy="48" r="6" fill="#1A64F0" />
                  <rect x="34" y="43" width="30" height="4" rx="2" fill="#0F172A" />
                  <rect x="34" y="51" width="22" height="3" rx="1.5" fill="#64748B" />
                  <rect x="20" y="60" width="18" height="3.5" rx="1.75" fill="#60A5FA" />
                  {/* Helpful Star Badge */}
                  <circle cx="74" cy="60" r="10" fill="#FBBF24" />
                  <path d="M70 60.5L73 63.5L78.5 57.5" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </motion.div>
            </motion.div>
          </TiltCard>
        </motion.div>

        {/* 7. Job & Hiring Corner Flagship Hero Banner (Matches Smart Study Suite Style) */}
        <motion.div variants={DASHBOARD_REVEAL} className="pb-2">
          <TiltCard maxTilt={3.5}>
            <motion.div
              onClick={() => onNavigate('/job-corner')}
              role="button"
              tabIndex={0}
              whileTap={prefersReduced ? undefined : { scale: 0.985 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') onNavigate('/job-corner');
              }}
              className="rounded-[20px] p-5 ax-hero-blue text-white flex items-center justify-between gap-3 cursor-pointer relative overflow-hidden"
            >
              <div className="flex-1 min-w-0 relative z-10">
                <div className="flex items-center gap-1.5 mb-1">
                  <h2 className="text-[18px] font-extrabold text-white tracking-tight leading-tight">
                    Job &amp; Hiring Corner
                  </h2>
                  <Briefcase size={15} className="text-blue-200 shrink-0" />
                </div>
                <p className="text-[12px] font-medium text-white/88 leading-relaxed mb-3.5 max-w-[205px]">
                  Verified internships, tech hirings, role requirements &amp; direct apply.
                </p>
                <TapRippleButton
                  onClick={(e) => {
                    e.stopPropagation();
                    onNavigate('/job-corner');
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[36px] rounded-full bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-[12.5px] font-extrabold shadow-[0_6px_16px_rgba(0,0,0,0.16)]"
                >
                  <span>Browse Jobs</span>
                  <ArrowRight size={14} />
                </TapRippleButton>
              </div>

              {/* Layered Briefcase + Verified Career Card Vector Illustration */}
              <motion.div
                animate={prefersReduced ? undefined : { y: [0, -4.5, 0] }}
                transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
                className="w-[84px] h-[78px] shrink-0 relative z-10 flex items-center justify-center pointer-events-none will-change-transform"
              >
                <svg viewBox="0 0 96 86" className="w-full h-full drop-shadow-[0_8px_14px_rgba(8,26,81,0.34)]" fill="none">
                  {/* Briefcase Handle */}
                  <path d="M36 22V17C36 14.8 37.8 13 40 13H56C58.2 13 60 14.8 60 17V22" stroke="#DBEAFE" strokeWidth="3.2" strokeLinecap="round" />
                  {/* Briefcase Body */}
                  <rect x="14" y="22" width="68" height="46" rx="10" fill="#0F172A" stroke="#93C5FD" strokeWidth="1.8" />
                  {/* Upper Flap */}
                  <path d="M15 34C15 27.9 19.9 23 26 23H70C76.1 23 81 27.9 81 34V38C81 41.3 78.3 44 75 44H21C17.7 44 15 41.3 15 38V34Z" fill="#EBF3FF" />
                  {/* Center Clasp */}
                  <rect x="42" y="39" width="12" height="9" rx="3" fill="#1A64F0" />
                  {/* Accent Detail Lines */}
                  <rect x="24" y="54" width="26" height="3.5" rx="1.75" fill="#60A5FA" />
                  <rect x="24" y="60" width="18" height="3" rx="1.5" fill="#93C5FD" />
                  {/* Verified Hiring Badge */}
                  <circle cx="74" cy="58" r="11" fill="#FBBF24" />
                  <path d="M69.5 58.5L72.8 61.8L79 55" stroke="#0F172A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </motion.div>
            </motion.div>
          </TiltCard>
        </motion.div>
      </div>
    </motion.div>
  );
}
