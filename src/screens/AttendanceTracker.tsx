/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  CheckCircle2,
  XCircle,
  Plus,
  Trash2,
  AlertTriangle,
  ShieldCheck,
  CalendarCheck,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { showToast } from '../components/Toast';
import {
  AnimatedCheckmark,
  AnimatedCounter,
  RadialGauge,
  TapRippleButton,
  TiltCard,
} from '../components/InteractivePrimitives';
import { calculateAttendanceStats } from '../utils/academicCalc';
import { db } from '../lib/firebase';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { SaveToDriveButton } from '../components/SaveToDriveButton';

interface AttendanceTrackerProps {
  onBack: () => void;
}

export interface CourseAttendance {
  id: string;
  code: string;
  title: string;
  attended: number;
  total: number;
}

function sanitizeCourses(raw: unknown): CourseAttendance[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((c) => c && typeof c === 'object')
    .map((c: any) => {
      const total = Math.max(0, Math.floor(Number(c.total) || 0));
      const attended = Math.min(total, Math.max(0, Math.floor(Number(c.attended) || 0)));
      return {
        id: String(c.id || Date.now()),
        code: String(c.code || 'COURSE').trim().slice(0, 24),
        title: String(c.title || 'Untitled Course').trim().slice(0, 120),
        attended,
        total,
      };
    });
}

