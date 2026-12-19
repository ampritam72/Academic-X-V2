/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Plus,
  Clock,
  MapPin,
  ChevronRight,
  Bell,
  CalendarDays,
  CloudOff,
  Check,
} from 'lucide-react';
import {
  EVENT_CATEGORY_META,
  SOURCE_LABELS,
  type UnifiedCalendarEvent,
} from '../../types/calendar';
import { formatDayHeading, formatTime12h } from '../../utils/calendarDateUtils';
import { EventCategoryIcon } from './EventCategoryIcon';
import { AnimatedCheckmark, LivePulseDot, TapRippleButton } from '../InteractivePrimitives';
import { getDhakaNowParts } from '../../utils/academicUtils';
import { timeToMinutes } from '../../utils/calendarDateUtils';

interface EventScheduleListProps {
  dateStr: string;
  todayStr: string;
  events: UnifiedCalendarEvent[];
  onSelectEvent: (event: UnifiedCalendarEvent) => void;
  onAddEvent: (dateStr: string) => void;
  onToggleComplete: (event: UnifiedCalendarEvent) => void;
  showHeader?: boolean;
  emptySubtitle?: string;
}

export function EventScheduleList({
  dateStr,
  todayStr,
  events,
  onSelectEvent,
  onAddEvent,
  onToggleComplete,
  showHeader = true,
  emptySubtitle,
}: EventScheduleListProps) {
  const prefersReduced = useReducedMotion();
  const isToday = dateStr === todayStr;
  const nowMins = getDhakaNowParts().totalMinutes;

  // Identify live/next routine class when viewing today
  const nextActiveClassId = (() => {
    if (!isToday) return null;
    for (const ev of events) {
      if (ev.type !== 'class' || ev.allDay) continue;
      const startM = timeToMinutes(ev.startTime);
      if (startM === null) continue;
      const endM = timeToMinutes(ev.endTime) ?? startM + 75;
      if (nowMins <= endM) return ev.id;
    }
    return null;
  })();

  return (
    <div className="space-y-3">
      {showHeader && (
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate">
              {formatDayHeading(dateStr, todayStr)}
            </h3>
            <p className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400 mt-0.5">
              {events.length === 0
                ? 'No scheduled items'
                : `${events.length} ${events.length === 1 ? 'event' : 'events'} scheduled`}
            </p>
          </div>

          <TapRippleButton
            type="button"
            onClick={() => onAddEvent(dateStr)}
            className="px-3 py-1.5 min-h-[34px] rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#D4E4FC] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[12px] font-extrabold inline-flex items-center gap-1 shrink-0"
          >
            <Plus size={14} strokeWidth={2.5} />
            <span>Add Event</span>
          </TapRippleButton>
        </div>
      )}

      <AnimatePresence mode="popLayout" initial={false}>
        {events.length === 0 ? (
          <motion.div
            key={`empty-${dateStr}`}
            initial={prefersReduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="ax-card rounded-[20px] p-5 text-center space-y-3"
          >
            <div className="w-11 h-11 mx-auto rounded-[14px] bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border border-[#D4E4FC] dark:border-[#3B82F6]/30 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center">
              <CalendarDays size={20} />
            </div>
            <div className="space-y-1">
              <p className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                Clear Schedule
              </p>
              <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 max-w-[260px] mx-auto leading-relaxed">
                {emptySubtitle ||
                  'No classes, CTs, or deadlines on this date. Add a study block, reminder, or assignment.'}
              </p>
            </div>
            <TapRippleButton
              type="button"
              onClick={() => onAddEvent(dateStr)}
              className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[36px] gradient-btn rounded-[12px] text-[12px] font-bold"
            >
              <Plus size={14} strokeWidth={2.4} />
              <span>Add Schedule</span>
            </TapRippleButton>
          </motion.div>
        ) : (
          <motion.div
            key={`list-${dateStr}`}
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            className="space-y-2.5"
          >
            {events.map((event, idx) => {
              const meta = EVENT_CATEGORY_META[event.type];
              const isNextClass = event.id === nextActiveClassId;
              const timeDisplay = event.allDay
                ? 'All Day'
                : event.startTime
                ? `${formatTime12h(event.startTime)}${
                    event.endTime ? ` – ${formatTime12h(event.endTime)}` : ''
                  }`
                : 'Time TBA';

              return (
                <motion.div
                  key={event.id}
                  layout={!prefersReduced}
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? undefined : { opacity: 0, scale: 0.96 }}
                  transition={{
                    duration: 0.2,
                    delay: Math.min(idx * 0.03, 0.15),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  onClick={() => onSelectEvent(event)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectEvent(event);
                    }
                  }}
                  className={`group relative ax-card clay-hover rounded-[18px] p-3.5 pl-4 flex items-start gap-3 cursor-pointer overflow-hidden text-left ${
                    event.completed ? 'opacity-72' : ''
                  }`}
                >
                  {/* Semantic Color Left Accent Bar */}
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 top-2.5 bottom-2.5 w-[4px] rounded-r-full ${meta.leftBarClass}`}
                  />

                  {/* Category Icon Well */}
                  <div
                    className={`w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0 mt-0.5 ${meta.softBgClass}`}
                  >
                    <EventCategoryIcon type={event.type} size={18} />
                  </div>

                  {/* Content Body */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap mb-1">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] text-[10px] font-bold border ${meta.badgeClass}`}
                      >
                        {event.examSubtype || meta.label}
                      </span>
                      <span className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400">
                        · {SOURCE_LABELS[event.source]}
                      </span>
                      {isNextClass && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[7px] bg-[#EBF3FF] dark:bg-[#1A64F0]/25 text-[#1A64F0] dark:text-[#93C5FD] text-[9.5px] font-extrabold">
                          <LivePulseDot
                            sizeClass="w-1.5 h-1.5"
                            colorClass="bg-[#1A64F0] dark:bg-[#60A5FA]"
                            ringClass="bg-[#1A64F0]/50 dark:bg-[#60A5FA]/50"
                          />
                          Up Next
                        </span>
                      )}
                      {event.pendingSync && (
                        <span
                          title="Saved locally, syncing when online"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[7px] bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold"
                        >
                          <CloudOff size={10} />
                          Syncing
                        </span>
                      )}
                    </div>

                    <h4
                      className={`text-[13.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug truncate ${
                        event.completed ? 'line-through text-[#64748B] dark:text-slate-400' : ''
                      }`}
                    >
                      {event.title}
                    </h4>

                    {event.course && (
                      <p className="text-[11.5px] font-semibold text-[#475569] dark:text-slate-300 truncate mt-0.5">
                        {event.course}
                      </p>
                    )}

                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Clock size={12} className="shrink-0 opacity-80" />
                        {timeDisplay}
                      </span>
                      {event.room && (
                        <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                          <MapPin size={12} className="shrink-0 opacity-80" />
                          {event.room.toLowerCase().startsWith('room')
                            ? event.room
                            : `Room ${event.room}`}
                        </span>
                      )}
                      {event.reminder !== 'none' && !event.completed && (
                        <span
                          title="Reminder active"
                          className="inline-flex items-center gap-0.5 text-[#1A64F0] dark:text-[#60A5FA]"
                        >
                          <Bell size={11} />
                        </span>
                      )}
                      {event.priority && (
                        <span
                          className={`uppercase text-[9.5px] font-extrabold tracking-wider px-1.5 py-0.2 rounded ${
                            event.priority === 'high'
                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300'
                              : event.priority === 'medium'
                              ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                          }`}
                        >
                          {event.priority}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Action: Completion Toggle OR Chevron */}
                  <div className="flex items-center gap-1.5 self-center shrink-0">
                    {event.canToggleComplete ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleComplete(event);
                        }}
                        aria-label={event.completed ? 'Mark as incomplete' : 'Mark as completed'}
                        className={`w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all active:scale-90 ${
                          event.completed
                            ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                            : 'border-[#CBD5E1] dark:border-slate-600 hover:border-[#10B981] text-transparent'
                        }`}
                      >
                        {event.completed ? (
                          <AnimatedCheckmark size={14} className="text-white" strokeWidth={3} />
                        ) : (
                          <Check size={12} />
                        )}
                      </button>
                    ) : null}
                    <ChevronRight
                      size={16}
                      className="text-[#94A3B8] group-hover:text-[#1A64F0] dark:group-hover:text-[#60A5FA] group-hover:translate-x-0.5 transition-all"
                    />
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Compact semantic color legend strip (used on Dashboard & collapsible on Calendar Screen) */
export function EventColorLegend({
  compact = false,
  onDark = false,
  categories = ['class', 'exam', 'presentation', 'assignment', 'study'],
}: {
  compact?: boolean;
  onDark?: boolean;
  categories?: ReadonlyArray<'class' | 'exam' | 'presentation' | 'assignment' | 'study'>;
}) {
  return (
    <div
      className={`flex items-center flex-wrap ${
        compact ? 'gap-x-3 gap-y-1.5' : 'gap-x-4 gap-y-2'
      }`}
    >
      {categories.map((cat) => {
        const meta = EVENT_CATEGORY_META[cat];
        const dotColor =
          onDark && cat === 'class'
            ? 'bg-[#38BDF8] ring-1 ring-white/60'
            : onDark
            ? `${meta.dotClass} ring-1 ring-white/55`
            : meta.dotClass;
        return (
          <div key={cat} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotColor}`}
            />
            <span
              className={`${
                compact ? 'text-[11px]' : 'text-[12px]'
              } font-semibold ${
                onDark ? 'text-white/90' : 'text-[#334155] dark:text-slate-300'
              }`}
            >
              {meta.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
