/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Mail,
  Copy,
  ArrowRight,
  Clock,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { ModalPortal } from '../ModalPortal';
import { FacultyAvatar } from './FacultyAvatar';
import {
  getTeacherLiveStatus,
  getTeacherSchedule,
  resolveTeacherFromRoutine,
} from '../../services/facultyService';
import { getCurrentRoutineData } from '../../services/routineService';
import { copyTextToClipboard } from '../../utils/clipboard';
import { showToast } from '../Toast';

interface TeacherQuickPopupProps {
  teacherName: string | null;
  onClose: () => void;
  onMoreDetails: (teacherId: string) => void;
}

export function TeacherQuickPopup({
  teacherName,
  onClose,
  onMoreDetails,
}: TeacherQuickPopupProps) {
  const details = useMemo(() => {
    if (!teacherName) return null;
    const routineData = getCurrentRoutineData();
    const profile = resolveTeacherFromRoutine(teacherName);
    const live = getTeacherLiveStatus(profile.id, routineData);
    const schedule = getTeacherSchedule(profile.id, routineData);
    return { profile, live, schedule };
  }, [teacherName]);

  const handleCopyEmail = async (email: string) => {
    const ok = await copyTextToClipboard(email);
    showToast(ok ? 'Email copied' : 'Copy failed', ok ? 'success' : 'error');
  };

  const liveColorClasses = (state: string) => {
    switch (state) {
      case 'free':
        return 'bg-emerald-50 dark:bg-emerald-500/12 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300';
      case 'in_class':
        return 'bg-[#EBF3FF] dark:bg-[#192B52] border-[#C9DFFE] dark:border-[#2B4985] text-[#1A64F0] dark:text-[#60A5FA]';
      case 'on_leave':
        return 'bg-amber-50 dark:bg-amber-500/12 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300';
      default:
        return 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300';
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {details && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-[110] bg-slate-950/55 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-4 safe-bottom"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="teacher-quick-popup-title"
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="ax-modal-card w-full max-w-[380px] rounded-[24px] overflow-hidden"
            >
              {/* Brand Blue Header */}
              <div className="ax-brand-header relative overflow-hidden px-5 py-4.5 text-white">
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
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close"
                    className="absolute -top-1 -right-1 w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
                  >
                    <X size={16} />
                  </button>

                  <div className="flex items-center gap-3.5 pr-8">
                    <FacultyAvatar
                      name={details.profile.name}
                      photoUrl={details.profile.photo_url}
                      hasRealPhoto={details.profile.has_real_photo}
                      size="lg"
                      variant="brand"
                    />
                    <div className="min-w-0">
                      <h2
                        id="teacher-quick-popup-title"
                        className="text-[16px] font-extrabold leading-snug tracking-tight"
                      >
                        {details.profile.name}
                      </h2>
                      <p className="text-[12px] font-semibold text-blue-100 mt-0.5 truncate">
                        {details.profile.designation}
                      </p>
                      <p className="text-[11px] font-medium text-blue-100/80 mt-0.5">
                        {details.profile.isExternal
                          ? 'Visiting Faculty'
                          : `${details.profile.faculty_type}${
                              details.profile.status === 'On Study Leave' ? ' · Study Leave' : ''
                            }`}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Body */}
              <div className="p-4 space-y-3">
                {/* Live Availability */}
                <div
                  className={`rounded-[13px] border px-3.5 py-2.5 flex items-center gap-2.5 ${liveColorClasses(
                    details.live.state
                  )}`}
                >
                  {details.live.state === 'free' ? (
                    <CheckCircle2 size={16} className="shrink-0" />
                  ) : details.live.state === 'on_leave' ? (
                    <AlertCircle size={16} className="shrink-0" />
                  ) : (
                    <Clock size={16} className="shrink-0" />
                  )}
                  <p className="text-[12px] font-bold leading-snug truncate">
                    {details.live.headline}
                    {details.live.detail ? (
                      <span className="font-medium opacity-80"> · {details.live.detail}</span>
                    ) : null}
                  </p>
                </div>

                {/* Clean Divided Info Rows */}
                <div className="rounded-[15px] bg-[#F7FAFF] dark:bg-[#142240] border border-[#E6EEF9] dark:border-[#1E3158] divide-y divide-[#E6EEF9] dark:divide-[#1E3158] text-[12px]">
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0 text-[#1E293B] dark:text-slate-200 font-semibold">
                      <Mail size={14} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                      <span className="truncate">
                        {details.profile.email || 'No email'}
                      </span>
                    </div>
                    {details.profile.email && (
                      <button
                        type="button"
                        onClick={() => handleCopyEmail(details.profile.email)}
                        className="p-1.5 rounded-lg bg-white dark:bg-[#0F1930] border border-[#DCE8FA] dark:border-[#243E73] text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#EBF3FF] transition-colors shrink-0 cursor-pointer"
                        aria-label="Copy email"
                      >
                        <Copy size={12} />
                      </button>
                    )}
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-[#334155] dark:text-slate-200 font-semibold">
                    <span className="flex items-center gap-2 tabular-nums">
                      <CalendarClock size={14} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                      {details.schedule.totalWeeklyClasses} classes/wk
                    </span>
                    {!details.profile.isExternal && details.profile.publication_count > 0 && (
                      <span className="flex items-center gap-1.5 text-[11.5px] text-[#475569] dark:text-slate-300 tabular-nums shrink-0">
                        <BookOpen size={13} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                        {details.profile.publication_count} papers
                      </span>
                    )}
                  </div>

                  {details.live.freeSlotsToday.length > 0 && (
                    <div className="px-3.5 py-2.5">
                      <p className="text-[10.5px] font-bold text-[#64748B] dark:text-slate-400">
                        Free today
                      </p>
                      <p className="text-[11.5px] font-semibold text-[#0F172A] dark:text-slate-200 mt-0.5 tabular-nums">
                        {details.live.freeSlotsToday.map((s) => s.shortLabel).join(' · ')}
                      </p>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-11 px-4 rounded-[13px] bg-[#EDF3FC] dark:bg-[#182747] text-[#475569] dark:text-slate-200 text-[12.5px] font-bold hover:bg-[#E1ECFC] transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => onMoreDetails(details.profile.id)}
                    className="flex-1 h-11 px-4 rounded-[13px] bg-[#1A64F0] hover:bg-[#1554CC] text-white text-[13px] font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_20px_-6px_rgba(26,100,240,0.6)] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <span>More Details</span>
                    <ArrowRight size={15} strokeWidth={2.5} />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}