export function AttendanceTracker({ onBack }: AttendanceTrackerProps) {
  const { user } = useAuth();
  const storageKey = `academicx_attendance_${user?.id || 'guest'}`;
  const metaKey = `academicx_attendance_meta_${user?.id || 'guest'}`;

  const [courses, setCourses] = useState<CourseAttendance[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? sanitizeCourses(JSON.parse(saved)) : [];
    } catch {
      return [];
    }
  });

  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [recentPresentId, setRecentPresentId] = useState<string | null>(null);

  const hasUserMutatedRef = useRef(false);

  // Reset mutation guard if account changes
  useEffect(() => {
    hasUserMutatedRef.current = false;
  }, [storageKey]);

  // Persist locally and attempt per-user cloud sync ONLY after explicit user mutations
  useEffect(() => {
    if (!hasUserMutatedRef.current) return;
    try {
      const now = Date.now();
      localStorage.setItem(storageKey, JSON.stringify(courses));
      localStorage.setItem(metaKey, JSON.stringify({ updatedAt: now }));
      if (user?.id) {
        setDoc(
          doc(db, 'users', user.id, 'academicRecords', 'attendance'),
          {
            courses,
            clientUpdatedAt: now,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {
          // Graceful fallback if cloud subcollection rules are not yet deployed
        });
      }
    } catch (e) {
      console.warn('Could not save attendance locally', e);
    }
  }, [courses, storageKey, metaKey, user?.id]);

  // Hydrate newer cloud record on mount if available without clobbering pre-mount timestamp
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    (async () => {
      try {
        const snap = await getDoc(doc(db, 'users', user.id, 'academicRecords', 'attendance'));
        if (!active || !snap.exists() || hasUserMutatedRef.current) return;
        const data = snap.data();
        const remoteUpdated = Number(data?.clientUpdatedAt || 0);
        let localUpdated = 0;
        try {
          const localMetaRaw = localStorage.getItem(metaKey);
          localUpdated = localMetaRaw ? Number(JSON.parse(localMetaRaw)?.updatedAt || 0) : 0;
        } catch {}
        if (Array.isArray(data?.courses) && (remoteUpdated > localUpdated || (localUpdated === 0 && courses.length === 0 && data.courses.length > 0))) {
          const hydrated = sanitizeCourses(data.courses);
          setCourses(hydrated);
          try {
            localStorage.setItem(storageKey, JSON.stringify(hydrated));
            localStorage.setItem(metaKey, JSON.stringify({ updatedAt: remoteUpdated || Date.now() }));
          } catch {}
        }
      } catch {
        // Fallback silently to localStorage
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id, metaKey, storageKey]);

  const markPresent = (id: string) => {
    hasUserMutatedRef.current = true;
    setCourses((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const total = Math.max(0, c.total) + 1;
        const attended = Math.min(total, Math.max(0, c.attended) + 1);
        return { ...c, attended, total };
      })
    );
    setRecentPresentId(id);
    window.setTimeout(() => {
      setRecentPresentId((cur) => (cur === id ? null : cur));
    }, 850);
  };

  const markAbsent = (id: string) => {
    hasUserMutatedRef.current = true;
    setCourses((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const total = Math.max(0, c.total) + 1;
        const attended = Math.min(total, Math.max(0, c.attended));
        return { ...c, attended, total };
      })
    );
  };

  const undoLast = (id: string) => {
    hasUserMutatedRef.current = true;
    setCourses((prev) =>
      prev.map((c) => {
        if (c.id !== id || c.total <= 0) return c;
        const nextTotal = Math.max(0, c.total - 1);
        const nextAttended = Math.min(Math.max(0, c.attended), nextTotal);
        return { ...c, attended: nextAttended, total: nextTotal };
      })
    );
  };

  const handleAddCourse = () => {
    if (!newCode.trim() || !newTitle.trim()) {
      showToast('Enter course code and title', 'error');
      return;
    }
    hasUserMutatedRef.current = true;
    setCourses([
      ...courses,
      {
        id: Date.now().toString(),
        code: newCode.trim().toUpperCase(),
        title: newTitle.trim(),
        attended: 0,
        total: 0,
      },
    ]);
    setNewCode('');
    setNewTitle('');
    setShowAdd(false);
    showToast('Course added to tracker', 'success');
  };

  const removeCourse = (id: string) => {
    hasUserMutatedRef.current = true;
    setCourses(courses.filter((c) => c.id !== id));
    showToast('Course removed', 'info');
  };

  const totalAttended = courses.reduce((acc, c) => acc + Math.min(c.attended, c.total), 0);
  const totalClasses = courses.reduce((acc, c) => acc + Math.max(0, c.total), 0);
  const overallStats = calculateAttendanceStats(totalAttended, totalClasses);
  const overallPercent = overallStats.percentage ?? 0;

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-95 transition-all shrink-0 cursor-pointer"
            aria-label="Go back"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Attendance Tracker
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              75% Collegiate Threshold Guard
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <SaveToDriveButton
            compact
            getPayload={() => {
              if (courses.length === 0) {
                showToast('Add a course before uploading to Drive.', 'info');
                return null;
              }
              return {
                subfolder: 'Attendance',
                fileName: `AcademicX_Attendance_${new Date().toISOString().slice(0, 10)}.json`,
                mimeType: 'application/json',
                data: JSON.stringify({ updatedAt: new Date().toISOString(), overallPercent, courses }, null, 2),
              };
            }}
          />
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="w-10 h-10 rounded-[13px] bg-white hover:bg-[#EBF3FF] text-[#1A64F0] shadow-sm flex items-center justify-center active:scale-95 transition-all shrink-0 cursor-pointer"
            aria-label="Add course"
          >
            <Plus size={19} strokeWidth={2.5} />
          </button>
        </div>
      </header>

      <div className="p-5 space-y-5">
        {/* Overall Attendance Summary Hero Card */}
        <TiltCard maxTilt={4}>
          <div className="aurora-hero rounded-[22px] p-5 border border-[#22D3EE]/30 shadow-[0_14px_30px_-8px_rgba(26,100,240,0.38)] flex items-center justify-between gap-4 text-white">
            <div className="space-y-1.5 relative z-10">
              <span className="text-[12px] font-semibold text-[#A5F3FC]">
                Overall Standing
              </span>
              <h2 className="text-[36px] font-extrabold text-white tracking-tight leading-none font-mono tabular-nums">
                {totalClasses > 0 ? <AnimatedCounter value={overallPercent} suffix="%" /> : '0%'}
              </h2>
              <p className="text-[12px] text-blue-100/90 font-medium tabular-nums">
                {totalAttended} of {totalClasses} classes attended
              </p>
              <div className="pt-1 flex items-center gap-1.5 text-[12px] font-bold">
                {totalClasses === 0 ? (
                  <span className="text-[#A5F3FC]">
                    Add courses &amp; mark attendance to track
                  </span>
                ) : overallPercent >= 75 ? (
                  <span className="text-emerald-300 flex items-center gap-1.5">
                    <ShieldCheck size={15} /> Eligible for Final Exam
                  </span>
                ) : (
                  <span className="text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle size={15} /> Below 75% Requirement
                  </span>
                )}
              </div>
            </div>

            <RadialGauge
              progress={totalClasses > 0 ? overallPercent : 0}
              size={88}
              strokeWidth={8}
              trackClassName="text-white/20"
              fromColor={totalClasses === 0 || overallPercent >= 75 ? '#34D399' : '#FBBF24'}
              toColor={totalClasses === 0 || overallPercent >= 75 ? '#22D3EE' : '#F87171'}
              className="relative z-10 shrink-0"
            >
              <CalendarCheck
                size={22}
                className={totalClasses === 0 || overallPercent >= 75 ? 'text-[#10B981]' : 'text-[#F59E0B]'}
              />
            </RadialGauge>
          </div>
        </TiltCard>

        {/* Add Course Drawer */}
        {showAdd && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="clay-glass p-4 rounded-[22px] space-y-3"
          >
            <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
              Add New Course
            </h3>
            <div className="grid grid-cols-3 gap-2.5">
              <input
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="CSE 321"
                className="col-span-1 h-[44px] bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-xl px-3 text-[13px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              <input
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Course Name"
                className="col-span-2 h-[44px] bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-xl px-3 text-[13px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
            </div>
            <button
              type="button"
              onClick={handleAddCourse}
              className="w-full h-[44px] rounded-xl gradient-btn text-[13px]"
            >
              Save Course
            </button>
          </motion.div>
        )}

        {/* Course Cards or Empty State */}
        <div className="space-y-3.5">
          {courses.length === 0 ? (
            <div className="clay-glass p-7 rounded-[22px] text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] clay-icon-well text-white flex items-center justify-center mx-auto">
                <CalendarCheck size={24} />
              </div>
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                No Courses Added Yet
              </h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Add your current semester courses to track daily attendance and stay above the 75% requirement.
              </p>
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="px-5 py-2.5 rounded-full gradient-btn text-xs"
              >
                + Add First Course
              </button>
            </div>
          ) : (
            courses.map((course) => {
              const stats = calculateAttendanceStats(course.attended, course.total);
              const pct = stats.percentage ?? 0;
              const isSafe = course.total === 0 || pct >= 75;

              return (
                <motion.div
                  key={course.id}
                  layout
                  whileHover={{ y: -1.5 }}
                  className="clay-glass clay-hover p-4 rounded-[20px] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] border border-[#DCE8FA] dark:border-slate-700">
                          {course.code}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            course.total === 0
                              ? 'text-[#64748B]'
                              : isSafe
                              ? 'text-[#10B981]'
                              : 'text-[#EF4444]'
                          }`}
                        >
                          {course.total === 0 ? 'No Classes' : isSafe ? 'On Track' : 'Shortage'}
                        </span>
                      </div>
                      <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white mt-1.5 truncate">
                        {course.title}
                      </h3>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-[22px] font-extrabold font-mono tabular-nums ${
                          course.total === 0
                            ? 'text-[#64748B]'
                            : isSafe
                            ? 'text-[#10B981]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {course.total === 0 ? '--' : `${pct}%`}
                      </span>
                      <p className="text-[11px] font-mono font-medium text-[#64748B] tabular-nums">
                        {course.attended}/{course.total} classes
                      </p>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-2 w-full bg-[#EBF3FF] dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isSafe ? 'bg-[#10B981]' : 'bg-[#EF4444]'
                      }`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>

                  <p className="text-[12px] font-medium text-[#475569] dark:text-slate-400">
                    {stats.advice}
                  </p>

                  <div className="flex items-center gap-2 pt-1">
                    <TapRippleButton
                      onClick={() => markPresent(course.id)}
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 text-[#059669] dark:text-emerald-400 text-[12px] font-bold flex items-center justify-center gap-1.5"
                    >
                      {recentPresentId === course.id ? (
                        <AnimatedCheckmark size={15} className="text-emerald-500" strokeWidth={3} />
                      ) : (
                        <CheckCircle2 size={14} />
                      )}
                      <span>{recentPresentId === course.id ? 'Marked!' : 'Present'}</span>
                    </TapRippleButton>
                    <TapRippleButton
                      onClick={() => markAbsent(course.id)}
                      className="flex-1 min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-[#DC2626] dark:text-rose-400 text-[12px] font-bold flex items-center justify-center gap-1.5"
                    >
                      <XCircle size={14} /> Absent
                    </TapRippleButton>
                    <button
                      type="button"
                      onClick={() => undoLast(course.id)}
                      className="w-10 h-10 rounded-xl bg-[#EBF3FF] dark:bg-[#101E42] border border-[#8BB8FE] dark:border-[#2563EB] text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#DCE8FA] flex items-center justify-center cursor-pointer"
                      title="Undo last"
                    >
                      <RotateCcw size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeCourse(course.id)}
                      className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 text-rose-500 hover:bg-rose-100 flex items-center justify-center cursor-pointer"
                      title="Delete course"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
