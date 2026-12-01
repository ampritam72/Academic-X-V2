/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Clock, MapPin, CalendarClock } from 'lucide-react';
import { RoutineItem } from '../services/routineService';
import { LivePulseDot, TapRippleButton, TiltCard } from './InteractivePrimitives';
import { getDhakaNowParts } from '../utils/academicUtils';

interface NextClassCountdownProps {
  todayClasses: RoutineItem[];
  onOpenRoutine: () => void;
}

interface ParsedClass {
  item: RoutineItem;
  startMin: number;
  endMin: number;
}

const COURSE_NAMES: Record<string, string> = {
  'CSE-321': 'Database Management',
  'CSE 321': 'Database Management',
  'CSE-322': 'Compiler Design',
  'CSE 322': 'Compiler Design',
  'CSE-323': 'Operating System',
  'CSE 323': 'Operating System',
  'CSE-324': 'Software Engineering',
  'CSE 324': 'Software Engineering',
};

export function parseTimeToMinutes(raw: string, fallbackOffsetMin?: number): number | null {
  if (!raw || raw.toUpperCase() === 'TBA') return null;
  const cleaned = raw.trim().toUpperCase();
  const match = cleaned.match(/(\d{1,2})[:.](\d{2})\s*(AM|PM)?/);
  if (!match) return null;

  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes) || hours > 23 || minutes > 59) {
    return null;
  }
  const meridiem = match[3];

  if (meridiem === 'PM' && hours < 12) hours += 12;
  else if (meridiem === 'AM' && hours === 12) hours = 0;
  else if (!meridiem && hours >= 1 && hours <= 6) {
    hours += 12;
  }

  const total = hours * 60 + minutes;
  if (fallbackOffsetMin !== undefined && total <= fallbackOffsetMin) {
    return fallbackOffsetMin + 80;
  }
  return total;
}

function formatCompactCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (hrs > 0) return `In ${hrs}h ${mins}m`;
  if (mins > 0) return `In ${mins}m`;
  return 'Starting now';
}

