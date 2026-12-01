/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Plus,
  Calendar as CalendarIcon,
  CloudOff,
} from 'lucide-react';
import { useAcademicCalendar } from '../../context/CalendarContext';
import { formatMonthYear } from '../../utils/calendarDateUtils';
import { MonthCalendarGrid } from './MonthCalendarGrid';
import { EventColorLegend, EventScheduleList } from './EventScheduleList';
import { TapRippleButton } from '../InteractivePrimitives';
import { SkeletonBone } from '../SkeletonLoaders';

interface DashboardCalendarSectionProps {
  onOpenFullCalendar: () => void;
}

export function DashboardCalendarSection({
  onOpenFullCalendar,
}: DashboardCalendarSectionProps) {
  const {
    todayStr,
    selectedDate,
    setSelectedDate,
    displayedYear,
    displayedMonth,
    goToNextMonth,
    goToPrevMonth,
    goToToday,
    isLoading,
    isOnline,
    hasPendingSync,
    getEventsForDate,
    getEventsForMonthGrid,
    openAddEventFlow,
    openEventDetail,
    toggleEventCompletion,
  } = useAcademicCalendar();

  const [monthDirection, setMonthDirection] = useState<number>(0);

  const monthEventsMap = useMemo(
    () => getEventsForMonthGrid(displayedYear, displayedMonth, 'all'),
    [getEventsForMonthGrid, displayedYear, displayedMonth]
  );

  const selectedDayEvents = useMemo(
    () => getEventsForDate(selectedDate, 'all'),
    [getEventsForDate, selectedDate]
  );

  const isViewingToday = (() => {
    const [ty, tm] = todayStr.split('-').map(Number);
    return selectedDate === todayStr && displayedYear === ty && displayedMonth === tm;
  })();

  const handlePrev = () => {
    setMonthDirection(-1);
    goToPrevMonth();
  };

  const handleNext = () => {
    setMonthDirection(1);
    goToNextMonth();
  };

  const handleToday = () => {
    setMonthDirection(0);
    goToToday();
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
          <span>Calendar</span>
          <ArrowRight size={13} />
        </button>
      </div>

      {/* Complete Monthly Calendar Card (All dates 1..28/29/30/31) */}
      <div className="ax-card rounded-[22px] p-4 space-y-3">
        {/* Month Navigation Bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous month"
              className="w-8 h-8 rounded-[10px] bg-[#F1F5FF] dark:bg-[#162342] text-[#334155] dark:text-slate-200 flex items-center justify-center active:scale-90 transition-transform shrink-0"
            >
              <ChevronLeft size={16} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              onClick={onOpenFullCalendar}
              className="px-1.5 text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate hover:text-[#1A64F0] dark:hover:text-[#60A5FA] transition-colors"
            >
              {formatMonthYear(displayedYear, displayedMonth)}
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next month"
              className="w-8 h-8 rounded-[10px] bg-[#F1F5FF] dark:bg-[#162342] text-[#334155] dark:text-slate-200 flex items-center justify-center active:scale-90 transition-transform shrink-0"
            >
              <ChevronRight size={16} strokeWidth={2.4} />
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isViewingToday && (
              <button
                type="button"
                onClick={handleToday}
                className="px-2.5 h-8 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold active:scale-95 transition-transform"
              >
                Today
              </button>
            )}
            <TapRippleButton
              type="button"
              onClick={() => openAddEventFlow(selectedDate)}
              aria-label="Add schedule event"
              className="px-2.5 h-8 rounded-[10px] gradient-btn text-[11px] font-extrabold inline-flex items-center gap-1"
            >
              <Plus size={13} strokeWidth={2.6} />
              <span>Add</span>
            </TapRippleButton>
          </div>
        </div>

        {/* Full Monthly 7-Column Date Grid */}
        {isLoading && monthEventsMap.size === 0 ? (
          <div className="space-y-2 py-2">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="grid grid-cols-7 gap-1.5">
                {[0, 1, 2, 3, 4, 5, 6].map((col) => (
                  <div key={col}>
                    <SkeletonBone className="h-9 rounded-[12px]" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <MonthCalendarGrid
            year={displayedYear}
            month={displayedMonth}
            selectedDate={selectedDate}
            todayStr={todayStr}
            eventsByDate={monthEventsMap}
            onSelectDate={(d) => {
              setMonthDirection(0);
              setSelectedDate(d);
            }}
            direction={monthDirection}
            layoutGroupId="dashboard-cal"
            compact
          />
        )}

        {/* Compact Event Color Legend Footer */}
        <div className="pt-2.5 border-t border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-between gap-2">
          <EventColorLegend compact />
        </div>
      </div>

      {/* Selected-Date Schedule (Merged Today's Timeline + Dynamic Date Schedule) */}
      <EventScheduleList
        dateStr={selectedDate}
        todayStr={todayStr}
        events={selectedDayEvents}
        onSelectEvent={openEventDetail}
        onAddEvent={(d) => openAddEventFlow(d)}
        onToggleComplete={toggleEventCompletion}
      />
    </section>
  );
}
