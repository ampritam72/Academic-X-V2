/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  CloudOff,
  CalendarDays,
  CalendarRange,
  ListTodo,
} from 'lucide-react';
import { useAcademicCalendar } from '../context/CalendarContext';
import {
  addDays,
  formatDayHeading,
  formatMonthYear,
  formatReadableDate,
  getWeekDates,
} from '../utils/calendarDateUtils';
import {
  EVENT_CATEGORY_META,
  EVENT_CATEGORY_ORDER,
  type CalendarEventType,
  type CalendarViewMode,
  type UnifiedCalendarEvent,
} from '../types/calendar';
import { MonthCalendarGrid } from '../components/calendar/MonthCalendarGrid';
import {
  EventColorLegend,
  EventScheduleList,
} from '../components/calendar/EventScheduleList';
import { TapRippleButton } from '../components/InteractivePrimitives';

interface CalendarScheduleScreenProps {
  onBack: () => void;
}

const VIEW_MODES: { id: CalendarViewMode; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'agenda', label: 'Agenda' },
];

export function CalendarScheduleScreen({ onBack }: CalendarScheduleScreenProps) {
  const prefersReduced = useReducedMotion();
  const {
    todayStr,
    selectedDate,
    setSelectedDate,
    displayedYear,
    displayedMonth,
    goToNextMonth,
    goToPrevMonth,
    goToToday,
    isOnline,
    hasPendingSync,
    getEventsForDate,
    getEventsForMonthGrid,
    getUpcomingAgendaEvents,
    openAddEventFlow,
    openEventDetail,
    toggleEventCompletion,
  } = useAcademicCalendar();

  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [categoryFilter, setCategoryFilter] = useState<CalendarEventType | 'all'>('all');
  const [showLegend, setShowLegend] = useState<boolean>(true);
  const [monthDirection, setMonthDirection] = useState<number>(0);

  const monthEventsMap = useMemo(
    () => getEventsForMonthGrid(displayedYear, displayedMonth, categoryFilter),
    [getEventsForMonthGrid, displayedYear, displayedMonth, categoryFilter]
  );

  const selectedDayEvents = useMemo(
    () => getEventsForDate(selectedDate, categoryFilter),
    [getEventsForDate, selectedDate, categoryFilter]
  );

  const weekCells = useMemo(
    () => getWeekDates(selectedDate, todayStr),
    [selectedDate, todayStr]
  );

  const weekEventsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarEvent[]>();
    for (const cell of weekCells) {
      map.set(cell.dateStr, getEventsForDate(cell.dateStr, categoryFilter));
    }
    return map;
  }, [weekCells, getEventsForDate, categoryFilter]);

  const agendaGrouped = useMemo(() => {
    if (viewMode !== 'agenda') return [];
    const anchor = selectedDate < todayStr ? selectedDate : todayStr;
    const list = getUpcomingAgendaEvents(anchor, 45, categoryFilter);
    const groups: Array<{ dateStr: string; events: UnifiedCalendarEvent[] }> = [];
    for (const evt of list) {
      const last = groups[groups.length - 1];
      if (last && last.dateStr === evt.date) {
        last.events.push(evt);
      } else {
        groups.push({ dateStr: evt.date, events: [evt] });
      }
    }
    return groups;
  }, [viewMode, selectedDate, todayStr, getUpcomingAgendaEvents, categoryFilter]);

  const handlePrevMonth = () => {
    setMonthDirection(-1);
    goToPrevMonth();
  };

  const handleNextMonth = () => {
    setMonthDirection(1);
    goToNextMonth();
  };

  const handlePrevWeek = () => {
    setSelectedDate(addDays(selectedDate, -7));
  };

  const handleNextWeek = () => {
    setSelectedDate(addDays(selectedDate, 7));
  };

  const weekRangeLabel =
    weekCells.length === 7
      ? `${formatReadableDate(weekCells[0].dateStr).replace(/,\s*\d{4}$/, '')} – ${formatReadableDate(
          weekCells[6].dateStr
        )}`
      : '';

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors relative">
      {/* Sticky Header matching Reference Screen 2 */}
      <header className="px-5 safe-top-header clay-header flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go Back"
            className="w-10 h-10 rounded-full bg-[#EBF3FF] dark:bg-[#13203E] border border-[#D4E4FC] dark:border-[#243963] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center active:scale-90 transition-transform shrink-0"
          >
            <ArrowLeft size={19} strokeWidth={2.3} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[19px] font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-tight truncate">
              Calendar Schedule
            </h1>
            <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
              Plan, track &amp; manage your academic life
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setMonthDirection(0);
            goToToday();
          }}
          className="px-3 py-1.5 min-h-[34px] rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#D4E4FC] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[12px] font-extrabold active:scale-95 transition-transform shrink-0"
        >
          Today
        </button>
      </header>

      <div className="px-5 pt-4 space-y-4">
        {/* Offline / Pending Sync Notice */}
        {(!isOnline || hasPendingSync) && (
          <div className="px-3.5 py-2.5 rounded-[14px] bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-500/30 flex items-center gap-2 text-amber-800 dark:text-amber-300 text-[11.5px] font-semibold">
            <CloudOff size={15} className="shrink-0" />
            <span>
              {isOnline
                ? 'Syncing recent schedule updates with cloud...'
                : 'Offline mode — showing cached schedule. New events will sync automatically when reconnected.'}
            </span>
          </div>
        )}

        {/* Animated Segmented Control: Month | Week | Agenda */}
        <div
          role="tablist"
          aria-label="Calendar view mode"
          className="ax-segment rounded-full p-1 grid grid-cols-3 gap-1"
        >
          {VIEW_MODES.map((mode) => {
            const active = viewMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setViewMode(mode.id)}
                className={`relative py-2 rounded-full text-[13px] font-extrabold transition-colors z-10 ${
                  active
                    ? 'text-white'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="calendar-view-segment-pill"
                    transition={
                      prefersReduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 460, damping: 32 }
                    }
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] shadow-[0_6px_14px_-4px_rgba(26,100,240,0.48)] -z-10"
                  />
                )}
                {mode.label}
              </button>
            );
          })}
        </div>

        {/* Category Filter Chips */}
        <div
          role="group"
          aria-label="Filter by event category"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-full text-[11.5px] font-extrabold whitespace-nowrap border transition-all ${
              categoryFilter === 'all'
                ? 'bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] border-[#0F172A] dark:border-white shadow-sm'
                : 'bg-white dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#E6EEF9] dark:border-[#1E2E52]'
            }`}
          >
            All Events
          </button>

          {EVENT_CATEGORY_ORDER.map((cat) => {
            const meta = EVENT_CATEGORY_META[cat];
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(active ? 'all' : cat)}
                className={`px-3 py-1.5 rounded-full text-[11.5px] font-extrabold whitespace-nowrap border inline-flex items-center gap-1.5 transition-all ${
                  active
                    ? meta.badgeClass + ' shadow-sm ring-1 ' + meta.ringClass
                    : 'bg-white dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#E6EEF9] dark:border-[#1E2E52]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {/* View Content Area */}
        <AnimatePresence mode="wait">
          {viewMode === 'month' && (
            <motion.div
              key="view-month"
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              {/* Full Monthly Calendar Card */}
              <div className="ax-card rounded-[24px] p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    aria-label="Previous month"
                    className="w-9 h-9 rounded-[12px] bg-[#F1F5FF] dark:bg-[#162342] text-[#334155] dark:text-slate-200 flex items-center justify-center active:scale-90 transition-transform"
                  >
                    <ChevronLeft size={18} strokeWidth={2.4} />
                  </button>
                  <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                    {formatMonthYear(displayedYear, displayedMonth)}
                  </h2>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    aria-label="Next month"
                    className="w-9 h-9 rounded-[12px] bg-[#F1F5FF] dark:bg-[#162342] text-[#334155] dark:text-slate-200 flex items-center justify-center active:scale-90 transition-transform"
                  >
                    <ChevronRight size={18} strokeWidth={2.4} />
                  </button>
                </div>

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
                  layoutGroupId="fullscreen-cal"
                />
              </div>

              {/* Collapsible Event Legend Card (Reference Screen 2) */}
              <div className="ax-card rounded-[20px] px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                    Event Legend
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLegend((v) => !v)}
                    className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA]"
                  >
                    {showLegend ? 'Hide' : 'Show'}
                  </button>
                </div>
                <AnimatePresence initial={false}>
                  {showLegend && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.18 }}
                      className="overflow-hidden"
                    >
                      <div className="pt-3">
                        <EventColorLegend />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Selected Date Schedule */}
              <EventScheduleList
                dateStr={selectedDate}
                todayStr={todayStr}
                events={selectedDayEvents}
                onSelectEvent={openEventDetail}
                onAddEvent={(d) => openAddEventFlow(d)}
                onToggleComplete={toggleEventCompletion}
              />
            </motion.div>
          )}

          {viewMode === 'week' && (
            <motion.div
              key="view-week"
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              {/* Brand-Blue Week Strip Navigation Card */}
              <div className="ax-hero-blue rounded-[22px] p-4 space-y-3.5 text-white relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#22D3EE]/20 blur-2xl"
                />
                <div className="relative z-10 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={handlePrevWeek}
                    aria-label="Previous week"
                    className="w-8 h-8 rounded-[10px] bg-white/14 hover:bg-white/24 border border-white/20 text-white flex items-center justify-center active:scale-90 transition-all shrink-0"
                  >
                    <ChevronLeft size={16} strokeWidth={2.4} />
                  </button>
                  <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-white truncate">
                    <CalendarRange size={14} className="text-[#A5F3FC] shrink-0" />
                    <span className="truncate">{weekRangeLabel}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextWeek}
                    aria-label="Next week"
                    className="w-8 h-8 rounded-[10px] bg-white/14 hover:bg-white/24 border border-white/20 text-white flex items-center justify-center active:scale-90 transition-all shrink-0"
                  >
                    <ChevronRight size={16} strokeWidth={2.4} />
                  </button>
                </div>

                {/* 7-Day Interactive Week Strip */}
                <div className="relative z-10 grid grid-cols-7 gap-1">
                  {weekCells.map((cell) => {
                    const isSelected = cell.dateStr === selectedDate;
                    const dayEvts = weekEventsByDate.get(cell.dateStr) || [];
                    const distinctCats = EVENT_CATEGORY_ORDER.filter((cat) =>
                      dayEvts.some((e) => e.type === cat)
                    ).slice(0, 3);

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedDate(cell.dateStr)}
                        className="relative py-2.5 rounded-[14px] flex flex-col items-center justify-center gap-1 hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                      >
                        {isSelected && (
                          <motion.span
                            layoutId="week-view-selected-day"
                            transition={
                              prefersReduced
                                ? { duration: 0 }
                                : { type: 'spring', stiffness: 460, damping: 32 }
                            }
                            className="absolute inset-0 rounded-[14px] bg-white shadow-[0_8px_18px_-4px_rgba(11,22,65,0.45)]"
                          />
                        )}
                        {!isSelected && cell.isToday && (
                          <span className="absolute inset-0 rounded-[14px] bg-white/16 ring-1.5 ring-[#22D3EE]/85" />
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
                          className={`relative z-10 text-[14px] font-extrabold font-mono tabular-nums ${
                            isSelected
                              ? 'text-[#0B1E5B]'
                              : cell.isToday
                              ? 'text-[#A5F3FC]'
                              : 'text-white'
                          }`}
                        >
                          {cell.day}
                        </span>
                        <span className="relative z-10 flex items-center gap-[3px] h-[5px]">
                          {distinctCats.map((cat) => (
                            <span
                              key={cat}
                              className={`w-[4.5px] h-[4.5px] rounded-full ${
                                isSelected
                                  ? EVENT_CATEGORY_META[cat].dotClass
                                  : cat === 'class'
                                  ? 'bg-[#38BDF8] ring-1 ring-white/55'
                                  : `${EVENT_CATEGORY_META[cat].dotClass} ring-1 ring-white/55`
                              }`}
                            />
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Day Schedule inside Week View */}
              <EventScheduleList
                dateStr={selectedDate}
                todayStr={todayStr}
                events={selectedDayEvents}
                onSelectEvent={openEventDetail}
                onAddEvent={(d) => openAddEventFlow(d)}
                onToggleComplete={toggleEventCompletion}
              />

              {/* Rest of Selected Week Summary */}
              <div className="space-y-3 pt-1">
                <h3 className="text-[13px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Other Days This Week
                </h3>
                {weekCells
                  .filter((c) => c.dateStr !== selectedDate)
                  .map((cell) => {
                    const evts = weekEventsByDate.get(cell.dateStr) || [];
                    if (evts.length === 0) return null;
                    return (
                      <div key={cell.dateStr} className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setSelectedDate(cell.dateStr)}
                          className="text-[12.5px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] hover:underline"
                        >
                          {formatDayHeading(cell.dateStr, todayStr)} ({evts.length})
                        </button>
                        <EventScheduleList
                          dateStr={cell.dateStr}
                          todayStr={todayStr}
                          events={evts}
                          onSelectEvent={openEventDetail}
                          onAddEvent={(d) => openAddEventFlow(d)}
                          onToggleComplete={toggleEventCompletion}
                          showHeader={false}
                        />
                      </div>
                    );
                  })}
              </div>
            </motion.div>
          )}

          {viewMode === 'agenda' && (
            <motion.div
              key="view-agenda"
              initial={prefersReduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ListTodo size={16} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                  <h2 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
                    Upcoming 45 Days
                  </h2>
                </div>
                <span className="text-[11.5px] font-bold text-[#64748B] dark:text-slate-400">
                  {agendaGrouped.reduce((acc, g) => acc + g.events.length, 0)} events
                </span>
              </div>

              {agendaGrouped.length === 0 ? (
                <div className="ax-card rounded-[22px] p-7 text-center space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-[15px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center">
                    <CalendarDays size={22} />
                  </div>
                  <div>
                    <p className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
                      No upcoming events found
                    </p>
                    <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 mt-1">
                      {categoryFilter === 'all'
                        ? 'Tap the + button below to add classes, CTs, assignments, or study plans.'
                        : `No upcoming ${EVENT_CATEGORY_META[categoryFilter].label} events in this range.`}
                    </p>
                  </div>
                  <TapRippleButton
                    type="button"
                    onClick={() => openAddEventFlow(selectedDate)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 gradient-btn rounded-[12px] text-xs font-bold"
                  >
                    <Plus size={14} /> Add Schedule
                  </TapRippleButton>
                </div>
              ) : (
                <div className="space-y-4">
                  {agendaGrouped.map((group) => (
                    <div key={group.dateStr} className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDate(group.dateStr);
                            setViewMode('month');
                          }}
                          className="text-[13px] font-extrabold text-[#0F172A] dark:text-white hover:text-[#1A64F0] dark:hover:text-[#60A5FA] transition-colors"
                        >
                          {formatDayHeading(group.dateStr, todayStr)}
                        </button>
                        <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                          {group.events.length} {group.events.length === 1 ? 'item' : 'items'}
                        </span>
                      </div>
                      <EventScheduleList
                        dateStr={group.dateStr}
                        todayStr={todayStr}
                        events={group.events}
                        onSelectEvent={openEventDetail}
                        onAddEvent={(d) => openAddEventFlow(d)}
                        onToggleComplete={toggleEventCompletion}
                        showHeader={false}
                      />
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Cobalt + Add Schedule Button (matches Reference Screen 2) */}
      <div className="fixed bottom-[calc(5.35rem+env(safe-area-inset-bottom,0px))] left-1/2 -translate-x-1/2 w-full max-w-[440px] px-5 pointer-events-none z-40 flex justify-end">
        <motion.button
          type="button"
          whileHover={prefersReduced ? undefined : { scale: 1.06 }}
          whileTap={prefersReduced ? undefined : { scale: 0.92 }}
          onClick={() => openAddEventFlow(selectedDate)}
          aria-label="Add Schedule"
          title="Add Schedule"
          className="pointer-events-auto w-14 h-14 rounded-full gradient-btn flex items-center justify-center shadow-[0_12px_28px_-6px_rgba(26,100,240,0.62)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#1A64F0]/40"
        >
          <Plus size={26} strokeWidth={2.6} />
        </motion.button>
      </div>
    </div>
  );
}
