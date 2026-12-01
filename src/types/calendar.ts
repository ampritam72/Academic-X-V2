/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type CalendarEventType = 'class' | 'exam' | 'presentation' | 'assignment' | 'study';

export type ReminderOption = 'none' | 'at_time' | '15m' | '30m' | '1h' | '1d';

export type EventSource = 'personal' | 'routine' | 'notice' | 'study_suite' | 'section_official';

export type EventPriority = '' | 'low' | 'medium' | 'high';

export type PresentationMode = '' | 'individual' | 'group';

export type CalendarViewMode = 'month' | 'week' | 'agenda';

export interface UnifiedCalendarEvent {
  id: string;
  sourceId: string;
  source: EventSource;
  type: CalendarEventType;
  title: string;
  course: string;
  date: string; // YYYY-MM-DD (Asia/Dhaka)
  startTime: string; // HH:mm (24h) or ''
  endTime: string; // HH:mm (24h) or ''
  allDay: boolean;
  room: string;
  teacher: string;
  description: string;
  submissionInstructions: string;
  examSubtype: string;
  presentationMode: PresentationMode;
  classType: string;
  priority: EventPriority;
  reminder: ReminderOption;
  completed: boolean;
  authorName?: string;
  semester?: string;
  section?: string;
  canEdit: boolean;
  canDelete: boolean;
  canToggleComplete: boolean;
  pendingSync?: boolean;
}

export interface CalendarEventInput {
  type: CalendarEventType;
  title: string;
  course: string;
  date: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  room: string;
  teacher: string;
  description: string;
  submissionInstructions: string;
  examSubtype: string;
  presentationMode: PresentationMode;
  classType: string;
  priority: EventPriority;
  reminder: ReminderOption;
  completed?: boolean;
  shareWithSection?: boolean;
}

export interface EventCategoryMeta {
  type: CalendarEventType;
  label: string;
  shortLabel: string;
  formTitleAdd: string;
  formTitleEdit: string;
  description: string;
  hex: string;
  darkHex: string;
  dotClass: string;
  badgeClass: string;
  iconWellClass: string;
  leftBarClass: string;
  softBgClass: string;
  ringClass: string;
}

export const EVENT_CATEGORY_ORDER: CalendarEventType[] = [
  'class',
  'exam',
  'presentation',
  'assignment',
  'study',
];

