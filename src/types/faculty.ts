/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type FacultyType = 'Regular' | 'Adjunct' | 'External';
export type FacultyStatus = 'Active' | 'On Study Leave';

export interface FacultyPublication {
  type: string;
  title: string;
  published_date: string;
  external_link: string;
  fields: string[];
  citation: string;
}

export interface FacultyProfile {
  id: string;
  category: 'Faculty';
  faculty_type: FacultyType;
  name: string;
  designation: string;
  degree: string;
  email: string;
  phone?: string;
  phones?: string[];
  status: FacultyStatus;
  has_real_photo: boolean;
  local_photo_file: string;
  photo_url: string;
  profile_url: string;
  publication_section_url: string;
  google_scholar: string;
  orcid: string;
  research_fields: string[];
  top_research_fields: string[];
  field_counts: Record<string, number>;
  field_source: string;
  publication_count: number;
  publication_types: Record<string, number>;
  publications: FacultyPublication[];
  /** Synthetic flag for instructors appearing in the routine PDF without a VU CSE directory JSON entry */
  isExternal?: boolean;
  /** Optional display alias from the routine PDF */
  routineName?: string;
}

export interface OfficerLabAssignment {
  shortName: string;
  fullName: string;
  room: string;
}

export interface DepartmentOfficer {
  id: string;
  category: 'Officer';
  officer_roles: string[];
  name: string;
  designation: string;
  degree: string;
  email: string;
  emails: string[];
  phone?: string;
  phones?: string[];
  labs?: OfficerLabAssignment[];
  status: string;
  has_real_photo: boolean;
  local_photo_file: string;
  photo_url: string;
  profile_url: string;
}

export interface FacultyFilterChip {
  field: string;
  faculty_count: number;
}

export interface FacultyDatasetMeta {
  department: string;
  university: string;
  total_faculty: number;
  regular_faculty: number;
  adjunct_faculty: number;
  faculty_with_publications: number;
  total_publications: number;
  total_officers: number;
  filter_chips: FacultyFilterChip[];
}

export interface RoutineTimeSlot {
  index: number;
  label: string;
  shortLabel: string;
  start: string;
  end: string;
  startMinutes: number;
  endMinutes: number;
}

export type ActiveRoutineDay = 'Sunday' | 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday';

export interface TeacherClassEntry {
  day: ActiveRoutineDay;
  slotIndex: number;
  time: string;
  endTime: string;
  code: string;
  title: string;
  room: string;
  semester: string;
  section: string;
  type: 'lecture' | 'lab';
  combinedWith?: string;
  coTeacher?: string;
}

export interface TeacherWeeklySchedule {
  teacherKey: string;
  teacherName: string;
  classes: TeacherClassEntry[];
  byDay: Record<ActiveRoutineDay, TeacherClassEntry[]>;
  /** For each day, array of 6 slots containing either the list of matching classes (usually 0 or 1) */
  slotGrid: Record<ActiveRoutineDay, TeacherClassEntry[][]>;
  totalWeeklyClasses: number;
  totalFreeSlots: number;
  activeDaysCount: number;
}

export type TeacherLiveState = 'in_class' | 'free' | 'on_leave' | 'break' | 'off_hours' | 'no_routine';

export interface TeacherLiveStatus {
  state: TeacherLiveState;
  headline: string;
  detail: string;
  currentClass?: TeacherClassEntry;
  nextClassToday?: TeacherClassEntry;
  nextFreeSlotToday?: RoutineTimeSlot;
  freeSlotsToday: RoutineTimeSlot[];
  classesToday: TeacherClassEntry[];
}

export interface FreeTeacherEntry {
  profile: FacultyProfile;
  nextClassToday?: TeacherClassEntry;
  classesOnSelectedDay: number;
  totalWeeklyClasses: number;
}

export interface BusyTeacherEntry {
  profile: FacultyProfile;
  classes: TeacherClassEntry[];
}

export interface FreeTeachersFinderResult {
  day: ActiveRoutineDay | null;
  slot: RoutineTimeSlot | null;
  isBreak: boolean;
  isOffDay: boolean;
  isOffHours: boolean;
  free: FreeTeacherEntry[];
  busy: BusyTeacherEntry[];
  onLeave: FacultyProfile[];
  noRoutine: FacultyProfile[];
}

export interface CommonDataSourceState {
  facultySource: 'cloud' | 'bundled';
  officersSource: 'cloud' | 'bundled';
  routineSource: 'cloud' | 'bundled';
  lastCloudSyncAt: number | null;
}
