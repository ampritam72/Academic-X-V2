/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Clock,
  CheckCircle2,
  CalendarDays,
  ChevronRight,
  Search,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { FacultyAvatar } from './FacultyAvatar';
import {
  ACTIVE_DAY_SHORT,
  ACTIVE_ROUTINE_DAYS,
  ROUTINE_TIME_SLOTS,
  findFreeTeachers,
  getAllFaculty,
  getResearchFilterChips,
} from '../../services/facultyService';
import { getCurrentRoutineData } from '../../services/routineService';
import { getDhakaNowParts } from '../../utils/academicUtils';
import type { ActiveRoutineDay } from '../../types/faculty';

interface FreeTeachersFinderProps {
  onSelectTeacher: (teacherId: string) => void;
  externalSearch?: string;
}

function getDefaultDay(): ActiveRoutineDay {
  const { weekdayIndex } = getDhakaNowParts();
  if (weekdayIndex >= 0 && weekdayIndex <= 4) {
    return ACTIVE_ROUTINE_DAYS[weekdayIndex];
  }
  return 'Sunday';
}

export function FreeTeachersFinder({
  onSelectTeacher,
  externalSearch = '',
}: FreeTeachersFinderProps) {
  const [useNow, setUseNow] = useState(true);
  const [selectedDay, setSelectedDay] = useState<ActiveRoutineDay>(() => getDefaultDay());
  const [selectedSlot, setSelectedSlot] = useState<number>(0);
  const [activeOnly, setActiveOnly] = useState(true);
  const [regularOnly, setRegularOnly] = useState(false);
  const [selectedField, setSelectedField] = useState('');
  const [localSearch, setLocalSearch] = useState('');
  const [showBusy, setShowBusy] = useState(false);

  const effectiveSearch = (externalSearch || localSearch).trim();
  const chips = useMemo(() => getResearchFilterChips(), []);

  const result = useMemo(() => {
    return findFreeTeachers(
      {
        useNow,
        day: selectedDay,
        slotIndex: selectedSlot,
        researchField: selectedField,
        activeOnly,
        regularOnly,
        includeExternal: true,
        search: effectiveSearch,
      },
      getAllFaculty(),
      getCurrentRoutineData()
    );
  }, [useNow, selectedDay, selectedSlot, selectedField, activeOnly, regularOnly, effectiveSearch]);

  const dhakaNow = getDhakaNowParts();
  const formattedDhakaTime = `${((dhakaNow.hours + 11) % 12) + 1}:${String(dhakaNow.minutes).padStart(
    2,
    '0'
  )} ${dhakaNow.hours >= 12 ? 'PM' : 'AM'}`;

  return (
    <div className="space-y-4">
      {/* Control Card */}
      <div className="bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] rounded-[20px] p-4 shadow-[0_8px_24px_-12px_rgba(26,100,240,0.16)] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
              Free Teachers
            </h2>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 tabular-nums">
              Summer 2026 · {formattedDhakaTime}
            </p>
          </div>
          <div className="bg-[#EBF3FF] dark:bg-[#182747] p-1 rounded-xl flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setUseNow(true)}
              className={`px-3 py-1.5 rounded-[9px] text-[11.5px] font-bold transition-all cursor-pointer ${
                useNow
                  ? 'bg-[#1A64F0] text-white shadow-sm'
                  : 'text-[#475569] dark:text-slate-300'
              }`}
            >
              Now
            </button>
            <button
              type="button"
              onClick={() => setUseNow(false)}
              className={`px-3 py-1.5 rounded-[9px] text-[11.5px] font-bold transition-all cursor-pointer ${
                !useNow
                  ? 'bg-[#1A64F0] text-white shadow-sm'
                  : 'text-[#475569] dark:text-slate-300'
              }`}
            >
              Pick Slot
            </button>
          </div>
        </div>

        {/* Manual Day + Slot Picker */}
        {!useNow && (
          <div className="space-y-2.5 pt-1 border-t border-[#EDF3FC] dark:border-[#1E2E52]">
            <div className="grid grid-cols-5 gap-1.5">
              {ACTIVE_ROUTINE_DAYS.map((day) => {
                const active = selectedDay === day;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setSelectedDay(day)}
                    className={`py-2 rounded-[11px] text-[11.5px] font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1A64F0] text-white shadow-sm'
                        : 'bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {ACTIVE_DAY_SHORT[day]}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {ROUTINE_TIME_SLOTS.map((slot) => {
                const active = selectedSlot === slot.index;
                return (
                  <button
                    key={slot.index}
                    type="button"
                    onClick={() => setSelectedSlot(slot.index)}
                    className={`py-2 px-2 rounded-[11px] text-[11px] font-bold tabular-nums transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1A64F0] text-white shadow-sm'
                        : 'bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {slot.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Active / Regular Toggles */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setActiveOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-[10px] text-[11px] font-bold border transition-all cursor-pointer ${
              activeOnly
                ? 'bg-[#EBF3FF] dark:bg-[#192B52] border-[#1A64F0]/40 text-[#1A64F0] dark:text-[#60A5FA]'
                : 'bg-white dark:bg-[#0D162D] border-[#DCE8FA] dark:border-[#1E2E52] text-[#64748B] dark:text-slate-400'
            }`}
          >
            Active Only
          </button>
          <button
            type="button"
            onClick={() => setRegularOnly((v) => !v)}
            className={`px-3 py-1.5 rounded-[10px] text-[11px] font-bold border transition-all cursor-pointer ${
              regularOnly
                ? 'bg-[#EBF3FF] dark:bg-[#192B52] border-[#1A64F0]/40 text-[#1A64F0] dark:text-[#60A5FA]'
                : 'bg-white dark:bg-[#0D162D] border-[#DCE8FA] dark:border-[#1E2E52] text-[#64748B] dark:text-slate-400'
            }`}
          >
            Regular Only
          </button>
        </div>

        {/* Optional Research Field Filter */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedField('')}
            className={`px-2.5 py-1 rounded-[9px] text-[10.5px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
              selectedField === ''
                ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                : 'bg-[#F5F8FF] dark:bg-[#0D162D] border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
            }`}
          >
            All Fields
          </button>
          {chips.map((c) => {
            const active = selectedField === c.field;
            return (
              <button
                key={c.field}
                type="button"
                onClick={() => setSelectedField(active ? '' : c.field)}
                className={`px-2.5 py-1 rounded-[9px] text-[10.5px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                    : 'bg-[#F5F8FF] dark:bg-[#0D162D] border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                }`}
              >
                {c.field}
              </button>
            );
          })}
        </div>

        {!externalSearch && (
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <input
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Search name..."
              className="w-full h-9 pl-9 pr-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
          </div>
        )}
      </div>

      {/* Live Status Callout when using "Now" on break/weekend/off-hours */}
      {useNow && (result.isBreak || result.isOffDay || result.isOffHours) && (
        <div className="rounded-[15px] bg-[#EBF3FF] dark:bg-[#162749] border border-[#C9DFFE] dark:border-[#243E73] px-4 py-2.5 flex items-center gap-2.5">
          <Clock size={15} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
          <div className="min-w-0">
            <p className="text-[12px] font-extrabold text-[#0B1E5B] dark:text-white">
              {result.isBreak
                ? 'Break · 12:45–1:15 PM'
                : result.isOffDay
                  ? 'Weekend — No classes'
                  : 'Outside class hours'}
            </p>
            <p className="text-[11px] font-medium text-[#334155] dark:text-slate-300">
              Switch to Pick Slot to check class hours.
            </p>
          </div>
        </div>
      )}

      {/* Selected Slot Header Summary */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-[15px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] p-3 text-center">
          <p className="text-[18px] font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight">
            {result.free.length}
          </p>
          <p className="text-[10.5px] font-bold text-[#64748B] dark:text-slate-400 mt-0.5">
            Free
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowBusy((v) => !v)}
          className="rounded-[15px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] p-3 text-center hover:border-[#1A64F0]/50 transition-colors cursor-pointer"
        >
          <p className="text-[18px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] tabular-nums leading-tight">
            {result.busy.length}
          </p>
          <p className="text-[10.5px] font-bold text-[#64748B] dark:text-slate-400 mt-0.5">
            In Class
          </p>
        </button>
        <div className="rounded-[15px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] p-3 text-center">
          <p className="text-[18px] font-extrabold text-amber-600 dark:text-amber-400 tabular-nums leading-tight">
            {result.onLeave.length}
          </p>
          <p className="text-[10.5px] font-bold text-[#64748B] dark:text-slate-400 mt-0.5">
            Study Leave
          </p>
        </div>
      </div>

      {/* Free Teachers List */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white flex items-center gap-1.5">
            <CheckCircle2 size={15} className="text-emerald-600 dark:text-emerald-400" />
            Free Teachers
            {result.day && result.slot ? (
              <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
                · {ACTIVE_DAY_SHORT[result.day]} {result.slot.shortLabel}
              </span>
            ) : null}
          </h3>
          <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 tabular-nums">
            {result.free.length}
          </span>
        </div>

        {result.free.length === 0 ? (
          <div className="bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] rounded-[18px] p-6 text-center text-[12px] font-semibold text-[#64748B] dark:text-slate-400">
            No free teachers in this slot.
          </div>
        ) : (
          <div className="space-y-2">
            {result.free.map((entry) => (
              <motion.button
                key={entry.profile.id}
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={() => onSelectTeacher(entry.profile.id)}
                className="w-full text-left bg-white dark:bg-[#111B33] border border-[#E2ECFA] dark:border-[#1E2E52] hover:border-[#1A64F0]/50 rounded-[18px] p-3.5 flex items-center gap-3 shadow-[0_4px_14px_-8px_rgba(15,23,42,0.12)] transition-all cursor-pointer"
              >
                <FacultyAvatar
                  name={entry.profile.name}
                  photoUrl={entry.profile.photo_url}
                  hasRealPhoto={entry.profile.has_real_photo}
                  size="md"
                />
                <div className="flex-1 min-w-0">
                  <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                    {entry.profile.name}
                  </h4>
                  <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA] truncate mt-0.5">
                    {entry.profile.designation}
                  </p>
                  <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5 tabular-nums">
                    {entry.nextClassToday
                      ? `Next: ${entry.nextClassToday.code} · ${entry.nextClassToday.time}`
                      : entry.classesOnSelectedDay > 0
                        ? 'Done today'
                        : `${result.day ? `Off ${ACTIVE_DAY_SHORT[result.day]} · ` : ''}${entry.totalWeeklyClasses}/wk`}
                  </p>
                </div>
                <ChevronRight size={16} className="text-[#94A3B8] shrink-0" />
              </motion.button>
            ))}
          </div>
        )}
      </section>

      {/* Busy / In Class Toggle Section */}
      {result.busy.length > 0 && (
        <section className="space-y-2.5">
          <button
            type="button"
            onClick={() => setShowBusy((v) => !v)}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-[14px] bg-[#EBF3FF] dark:bg-[#152445] border border-[#CFE0FF] dark:border-[#243E73] text-[12.5px] font-extrabold text-[#1142B8] dark:text-[#93C5FD] cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <CalendarDays size={14} /> In Class ({result.busy.length})
            </span>
            <span className="text-[11px] font-bold">{showBusy ? 'Hide' : 'Show'}</span>
          </button>

          {showBusy && (
            <div className="space-y-2">
              {result.busy.map(({ profile, classes }) => {
                const c = classes[0];
                return (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => onSelectTeacher(profile.id)}
                    className="w-full text-left bg-white dark:bg-[#111B33] border border-[#E2ECFA] dark:border-[#1E2E52] rounded-[16px] p-3 flex items-center gap-3 cursor-pointer"
                  >
                    <FacultyAvatar
                      name={profile.name}
                      photoUrl={profile.photo_url}
                      hasRealPhoto={profile.has_real_photo}
                      size="sm"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-bold text-[#0F172A] dark:text-white truncate">
                        {profile.name}
                      </p>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                        {c.code} · Room {c.room || 'TBA'} · {c.semester} Sem{c.section ? ` (${c.section})` : ''}
                      </p>
                    </div>
                    <ChevronRight size={15} className="text-[#94A3B8] shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Study Leave & No Routine Info when Active Only is turned off */}
      {!activeOnly && result.onLeave.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-[12px] font-extrabold text-amber-700 dark:text-amber-300 flex items-center gap-1.5 px-0.5">
            <AlertCircle size={14} /> Study Leave ({result.onLeave.length})
          </h3>
          <div className="space-y-1.5">
            {result.onLeave.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelectTeacher(f.id)}
                className="w-full text-left bg-amber-50/60 dark:bg-amber-500/8 border border-amber-200/80 dark:border-amber-500/25 rounded-[14px] px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="text-[12.5px] font-bold text-[#0F172A] dark:text-white truncate">
                  {f.name}
                </span>
                <span className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                  Study Leave
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!activeOnly && result.noRoutine.length > 0 && (
        <div className="rounded-[15px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#E2ECFA] dark:border-[#1E2E52] px-4 py-3 flex items-center gap-2">
          <BookOpen size={14} className="text-[#64748B] shrink-0" />
          <p className="text-[11px] font-medium text-[#475569] dark:text-slate-300">
            {result.noRoutine.length} faculty have no classes this term.
          </p>
        </div>
      )}
    </div>
  );
}
