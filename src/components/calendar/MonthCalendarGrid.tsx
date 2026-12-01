/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  addDays,
  formatLongReadableDate,
  getMonthMatrix,
  WEEKDAY_HEADERS,
} from '../../utils/calendarDateUtils';
import {
  EVENT_CATEGORY_META,
  EVENT_CATEGORY_ORDER,
  type CalendarEventType,
  type UnifiedCalendarEvent,
} from '../../types/calendar';

interface MonthCalendarGridProps {
  year: number;
  month: number; // 1..12
  selectedDate: string;
  todayStr: string;
  eventsByDate: Map<string, UnifiedCalendarEvent[]>;
  onSelectDate: (dateStr: string) => void;
  direction?: number;
  layoutGroupId: string;
  compact?: boolean;
}

const MONTH_SLIDE_VARIANTS = {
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

export function MonthCalendarGrid({
  year,
  month,
  selectedDate,
  todayStr,
  eventsByDate,
  onSelectDate,
  direction = 0,
  layoutGroupId,
  compact = false,
}: MonthCalendarGridProps) {
  const prefersReduced = useReducedMotion();

  const cells = useMemo(
    () => getMonthMatrix(year, month, todayStr),
    [year, month, todayStr]
  );

  const monthKey = `${year}-${String(month).padStart(2, '0')}`;

  const handleCellKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, dateStr: string) => {
    let nextDate: string | null = null;
    if (e.key === 'ArrowRight') nextDate = addDays(dateStr, 1);
    else if (e.key === 'ArrowLeft') nextDate = addDays(dateStr, -1);
    else if (e.key === 'ArrowDown') nextDate = addDays(dateStr, 7);
    else if (e.key === 'ArrowUp') nextDate = addDays(dateStr, -7);

    if (nextDate) {
      e.preventDefault();
      onSelectDate(nextDate);
    }
  };

  return (
    <div role="grid" aria-label="Monthly academic calendar" className="select-none">
      {/* 7-Column Weekday Headers */}
      <div role="row" className="grid grid-cols-7 mb-1.5">
        {WEEKDAY_HEADERS.map((dayName) => (
          <div
            key={dayName}
            role="columnheader"
            className="text-center text-[11px] font-bold text-[#64748B] dark:text-slate-400 py-1 tracking-tight"
          >
            {dayName}
          </div>
        ))}
      </div>

      {/* Animated Full Monthly Date Grid (all days 1..28/29/30/31) */}
      <div className="relative overflow-hidden">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={monthKey}
            custom={direction}
            variants={prefersReduced ? undefined : MONTH_SLIDE_VARIANTS}
            initial={prefersReduced ? false : 'enter'}
            animate="center"
            exit={prefersReduced ? undefined : 'exit'}
            transition={
              prefersReduced
                ? { duration: 0.01 }
                : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
            }
            className={`grid grid-cols-7 ${compact ? 'gap-y-1 gap-x-0.5' : 'gap-y-1.5 gap-x-1'}`}
          >
            {cells.map((cell) => {
              const isSelected = cell.dateStr === selectedDate;
              const dayEvents = eventsByDate.get(cell.dateStr) || [];

              // Deduplicate dot indicators by semantic category so crowded days never overflow
              const distinctTypes: CalendarEventType[] = [];
              for (const cat of EVENT_CATEGORY_ORDER) {
                if (dayEvents.some((ev) => ev.type === cat)) {
                  distinctTypes.push(cat);
                }
              }

              const visibleDots = distinctTypes.slice(0, 4);
              const hasOverflow = distinctTypes.length > 4;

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
                  className="flex flex-col items-center justify-start"
                >
                  <motion.button
                    type="button"
                    whileTap={prefersReduced ? undefined : { scale: 0.9 }}
                    onClick={() => onSelectDate(cell.dateStr)}
                    onKeyDown={(e) => handleCellKeyDown(e, cell.dateStr)}
                    aria-label={ariaSummary}
                    className={`relative w-full max-w-[44px] ${
                      compact ? 'h-[42px]' : 'h-[46px]'
                    } rounded-[14px] flex flex-col items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A64F0] dark:focus-visible:ring-[#60A5FA]`}
                  >
                    {/* Animated Shared-Layout Selected Date Pill */}
                    {isSelected && (
                      <motion.span
                        layoutId={`${layoutGroupId}-selected-day`}
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 460, damping: 32 }
                        }
                        className="absolute inset-x-[3px] inset-y-[2px] rounded-[13px] bg-gradient-to-b from-[#2B7BFF] to-[#1A64F0] shadow-[0_6px_14px_-4px_rgba(26,100,240,0.52)]"
                      />
                    )}

                    {/* Today Highlight Ring (when not selected) */}
                    {!isSelected && cell.isToday && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-[3px] inset-y-[2px] rounded-[13px] bg-[#EBF3FF] dark:bg-[#1A64F0]/22 ring-1.5 ring-[#1A64F0]/45 dark:ring-[#60A5FA]/50"
                      />
                    )}

                    {/* Date Number */}
                    <span
                      className={`relative z-10 text-[13px] leading-none font-mono tabular-nums transition-colors ${
                        isSelected
                          ? 'text-white font-extrabold'
                          : cell.isToday
                          ? 'text-[#1A64F0] dark:text-[#93C5FD] font-extrabold'
                          : cell.isCurrentMonth
                          ? 'text-[#0F172A] dark:text-slate-100 font-bold'
                          : 'text-[#94A3B8]/65 dark:text-slate-600 font-medium'
                      }`}
                    >
                      {cell.day}
                    </span>

                    {/* Color-Coded Semantic Event Dots */}
                    <span
                      aria-hidden="true"
                      className="relative z-10 flex items-center justify-center gap-[3px] h-[6px] mt-1.5"
                    >
                      {visibleDots.map((cat) => (
                        <span
                          key={cat}
                          className={`w-[5px] h-[5px] rounded-full transition-transform ${
                            isSelected
                              ? 'bg-white/95 ring-1 ring-white/30'
                              : EVENT_CATEGORY_META[cat].dotClass
                          } ${!cell.isCurrentMonth && !isSelected ? 'opacity-50' : ''}`}
                        />
                      ))}
                      {hasOverflow && (
                        <span
                          className={`w-[4px] h-[4px] rounded-full ${
                            isSelected ? 'bg-white/75' : 'bg-[#64748B] dark:bg-slate-400'
                          }`}
                        />
                      )}
                    </span>
                  </motion.button>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