export const EVENT_CATEGORY_META: Record<CalendarEventType, EventCategoryMeta> = {
  class: {
    type: 'class',
    label: 'Class',
    shortLabel: 'Class',
    formTitleAdd: 'Add Class',
    formTitleEdit: 'Edit Class',
    description: 'Regular or additional class',
    hex: '#2563EB',
    darkHex: '#60A5FA',
    dotClass: 'bg-[#2563EB] dark:bg-[#60A5FA]',
    badgeClass:
      'bg-[#EFF6FF] dark:bg-[#2563EB]/20 text-[#1D4ED8] dark:text-[#93C5FD] border-[#BFDBFE] dark:border-[#3B82F6]/35',
    iconWellClass:
      'bg-gradient-to-br from-[#3B82F6] to-[#2563EB] text-white shadow-[0_6px_14px_-4px_rgba(37,99,235,0.48)]',
    leftBarClass: 'bg-[#2563EB] dark:bg-[#60A5FA]',
    softBgClass: 'bg-[#EFF6FF] dark:bg-[#2563EB]/15 text-[#2563EB] dark:text-[#93C5FD]',
    ringClass: 'ring-[#2563EB]/30 dark:ring-[#60A5FA]/35',
  },
  exam: {
    type: 'exam',
    label: 'CT / Exam',
    shortLabel: 'CT / Exam',
    formTitleAdd: 'Add CT / Exam',
    formTitleEdit: 'Edit CT / Exam',
    description: 'Class test, quiz, midterm or final exam',
    hex: '#EF4444',
    darkHex: '#F87171',
    dotClass: 'bg-[#EF4444] dark:bg-[#F87171]',
    badgeClass:
      'bg-[#FEF2F2] dark:bg-[#EF4444]/20 text-[#DC2626] dark:text-[#FCA5A5] border-[#FECACA] dark:border-[#EF4444]/35',
    iconWellClass:
      'bg-gradient-to-br from-[#F87171] to-[#EF4444] text-white shadow-[0_6px_14px_-4px_rgba(239,68,68,0.48)]',
    leftBarClass: 'bg-[#EF4444] dark:bg-[#F87171]',
    softBgClass: 'bg-[#FEF2F2] dark:bg-[#EF4444]/15 text-[#EF4444] dark:text-[#FCA5A5]',
    ringClass: 'ring-[#EF4444]/30 dark:ring-[#F87171]/35',
  },
  presentation: {
    type: 'presentation',
    label: 'Presentation',
    shortLabel: 'Presentation',
    formTitleAdd: 'Add Presentation',
    formTitleEdit: 'Edit Presentation',
    description: 'Course presentation or viva',
    hex: '#8B5CF6',
    darkHex: '#A78BFA',
    dotClass: 'bg-[#8B5CF6] dark:bg-[#A78BFA]',
    badgeClass:
      'bg-[#F5F3FF] dark:bg-[#8B5CF6]/20 text-[#7C3AED] dark:text-[#C4B5FD] border-[#DDD6FE] dark:border-[#8B5CF6]/35',
    iconWellClass:
      'bg-gradient-to-br from-[#A78BFA] to-[#8B5CF6] text-white shadow-[0_6px_14px_-4px_rgba(139,92,246,0.48)]',
    leftBarClass: 'bg-[#8B5CF6] dark:bg-[#A78BFA]',
    softBgClass: 'bg-[#F5F3FF] dark:bg-[#8B5CF6]/15 text-[#8B5CF6] dark:text-[#C4B5FD]',
    ringClass: 'ring-[#8B5CF6]/30 dark:ring-[#A78BFA]/35',
  },
  assignment: {
    type: 'assignment',
    label: 'Assignment',
    shortLabel: 'Assignment',
    formTitleAdd: 'Add Assignment',
    formTitleEdit: 'Edit Assignment',
    description: 'Submission or academic deadline',
    hex: '#F59E0B',
    darkHex: '#FBBF24',
    dotClass: 'bg-[#F59E0B] dark:bg-[#FBBF24]',
    badgeClass:
      'bg-[#FFFBEB] dark:bg-[#F59E0B]/20 text-[#D97706] dark:text-[#FCD34D] border-[#FDE68A] dark:border-[#F59E0B]/35',
    iconWellClass:
      'bg-gradient-to-br from-[#FBBF24] to-[#F59E0B] text-white shadow-[0_6px_14px_-4px_rgba(245,158,11,0.48)]',
    leftBarClass: 'bg-[#F59E0B] dark:bg-[#FBBF24]',
    softBgClass: 'bg-[#FFFBEB] dark:bg-[#F59E0B]/15 text-[#D97706] dark:text-[#FCD34D]',
    ringClass: 'ring-[#F59E0B]/30 dark:ring-[#FBBF24]/35',
  },
  study: {
    type: 'study',
    label: 'Study / Personal',
    shortLabel: 'Study',
    formTitleAdd: 'Add Study Task',
    formTitleEdit: 'Edit Study Task',
    description: 'Personal study plan, task or reminder',
    hex: '#10B981',
    darkHex: '#34D399',
    dotClass: 'bg-[#10B981] dark:bg-[#34D399]',
    badgeClass:
      'bg-[#ECFDF5] dark:bg-[#10B981]/20 text-[#059669] dark:text-[#6EE7B7] border-[#A7F3D0] dark:border-[#10B981]/35',
    iconWellClass:
      'bg-gradient-to-br from-[#34D399] to-[#10B981] text-white shadow-[0_6px_14px_-4px_rgba(16,185,129,0.48)]',
    leftBarClass: 'bg-[#10B981] dark:bg-[#34D399]',
    softBgClass: 'bg-[#ECFDF5] dark:bg-[#10B981]/15 text-[#059669] dark:text-[#6EE7B7]',
    ringClass: 'ring-[#10B981]/30 dark:ring-[#34D399]/35',
  },
};

export const REMINDER_OPTIONS: { value: ReminderOption; label: string; minutesBefore: number | null }[] = [
  { value: 'none', label: 'No reminder', minutesBefore: null },
  { value: 'at_time', label: 'At time of event', minutesBefore: 0 },
  { value: '15m', label: '15 minutes before', minutesBefore: 15 },
  { value: '30m', label: '30 minutes before', minutesBefore: 30 },
  { value: '1h', label: '1 hour before', minutesBefore: 60 },
  { value: '1d', label: '1 day before', minutesBefore: 1440 },
];

export const EXAM_SUBTYPES = ['Class Test (CT)', 'Quiz', 'Midterm', 'Final Exam', 'Lab Test'] as const;
export const CLASS_TYPES = ['Regular Lecture', 'Lab Session', 'Extra Class', 'Makeup Class', 'Tutorial'] as const;
export const PRIORITY_OPTIONS: { value: 'low' | 'medium' | 'high'; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

export const SOURCE_LABELS: Record<EventSource, string> = {
  personal: 'Personal',
  routine: 'Class Routine',
  notice: 'NoticeBoard',
  study_suite: 'Smart Study',
  section_official: 'Section Official',
};
