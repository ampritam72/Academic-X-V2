/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion, type PanInfo } from 'motion/react';
import {
  X,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  User as UserIcon,
  BookOpen,
  Bell,
  Pencil,
  Trash2,
  CalendarClock,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import {
  EVENT_CATEGORY_META,
  REMINDER_OPTIONS,
  SOURCE_LABELS,
  type ReminderOption,
  type UnifiedCalendarEvent,
} from '../../types/calendar';
import { formatLongReadableDate, formatTime12h } from '../../utils/calendarDateUtils';
import { EventCategoryIcon } from './EventCategoryIcon';
import { AnimatedCheckmark, TapRippleButton } from '../InteractivePrimitives';
import { showToast } from '../Toast';

interface EventDetailSheetProps {
  event: UnifiedCalendarEvent | null;
  onClose: () => void;
  onEdit: (event: UnifiedCalendarEvent) => void;
  onDelete: (event: UnifiedCalendarEvent) => Promise<void>;
  onReschedule: (
    event: UnifiedCalendarEvent,
    date: string,
    startTime: string,
    endTime: string,
    allDay: boolean
  ) => Promise<void>;
  onToggleComplete: (event: UnifiedCalendarEvent) => Promise<void>;
  onUpdateReminder: (event: UnifiedCalendarEvent, reminder: ReminderOption) => Promise<void>;
}

export function EventDetailSheet({
  event,
  onClose,
  onEdit,
  onDelete,
  onReschedule,
  onToggleComplete,
  onUpdateReminder,
}: EventDetailSheetProps) {
  const prefersReduced = useReducedMotion();
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const [resDate, setResDate] = useState('');
  const [resStart, setResStart] = useState('');
  const [resEnd, setResEnd] = useState('');
  const [resAllDay, setResAllDay] = useState(false);
  const [busyAction, setBusyAction] = useState<'delete' | 'reschedule' | 'complete' | 'reminder' | null>(null);

  useEffect(() => {
    if (!event) return;
    setShowDeleteConfirm(false);
    setShowReschedule(false);
    setBusyAction(null);
    setResDate(event.date);
    setResStart(event.startTime || '');
    setResEnd(event.endTime || '');
    setResAllDay(event.allDay);
  }, [event?.id, event?.date, event?.startTime, event?.endTime, event?.allDay]);

  useEffect(() => {
    if (!event) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyAction) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [event, busyAction, onClose]);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (!busyAction && (info.offset.y > 95 || info.velocity.y > 420)) {
      onClose();
    }
  };

  const handleConfirmDelete = async () => {
    if (!event || busyAction) return;
    setBusyAction('delete');
    try {
      await onDelete(event);
      showToast('Schedule removed.', 'info');
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Could not delete event.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveReschedule = async () => {
    if (!event || busyAction) return;
    if (!resDate) {
      showToast('Please select a new date.', 'error');
      return;
    }
    if (!resAllDay && resStart && resEnd && resEnd < resStart) {
      showToast('End time cannot be earlier than start time.', 'error');
      return;
    }
    setBusyAction('reschedule');
    try {
      await onReschedule(event, resDate, resStart, resEnd, resAllDay);
      setShowReschedule(false);
      showToast('Event rescheduled!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not reschedule event.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleComplete = async () => {
    if (!event || busyAction) return;
    setBusyAction('complete');
    try {
      await onToggleComplete(event);
      showToast(
        event.completed ? 'Marked as pending.' : 'Marked as completed!',
        'success'
      );
    } catch {
      showToast('Could not update completion status.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReminderUpdate = async (next: ReminderOption) => {
    if (!event || busyAction) return;
    setBusyAction('reminder');
    try {
      await onUpdateReminder(event, next);
      showToast('Reminder preference updated.', 'success');
    } catch {
      showToast('Could not update reminder.', 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const meta = event ? EVENT_CATEGORY_META[event.type] : null;
  const reminderLabel =
    REMINDER_OPTIONS.find((r) => r.value === event?.reminder)?.label || 'No reminder';

  return (
    <AnimatePresence>
      {event && meta && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-detail-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-[3px] flex items-end justify-center"
        >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            transition={
              prefersReduced
                ? { duration: 0.12 }
                : { type: 'spring', stiffness: 350, damping: 32, mass: 0.9 }
            }
            drag={prefersReduced ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 320 }}
            dragElastic={{ top: 0.04, bottom: 0.28 }}
            onDragEnd={handleDragEnd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] bg-white dark:bg-[#0F182F] border-t border-[#E6EEF9] dark:border-[#1E2E52] rounded-t-[28px] px-5 pt-3 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] shadow-[0_-18px_48px_-12px_rgba(15,23,42,0.3)] max-h-[88dvh] overflow-y-auto no-scrollbar"
          >
            {/* Drag Handle */}
            <div className="w-11 h-1.5 rounded-full bg-[#CBD5E1] dark:bg-slate-700 mx-auto mb-4 cursor-grab active:cursor-grabbing" />

            {/* Top Row: Category Icon + Title + Close */}
            <div className="flex items-start gap-3.5 mb-4">
              <div
                className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 ${meta.iconWellClass}`}
              >
                <EventCategoryIcon type={event.type} size={22} />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap mb-1">
                  <span
                    className={`px-2 py-0.5 rounded-[7px] text-[10.5px] font-bold border ${meta.badgeClass}`}
                  >
                    {event.examSubtype || event.classType || meta.label}
                  </span>
                  <span className="px-2 py-0.5 rounded-[7px] bg-[#F1F5F9] dark:bg-[#192747] text-[#475569] dark:text-slate-300 text-[10.5px] font-bold">
                    {SOURCE_LABELS[event.source]}
                  </span>
                  {event.completed && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 text-[10.5px] font-bold">
                      <AnimatedCheckmark size={11} className="text-emerald-500" />
                      Completed
                    </span>
                  )}
                </div>
                <h2
                  id="event-detail-title"
                  className={`text-[18px] font-extrabold text-[#0F172A] dark:text-white leading-snug ${
                    event.completed ? 'line-through opacity-75' : ''
                  }`}
                >
                  {event.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close event details"
                className="w-8 h-8 rounded-full bg-[#F1F5F9] dark:bg-[#192747] text-[#475569] dark:text-slate-300 flex items-center justify-center shrink-0"
              >
                <X size={16} />
              </button>
            </div>

            {/* Structured Event Metadata Card */}
            <div className="rounded-[18px] bg-[#F8FAFF] dark:bg-[#14203C] border border-[#E6EEF9] dark:border-[#21335A] p-4 space-y-3 text-[13px]">
              {event.course && (
                <div className="flex items-start gap-2.5">
                  <BookOpen size={15} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Course / Subject
                    </p>
                    <p className="font-bold text-[#0F172A] dark:text-white">{event.course}</p>
                  </div>
                </div>
              )}

              <div className="flex items-start gap-2.5">
                <CalendarIcon size={15} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                    Date &amp; Time
                  </p>
                  <p className="font-bold text-[#0F172A] dark:text-white">
                    {formatLongReadableDate(event.date)}
                  </p>
                  <p className="text-[12px] font-semibold text-[#475569] dark:text-slate-300 font-mono tabular-nums mt-0.5">
                    {event.allDay
                      ? 'All Day'
                      : event.startTime
                      ? `${formatTime12h(event.startTime)}${
                          event.endTime ? ` – ${formatTime12h(event.endTime)}` : ''
                        }`
                      : 'Time not set'}
                  </p>
                </div>
              </div>

              {event.room && (
                <div className="flex items-start gap-2.5">
                  <MapPin size={15} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Location
                    </p>
                    <p className="font-bold text-[#0F172A] dark:text-white">
                      {event.room.toLowerCase().startsWith('room')
                        ? event.room
                        : `Room ${event.room}`}
                    </p>
                  </div>
                </div>
              )}

              {event.teacher && (
                <div className="flex items-start gap-2.5">
                  <UserIcon size={15} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Instructor
                    </p>
                    <p className="font-bold text-[#0F172A] dark:text-white">{event.teacher}</p>
                  </div>
                </div>
              )}

              {event.presentationMode && (
                <div className="flex items-start gap-2.5">
                  <UserIcon size={15} className="text-[#8B5CF6] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Presentation Mode
                    </p>
                    <p className="font-bold text-[#0F172A] dark:text-white capitalize">
                      {event.presentationMode} Presentation
                    </p>
                  </div>
                </div>
              )}

              {event.priority && (
                <div className="flex items-center gap-2.5">
                  <Clock size={15} className="text-[#10B981] shrink-0" />
                  <div>
                    <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Priority
                    </p>
                    <p className="font-bold text-[#0F172A] dark:text-white capitalize">
                      {event.priority} Priority
                    </p>
                  </div>
                </div>
              )}

              {/* Reminder Control (Editable directly for Personal Events) */}
              <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#E6EEF9] dark:border-[#21335A]">
                <div className="flex items-center gap-2 text-[#475569] dark:text-slate-300 font-semibold text-[12.5px]">
                  <Bell size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                  <span>Reminder</span>
                </div>
                {event.source === 'personal' ? (
                  <select
                    aria-label="Update reminder preference"
                    value={event.reminder}
                    disabled={busyAction === 'reminder'}
                    onChange={(e) => handleReminderUpdate(e.target.value as ReminderOption)}
                    className="ax-input rounded-[10px] px-2.5 py-1.5 text-[12px] font-bold"
                  >
                    {REMINDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[12px] font-bold text-[#0F172A] dark:text-white">
                    {reminderLabel}
                  </span>
                )}
              </div>

              {event.submissionInstructions && (
                <div className="pt-2 border-t border-[#E6EEF9] dark:border-[#21335A]">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1 flex items-center gap-1">
                    <FileText size={12} /> Submission Instructions
                  </p>
                  <p className="text-[12.5px] font-medium text-[#334155] dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {event.submissionInstructions}
                  </p>
                </div>
              )}

              {event.description && (
                <div className="pt-2 border-t border-[#E6EEF9] dark:border-[#21335A]">
                  <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1">
                    Notes &amp; Details
                  </p>
                  <p className="text-[12.5px] font-medium text-[#334155] dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                    {event.description}
                  </p>
                </div>
              )}
            </div>

            {/* Inline Quick Reschedule Panel */}
            <AnimatePresence>
              {showReschedule && event.canEdit && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden mt-3"
                >
                  <div className="p-4 rounded-[18px] bg-[#EBF3FF]/75 dark:bg-[#16264A] border border-[#D4E4FC] dark:border-[#2B4378] space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white">
                        Quick Reschedule
                      </span>
                      <button
                        type="button"
                        onClick={() => setResAllDay((v) => !v)}
                        className={`px-2.5 py-1 rounded-[8px] text-[11px] font-bold ${
                          resAllDay
                            ? 'bg-[#1A64F0] text-white'
                            : 'bg-white dark:bg-[#0F182F] text-[#475569] dark:text-slate-300'
                        }`}
                      >
                        {resAllDay ? 'All Day: ON' : 'All Day: OFF'}
                      </button>
                    </div>
                    <input
                      type="date"
                      value={resDate}
                      onChange={(e) => setResDate(e.target.value)}
                      className="w-full ax-input rounded-[12px] px-3.5 py-2.5 text-[13px] font-bold font-mono"
                    />
                    {!resAllDay && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="time"
                          value={resStart}
                          onChange={(e) => setResStart(e.target.value)}
                          className="w-full ax-input rounded-[12px] px-3 py-2.5 text-[12.5px] font-bold font-mono"
                        />
                        <input
                          type="time"
                          value={resEnd}
                          onChange={(e) => setResEnd(e.target.value)}
                          className="w-full ax-input rounded-[12px] px-3 py-2.5 text-[12.5px] font-bold font-mono"
                        />
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowReschedule(false)}
                        className="flex-1 py-2.5 rounded-[12px] bg-white dark:bg-[#0F182F] text-[#475569] dark:text-slate-300 text-xs font-bold border border-[#DCE8FA] dark:border-[#21335A]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === 'reschedule'}
                        onClick={handleSaveReschedule}
                        className="flex-1 py-2.5 rounded-[12px] gradient-btn text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        {busyAction === 'reschedule' && (
                          <Loader2 size={13} className="animate-spin" />
                        )}
                        Save New Date
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Destructive Delete Confirmation Prompt */}
            <AnimatePresence>
              {showDeleteConfirm && event.canDelete && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden mt-3"
                >
                  <div className="p-4 rounded-[18px] bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-800/60 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle size={18} className="text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[13px] font-extrabold text-rose-800 dark:text-rose-200">
                          Delete this schedule item?
                        </p>
                        <p className="text-[11.5px] font-medium text-rose-700/85 dark:text-rose-300/80 mt-0.5">
                          This permanently removes &ldquo;{event.title}&rdquo; from your calendar.
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(false)}
                        className="flex-1 py-2.5 rounded-[12px] bg-white dark:bg-[#0F182F] text-[#475569] dark:text-slate-200 text-xs font-bold"
                      >
                        Keep It
                      </button>
                      <button
                        type="button"
                        disabled={busyAction === 'delete'}
                        onClick={handleConfirmDelete}
                        className="flex-1 py-2.5 rounded-[12px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        {busyAction === 'delete' ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : (
                          <Trash2 size={13} />
                        )}
                        Confirm Delete
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Primary Action Buttons */}
            <div className="mt-4 space-y-2.5">
              {event.canToggleComplete && (
                <TapRippleButton
                  type="button"
                  disabled={busyAction === 'complete'}
                  onClick={handleToggleComplete}
                  className={`w-full py-3 rounded-[15px] text-[13.5px] font-extrabold flex items-center justify-center gap-2 transition-colors ${
                    event.completed
                      ? 'bg-[#F1F5F9] dark:bg-[#192747] text-[#334155] dark:text-slate-200'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-[0_6px_16px_-4px_rgba(16,185,129,0.45)]'
                  }`}
                >
                  {busyAction === 'complete' ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={17} />
                  )}
                  <span>
                    {event.completed ? 'Mark as Pending' : 'Mark as Completed'}
                  </span>
                </TapRippleButton>
              )}

              {event.canEdit && (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEdit(event);
                    }}
                    className="py-2.5 px-3 rounded-[14px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[12px] font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <Pencil size={14} />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDeleteConfirm(false);
                      setShowReschedule((v) => !v);
                    }}
                    className="py-2.5 px-3 rounded-[14px] bg-[#F1F5F9] dark:bg-[#192747] text-[#334155] dark:text-slate-200 text-[12px] font-extrabold flex items-center justify-center gap-1.5"
                  >
                    <CalendarClock size={14} />
                    <span>Reschedule</span>
                  </button>
                  {event.canDelete && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowReschedule(false);
                        setShowDeleteConfirm((v) => !v);
                      }}
                      className="py-2.5 px-3 rounded-[14px] bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-[12px] font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <Trash2 size={14} />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              )}

              {!event.canEdit && (
                <div className="p-3 rounded-[14px] bg-[#F8FAFF] dark:bg-[#14203C] border border-[#E6EEF9] dark:border-[#21335A] flex items-center gap-2.5 text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
                  <ShieldCheck size={16} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                  <span>
                    Managed by {SOURCE_LABELS[event.source]}. Only authorized CRs or Admins can modify institutional schedules.
                  </span>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
