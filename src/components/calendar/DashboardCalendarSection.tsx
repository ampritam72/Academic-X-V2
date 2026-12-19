/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Plus,
  Calendar as CalendarIcon,
  CloudOff,
  Clock,
} from 'lucide-react';
import { useAcademicCalendar } from '../../context/CalendarContext';
import {
  addDays,
  formatLongReadableDate,
  formatReadableDate,
  getWeekDates,
} from '../../utils/calendarDateUtils';
import {
  EVENT_CATEGORY_META,
  type CalendarEventType,
  type UnifiedCalendarEvent,
} from '../../types/calendar';
import { EventCategoryIcon } from './EventCategoryIcon';
import { EventColorLegend, EventScheduleList } from './EventScheduleList';
import { TapRippleButton } from '../InteractivePrimitives';
import { SkeletonBone } from '../SkeletonLoaders';

interface DashboardCalendarSectionProps {
  onOpenFullCalendar: () => void;
}

const DASHBOARD_CALENDAR_CATEGORIES: CalendarEventType[] = [
  'exam',
  'presentation',
  'assignment',
  'study',
];

const WEEK_SLIDE_VARIANTS = {
  enter: (dir: number) => ({
    x: dir >= 0 ? 22 : -22,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (dir: number) => ({
    x: dir >= 0 ? -22 : 22,
    opacity: 0,
  }),
};

function formatDaysAheadLabel(daysAhead: number): string {
  if (daysAhead <= 0) return 'Today';
  if (daysAhead === 1) return 'Tomorrow';
  return `In ${daysAhead} days`;
}

export function DashboardCalendarSection({
  onOpenFullCalendar,
}: DashboardCalendarSectionProps) {
  const prefersReduced = useReducedMotion();
  const {
    todayStr,
    selectedDate,
    setSelectedDate,
    goToToday,
    isLoading,
    isOnline,
    hasPendingSync,
    getEventsForDate,
    openAddEventFlow,
    openEventDetail,
    toggleEventCompletion,
  } = useAcademicCalendar();

  const [weekDirection, setWeekDirection] = useState<number>(0);

  const weekCells = useMemo(
    () => getWeekDates(selectedDate, todayStr),
    [selectedDate, todayStr]
  );

  // Exclude regular 'class' events from Dashboard Academic Calendar
  const weekEventsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarEvent[]>();
    for (const cell of weekCells) {
      map.set(
        cell.dateStr,
        getEventsForDate(cell.dateStr, 'all').filter((ev) => ev.type !== 'class')
      );
    }
    return map;
  }, [weekCells, getEventsForDate]);

  const selectedDayEvents = useMemo(
    () => getEventsForDate(selectedDate, 'all').filter((ev) => ev.type !== 'class'),
    [getEventsForDate, selectedDate]
  );

  // Nearest 1–2 upcoming non-class events over the next 7 days
  const upcomingSevenDayEvents = useMemo(() => {
    const items: Array<{ event: UnifiedCalendarEvent; daysAhead: number }> = [];
    for (let i = 0; i <= 7; i++) {
      const targetDate = addDays(todayStr, i);
      const dayEvents = getEventsForDate(targetDate, 'all').filter(
        (ev) => ev.type !== 'class' && !ev.completed
      );
      for (const ev of dayEvents) {
        items.push({ event: ev, daysAhead: i });
      }
    }
    return items.slice(0, 2);
  }, [getEventsForDate, todayStr]);

  const weekKey = weekCells[0]?.dateStr || selectedDate;

  const weekRangeLabel =
    weekCells.length === 7
      ? `${formatReadableDate(weekCells[0].dateStr)
          .replace(/^[A-Za-z]+,\s*/, '')
          .replace(/,\s*\d{4}$/, '')} – ${formatReadableDate(weekCells[6].dateStr).replace(
          /^[A-Za-z]+,\s*/,
          ''
        )}`
      : '';

  const isViewingToday = selectedDate === todayStr;

  const handlePrevWeek = () => {
    setWeekDirection(-1);
    setSelectedDate(addDays(selectedDate, -7));
  };

  const handleNextWeek = () => {
    setWeekDirection(1);
    setSelectedDate(addDays(selectedDate, 7));
  };

  const handleToday = () => {
    setWeekDirection(0);
    goToToday();
  };

  const handleDayKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, dateStr: string) => {
    let nextDate: string | null = null;
    if (e.key === 'ArrowRight') {
      setWeekDirection(0);
      nextDate = addDays(dateStr, 1);
    } else if (e.key === 'ArrowLeft') {
      setWeekDirection(0);
      nextDate = addDays(dateStr, -1);
    } else if (e.key === 'ArrowDown') {
      setWeekDirection(1);
      nextDate = addDays(dateStr, 7);
    } else if (e.key === 'ArrowUp') {
      setWeekDirection(-1);
      nextDate = addDays(dateStr, -7);
    }

    if (nextDate) {
      e.preventDefault();
      setSelectedDate(nextDate);
    }
  };

  return (
    <section aria-label="Academic Calendar" className="space-y-3.5">
      {/* Section Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate">
            Academic Calendar
          </h2>
          {(!isOnline || hasPendingSync) && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold shrink-0">
              <CloudOff size={10} />
              {isOnline ? 'Syncing' : 'Offline'}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenFullCalendar}
          className="text-[12.5px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] inline-flex items-center gap-1 hover:underline whitespace-nowrap shrink-0"
        >
          <CalendarIcon size={13} />
          <span>Full View</span>
          <ArrowRight size={13} />
        </button>
      </div>

      {/* Compact Signature Brand-Blue Week Calendar Card */}
      <div className="ax-hero-blue clay-hover rounded-[22px] p-4 space-y-3 text-white relative overflow-hidden">
        {/* Ambient cyan glow accent inside blue card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#22D3EE]/20 blur-2xl"
        />

        {/* Week Navigation Bar */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={handlePrevWeek}
              aria-label="Previous week"
              className="w-8 h-8 rounded-[10px] bg-white/14 hover:bg-white/24 border border-white/20 text-white flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer"
            >
              <ChevronLeft size={16} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={onOpenFullCalendar}
              className="px-1.5 text-[14px] font-extrabold text-white tracking-tight truncate hover:text-[#A5F3FC] transition-colors cursor-pointer"
            >
              {weekRangeLabel}
            </button>
            <button
              type="button"
              onClick={handleNextWeek}
              aria-label="Next week"
              className="w-8 h-8 rounded-[10px] bg-white/14 hover:bg-white/24 border border-white/20 text-white flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer"
            >
              <ChevronRight size={16} strokeWidth={2.4} />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isViewingToday && (
              <button
                type="button"
                onClick={handleToday}
                className="px-2.5 h-8 rounded-[10px] bg-white/16 hover:bg-white/26 border border-white/25 text-white text-[11px] font-extrabold active:scale-95 transition-all cursor-pointer"
              >
                Today
              </button>
            )}
            <TapRippleButton
              type="button"
              onClick={() => openAddEventFlow(selectedDate)}
              aria-label="Add schedule event"
              className="px-2.5 h-8 rounded-[10px] bg-white text-[#1A64F0] shadow-[0_6px_14px_-4px_rgba(11,22,65,0.4)] text-[11px] font-extrabold inline-flex items-center gap-1"
            >
              <Plus size={13} strokeWidth={2.8} />
              <span>Add</span>
            </TapRippleButton>
          </div>
        </div>

        {/* Compact 7-Day Interactive Week Strip */}
        {isLoading && weekEventsByDate.size === 0 ? (
          <div className="relative z-10 grid grid-cols-7 gap-1.5 py-1">
            {[0, 1, 2, 3, 4, 5, 6].map((col) => (
              <div key={col}>
                <SkeletonBone className="h-[60px] rounded-[14px] bg-white/18" />
              </div>
            ))}
          </div>
        ) : (
          <div role="grid" aria-label="Weekly academic calendar" className="relative z-10 overflow-hidden select-none">
            <AnimatePresence mode="wait" initial={false} custom={weekDirection}>
              <motion.div
                key={weekKey}
                custom={weekDirection}
                variants={prefersReduced ? undefined : WEEK_SLIDE_VARIANTS}
                initial={prefersReduced ? false : 'enter'}
                animate="center"
                exit={prefersReduced ? undefined : 'exit'}
                transition={
                  prefersReduced
                    ? { duration: 0.01 }
                    : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
                }
                role="row"
                className="grid grid-cols-7 gap-1"
              >
                {weekCells.map((cell) => {
                  const isSelected = cell.dateStr === selectedDate;
                  const dayEvents = weekEventsByDate.get(cell.dateStr) || [];

                  const distinctTypes: CalendarEventType[] = [];
                  for (const cat of DASHBOARD_CALENDAR_CATEGORIES) {
                    if (dayEvents.some((ev) => ev.type === cat)) {
                      distinctTypes.push(cat);
                    }
                  }

                  const visibleDots = distinctTypes.slice(0, 3);
                  const ariaSummary = `${formatLongReadableDate(cell.dateStr)}${
                    cell.isToday ? ', Today' : ''
                  }${
                    dayEvents.length > 0
                      ? `, ${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}`
                      : ', no events'
                  }`;

                  return (
                    <div
                      key={cell.dateStr}
                      role="gridcell"
                      aria-selected={isSelected}
                      className="flex items-center justify-center"
                    >
                      <motion.button
                        type="button"
                        whileTap={prefersReduced ? undefined : { scale: 0.92 }}
                        onClick={() => {
                          setWeekDirection(0);
                          setSelectedDate(cell.dateStr);
                        }}
                        onKeyDown={(e) => handleDayKeyDown(e, cell.dateStr)}
                        aria-label={ariaSummary}
                        className="relative w-full py-2.5 rounded-[14px] flex flex-col items-center justify-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80 cursor-pointer hover:bg-white/10 transition-colors"
                      >
                        {isSelected && (
                          <motion.span
                            layoutId="dashboard-week-selected-day"
                            transition={
                              prefersReduced
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 460, damping: 32 }
                            }
                            className="absolute inset-0 rounded-[14px] bg-white shadow-[0_8px_18px_-4px_rgba(11,22,65,0.45)]"
                          />
                        )}
                        {!isSelected && cell.isToday && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-[14px] bg-white/16 ring-1.5 ring-[#22D3EE]/85"
                          />
                        )}

                        <span
                          className={`relative z-10 text-[10.5px] font-bold ${
                            isSelected
                              ? 'text-[#1D4ED8]'
                              : cell.isToday
                              ? 'text-[#A5F3FC]'
                              : 'text-white/75'
                          }`}
                        >
                          {cell.weekdayShort}
                        </span>

                        <span
                          className={`relative z-10 text-[14.5px] leading-none font-extrabold font-mono tabular-nums ${
                            isSelected
                              ? 'text-[#0B1E5B]'
                              : cell.isToday
                              ? 'text-[#A5F3FC]'
                              : 'text-white'
                          }`}
                        >
                          {cell.day}
                        </span>

                        <span
                          aria-hidden="true"
                          className="relative z-10 flex items-center justify-center gap-[3px] h-[6px]"
                        >
                          {visibleDots.map((cat) => (
                            <span
                              key={cat}
                              className={`w-[5px] h-[5px] rounded-full ${
                                isSelected
                                  ? EVENT_CATEGORY_META[cat].dotClass
                                  : cat === 'class'
                                  ? 'bg-[#38BDF8] ring-1 ring-white/55'
                                  : `${EVENT_CATEGORY_META[cat].dotClass} ring-1 ring-white/55`
                              }`}
                            />
                          ))}
                        </span>
                      </motion.button>
                    </div>
                  );
                })}
              </motion.div>
            </AnimatePresence>
          </div>
        )}

        {/* Compact Event Color Legend Footer (Class excluded on Dashboard) */}
        <div className="relative z-10 pt-2.5 border-t border-white/15 flex items-center justify-between gap-2">
          <EventColorLegend compact onDark categories={DASHBOARD_CALENDAR_CATEGORIES} />
        </div>
      </div>

      {/* Next 7 Days Countdown Strip (1–2 nearest CT / Exam / Presentation / Assignment / Study events) */}
      {upcomingSevenDayEvents.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight inline-flex items-center gap-1.5">
              <Clock size={13} className="text-[#1A64F0] dark:text-[#60A5FA]" />
              <span>Next 7 Days</span>
            </h3>
            <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
              Upcoming deadlines
            </span>
          </div>

          <div className="space-y-2">
            {upcomingSevenDayEvents.map(({ event, daysAhead }) => {
              const meta = EVENT_CATEGORY_META[event.type];
              const isUrgent = daysAhead <= 1;
              const countdownText = formatDaysAheadLabel(daysAhead);
              return (
                <motion.button
                  key={`upcoming-${event.id}`}
                  type="button"
                  whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.006 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 28 }}
                  onClick={() => openEventDetail(event)}
                  className="relative w-full ax-card clay-hover rounded-[16px] p-3 pl-4 flex items-center gap-3 text-left overflow-hidden cursor-pointer group"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-2 bottom-2 w-[3.5px] rounded-r-full ${meta.leftBarClass}`}
                  />
                  <div
                    className={`w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 ${meta.softBgClass}`}
                  >
                    <EventCategoryIcon type={event.type} size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md border shrink-0 ${meta.badgeClass}`}
                      >
                        {event.examSubtype || meta.shortLabel}
                      </span>
                      {event.course && (
                        <span className="text-[10.5px] font-bold text-[#64748B] dark:text-slate-400 truncate">
                          {event.course}
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate mt-0.5">
                      {event.title}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-1 rounded-[9px] text-[10.5px] font-extrabold font-mono tabular-nums whitespace-nowrap shrink-0 border ${
                      isUrgent
                        ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                        : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#D4E4FC] dark:border-[#3B82F6]/35'
                    }`}
                  >
                    {countdownText}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected-Date Schedule (Non-class items only) */}
      <EventScheduleList
        dateStr={selectedDate}
        todayStr={todayStr}
        events={selectedDayEvents}
        onSelectEvent={openEventDetail}
        onAddEvent={(d) => openAddEventFlow(d)}
        onToggleComplete={toggleEventCompletion}
        emptySubtitle="No CTs, exams, presentations, assignments, or study tasks on this date."
      />
    </section>
  );
}
