/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Mail,
  Phone,
  Copy,
  GraduationCap,
  X,
  UploadCloud,
  Clock,
  Users,
  ExternalLink,
  BookOpen,
  Cloud,
  Bookmark,
  FlaskConical,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { showToast } from '../components/Toast';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';
import { isValidSafeExternalUrl } from '../utils/academicUtils';
import { FacultyAvatar } from '../components/faculty/FacultyAvatar';
import { FreeTeachersFinder } from '../components/faculty/FreeTeachersFinder';
import {
  getAllFaculty,
  getAllOfficers,
  getResearchFilterChips,
  getShortlistedFacultyIds,
  getTeacherLiveStatus,
} from '../services/facultyService';
import { getCurrentRoutineData } from '../services/routineService';
import {
  getCommonDataSourceState,
  hydrateCommonAcademicData,
  publishCommonDataToFirestore,
} from '../services/commonAcademicSyncService';
import type { CommonDataSourceState, DepartmentOfficer, FacultyProfile } from '../types/faculty';

export type DirectoryTab = 'faculty' | 'free' | 'officers';

interface CampusDirectoryProps {
  onBack: () => void;
  initialTab?: DirectoryTab;
  onOpenTeacherProfile: (teacherId: string) => void;
}

type FacultyCategoryFilter = 'all' | 'regular' | 'adjunct' | 'leave' | 'shortlist';

