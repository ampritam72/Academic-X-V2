/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  X,
  Calendar as CalendarIcon,
  Clock,
  Bell,
  MapPin,
  User as UserIcon,
  BookOpen,
  FileText,
  Users,
  Loader2,
  AlertCircle,
  Check,
} from 'lucide-react';
import {
  CLASS_TYPES,
  EVENT_CATEGORY_META,
  EXAM_SUBTYPES,
  PRIORITY_OPTIONS,
  REMINDER_OPTIONS,
  type CalendarEventInput,
  type CalendarEventType,
  type EventPriority,
  type PresentationMode,
  type ReminderOption,
  type UnifiedCalendarEvent,
} from '../../types/calendar';
import { validateCalendarEventInput } from '../../services/calendarService';
import { formatReadableDate } from '../../utils/calendarDateUtils';
import { requestNotificationPermission } from '../../services/notificationService';
import { EventCategoryIcon } from './EventCategoryIcon';
import { AnimatedCheckmark, TapRippleButton } from '../InteractivePrimitives';
import { showToast } from '../Toast';

interface EventFormModalProps {
  isOpen: boolean;
  type: CalendarEventType;
  initialDate: string;
  editingEvent: UnifiedCalendarEvent | null;
  courseSuggestions: string[];
  canPublishSectionSchedule: boolean;
  onClose: () => void;
  onSubmit: (input: CalendarEventInput, editingEvent: UnifiedCalendarEvent | null) => Promise<void>;
}

const DEFAULT_TITLE_PLACEHOLDER: Record<CalendarEventType, string> = {
  class: 'e.g. Theory of Algorithms — Extra Lecture',
  exam: 'e.g. DBMS Class Test 2',
  presentation: 'e.g. Software Engineering Sprint Demo',
  assignment: 'e.g. DBMS Assignment 2',
  study: 'e.g. Revise Graph Algorithms & Dijkstra',
};

function getInitialReminder(type: CalendarEventType): ReminderOption {
  if (type === 'assignment' || type === 'exam' || type === 'presentation') return '1d';
  if (type === 'class') return '15m';
  return '30m';
}

