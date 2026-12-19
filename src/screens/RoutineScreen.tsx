/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  ChevronDown,
  RefreshCcw,
  MapPin,
  User,
  School,
  FlaskConical,
  BookOpen,
  MoreHorizontal,
  Copy,
  FileEdit,
} from 'lucide-react';
import { useState, useEffect, useMemo } from 'react';
import {
  getRoutineForDay,
  syncRoutine,
  ROUTINE_CONFIG,
  getRoutineForSemester,
  RoutineItem,
  getAvailableSections,
  getLastRoutineSyncTime,
} from '../services/routineService';
import { useAuth } from '../context/AuthContext';
import { getDhakaNowParts, normalizeSection, normalizeSemester } from '../utils/academicUtils';
import { showToast } from '../components/Toast';
import { RoutineSkeleton } from '../components/SkeletonLoaders';
import { AnimatedCheckmark, DraggableBottomSheet } from '../components/InteractivePrimitives';
import { copyTextToClipboard } from '../utils/clipboard';
import { TeacherQuickPopup } from '../components/faculty/TeacherQuickPopup';
import { hydrateCommonAcademicData } from '../services/commonAcademicSyncService';
import { resolveTeacherFromRoutine } from '../services/facultyService';
import type { CoverMakerPrefill } from './LRCoverMaker';

const ACADEMIC_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'] as const;
const FULL_DAY_NAMES: Record<string, string> = {
  Sun: 'Sunday',
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
};
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ACCENT_BARS = [
  'bg-[#6366F1]', // indigo
  'bg-[#1A64F0]', // cobalt
  'bg-[#10B981]', // emerald
  'bg-[#0284C7]', // sky
  'bg-[#8B5CF6]', // violet
];

interface WeekDateItem {
  key: (typeof ACADEMIC_DAYS)[number];
  fullDay: string;
  dateNum: number;
  monthLabel: string;
  isToday: boolean;
}

function buildCurrentAcademicWeek(): WeekDateItem[] {
  const now = getDhakaNowParts();
  // Compute Sunday of the current (or upcoming if Fri/Sat) academic week in UTC calendar arithmetic
  const baseUtc = Date.UTC(now.year, now.month - 1, now.day);
  const offsetToSunday = now.weekdayIndex >= 5 ? 7 - now.weekdayIndex : -now.weekdayIndex;
  const sundayUtc = baseUtc + offsetToSunday * 86400000;

  return ACADEMIC_DAYS.map((key, idx) => {
    const d = new Date(sundayUtc + idx * 86400000);
    const dateNum = d.getUTCDate();
    const monthLabel = MONTH_SHORT[d.getUTCMonth()];
    const isToday =
      d.getUTCFullYear() === now.year &&
      d.getUTCMonth() + 1 === now.month &&
      dateNum === now.day;

    return {
      key,
      fullDay: FULL_DAY_NAMES[key],
      dateNum,
      monthLabel,
      isToday,
    };
  });
}

interface RoutineScreenProps {
  onBack: () => void;
  onOpenTeacherProfile?: (teacherId: string) => void;
  onOpenFreeTeachers?: () => void;
  onCreateCover?: (prefill: CoverMakerPrefill) => void;
}