export function CampusDirectory({
  onBack,
  initialTab = 'faculty',
  onOpenTeacherProfile,
}: CampusDirectoryProps) {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes('Admin'));

  const [tab, setTab] = useState<DirectoryTab>(initialTab);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FacultyCategoryFilter>('all');
  const [selectedField, setSelectedField] = useState('');
  const [shortlistedIds, setShortlistedIds] = useState<string[]>(() => getShortlistedFacultyIds());

  // Synced VU CSE faculty & officers state (instant bundled fallback)
  const [facultyList, setFacultyList] = useState<FacultyProfile[]>(() => getAllFaculty());
  const [officersList, setOfficersList] = useState<DepartmentOfficer[]>(() => getAllOfficers());
  const [sourceState, setSourceState] = useState<CommonDataSourceState>(() =>
    getCommonDataSourceState()
  );
  const [isPublishingCommon, setIsPublishingCommon] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Refresh shortlist when returning to directory
  useEffect(() => {
    setShortlistedIds(getShortlistedFacultyIds());
  }, [tab]);

  // One-time read-only cloud hydration for common faculty/officers/routine (10 min cache)
  useEffect(() => {
    let active = true;
    hydrateCommonAcademicData().then((state) => {
      if (!active) return;
      setSourceState(state);
      setFacultyList([...getAllFaculty()]);
      setOfficersList([...getAllOfficers()]);
    });
    return () => {
      active = false;
    };
  }, []);

  const researchChips = useMemo(() => getResearchFilterChips(), [facultyList]);
  const routineData = useMemo(() => getCurrentRoutineData(), [sourceState]);

  const filteredFaculty = useMemo(() => {
    const q = search.trim().toLowerCase();
    return facultyList.filter((f) => {
      if (categoryFilter === 'regular' && f.faculty_type !== 'Regular') return false;
      if (categoryFilter === 'adjunct' && f.faculty_type !== 'Adjunct') return false;
      if (categoryFilter === 'leave' && f.status !== 'On Study Leave') return false;
      if (categoryFilter === 'shortlist' && !shortlistedIds.includes(f.id)) return false;
      if (selectedField && !(f.research_fields || []).includes(selectedField)) return false;
      if (!q) return true;
      const phones = (f.phones?.length ? f.phones : f.phone ? [f.phone] : []).join(' ');
      return `${f.name} ${f.designation} ${f.degree} ${f.email} ${phones} ${(f.research_fields || []).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [facultyList, categoryFilter, selectedField, shortlistedIds, search]);

  const filteredOfficers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return officersList;
    return officersList.filter((o) => {
      const phones = (o.phones?.length ? o.phones : o.phone ? [o.phone] : []).join(' ');
      const labs = (o.labs || []).map((l) => `${l.shortName} ${l.fullName} ${l.room}`).join(' ');
      return `${o.name} ${o.designation} ${o.degree} ${o.email} ${phones} ${labs} ${(o.officer_roles || []).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [officersList, search]);

  const handlePublishCommonData = async () => {
    if (!isAdmin || !user?.id || isPublishingCommon) return;
    setIsPublishingCommon(true);
    try {
      const res = await publishCommonDataToFirestore(user.id, user.fullName);
      setSourceState(getCommonDataSourceState());
      showToast(
        `Synced ${res.facultyCount} faculty, ${res.officerCount} officers & ${res.semesterCount} semesters`,
        'success'
      );
    } catch (err) {
      console.error('Publish common academic data error:', err);
      showToast('Sync failed. Check Admin access.', 'error');
    } finally {
      setIsPublishingCommon(false);
    }
  };

  const copyText = async (value: string, label: string) => {
    const ok = await copyTextToClipboard(value);
    showToast(ok ? `Copied ${label}` : 'Could not copy to clipboard.', ok ? 'success' : 'error');
  };

  const regularCount = useMemo(
    () => facultyList.filter((f) => f.faculty_type === 'Regular').length,
    [facultyList]
  );
  const adjunctCount = useMemo(
    () => facultyList.filter((f) => f.faculty_type === 'Adjunct').length,
    [facultyList]
  );
  const leaveCount = useMemo(
    () => facultyList.filter((f) => f.status === 'On Study Leave').length,
    [facultyList]
  );

  const cloudAllSynced =
    sourceState.facultySource === 'cloud' &&
    sourceState.officersSource === 'cloud' &&
    sourceState.routineSource === 'cloud';

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go Back"
            className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Faculty &amp; Campus
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate tabular-nums">
              {facultyList.length} Faculty · {officersList.length} Officers
            </p>
          </div>
        </div>
      </header>

      <div className="p-5 space-y-4">
        {!search.trim() && tab === 'faculty' && (
          <PageFeatureBanner banner={PAGE_BANNERS.directory} />
        )}

        {/* Admin Cloud Sync Bar */}
        {isAdmin && (tab === 'faculty' || tab === 'officers') && (
          <div className="bg-[#EBF3FF] dark:bg-[#132446] border border-[#C6DDFF] dark:border-[#243E73] rounded-[18px] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-extrabold text-[#0B1E5B] dark:text-white flex items-center gap-1.5">
                <Cloud size={14} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                {cloudAllSynced ? 'Cloud Synced' : 'Publish to Cloud'}
              </p>
              <p className="text-[10.5px] font-medium text-[#334155] dark:text-slate-300 mt-0.5 tabular-nums">
                {facultyList.length} faculty · {officersList.length} officers · 8 semesters
              </p>
            </div>
            <button
              type="button"
              onClick={handlePublishCommonData}
              disabled={isPublishingCommon}
              className="px-3 py-2 rounded-[11px] bg-[#1A64F0] hover:bg-[#1554CC] text-white text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 disabled:opacity-55 cursor-pointer"
            >
              <UploadCloud size={13} />
              {isPublishingCommon ? 'Syncing...' : cloudAllSynced ? 'Re-sync' : 'Publish'}
            </button>
          </div>
        )}

        {/* Primary 3-Tab Bar */}
        <div className="bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[15px] grid grid-cols-3 gap-1 border border-[#DCE8FA] dark:border-[#1E2E52]">
          {(
            [
              { id: 'faculty', label: 'Faculty', icon: GraduationCap },
              { id: 'free', label: 'Free Now', icon: Clock },
              { id: 'officers', label: 'Officers', icon: Users },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative py-2 rounded-[11px] text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="directoryPrimaryTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-[11px] bg-[#1A64F0] shadow-sm"
                  />
                )}
                <Icon size={14} className="relative z-10" />
                <span className="relative z-10 leading-tight">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Shared Search Bar (except Free Now which has its own compact controls) */}
        {tab !== 'free' && (
          <div className="relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'faculty' ? 'Search faculty...' : 'Search officers...'}
              className="w-full ax-input rounded-[14px] py-3 pl-11 pr-9 text-[12.5px] font-semibold"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>
        )}

        {/* TAB 1: FULL 71 FACULTY DIRECTORY */}
        {tab === 'faculty' && (
          <div className="space-y-3.5">
            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'all', label: `All (${facultyList.length})` },
                  { id: 'regular', label: `Regular (${regularCount})` },
                  { id: 'adjunct', label: `Adjunct (${adjunctCount})` },
                  { id: 'leave', label: `Study Leave (${leaveCount})` },
                  { id: 'shortlist', label: `Saved (${shortlistedIds.length})` },
                ] as const
              ).map((opt) => {
                const active = categoryFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCategoryFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-[10px] text-[11px] font-bold whitespace-nowrap border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1A64F0] text-white border-[#1A64F0] shadow-sm'
                        : 'bg-white dark:bg-[#111B33] border-[#DCE8FA] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* 11 Research Field Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedField('')}
                className={`px-2.5 py-1 rounded-[9px] text-[10.5px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  selectedField === ''
                    ? 'bg-[#0B1E5B] text-white border-[#0B1E5B] dark:bg-[#2B7BFF] dark:border-[#2B7BFF]'
                    : 'bg-[#F5F8FF] dark:bg-[#0D162D] border-[#E2ECFA] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                }`}
              >
                All Fields
              </button>
              {researchChips.map((chip) => {
                const active = selectedField === chip.field;
                return (
                  <button
                    key={chip.field}
                    type="button"
                    onClick={() => setSelectedField(active ? '' : chip.field)}
                    className={`px-2.5 py-1 rounded-[9px] text-[10.5px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0B1E5B] text-white border-[#0B1E5B] dark:bg-[#2B7BFF] dark:border-[#2B7BFF]'
                        : 'bg-[#F5F8FF] dark:bg-[#0D162D] border-[#E2ECFA] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {chip.field} ({chip.faculty_count})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between px-0.5">
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
                {filteredFaculty.length} faculty
              </p>
              {(selectedField || categoryFilter !== 'all' || search.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedField('');
                    setCategoryFilter('all');
                    setSearch('');
                  }}
                  className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {filteredFaculty.length === 0 ? (
              <div className="ax-card p-8 rounded-[20px] text-center text-[12.5px] font-semibold text-[#64748B] dark:text-slate-400">
                No matching faculty.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredFaculty.map((f) => {
                  const live = getTeacherLiveStatus(f.id, routineData, facultyList);
                  const isSaved = shortlistedIds.includes(f.id);
                  const statusTone =
                    live.state === 'free'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : live.state === 'in_class'
                        ? 'text-[#1A64F0] dark:text-[#60A5FA]'
                        : live.state === 'on_leave'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#64748B] dark:text-slate-400';

                  return (
                    <motion.button
                      key={f.id}
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => onOpenTeacherProfile(f.id)}
                      className="w-full text-left ax-card clay-hover rounded-[20px] p-3.5 flex items-start gap-3.5 cursor-pointer"
                    >
                      <FacultyAvatar
                        name={f.name}
                        photoUrl={f.photo_url}
                        hasRealPhoto={f.has_real_photo}
                        size="lg"
                        previewable={false}
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white leading-snug truncate">
                            {f.name}
                          </h3>
                          {isSaved && (
                            <Bookmark
                              size={13}
                              className="text-[#1A64F0] dark:text-[#60A5FA] fill-[#1A64F0] shrink-0 mt-0.5"
                            />
                          )}
                        </div>

                        <p className="text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] mt-0.5 truncate">
                          {f.designation}
                          {f.faculty_type !== 'Regular' && (
                            <span className="text-[#94A3B8] font-medium"> · {f.faculty_type}</span>
                          )}
                        </p>

                        <p className={`text-[11px] font-semibold mt-1 truncate ${statusTone}`}>
                          {live.headline}
                          {live.detail ? (
                            <span className="opacity-75 font-medium"> · {live.detail}</span>
                          ) : null}
                        </p>

                        {f.phone && (
                          <p className="text-[10.5px] font-semibold text-[#475569] dark:text-slate-300 mt-1 flex items-center gap-1 tabular-nums truncate">
                            <Phone size={10} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                            <span className="truncate">
                              {f.phones && f.phones.length > 1 ? f.phones.join(', ') : f.phone}
                            </span>
                          </p>
                        )}

                        <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-[#EDF3FC] dark:border-[#1B2B4C] text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
                          <span className="truncate flex items-center gap-1">
                            {f.top_research_fields?.[0] ? (
                              <>
                                <BookOpen size={11} className="text-[#1A64F0] shrink-0" />
                                <span className="truncate">{f.top_research_fields[0]}</span>
                              </>
                            ) : (
                              <span className="truncate">{f.email || ''}</span>
                            )}
                          </span>
                          <span className="flex items-center gap-1 text-[#1A64F0] dark:text-[#60A5FA] font-bold shrink-0 tabular-nums">
                            {f.publication_count > 0 ? `${f.publication_count} papers` : ''}
                            <ChevronRight size={13} />
                          </span>
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FREE TEACHERS FINDER ("WHO'S FREE?") */}
        {tab === 'free' && (
          <FreeTeachersFinder
            onSelectTeacher={onOpenTeacherProfile}
            externalSearch={search}
          />
        )}

        {/* TAB 3: 9 DEPARTMENT OFFICERS */}
        {tab === 'officers' && (
          <div className="space-y-2.5">
            {filteredOfficers.length === 0 ? (
              <div className="ax-card p-8 rounded-[20px] text-center text-[12.5px] font-semibold text-[#64748B]">
                No matching officers.
              </div>
            ) : (
              filteredOfficers.map((o) => (
                <article
                  key={o.id}
                  className="ax-card clay-hover rounded-[20px] overflow-hidden"
                >
                  <div className="ax-hero-blue relative overflow-hidden p-4 text-white border-0 shadow-none">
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
                    <div className="relative z-10 flex items-start gap-3.5">
                      <FacultyAvatar
                        name={o.name}
                        photoUrl={o.photo_url}
                        hasRealPhoto={o.has_real_photo}
                        size="lg"
                        variant="brand"
                      />
                      <div className="flex-1 min-w-0">
                        <h3 className="text-[14.5px] font-extrabold text-white leading-snug">
                          {o.name}
                        </h3>
                        <p className="text-[11.5px] font-bold text-blue-100 mt-0.5">
                          {o.designation}
                          {o.officer_roles?.length ? ` · ${o.officer_roles.join(', ')}` : ''}
                        </p>
                        {o.degree && (
                          <p className="text-[11px] font-medium text-blue-50/90 mt-1 line-clamp-2">
                            {o.degree}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 space-y-3">
                  {o.labs && o.labs.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#64748B] dark:text-slate-400 flex items-center gap-1">
                        <FlaskConical size={11} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                        Assigned Lab{o.labs.length > 1 ? 's' : ''}
                      </p>
                      <div className="space-y-1.5">
                        {o.labs.map((lab) => (
                          <div
                            key={`${o.id}-${lab.shortName}`}
                            className="flex items-center justify-between gap-2 px-3 py-2 rounded-[11px] bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52]"
                          >
                            <div className="min-w-0">
                              <p className="text-[11.5px] font-bold text-[#0F172A] dark:text-white truncate">
                                <span className="text-[#1A64F0] dark:text-[#60A5FA]">{lab.shortName}</span>
                                {' · '}
                                {lab.fullName}
                              </p>
                            </div>
                            <span className="text-[10.5px] font-bold text-[#475569] dark:text-slate-300 shrink-0 tabular-nums">
                              {lab.room}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(() => {
                    const phoneList =
                      o.phones && o.phones.length > 0
                        ? o.phones
                        : o.phone
                          ? [o.phone]
                          : [];
                    if (phoneList.length === 0) return null;
                    return (
                      <div className="space-y-1.5 pt-2.5 border-t border-[#EDF3FC] dark:border-[#1B2B4C]">
                        {phoneList.map((phoneNumber) => (
                          <div
                            key={phoneNumber}
                            className="flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Phone size={13} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                              <span className="text-[11.5px] font-semibold text-[#334155] dark:text-slate-300 truncate tabular-nums">
                                {phoneNumber}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => copyText(phoneNumber, 'phone number')}
                                className="p-1 rounded-md bg-[#EBF3FF] dark:bg-[#192B52] text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                                title="Copy phone number"
                              >
                                <Copy size={11} />
                              </button>
                              <a
                                href={`tel:${phoneNumber.replace(/[^+\d]/g, '')}`}
                                className="px-2 py-1 rounded-md bg-[#1A64F0] text-white text-[10.5px] font-bold"
                              >
                                Call
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#EDF3FC] dark:border-[#1B2B4C]">
                    {o.email ? (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Mail size={13} className="text-[#1A64F0] shrink-0" />
                        <span className="text-[11.5px] font-semibold text-[#334155] dark:text-slate-300 truncate">
                          {o.email}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(o.email, 'email')}
                          className="p-1 rounded-md bg-[#EBF3FF] dark:bg-[#192B52] text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                          title="Copy email"
                        >
                          <Copy size={11} />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[#64748B]">No email</span>
                    )}

                    {isValidSafeExternalUrl(o.profile_url) && (
                      <a
                        href={o.profile_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]"
                      >
                        VU Profile <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                  </div>
                </article>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
