/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  Mail,
  Phone,
  Copy,
  ExternalLink,
  Bookmark,
  BookmarkCheck,
  GraduationCap,
  CalendarClock,
  BookOpen,
  Search,
  CheckCircle2,
  Clock,
  FileText,
  MapPin,
  Users,
} from 'lucide-react';
import { FacultyAvatar } from '../components/faculty/FacultyAvatar';
import {
  ACTIVE_DAY_SHORT,
  ACTIVE_ROUTINE_DAYS,
  ROUTINE_TIME_SLOTS,
  buildThesisEmailTemplate,
  getAllFaculty,
  getFacultyById,
  getShortlistedFacultyIds,
  getTeacherLiveStatus,
  getTeacherSchedule,
  toggleFacultyShortlist,
} from '../services/facultyService';
import { getCurrentRoutineData } from '../services/routineService';
import { useAuth } from '../context/AuthContext';
import { copyTextToClipboard } from '../utils/clipboard';
import { isValidSafeExternalUrl } from '../utils/academicUtils';
import { showToast } from '../components/Toast';
import type { TeacherClassEntry } from '../types/faculty';

interface TeacherProfileScreenProps {
  teacherId: string;
  onBack: () => void;
}

const PUB_PAGE_SIZE = 20;

export function TeacherProfileScreen({ teacherId, onBack }: TeacherProfileScreenProps) {
  const { user } = useAuth();
  const [shortlistedIds, setShortlistedIds] = useState<string[]>(() => getShortlistedFacultyIds());
  const [selectedCell, setSelectedCell] = useState<TeacherClassEntry | null>(null);
  const [pubSearch, setPubSearch] = useState('');
  const [pubTypeFilter, setPubTypeFilter] = useState('All');
  const [visiblePubCount, setVisiblePubCount] = useState(PUB_PAGE_SIZE);
  const [activeSection, setActiveSection] = useState<'overview' | 'schedule' | 'publications'>(
    'overview'
  );

  const profile = useMemo(() => {
    return getFacultyById(teacherId, getAllFaculty(), getCurrentRoutineData());
  }, [teacherId]);

  const schedule = useMemo(() => {
    if (!profile) return null;
    return getTeacherSchedule(profile.id, getCurrentRoutineData(), getAllFaculty());
  }, [profile]);

  const liveStatus = useMemo(() => {
    if (!profile) return null;
    return getTeacherLiveStatus(profile.id, getCurrentRoutineData(), getAllFaculty());
  }, [profile]);

  const isShortlisted = profile ? shortlistedIds.includes(profile.id) : false;

  const publicationTypes = useMemo(() => {
    if (!profile?.publications?.length) return ['All'];
    const types = new Set(profile.publications.map((p) => p.type || 'Publication'));
    return ['All', ...Array.from(types)];
  }, [profile]);

  const filteredPubs = useMemo(() => {
    if (!profile?.publications?.length) return [];
    const q = pubSearch.trim().toLowerCase();
    return profile.publications.filter((p) => {
      if (pubTypeFilter !== 'All' && (p.type || 'Publication') !== pubTypeFilter) return false;
      if (!q) return true;
      return `${p.title} ${p.citation} ${p.published_date} ${(p.fields || []).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [profile, pubSearch, pubTypeFilter]);

  const shownPubs = filteredPubs.slice(0, visiblePubCount);

  const handleToggleShortlist = () => {
    if (!profile) return;
    const res = toggleFacultyShortlist(profile.id);
    setShortlistedIds(res.ids);
    showToast(
      res.saved ? 'Saved to your thesis shortlist' : 'Removed from shortlist',
      res.saved ? 'success' : 'info'
    );
  };

  const handleCopy = async (value: string, label: string) => {
    const ok = await copyTextToClipboard(value);
    showToast(ok ? `Copied ${label}` : `Could not copy ${label}`, ok ? 'success' : 'error');
  };

  const handleCopyThesisEmail = async () => {
    if (!profile) return;
    const template = buildThesisEmailTemplate(profile, {
      fullName: user?.fullName,
      studentId: user?.studentId,
      semester: user?.semester,
    });
    const ok = await copyTextToClipboard(template);
    showToast(
      ok ? 'Thesis email copied' : 'Copy failed',
      ok ? 'success' : 'error'
    );
  };

  if (!profile || !schedule || !liveStatus) {
    return (
      <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll">
        <header className="px-5 safe-top-header ax-brand-header text-white flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-[13px] bg-white/15 border border-white/25 flex items-center justify-center text-white cursor-pointer"
            aria-label="Go back"
          >
            <ChevronLeft size={20} />
          </button>
          <h1 className="text-[18px] font-extrabold">Faculty Profile</h1>
        </header>
        <div className="p-6 text-center">
          <div className="ax-card rounded-[22px] p-8">
            <p className="text-[14px] font-bold text-[#0F172A] dark:text-white">
              Teacher profile not found
            </p>
            <button
              type="button"
              onClick={onBack}
              className="mt-4 px-4 py-2 rounded-xl bg-[#1A64F0] text-white text-[12px] font-bold cursor-pointer"
            >
              Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  const fieldEntries = Object.entries(profile.field_counts || {}).sort((a, b) => b[1] - a[1]);
  const pubTypeEntries = Object.entries(profile.publication_types || {}).sort((a, b) => b[1] - a[1]);

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Brand-Blue Hero Profile Header */}
      <header className="px-5 safe-top-header pb-6 ax-brand-header text-white relative overflow-hidden">
        <img
          src="/assets/aistudio/aa_f666e7be.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-[center_62%] opacity-[0.26] mix-blend-luminosity"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#0E3DA8]/50 via-transparent to-[#051B5C]/60"
        />

        <div className="relative z-10">
          <div className="flex items-center justify-between gap-3 mb-5">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
              aria-label="Go back"
            >
              <ChevronLeft size={20} strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={handleToggleShortlist}
              className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
              aria-label={isShortlisted ? 'Remove from shortlist' : 'Save to thesis shortlist'}
              title={isShortlisted ? 'Saved' : 'Save'}
            >
              {isShortlisted ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
            </button>
          </div>

          <div className="flex items-start gap-4">
            <FacultyAvatar
              name={profile.name}
              photoUrl={profile.photo_url}
              hasRealPhoto={profile.has_real_photo}
              size="xl"
              variant="brand"
            />
            <div className="flex-1 min-w-0">
              <h1 className="text-[19px] font-extrabold text-white tracking-tight leading-snug">
                {profile.name}
              </h1>
              <p className="text-[12.5px] font-bold text-blue-100 mt-0.5">
                {profile.designation}
              </p>
              <p className="text-[11px] font-medium text-blue-100/85 mt-1">
                {profile.isExternal
                  ? 'Visiting Faculty'
                  : `${profile.faculty_type}${
                      profile.status === 'On Study Leave' ? ' · Study Leave' : ''
                    }`}
              </p>
              {profile.degree && (
                <p className="text-[11px] font-medium text-blue-50/90 mt-1.5 leading-snug">
                  {profile.degree}
                </p>
              )}
            </div>
          </div>

          {/* Summary Stat Strip inside Brand Header */}
          <div className="grid grid-cols-3 gap-2 mt-5">
            <div className="rounded-[14px] bg-white/14 border border-white/20 px-3 py-2 text-center backdrop-blur-[2px]">
              <p className="text-[16px] font-extrabold tabular-nums leading-tight">
                {schedule.totalWeeklyClasses}
              </p>
              <p className="text-[10px] font-semibold text-blue-100/90 mt-0.5">Classes</p>
            </div>
            <div className="rounded-[14px] bg-white/14 border border-white/20 px-3 py-2 text-center backdrop-blur-[2px]">
              <p className="text-[16px] font-extrabold tabular-nums leading-tight">
                {schedule.totalFreeSlots}
              </p>
              <p className="text-[10px] font-semibold text-blue-100/90 mt-0.5">Free</p>
            </div>
            <div className="rounded-[14px] bg-white/14 border border-white/20 px-3 py-2 text-center backdrop-blur-[2px]">
              <p className="text-[16px] font-extrabold tabular-nums leading-tight">
                {profile.publication_count}
              </p>
              <p className="text-[10px] font-semibold text-blue-100/90 mt-0.5">Papers</p>
            </div>
          </div>
        </div>
      </header>

      <main className="px-5 pt-4 pb-8 space-y-4">
        {/* Live Status Strip */}
        <div
          className={`rounded-[16px] border px-4 py-2.5 flex items-center gap-2.5 ${
            liveStatus.state === 'free'
              ? 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : liveStatus.state === 'in_class'
                ? 'bg-[#EBF3FF] dark:bg-[#192B52] border-[#C9DFFE] dark:border-[#2B4985] text-[#1142B8] dark:text-[#93C5FD]'
                : liveStatus.state === 'on_leave'
                  ? 'bg-amber-50 dark:bg-amber-500/12 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
                  : 'bg-white dark:bg-[#111B33] border-[#DCE8FA] dark:border-[#1E2E52] text-[#334155] dark:text-slate-200'
          }`}
        >
          {liveStatus.state === 'free' ? (
            <CheckCircle2 size={17} className="shrink-0" />
          ) : (
            <Clock size={17} className="shrink-0" />
          )}
          <p className="text-[12.5px] font-extrabold leading-tight truncate">
            {liveStatus.headline}
            {liveStatus.detail ? (
              <span className="font-semibold opacity-80"> · {liveStatus.detail}</span>
            ) : null}
          </p>
        </div>

        {/* Section Tabs */}
        <div className="bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[15px] grid grid-cols-3 gap-1 border border-[#DCE8FA] dark:border-[#1E2E52]">
          {(
            [
              { id: 'overview', label: 'Overview', icon: GraduationCap },
              { id: 'schedule', label: 'Schedule', icon: CalendarClock },
              { id: 'publications', label: `Papers (${profile.publication_count})`, icon: BookOpen },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                className={`relative py-2 rounded-[11px] text-[11.5px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="teacherProfileTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-[11px] bg-[#1A64F0] shadow-sm"
                  />
                )}
                <Icon size={13} className="relative z-10 shrink-0" />
                <span className="relative z-10 truncate">{label}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          {activeSection === 'overview' && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {/* Contact Card */}
              <div className="ax-card rounded-[20px] p-4 space-y-3">
                <h2 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                  Contact
                </h2>

                <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[13px] bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52]">
                  <div className="flex items-center gap-2 min-w-0 text-[12px] font-semibold text-[#1E293B] dark:text-slate-200">
                    <Mail size={14} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                    <span className="truncate">{profile.email || 'No email'}</span>
                  </div>
                  {profile.email && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopy(profile.email, 'email')}
                        className="p-1.5 rounded-lg bg-white dark:bg-[#13203E] border border-[#DCE8FA] dark:border-[#243E73] text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                        title="Copy email"
                      >
                        <Copy size={12} />
                      </button>
                      <a
                        href={`mailto:${profile.email}`}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1A64F0] text-white text-[11px] font-bold"
                      >
                        Email
                      </a>
                    </div>
                  )}
                </div>

                {(() => {
                  const phoneList =
                    profile.phones && profile.phones.length > 0
                      ? profile.phones
                      : profile.phone
                        ? [profile.phone]
                        : [];
                  if (phoneList.length === 0) return null;
                  return (
                    <div className="space-y-2">
                      {phoneList.map((phoneNumber) => (
                        <div
                          key={phoneNumber}
                          className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[13px] bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52]"
                        >
                          <div className="flex items-center gap-2 min-w-0 text-[12px] font-semibold text-[#1E293B] dark:text-slate-200 tabular-nums">
                            <Phone size={14} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                            <span className="truncate">{phoneNumber}</span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleCopy(phoneNumber, 'phone number')}
                              className="p-1.5 rounded-lg bg-white dark:bg-[#13203E] border border-[#DCE8FA] dark:border-[#243E73] text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                              title="Copy phone number"
                            >
                              <Copy size={12} />
                            </button>
                            <a
                              href={`tel:${phoneNumber.replace(/[^+\d]/g, '')}`}
                              className="px-2.5 py-1.5 rounded-lg bg-[#1A64F0] text-white text-[11px] font-bold"
                            >
                              Call
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}

                {/* External Links */}
                {(isValidSafeExternalUrl(profile.google_scholar) ||
                  isValidSafeExternalUrl(profile.orcid) ||
                  isValidSafeExternalUrl(profile.profile_url)) && (
                  <div className="flex flex-wrap gap-2">
                    {isValidSafeExternalUrl(profile.google_scholar) && (
                      <a
                        href={profile.google_scholar}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[11px] bg-[#EBF3FF] dark:bg-[#192B52] border border-[#C9DFFE] dark:border-[#243E73] text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#DDEBFF] transition-colors"
                      >
                        Scholar <ExternalLink size={12} />
                      </a>
                    )}
                    {isValidSafeExternalUrl(profile.orcid) && (
                      <a
                        href={profile.orcid}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[11px] bg-[#EBF3FF] dark:bg-[#192B52] border border-[#C9DFFE] dark:border-[#243E73] text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#DDEBFF] transition-colors"
                      >
                        ORCID <ExternalLink size={12} />
                      </a>
                    )}
                    {isValidSafeExternalUrl(profile.profile_url) && (
                      <a
                        href={profile.profile_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[11px] bg-[#EBF3FF] dark:bg-[#192B52] border border-[#C9DFFE] dark:border-[#243E73] text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#DDEBFF] transition-colors"
                      >
                        VU Profile <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                )}

                {!profile.isExternal && (
                  <button
                    type="button"
                    onClick={handleCopyThesisEmail}
                    className="w-full h-10 rounded-[13px] bg-[#1A64F0] hover:bg-[#1554CC] text-white text-[12px] font-extrabold flex items-center justify-center gap-2 shadow-[0_6px_16px_-6px_rgba(26,100,240,0.55)] active:scale-[0.985] transition-all cursor-pointer"
                  >
                    <Copy size={13} /> Copy Thesis Email
                  </button>
                )}
              </div>

              {/* Research Areas */}
              {fieldEntries.length > 0 && (
                <div className="ax-card rounded-[20px] p-4 space-y-3">
                  <h2 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                    Research Areas
                  </h2>
                  <div className="space-y-2">
                    {fieldEntries.slice(0, 8).map(([field, count]) => {
                      const maxCount = fieldEntries[0]?.[1] || 1;
                      const pct = Math.max(10, Math.round((count / maxCount) * 100));
                      return (
                        <div key={field} className="space-y-1">
                          <div className="flex items-center justify-between text-[11.5px] font-semibold">
                            <span className="text-[#1E293B] dark:text-slate-200 truncate pr-2">
                              {field}
                            </span>
                            <span className="text-[#1A64F0] dark:text-[#60A5FA] font-bold tabular-nums shrink-0">
                              {count}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#EDF3FC] dark:bg-[#17264A] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {pubTypeEntries.length > 0 && (
                    <div className="pt-3 border-t border-[#EDF3FC] dark:border-[#1E2E52] flex flex-wrap gap-x-4 gap-y-1.5 text-[11.5px]">
                      {pubTypeEntries.map(([type, count]) => (
                        <span key={type} className="font-semibold text-[#475569] dark:text-slate-300">
                          {type}: <strong className="text-[#0F172A] dark:text-white tabular-nums">{count}</strong>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Free Today */}
              {liveStatus.freeSlotsToday.length > 0 && (
                <div className="ax-card rounded-[20px] p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                      Free Today
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveSection('schedule')}
                      className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                    >
                      Schedule
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {liveStatus.freeSlotsToday.map((s) => (
                      <div
                        key={s.index}
                        className="px-2.5 py-2 rounded-[11px] bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-center text-[11px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums"
                      >
                        {s.shortLabel}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {activeSection === 'schedule' && (
            <motion.div
              key="schedule"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              <div className="ax-card rounded-[20px] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                    Weekly Schedule
                  </h2>
                  <div className="flex items-center gap-2.5 text-[10.5px] font-bold">
                    <span className="flex items-center gap-1 text-[#1A64F0] dark:text-[#60A5FA]">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#1A64F0]" /> Class
                    </span>
                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-100 border border-emerald-400 dark:bg-emerald-500/20" /> Free
                    </span>
                  </div>
                </div>

                {profile.status === 'On Study Leave' ? (
                  <p className="text-[12px] font-semibold text-amber-700 dark:text-amber-300 py-4 text-center">
                    On study leave (Summer 2026)
                  </p>
                ) : (
                  <div className="overflow-x-auto -mx-1 px-1 pb-1">
                    <table className="w-full min-w-[360px] border-separate border-spacing-1">
                      <thead>
                        <tr>
                          <th className="text-[10px] font-bold text-[#64748B] dark:text-slate-400 text-left pr-1 pb-1 w-14">
                            Slot
                          </th>
                          {ACTIVE_ROUTINE_DAYS.map((day) => (
                            <th
                              key={day}
                              className="text-[10.5px] font-extrabold text-[#0F172A] dark:text-white pb-1 text-center"
                            >
                              {ACTIVE_DAY_SHORT[day]}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {ROUTINE_TIME_SLOTS.map((slot) => (
                          <tr key={slot.index}>
                            <td className="text-[9.5px] font-bold text-[#64748B] dark:text-slate-400 tabular-nums whitespace-nowrap pr-1">
                              {slot.shortLabel}
                            </td>
                            {ACTIVE_ROUTINE_DAYS.map((day) => {
                              const entries = schedule.slotGrid[day][slot.index];
                              const cls = entries[0];
                              const isSelected =
                                selectedCell &&
                                selectedCell.day === day &&
                                selectedCell.slotIndex === slot.index &&
                                cls?.code === selectedCell.code;

                              if (!cls) {
                                return (
                                  <td key={day}>
                                    <div className="h-11 rounded-[9px] bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 flex items-center justify-center text-[9.5px] font-bold text-emerald-700/80 dark:text-emerald-300/80">
                                      Free
                                    </div>
                                  </td>
                                );
                              }

                              return (
                                <td key={day}>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCell(cls)}
                                    className={`w-full h-11 rounded-[9px] px-1 flex flex-col items-center justify-center text-white transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#0B3AA6] ring-2 ring-[#60A5FA]'
                                        : 'bg-[#1A64F0] hover:bg-[#1554CC]'
                                    }`}
                                  >
                                    <span className="text-[9px] font-extrabold leading-tight truncate max-w-full">
                                      {cls.code}
                                    </span>
                                    <span className="text-[8.5px] font-medium text-blue-100 leading-tight truncate max-w-full">
                                      {cls.room || 'TBA'}
                                    </span>
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {selectedCell && (
                  <div className="rounded-[14px] bg-[#EBF3FF] dark:bg-[#162749] border border-[#C9DFFE] dark:border-[#243E73] p-3.5 space-y-1">
                    <p className="text-[13px] font-extrabold text-[#0B1E5B] dark:text-white">
                      {selectedCell.title || selectedCell.code}{' '}
                      <span className="text-[#1A64F0] dark:text-[#60A5FA]">({selectedCell.code})</span>
                    </p>
                    <p className="text-[11.5px] font-semibold text-[#334155] dark:text-slate-300 tabular-nums">
                      {selectedCell.day} · {selectedCell.time} – {selectedCell.endTime}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-[#475569] dark:text-slate-300 pt-0.5">
                      <span className="flex items-center gap-1">
                        <MapPin size={12} className="text-[#1A64F0] dark:text-[#60A5FA]" /> Room {selectedCell.room || 'TBA'}
                      </span>
                      <span>
                        {selectedCell.semester} Sem{selectedCell.section ? ` · Sec ${selectedCell.section}` : ''}
                      </span>
                      {selectedCell.coTeacher && (
                        <span className="flex items-center gap-1">
                          <Users size={12} className="text-[#1A64F0] dark:text-[#60A5FA]" /> Co: {selectedCell.coTeacher}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400">
                  Break: 12:45–1:15 PM
                </p>
              </div>
            </motion.div>
          )}

          {activeSection === 'publications' && (
            <motion.div
              key="publications"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="space-y-3"
            >
              {profile.publications.length === 0 ? (
                <div className="ax-card rounded-[20px] p-8 text-center">
                  <FileText size={28} className="mx-auto text-[#94A3B8] mb-2" />
                  <p className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                    No publications
                  </p>
                  {isValidSafeExternalUrl(profile.publication_section_url) && (
                    <a
                      href={profile.publication_section_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 mt-3 text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA]"
                    >
                      VU Profile <ExternalLink size={12} />
                    </a>
                  )}
                </div>
              ) : (
                <>
                  {/* Search & Type Filter */}
                  <div className="ax-card rounded-[18px] p-3.5 space-y-2.5">
                    <div className="relative">
                      <Search
                        size={15}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                      />
                      <input
                        value={pubSearch}
                        onChange={(e) => {
                          setPubSearch(e.target.value);
                          setVisiblePubCount(PUB_PAGE_SIZE);
                        }}
                        placeholder="Search papers..."
                        className="w-full h-10 pl-9 pr-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                      {publicationTypes.map((type) => {
                        const active = pubTypeFilter === type;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => {
                              setPubTypeFilter(type);
                              setVisiblePubCount(PUB_PAGE_SIZE);
                            }}
                            className={`px-3 py-1.5 rounded-[10px] text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1A64F0] text-white'
                                : 'bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                            }`}
                          >
                            {type}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 px-0.5 tabular-nums">
                    {shownPubs.length} / {filteredPubs.length}
                  </p>

                  <div className="space-y-2.5">
                    {shownPubs.map((pub, idx) => (
                      <article
                        key={`${pub.title}-${idx}`}
                        className="ax-card clay-hover rounded-[18px] p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[10.5px] font-extrabold uppercase tracking-wide text-[#1A64F0] dark:text-[#60A5FA]">
                            {pub.type || 'Publication'}
                            {pub.published_date ? ` · ${pub.published_date}` : ''}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {pub.citation && (
                              <button
                                type="button"
                                onClick={() => handleCopy(pub.citation, 'citation')}
                                className="p-1.5 rounded-lg bg-[#F5F8FF] dark:bg-[#182747] border border-[#E2ECFA] dark:border-[#243E73] text-[#475569] dark:text-slate-300 hover:text-[#1A64F0] cursor-pointer"
                                title="Copy citation"
                              >
                                <Copy size={12} />
                              </button>
                            )}
                            {isValidSafeExternalUrl(pub.external_link) && (
                              <a
                                href={pub.external_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-lg bg-[#EBF3FF] dark:bg-[#192B52] border border-[#C9DFFE] dark:border-[#243E73] text-[#1A64F0] dark:text-[#60A5FA]"
                                title="Open publication link"
                              >
                                <ExternalLink size={12} />
                              </a>
                            )}
                          </div>
                        </div>

                        <h3 className="text-[13.5px] font-bold text-[#0F172A] dark:text-white leading-snug">
                          {pub.title}
                        </h3>

                        {pub.citation && (
                          <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 leading-relaxed line-clamp-3">
                            {pub.citation}
                          </p>
                        )}

                        {pub.fields && pub.fields.length > 0 && (
                          <p className="text-[10.5px] font-semibold text-[#1A64F0]/90 dark:text-[#93C5FD]">
                            {pub.fields.slice(0, 3).join(' · ')}
                          </p>
                        )}
                      </article>
                    ))}
                  </div>

                  {shownPubs.length < filteredPubs.length && (
                    <button
                      type="button"
                      onClick={() => setVisiblePubCount((c) => c + PUB_PAGE_SIZE)}
                      className="w-full h-11 rounded-[14px] bg-[#EBF3FF] dark:bg-[#182747] border border-[#C9DFFE] dark:border-[#243E73] text-[#1A64F0] dark:text-[#60A5FA] text-[12.5px] font-extrabold hover:bg-[#DDEBFF] transition-colors cursor-pointer"
                    >
                      Load more ({filteredPubs.length - shownPubs.length})
                    </button>
                  )}
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}