export function NextClassCountdown({ todayClasses, onOpenRoutine }: NextClassCountdownProps) {
  const prefersReduced = useReducedMotion();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const parsedClasses = useMemo<ParsedClass[]>(() => {
    const list: ParsedClass[] = [];
    for (const item of todayClasses) {
      const startMin = parseTimeToMinutes(item.time);
      if (startMin === null) continue;
      const parsedEnd = parseTimeToMinutes(item.endTime, startMin);
      const endMin = parsedEnd !== null ? parsedEnd : startMin + 80;
      list.push({ item, startMin, endMin });
    }
    return list.sort((a, b) => a.startMin - b.startMin);
  }, [todayClasses]);

  const dhakaNow = getDhakaNowParts(new Date(nowMs));
  const nowSeconds = dhakaNow.hours * 3600 + dhakaNow.minutes * 60 + dhakaNow.seconds;
  const isWeekend = dhakaNow.weekdayIndex === 5 || dhakaNow.weekdayIndex === 6;

  let status: 'live' | 'upcoming' | 'done' | 'offday' = 'done';
  let activeEntry: ParsedClass | null = null;
  let remainingSeconds = 0;

  if (isWeekend) {
    status = 'offday';
    activeEntry = parsedClasses[0] || null;
  } else if (parsedClasses.length === 0) {
    status = 'offday';
  } else {
    const live = parsedClasses.find(
      (c) => nowSeconds >= c.startMin * 60 && nowSeconds < c.endMin * 60
    );
    if (live) {
      status = 'live';
      activeEntry = live;
      remainingSeconds = live.endMin * 60 - nowSeconds;
    } else {
      const upcoming = parsedClasses.find((c) => nowSeconds < c.startMin * 60);
      if (upcoming) {
        status = 'upcoming';
        activeEntry = upcoming;
        remainingSeconds = upcoming.startMin * 60 - nowSeconds;
      } else {
        status = 'done';
        activeEntry = parsedClasses[parsedClasses.length - 1] || null;
      }
    }
  }

  const displayEntry = activeEntry?.item || todayClasses[0];
  const resolvedTitle = displayEntry
    ? displayEntry.title ||
      COURSE_NAMES[displayEntry.code?.toUpperCase()] ||
      displayEntry.code ||
      'Scheduled Class'
    : isWeekend
    ? 'Weekend Off-Day'
    : 'No Classes Today';

  const statusLabel =
    status === 'live'
      ? 'Live Class'
      : status === 'upcoming'
      ? 'Next Class'
      : status === 'offday'
      ? isWeekend
        ? 'Sunday First Class'
        : 'Free Day'
      : 'Classes Completed';

  const badgeText =
    status === 'live'
      ? `${Math.max(1, Math.ceil(remainingSeconds / 60))}m left`
      : status === 'upcoming'
      ? formatCompactCountdown(remainingSeconds)
      : status === 'offday'
      ? isWeekend
        ? 'Sunday'
        : 'Off Day'
      : 'All Done';

  const timeText = displayEntry?.time || 'View Routine';
  const roomText = displayEntry?.room ? `Room ${displayEntry.room}` : 'VU Campus';
  const liveProgressPct =
    status === 'live' && activeEntry
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((nowSeconds - activeEntry.startMin * 60) /
                Math.max(60, (activeEntry.endMin - activeEntry.startMin) * 60)) *
                100
            )
          )
        )
      : null;

  return (
    <TiltCard maxTilt={3.5}>
      <TapRippleButton
        onClick={onOpenRoutine}
        hoverY={-1}
        whileTapScale={0.985}
        className="w-full rounded-[22px] p-4.5 ax-hero-blue text-white text-left relative overflow-hidden"
      >
        {/* Atmospheric Grain, Specular Sheen & Soft Ambient Blooms */}
        <div aria-hidden="true" className="ax-hero-grain" />
        <div aria-hidden="true" className="ax-hero-sheen" />
        <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full bg-white/15 blur-2xl pointer-events-none" />
        <div className="absolute -left-10 -bottom-12 w-32 h-32 rounded-full bg-[#60A5FA]/25 blur-2xl pointer-events-none" />

        {/* Top Row: Label + Countdown Chip */}
        <div className="relative z-10 flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1.5 text-white/90">
            {status === 'live' ? (
              <LivePulseDot
                colorClass="bg-emerald-300"
                ringClass="bg-emerald-300/75"
                sizeClass="w-2 h-2"
                className="mr-0.5"
              />
            ) : (
              <CalendarClock size={14} strokeWidth={2.2} />
            )}
            <span className="text-[12px] font-semibold tracking-tight">{statusLabel}</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-white/18 border border-white/20 text-[11px] font-bold text-white tabular-nums whitespace-nowrap backdrop-blur-xs">
            {badgeText}
          </span>
        </div>

        {/* Main Content + Levitating Book Stack Illustration */}
        <div className="relative z-10 flex items-end justify-between gap-3">
          <div className="flex-1 min-w-0">
            <h2 className="text-[18px] font-extrabold text-white tracking-tight leading-snug line-clamp-1">
              {resolvedTitle}
            </h2>
            {displayEntry?.code && displayEntry.code !== resolvedTitle && (
              <p className="text-[11.5px] font-semibold text-white/80 mt-0.5 truncate">
                {displayEntry.code}
                {displayEntry.teacher ? ` · ${displayEntry.teacher}` : ''}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-2.5 text-[12px] font-semibold text-white/90">
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock size={13} className="text-white/80" />
                {timeText}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin size={13} className="text-white/80" />
                {roomText}
              </span>
            </div>

            {liveProgressPct !== null && (
              <div className="mt-2.5 flex items-center gap-2">
                <div className="h-1.5 flex-1 rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-300 to-sky-200 transition-all duration-500"
                    style={{ width: `${liveProgressPct}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-white/85 tabular-nums">
                  {liveProgressPct}%
                </span>
              </div>
            )}
          </div>

          {/* Crisp 3D Isometric Book Stack Illustration with Gentle Float */}
          <motion.div
            animate={prefersReduced ? undefined : { y: [0, -4, 0] }}
            transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
            className="w-[68px] h-[54px] shrink-0 flex items-end justify-center pointer-events-none will-change-transform"
          >
            <svg viewBox="0 0 88 68" className="w-full h-full drop-shadow-[0_6px_12px_rgba(8,26,81,0.38)]" fill="none">
              {/* Bottom Navy Book */}
              <path d="M10 47L44 37L78 46L44 59L10 47Z" fill="#0F2C7A" />
              <path d="M10 47V54L44 65V59L10 47Z" fill="#1E3A8A" />
              <path d="M44 59V65L78 52V46L44 59Z" fill="#DCEAFE" />
              <path d="M46 60.5L75 49.5" stroke="#93C5FD" strokeWidth="1.2" strokeLinecap="round" />

              {/* Middle Slate/Blue Book */}
              <path d="M13 36L45 26L75 35L44 47L13 36Z" fill="#2563EB" />
              <path d="M13 36V43L44 54V47L13 36Z" fill="#1D4ED8" />
              <path d="M44 47V54L75 41V35L44 47Z" fill="#F8FAFC" />
              <path d="M46 48.5L72 38" stroke="#BFDBFE" strokeWidth="1.2" strokeLinecap="round" />

              {/* Top Sky Book with Bookmark */}
              <path d="M16 24L47 14L73 22L44 34L16 24Z" fill="#93C5FD" />
              <path d="M16 24V31L44 41V34L16 24Z" fill="#3B82F6" />
              <path d="M44 34V41L73 28V22L44 34Z" fill="#FFFFFF" />
              <path d="M46 35.5L70 25.5" stroke="#DBEAFE" strokeWidth="1.2" strokeLinecap="round" />
              {/* Gold Bookmark Ribbon */}
              <path d="M56 32V42L59.5 39.5L63 42V29.5L56 32Z" fill="#FBBF24" />
            </svg>
          </motion.div>
        </div>
      </TapRippleButton>
    </TiltCard>
  );
}