export function RoutineScreen({
  onBack,
  onOpenTeacherProfile,
  onOpenFreeTeachers,
  onCreateCover,
}: RoutineScreenProps) {
  const { user } = useAuth();

  const weekDates = useMemo(() => buildCurrentAcademicWeek(), []);

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let initialDay = dayNames[getDhakaNowParts().weekdayIndex];
  if (initialDay === 'Fri' || initialDay === 'Sat') initialDay = 'Sun';

  const [viewMode, setViewMode] = useState<'week' | 'day'>('day');
  const [activeDay, setActiveDay] = useState<string>(initialDay);
  const [selectedSemester, setSelectedSemester] = useState(
    normalizeSemester(user?.semester) || '7th'
  );
  const [selectedSection, setSelectedSection] = useState(
    normalizeSection(user?.section) || 'B'
  );
  const [weekRoutineMap, setWeekRoutineMap] = useState<Record<string, RoutineItem[]>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => getLastRoutineSyncTime());
  const [showSemesterSelect, setShowSemesterSelect] = useState(false);
  const [showSectionSelect, setShowSectionSelect] = useState(false);
  const [availableSections, setAvailableSections] = useState<string[]>(ROUTINE_CONFIG.sections);
  const [expandedCardKey, setExpandedCardKey] = useState<string | null>(null);
  const [copiedCardKey, setCopiedCardKey] = useState<string | null>(null);
  const [selectedTeacherName, setSelectedTeacherName] = useState<string | null>(null);

  const hydrateWeekRoutine = (sem: string, sec: string) => {
    const map: Record<string, RoutineItem[]> = {};
    for (const day of ACADEMIC_DAYS) {
      map[day] = getRoutineForDay(day, sem, sec);
    }
    setWeekRoutineMap(map);
  };

  useEffect(() => {
    let active = true;
    async function init() {
      setIsLoading(true);
      try {
        await hydrateCommonAcademicData();
        await getRoutineForSemester(selectedSemester);
        if (!active) return;
        const secs = getAvailableSections(selectedSemester);
        setAvailableSections(secs);
        const resolvedSec = secs.length > 0 && !secs.includes(selectedSection) ? secs[0] : selectedSection;
        if (resolvedSec !== selectedSection) {
          setSelectedSection(resolvedSec);
        }
        hydrateWeekRoutine(selectedSemester, resolvedSec);
        setLastSyncedAt(getLastRoutineSyncTime());
      } finally {
        if (active) setIsLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [selectedSemester, selectedSection]);

  const handleSync = async () => {
    setIsSyncing(true);
    setIsLoading(true);
    try {
      const res = await syncRoutine(selectedSemester);
      await getRoutineForSemester(selectedSemester);
      hydrateWeekRoutine(selectedSemester, selectedSection);
      if (res.ok) {
        setLastSyncedAt(res.syncedAt);
        showToast('Summer 2026 routine synced!', 'success');
      } else {
        showToast(res.error || 'Sync failed. Showing offline routine.', 'error');
      }
    } catch {
      showToast('Failed to synchronize routine.', 'error');
    } finally {
      setIsSyncing(false);
      setIsLoading(false);
    }
  };

  const handleCopyClass = async (item: RoutineItem, dayLabel: string, cardKey: string) => {
    const combinedNote = item.combinedWith ? ` [Combined with ${item.combinedWith}]` : '';
    const summary = `${item.title || item.code} (${item.code})${combinedNote} — ${dayLabel}, ${item.time}${
      item.endTime && item.endTime !== 'TBA' ? ` – ${item.endTime}` : ''
    }, Room ${item.room || 'TBA'}, Faculty: ${item.teacher || 'TBA'}${item.teacher2 ? `, ${item.teacher2}` : ''}`;
    const ok = await copyTextToClipboard(summary);
    if (ok) {
      setCopiedCardKey(cardKey);
      showToast('Class details copied', 'success');
      setTimeout(() => setCopiedCardKey(null), 1800);
    } else {
      showToast('Could not copy class details.', 'error');
    }
  };

  const activeDayMeta = weekDates.find((d) => d.key === activeDay) || weekDates[0];
  const activeDayClasses = weekRoutineMap[activeDay] || [];

  const renderClassCard = (item: RoutineItem, idx: number, dayKey: string, dayLabel: string) => {
    const cardKey = `${dayKey}-${idx}-${item.code}`;
    const isExpanded = expandedCardKey === cardKey;
    const isLab = item.type === 'lab' || item.code.toLowerCase().includes('lab');
    const barClass = ACCENT_BARS[idx % ACCENT_BARS.length];
    const hasTitle = Boolean(item.title && item.title.trim() && item.title.trim() !== item.code.trim());
    const primaryHeading = hasTitle ? item.title : item.code;
    const timeRange = `${item.time}${item.endTime && item.endTime !== 'TBA' ? ` – ${item.endTime}` : ''}`;

    return (
      <motion.div
        key={cardKey}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        whileHover={{ y: -2.5, scale: 1.008 }}
        whileTap={{ scale: 0.985 }}
        transition={{ type: 'spring', stiffness: 360, damping: 27, delay: Math.min(idx * 0.04, 0.22) }}
        className="ax-card clay-hover rounded-[18px] overflow-hidden"
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => setExpandedCardKey((prev) => (prev === cardKey ? null : cardKey))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setExpandedCardKey((prev) => (prev === cardKey ? null : cardKey));
            }
          }}
          className="p-4 flex items-center gap-3.5 cursor-pointer select-none"
        >
          {/* Left Vertical Color Bar */}
          <div className={`w-1 self-stretch min-h-[42px] rounded-full shrink-0 ${barClass}`} />

          {/* Main Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white tracking-tight truncate">
                {primaryHeading}
              </h3>
              {isLab && (
                <span className="px-1.5 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#192B52] text-[#1A64F0] dark:text-[#60A5FA] text-[10px] font-bold uppercase tracking-wide shrink-0">
                  Lab
                </span>
              )}
            </div>
            <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-400 mt-1 tabular-nums truncate">
              {timeRange} <span className="mx-1 text-[#CBD5E1] dark:text-slate-600">·</span>{' '}
              {item.room ? `Room ${item.room.replace(/^room\s*/i, '')}` : 'Room TBA'}
            </p>
          </div>

          {/* Overflow Toggle Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setExpandedCardKey((prev) => (prev === cardKey ? null : cardKey));
            }}
            aria-label={isExpanded ? 'Hide class details' : 'Show class details'}
            aria-expanded={isExpanded}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#1A64F0] dark:hover:text-[#60A5FA] hover:bg-[#EDF3FC] dark:hover:bg-[#1A2948] transition-colors shrink-0 cursor-pointer"
          >
            <MoreHorizontal size={18} />
          </button>
        </div>

        {/* Expandable Academic Metadata Drawer */}
        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden border-t border-[#EDF3FC] dark:border-[#1B2A4A] bg-[#F8FBFF] dark:bg-[#0D162D]"
            >
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#13203E] border border-[#E6EEF9] dark:border-[#1E2E52] text-[11px] font-bold text-[#0F172A] dark:text-slate-200">
                    {isLab ? <FlaskConical size={11} className="text-[#1A64F0]" /> : <BookOpen size={11} className="text-[#1A64F0]" />}
                    {item.code}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (item.teacher) setSelectedTeacherName(item.teacher);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#192B52] border border-[#C6DDFF] dark:border-[#243E73] hover:bg-[#DDEBFF] dark:hover:bg-[#203766] text-[11px] font-bold text-[#1A64F0] dark:text-[#93C5FD] transition-colors cursor-pointer"
                    title="View teacher details"
                  >
                    <User size={11} className="shrink-0" />
                    <span className="underline decoration-[#1A64F0]/40 underline-offset-2">
                      {item.teacher || 'TBA'}
                    </span>
                  </button>
                  {item.teacher2 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTeacherName(item.teacher2!);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#192B52] border border-[#C6DDFF] dark:border-[#243E73] hover:bg-[#DDEBFF] dark:hover:bg-[#203766] text-[11px] font-bold text-[#1A64F0] dark:text-[#93C5FD] transition-colors cursor-pointer"
                      title="View teacher details"
                    >
                      <User size={11} className="shrink-0" />
                      <span className="underline decoration-[#1A64F0]/40 underline-offset-2">
                        {item.teacher2}
                      </span>
                    </button>
                  )}
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#13203E] border border-[#E6EEF9] dark:border-[#1E2E52] text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                    <MapPin size={11} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                    {item.room || 'TBA'}
                  </span>
                  {item.combinedWith && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#192B52] border border-[#D4E4FF] dark:border-[#243E73] text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                      Combined: {item.combinedWith}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onCreateCover && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const resolvedTeacher = item.teacher
                          ? resolveTeacherFromRoutine(item.teacher)
                          : null;
                        const teacherName =
                          resolvedTeacher && resolvedTeacher.name && resolvedTeacher.name !== 'Instructor TBA'
                            ? resolvedTeacher.name
                            : item.teacher || '';
                        const rawDesig = resolvedTeacher?.designation?.trim() || 'Lecturer';
                        const teacherDesignation = /dept|cse|engineering/i.test(rawDesig)
                          ? rawDesig
                          : `${rawDesig}, Dept. of CSE`;
                        onCreateCover({
                          courseCode: item.code || '',
                          courseTitle: item.title || '',
                          teacherName,
                          teacherDesignation,
                          docCategory: isLab ? 'Lab Report' : 'Assignment',
                          semester: selectedSemester,
                          section: selectedSection,
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1A64F0] hover:bg-[#1555D4] text-white text-[11px] font-bold shadow-xs active:scale-95 transition-all cursor-pointer"
                    >
                      <FileEdit size={12} />
                      <span>{isLab ? 'Lab Report' : 'Cover'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleCopyClass(item, dayLabel, cardKey)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#1A2D54] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold active:scale-95 transition-transform cursor-pointer"
                  >
                    {copiedCardKey === cardKey ? (
                      <AnimatedCheckmark size={12} className="text-emerald-500" />
                    ) : (
                      <Copy size={12} />
                    )}
                    <span>{copiedCardKey === cardKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col safe-bottom-scroll transition-colors">
      {/* Clean Sticky Academic X Brand Header */}
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
              aria-label="Go back"
            >
              <ChevronLeft size={20} strokeWidth={2.2} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
                Class Routine
              </h1>
              <p className="text-[11px] font-medium text-blue-100/90 leading-tight mt-0.5 truncate">
                Summer 2026 · B. Sc. in CSE
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenFreeTeachers && (
              <button
                type="button"
                onClick={onOpenFreeTeachers}
                className="h-9 px-2.5 rounded-[12px] bg-white text-[#1A64F0] hover:bg-[#EBF3FF] flex items-center gap-1 text-[11.5px] font-extrabold active:scale-95 transition-all shrink-0 cursor-pointer shadow-sm"
                aria-label="Free teachers"
              >
                <User size={13} strokeWidth={2.4} />
                <span>Free</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSync}
              disabled={isSyncing}
              className="h-9 px-3 rounded-[12px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center gap-1.5 text-[12px] font-bold text-white active:scale-95 transition-all shrink-0 cursor-pointer disabled:opacity-60"
              aria-label="Sync routine"
            >
              <RefreshCcw size={13} className={isSyncing ? 'animate-spin' : ''} />
              <span>{isSyncing ? 'Syncing' : 'Sync'}</span>
            </button>
          </div>
        </div>

        {/* Week / Day Segmented Toggle with Sliding layoutId Pill */}
        <div className="bg-white/14 border border-white/20 p-1 rounded-2xl grid grid-cols-2 gap-1 mb-4">
          {(['week', 'day'] as const).map((mode) => {
            const isActive = viewMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`relative py-2 rounded-xl text-[13px] font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'text-[#1A64F0]'
                    : 'text-blue-100/90 hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="routineViewPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-white shadow-sm"
                  />
                )}
                <span className="relative z-10">{mode === 'week' ? 'Week' : 'Day'}</span>
              </button>
            );
          })}
        </div>

        {/* Live Academic Week Date Strip (Sun – Thu) with Sliding layoutId Pill */}
        <div className="grid grid-cols-5 gap-1.5">
          {weekDates.map((d) => {
            const isSelected = viewMode === 'day' && activeDay === d.key;
            const dayCount = (weekRoutineMap[d.key] || []).length;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => {
                  setActiveDay(d.key);
                  setViewMode('day');
                }}
                className={`relative py-2.5 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'text-[#0B1E5B]'
                    : 'bg-transparent hover:bg-white/14 text-white'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="routineDayPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-2xl bg-white shadow-[0_8px_18px_-6px_rgba(11,30,91,0.45)]"
                  />
                )}
                <span
                  className={`relative z-10 text-[11px] font-semibold ${
                    isSelected ? 'text-[#1D4ED8]' : 'text-blue-100/80'
                  }`}
                >
                  {d.key}
                </span>
                <span
                  className={`relative z-10 text-[15px] font-extrabold tabular-nums leading-tight ${
                    isSelected ? 'text-[#0B1E5B]' : 'text-white'
                  }`}
                >
                  {d.dateNum}
                </span>
                <span
                  className={`relative z-10 w-1.5 h-1.5 rounded-full mt-0.5 ${
                    isSelected
                      ? 'bg-[#1A64F0]'
                      : d.isToday
                        ? 'bg-[#22D3EE]'
                        : dayCount > 0
                          ? 'bg-white/45'
                          : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>
      </header>

      {/* Drag-to-Dismiss Semester Selector Bottom Sheet */}
      <DraggableBottomSheet
        isOpen={showSemesterSelect}
        onClose={() => setShowSemesterSelect(false)}
        title="Select Semester"
      >
        <div className="grid grid-cols-3 gap-2.5">
          {ROUTINE_CONFIG.sheetNames.map((sem) => (
            <button
              key={sem}
              type="button"
              onClick={() => {
                setSelectedSemester(sem);
                setShowSemesterSelect(false);
              }}
              className={`py-3 rounded-xl text-[13px] font-bold transition-all active:scale-95 cursor-pointer ${
                selectedSemester === sem
                  ? 'bg-[#1A64F0] text-white shadow-md'
                  : 'bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
              }`}
            >
              {sem}
            </button>
          ))}
        </div>
      </DraggableBottomSheet>

      {/* Drag-to-Dismiss Section Selector Bottom Sheet */}
      <DraggableBottomSheet
        isOpen={showSectionSelect}
        onClose={() => setShowSectionSelect(false)}
        title="Select Section"
      >
        <div className="grid grid-cols-3 gap-2.5">
          {availableSections.map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => {
                setSelectedSection(sec);
                setShowSectionSelect(false);
              }}
              className={`py-3 rounded-xl text-[13px] font-bold transition-all active:scale-95 cursor-pointer ${
                selectedSection === sec
                  ? 'bg-[#1A64F0] text-white shadow-md'
                  : 'bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
              }`}
            >
              Sec {sec}
            </button>
          ))}
        </div>
      </DraggableBottomSheet>

      {/* Main Routine Feed */}
      <main className="flex-1 px-5 pt-4 pb-6">
        {/* Date Heading + Compact Semester/Section Controls */}
        <div className="flex items-center justify-between gap-2 mb-3.5">
          <div className="min-w-0">
            <h2 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate">
              {viewMode === 'day'
                ? `${activeDayMeta.fullDay}, ${activeDayMeta.monthLabel} ${activeDayMeta.dateNum}`
                : 'Weekly Schedule'}
            </h2>
            {lastSyncedAt && (
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 tabular-nums mt-0.5">
                Updated {new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSemesterSelect(true)}
              className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] flex items-center gap-1 text-[12px] font-bold text-[#0F172A] dark:text-slate-100 cursor-pointer"
            >
              <span className="text-[#1A64F0] dark:text-[#60A5FA]">{selectedSemester}</span>
              <ChevronDown size={13} className="text-[#64748B]" />
            </button>
            <button
              type="button"
              onClick={() => setShowSectionSelect(true)}
              className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] flex items-center gap-1 text-[12px] font-bold text-[#0F172A] dark:text-slate-100 cursor-pointer"
            >
              <span>Sec <span className="text-[#1A64F0] dark:text-[#60A5FA]">{selectedSection}</span></span>
              <ChevronDown size={13} className="text-[#64748B]" />
            </button>
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`${viewMode}_${activeDay}_${selectedSemester}_${selectedSection}_${isLoading ? 'loading' : 'ready'}`}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-3"
          >
            {isLoading ? (
              <RoutineSkeleton count={4} />
            ) : viewMode === 'day' ? (
              activeDayClasses.length > 0 ? (
                activeDayClasses.map((item, idx) =>
                  renderClassCard(item, idx, activeDay, activeDayMeta.fullDay)
                )
              ) : (
                <div className="py-14 text-center ax-card rounded-[22px] p-8 flex flex-col items-center">
                  <div className="w-14 h-14 bg-[#EBF3FF] dark:bg-[#17264A] rounded-2xl flex items-center justify-center mb-3 text-[#1A64F0] dark:text-[#60A5FA]">
                    <School size={26} />
                  </div>
                  <h3 className="text-[#0F172A] dark:text-white font-bold text-[15px] mb-1">
                    No Classes Scheduled
                  </h3>
                  <p className="text-[#64748B] dark:text-slate-400 text-[12.5px] max-w-[240px] mx-auto leading-relaxed">
                    Free day on {activeDayMeta.fullDay} for {selectedSemester} Semester (Sec {selectedSection}).
                  </p>
                </div>
              )
            ) : (
              <div className="space-y-5">
                {weekDates.map((d) => {
                  const items = weekRoutineMap[d.key] || [];
                  return (
                    <section key={d.key} className="space-y-2.5">
                      <div className="flex items-center justify-between px-0.5">
                        <div className="flex items-center gap-2">
                          <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                            {d.fullDay}, {d.monthLabel} {d.dateNum}
                          </h3>
                          {d.isToday && (
                            <span className="px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#192B52] text-[#1A64F0] dark:text-[#60A5FA] text-[10px] font-bold">
                              Today
                            </span>
                          )}
                        </div>
                        <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
                          {items.length} {items.length === 1 ? 'class' : 'classes'}
                        </span>
                      </div>

                      {items.length > 0 ? (
                        <div className="space-y-2.5">
                          {items.map((item, idx) => renderClassCard(item, idx, d.key, d.fullDay))}
                        </div>
                      ) : (
                        <div className="ax-card rounded-[16px] px-4 py-3 text-[12.5px] font-medium text-[#64748B] dark:text-slate-400">
                          No classes scheduled
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <TeacherQuickPopup
        teacherName={selectedTeacherName}
        onClose={() => setSelectedTeacherName(null)}
        onMoreDetails={(teacherId) => {
          setSelectedTeacherName(null);
          if (onOpenTeacherProfile) {
            onOpenTeacherProfile(teacherId);
          }
        }}
      />
    </div>
  );
}