export function EventFormModal({
  isOpen,
  type,
  initialDate,
  editingEvent,
  courseSuggestions,
  canPublishSectionSchedule,
  onClose,
  onSubmit,
}: EventFormModalProps) {
  const prefersReduced = useReducedMotion();
  const titleInputRef = useRef<HTMLInputElement>(null);

  const [title, setTitle] = useState('');
  const [course, setCourse] = useState('');
  const [date, setDate] = useState(initialDate);
  const [allDay, setAllDay] = useState(false);
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [room, setRoom] = useState('');
  const [teacher, setTeacher] = useState('');
  const [description, setDescription] = useState('');
  const [submissionInstructions, setSubmissionInstructions] = useState('');
  const [examSubtype, setExamSubtype] = useState<string>('Class Test (CT)');
  const [presentationMode, setPresentationMode] = useState<PresentationMode>('individual');
  const [classType, setClassType] = useState<string>('Extra Class');
  const [priority, setPriority] = useState<EventPriority>('medium');
  const [reminder, setReminder] = useState<ReminderOption>(getInitialReminder(type));
  const [shareWithSection, setShareWithSection] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccessState, setShowSuccessState] = useState(false);

  const activeType: CalendarEventType = editingEvent?.type || type;
  const meta = EVENT_CATEGORY_META[activeType];
  const isEditing = Boolean(editingEvent);

  // Hydrate form state whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setIsSubmitting(false);
    setShowSuccessState(false);

    if (editingEvent) {
      setTitle(editingEvent.title || '');
      setCourse(editingEvent.course || '');
      setDate(editingEvent.date || initialDate);
      setAllDay(Boolean(editingEvent.allDay));
      setStartTime(editingEvent.startTime || '');
      setEndTime(editingEvent.endTime || '');
      setRoom(editingEvent.room || '');
      setTeacher(editingEvent.teacher || '');
      setDescription(editingEvent.description || '');
      setSubmissionInstructions(editingEvent.submissionInstructions || '');
      setExamSubtype(editingEvent.examSubtype || 'Class Test (CT)');
      setPresentationMode(editingEvent.presentationMode || 'individual');
      setClassType(editingEvent.classType || 'Extra Class');
      setPriority(editingEvent.priority || 'medium');
      setReminder(editingEvent.reminder || 'none');
      setShareWithSection(editingEvent.source === 'section_official');
    } else {
      setTitle('');
      setCourse(courseSuggestions[0] || '');
      setDate(initialDate);
      setAllDay(type === 'assignment');
      setStartTime(type === 'assignment' ? '23:59' : type === 'study' ? '' : '10:00');
      setEndTime(type === 'class' || type === 'exam' ? '11:15' : '');
      setRoom('');
      setTeacher('');
      setDescription('');
      setSubmissionInstructions('');
      setExamSubtype('Class Test (CT)');
      setPresentationMode('individual');
      setClassType('Extra Class');
      setPriority('medium');
      setReminder(getInitialReminder(type));
      setShareWithSection(false);
    }

    const focusTimer = window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 120);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen, editingEvent, type, initialDate, courseSuggestions]);

  // Escape key closes form when not submitting
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  const handleReminderChange = async (next: ReminderOption) => {
    setReminder(next);
    if (next !== 'none' && typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        await requestNotificationPermission();
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || showSuccessState) return;

    const payload: CalendarEventInput = {
      type: activeType,
      title: title.trim(),
      course: course.trim(),
      date,
      startTime: allDay ? '' : startTime,
      endTime: allDay ? '' : endTime,
      allDay,
      room: room.trim(),
      teacher: activeType === 'class' ? teacher.trim() : '',
      description: description.trim(),
      submissionInstructions:
        activeType === 'assignment' ? submissionInstructions.trim() : '',
      examSubtype: activeType === 'exam' ? examSubtype : '',
      presentationMode: activeType === 'presentation' ? presentationMode : '',
      classType: activeType === 'class' ? classType : '',
      priority: activeType === 'study' ? priority : '',
      reminder: shareWithSection ? 'none' : reminder,
      completed: editingEvent?.completed || false,
      shareWithSection: !isEditing && canPublishSectionSchedule && shareWithSection,
    };

    const validationErrors = validateCalendarEventInput(payload);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      if (validationErrors.title) titleInputRef.current?.focus();
      return;
    }

    setErrors({});
    setIsSubmitting(true);

    try {
      await onSubmit(payload, editingEvent);
      setShowSuccessState(true);
      showToast(
        isEditing
          ? `${meta.label} updated!`
          : payload.shareWithSection
          ? `Published to Section Schedule!`
          : `${meta.label} added to your schedule!`,
        'success'
      );
      window.setTimeout(() => {
        onClose();
      }, prefersReduced ? 120 : 520);
    } catch (err: any) {
      console.error('Failed to save calendar schedule:', err);
      const message =
        err?.message || 'Could not save schedule right now. Please try again.';
      setErrors({ form: message });
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const showCourseField = activeType !== 'study' || courseSuggestions.length > 0;
  const showRoomField =
    activeType === 'class' || activeType === 'exam' || activeType === 'presentation';
  const showEndTimeField = activeType !== 'assignment';
  const showShareToggle =
    !isEditing && canPublishSectionSchedule && activeType !== 'study';

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="event-form-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[75] bg-[#F5F8FF] dark:bg-[#070D1F] flex flex-col items-center overflow-hidden"
        >
          <motion.div
            initial={prefersReduced ? false : { y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: 24, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-[440px] h-[100dvh] flex flex-col bg-[#F5F8FF] dark:bg-[#070D1F]"
          >
            {/* Header matching Reference Screen 4 */}
            <header className="px-5 safe-top-header clay-header flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  aria-label="Go Back"
                  className="w-10 h-10 rounded-full bg-[#EBF3FF] dark:bg-[#13203E] border border-[#D4E4FC] dark:border-[#243963] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center active:scale-90 transition-transform shrink-0"
                >
                  <ArrowLeft size={19} strokeWidth={2.3} />
                </button>
                <div className="min-w-0">
                  <h1
                    id="event-form-title"
                    className="text-[18px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate"
                  >
                    {isEditing ? meta.formTitleEdit : meta.formTitleAdd}
                  </h1>
                  <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                    {formatReadableDate(date)}
                  </p>
                </div>
              </div>

              {/* Category Semantic Icon Badge on Top-Right */}
              <div
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ring-4 ${meta.softBgClass} ${meta.ringClass}`}
              >
                <EventCategoryIcon type={activeType} size={20} strokeWidth={2.2} />
              </div>
            </header>

            {/* Form Body */}
            <form
              onSubmit={handleSubmit}
              noValidate
              className="flex-1 overflow-y-auto no-scrollbar px-5 pt-4 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] space-y-4"
            >
              {errors.form && (
                <div className="p-3.5 rounded-[14px] bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{errors.form}</span>
                </div>
              )}

              {/* Title * (with quick clear button) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cal-field-title"
                  className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1"
                >
                  <span>
                    {activeType === 'study'
                      ? 'Task Title'
                      : activeType === 'class'
                      ? 'Course / Class Title'
                      : activeType === 'exam'
                      ? 'Exam / Test Title'
                      : activeType === 'presentation'
                      ? 'Presentation Title'
                      : 'Title'}
                  </span>
                  <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  <input
                    ref={titleInputRef}
                    id="cal-field-title"
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (errors.title) setErrors((prev) => ({ ...prev, title: '' }));
                    }}
                    maxLength={160}
                    placeholder={DEFAULT_TITLE_PLACEHOLDER[activeType]}
                    className={`w-full ax-input rounded-[14px] px-4 py-3.5 pr-10 text-[13.5px] font-semibold ${
                      errors.title ? '!border-rose-500 ring-2 ring-rose-500/20' : ''
                    }`}
                  />
                  {title && (
                    <button
                      type="button"
                      onClick={() => {
                        setTitle('');
                        titleInputRef.current?.focus();
                      }}
                      aria-label="Clear title"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200/80 dark:bg-slate-700 text-[#475569] dark:text-slate-300 flex items-center justify-center hover:bg-slate-300 dark:hover:bg-slate-600"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
                {errors.title && (
                  <p className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-400">
                    {errors.title}
                  </p>
                )}
              </div>

              {/* Category-Specific Subtype Selectors */}
              {activeType === 'exam' && (
                <div className="space-y-1.5">
                  <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 block">
                    Exam Subtype
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {EXAM_SUBTYPES.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setExamSubtype(sub)}
                        className={`px-3 py-1.5 rounded-[11px] text-[12px] font-bold border transition-all ${
                          examSubtype === sub
                            ? 'bg-[#EF4444] text-white border-[#EF4444] shadow-sm'
                            : 'bg-white dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#E2ECF9] dark:border-[#1E2E52]'
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeType === 'presentation' && (
                <div className="space-y-1.5">
                  <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 block">
                    Presentation Format
                  </span>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 'individual', label: 'Individual' },
                        { id: 'group', label: 'Group Presentation' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPresentationMode(opt.id)}
                        className={`py-2.5 px-3 rounded-[13px] text-[12.5px] font-bold border flex items-center justify-center gap-1.5 transition-all ${
                          presentationMode === opt.id
                            ? 'bg-[#8B5CF6] text-white border-[#8B5CF6] shadow-sm'
                            : 'bg-white dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#E2ECF9] dark:border-[#1E2E52]'
                        }`}
                      >
                        {opt.id === 'group' ? <Users size={14} /> : <UserIcon size={14} />}
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeType === 'class' && (
                <div className="space-y-1.5">
                  <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 block">
                    Class Type
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {CLASS_TYPES.map((ct) => (
                      <button
                        key={ct}
                        type="button"
                        onClick={() => setClassType(ct)}
                        className={`px-3 py-1.5 rounded-[11px] text-[12px] font-bold border transition-all ${
                          classType === ct
                            ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm'
                            : 'bg-white dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#E2ECF9] dark:border-[#1E2E52]'
                        }`}
                      >
                        {ct}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeType === 'study' && (
                <div className="space-y-1.5">
                  <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 block">
                    Priority
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {PRIORITY_OPTIONS.map((p) => {
                      const active = priority === p.value;
                      const activeColor =
                        p.value === 'high'
                          ? 'bg-[#EF4444] border-[#EF4444] text-white'
                          : p.value === 'medium'
                          ? 'bg-[#F59E0B] border-[#F59E0B] text-white'
                          : 'bg-[#10B981] border-[#10B981] text-white';
                      return (
                        <button
                          key={p.value}
                          type="button"
                          onClick={() => setPriority(p.value)}
                          className={`py-2.5 rounded-[12px] text-[12.5px] font-bold border transition-all ${
                            active
                              ? `${activeColor} shadow-sm`
                              : 'bg-white dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#E2ECF9] dark:border-[#1E2E52]'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Course / Subject (existing routine courses + manual fallback) */}
              {showCourseField && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="cal-field-course"
                    className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <BookOpen size={14} className="text-[#64748B]" />
                    <span>
                      Course / Subject{activeType === 'study' ? ' (Optional)' : ''}
                    </span>
                  </label>
                  <input
                    id="cal-field-course"
                    type="text"
                    list="academicx-course-suggestions"
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    maxLength={120}
                    placeholder="Select or type course name (e.g. CSE-321 DBMS)"
                    className="w-full ax-input rounded-[14px] px-4 py-3 text-[13px] font-semibold"
                  />
                  {courseSuggestions.length > 0 && (
                    <>
                      <datalist id="academicx-course-suggestions">
                        {courseSuggestions.map((c) => (
                          <option key={c} value={c} />
                        ))}
                      </datalist>
                      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                        {courseSuggestions.slice(0, 6).map((c) => {
                          const shortChip = c.split('—')[0].trim();
                          const selected = course === c;
                          return (
                            <button
                              key={c}
                              type="button"
                              onClick={() => setCourse(c)}
                              className={`px-2.5 py-1 rounded-[9px] text-[11px] font-bold whitespace-nowrap border transition-colors ${
                                selected
                                  ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                                  : 'bg-white dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#DCE8FA] dark:border-[#1E2E52]'
                              }`}
                            >
                              {shortChip}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Teacher (for Class events) */}
              {activeType === 'class' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="cal-field-teacher"
                    className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <UserIcon size={14} className="text-[#64748B]" />
                    <span>Teacher / Instructor (Optional)</span>
                  </label>
                  <input
                    id="cal-field-teacher"
                    type="text"
                    value={teacher}
                    onChange={(e) => setTeacher(e.target.value)}
                    maxLength={100}
                    placeholder="e.g. Dr. Mahmudul Hasan"
                    className="w-full ax-input rounded-[14px] px-4 py-3 text-[13px] font-semibold"
                  />
                </div>
              )}

              {/* Date * (auto-populated from selected calendar date) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cal-field-date"
                  className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1"
                >
                  <span>{activeType === 'assignment' ? 'Due Date' : 'Date'}</span>
                  <span className="text-[#EF4444]">*</span>
                </label>
                <div className="relative">
                  <CalendarIcon
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1A64F0] dark:text-[#60A5FA] pointer-events-none"
                  />
                  <input
                    id="cal-field-date"
                    type="date"
                    value={date}
                    onChange={(e) => {
                      setDate(e.target.value);
                      if (errors.date) setErrors((prev) => ({ ...prev, date: '' }));
                    }}
                    className={`w-full ax-input rounded-[14px] pl-10 pr-4 py-3 text-[13px] font-bold font-mono tabular-nums ${
                      errors.date ? '!border-rose-500 ring-2 ring-rose-500/20' : ''
                    }`}
                  />
                </div>
                {errors.date && (
                  <p className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-400">
                    {errors.date}
                  </p>
                )}
              </div>

              {/* All-Day Toggle & Time Inputs */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200">
                    {activeType === 'assignment'
                      ? 'Submission Deadline Time (Optional)'
                      : 'Time Schedule'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={allDay}
                    onClick={() => setAllDay((v) => !v)}
                    className="inline-flex items-center gap-2 text-[12px] font-bold text-[#475569] dark:text-slate-300"
                  >
                    <span>All Day</span>
                    <span
                      className={`w-10 h-5.5 rounded-full p-0.5 transition-colors flex items-center ${
                        allDay ? 'bg-[#1A64F0]' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform ${
                          allDay ? 'translate-x-[18px]' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                </div>

                {!allDay && (
                  <div className={`grid ${showEndTimeField ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                    <div className="space-y-1">
                      <label
                        htmlFor="cal-field-start"
                        className="text-[11px] font-bold text-[#64748B] dark:text-slate-400"
                      >
                        {activeType === 'assignment' ? 'Deadline Time' : 'Start Time'}
                      </label>
                      <div className="relative">
                        <Clock
                          size={15}
                          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                        />
                        <input
                          id="cal-field-start"
                          type="time"
                          value={startTime}
                          onChange={(e) => setStartTime(e.target.value)}
                          className="w-full ax-input rounded-[14px] pl-9 pr-3 py-3 text-[13px] font-bold font-mono tabular-nums"
                        />
                      </div>
                    </div>

                    {showEndTimeField && (
                      <div className="space-y-1">
                        <label
                          htmlFor="cal-field-end"
                          className="text-[11px] font-bold text-[#64748B] dark:text-slate-400"
                        >
                          End Time (Optional)
                        </label>
                        <div className="relative">
                          <Clock
                            size={15}
                            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                          />
                          <input
                            id="cal-field-end"
                            type="time"
                            value={endTime}
                            onChange={(e) => {
                              setEndTime(e.target.value);
                              if (errors.endTime) setErrors((prev) => ({ ...prev, endTime: '' }));
                            }}
                            className={`w-full ax-input rounded-[14px] pl-9 pr-3 py-3 text-[13px] font-bold font-mono tabular-nums ${
                              errors.endTime ? '!border-rose-500 ring-2 ring-rose-500/20' : ''
                            }`}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {errors.endTime && (
                  <p className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-400">
                    {errors.endTime}
                  </p>
                )}
              </div>

              {/* Room / Location */}
              {showRoomField && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="cal-field-room"
                    className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <MapPin size={14} className="text-[#64748B]" />
                    <span>Room / Location (Optional)</span>
                  </label>
                  <input
                    id="cal-field-room"
                    type="text"
                    value={room}
                    onChange={(e) => setRoom(e.target.value)}
                    maxLength={80}
                    placeholder="e.g. Room 402, CSE Lab 2, or Online"
                    className="w-full ax-input rounded-[14px] px-4 py-3 text-[13px] font-semibold"
                  />
                </div>
              )}

              {/* Submission Instructions (Assignment only) */}
              {activeType === 'assignment' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="cal-field-instructions"
                    className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <FileText size={14} className="text-[#64748B]" />
                    <span>Submission Instructions (Optional)</span>
                  </label>
                  <input
                    id="cal-field-instructions"
                    type="text"
                    value={submissionInstructions}
                    onChange={(e) => setSubmissionInstructions(e.target.value)}
                    maxLength={1000}
                    placeholder="e.g. Submit PDF via Google Classroom or printed cover page"
                    className="w-full ax-input rounded-[14px] px-4 py-3 text-[13px] font-semibold"
                  />
                </div>
              )}

              {/* Description / Syllabus / Notes */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cal-field-desc"
                  className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 block"
                >
                  {activeType === 'exam'
                    ? 'Syllabus & Preparation Notes (Optional)'
                    : activeType === 'presentation'
                    ? 'Topic & Preparation Notes (Optional)'
                    : 'Description (Optional)'}
                </label>
                <textarea
                  id="cal-field-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={2000}
                  placeholder={
                    activeType === 'exam'
                      ? 'Chapters 1–3, normalization, SQL joins...'
                      : activeType === 'presentation'
                      ? 'Slides outline, team roles, viva focus points...'
                      : 'Add details, topics, or reminders...'
                  }
                  className="w-full ax-input rounded-[14px] px-4 py-3 text-[13px] font-medium resize-none leading-relaxed"
                />
              </div>

              {/* CR / Admin Optional Section Broadcast Toggle */}
              {showShareToggle && (
                <div className="p-3.5 rounded-[16px] bg-[#EBF3FF]/80 dark:bg-[#1A64F0]/15 border border-[#D4E4FC] dark:border-[#3B82F6]/30 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white">
                      Share with Section (CR / Admin)
                    </p>
                    <p className="text-[11px] font-medium text-[#475569] dark:text-slate-300 mt-0.5">
                      Visible to all classmates in your semester &amp; section
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={shareWithSection}
                    onClick={() => setShareWithSection((v) => !v)}
                    className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                      shareWithSection ? 'bg-[#1A64F0]' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                        shareWithSection ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              )}

              {/* Reminder Selector (Personal Events) */}
              {!shareWithSection && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="cal-field-reminder"
                    className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-200 block"
                  >
                    Reminder
                  </label>
                  <div className="relative">
                    <Bell
                      size={16}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#1A64F0] dark:text-[#60A5FA] pointer-events-none"
                    />
                    <select
                      id="cal-field-reminder"
                      value={reminder}
                      onChange={(e) => handleReminderChange(e.target.value as ReminderOption)}
                      className="w-full ax-input rounded-[14px] pl-10 pr-8 py-3.5 text-[13px] font-bold appearance-none"
                    >
                      {REMINDER_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </form>

            {/* Sticky Bottom CTA matching Reference Screen 4 */}
            <div className="px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] bg-[#F5F8FF]/95 dark:bg-[#070D1F]/95 backdrop-blur-lg border-t border-[#E6EEF9] dark:border-[#182542] shrink-0">
              <TapRippleButton
                type="button"
                disabled={isSubmitting || showSuccessState}
                onClick={(e) => handleSubmit(e as unknown as React.FormEvent)}
                className={`w-full py-3.5 min-h-[50px] rounded-[16px] text-[14.5px] font-extrabold flex items-center justify-center gap-2 transition-all ${
                  showSuccessState
                    ? 'bg-emerald-500 text-white shadow-[0_8px_22px_-6px_rgba(16,185,129,0.5)]'
                    : 'gradient-btn disabled:opacity-60'
                }`}
              >
                {showSuccessState ? (
                  <>
                    <AnimatedCheckmark size={18} className="text-white" strokeWidth={3} />
                    <span>{isEditing ? 'Changes Saved!' : 'Schedule Saved!'}</span>
                  </>
                ) : isSubmitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Saving Schedule...</span>
                  </>
                ) : (
                  <>
                    <Check size={17} strokeWidth={2.6} />
                    <span>{isEditing ? 'Update Schedule' : 'Save Schedule'}</span>
                  </>
                )}
              </TapRippleButton>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
