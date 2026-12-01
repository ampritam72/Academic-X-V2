/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  Calendar,
  Plus,
  Trash2,
  X,
  Clock,
  GraduationCap,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { TapRippleButton } from '../components/InteractivePrimitives';
import { showToast } from '../components/Toast';

interface AcademicCalendarProps {
  onBack: () => void;
}

type EventCategory = 'Exams' | 'Academic' | 'Holiday' | 'Personal';

interface CalendarMilestone {
  id: string;
  title: string;
  dateLabel: string;
  isoDate: string;
  category: EventCategory;
  description: string;
  isPersonal?: boolean;
}

const VU_OFFICIAL_MILESTONES: CalendarMilestone[] = [
  {
    id: 'vu-1',
    title: 'Semester Orientation & Course Advising',
    dateLabel: 'Week 1 · Term Opening',
    isoDate: '2026-01-12',
    category: 'Academic',
    description: 'Course registration confirmation, section verification, and faculty advising hours at Dept. of CSE.',
  },
  {
    id: 'vu-2',
    title: 'Add / Drop & Credit Adjustment Window',
    dateLabel: 'Week 2 · Advising Office',
    isoDate: '2026-01-20',
    category: 'Academic',
    description: 'Final window for retake enrollment, section swap requests, and backlog course registration.',
  },
  {
    id: 'vu-3',
    title: 'Mid-Term Examination Window',
    dateLabel: 'Week 7 – 8 · Theory & Viva',
    isoDate: '2026-03-02',
    category: 'Exams',
    description: 'Mandatory 30% Mid-Term assessment across all Theory courses. Minimum 75% attendance recommended.',
  },
  {
    id: 'vu-4',
    title: 'Mid-Term Break & National Holidays',
    dateLabel: 'Post Mid-Term Recess',
    isoDate: '2026-03-26',
    category: 'Holiday',
    description: 'University administrative recess and scheduled campus holidays (verify notice board for exact circular).',
  },
  {
    id: 'vu-5',
    title: 'Lab Final, Quiz & Project Defense',
    dateLabel: 'Week 13 · CSE Labs 1–4',
    isoDate: '2026-04-20',
    category: 'Exams',
    description: 'Lab report index submission (LR Cover Maker), practical coding test, and capstone viva evaluation.',
  },
  {
    id: 'vu-6',
    title: 'Semester Final Examinations',
    dateLabel: 'Week 14 – 16 · Central Schedule',
    isoDate: '2026-05-04',
    category: 'Exams',
    description: '40% Final Exam period across all CSE courses. Carry your Admit Card and VU Student ID.',
  },
  {
    id: 'vu-7',
    title: 'Result Publication & Transcript Review',
    dateLabel: 'Week 17 · Automation Portal',
    isoDate: '2026-05-25',
    category: 'Academic',
    description: 'Semester GPA & cumulative CGPA synchronization on VU portal and Academic X CGPA Calculator.',
  },
];

const CATEGORY_STYLES: Record<EventCategory, string> = {
  Exams: 'bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800/60',
  Academic: 'bg-[#EBF3FF] dark:bg-blue-950/40 text-[#1A64F0] dark:text-[#60A5FA] border-[#D4E4FC] dark:border-blue-800/60',
  Holiday: 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  Personal: 'bg-amber-50 dark:bg-amber-950/35 text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
};

export function AcademicCalendar({ onBack }: AcademicCalendarProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const storageKey = `academicx_personal_calendar_${user?.id || 'guest'}`;

  const [filter, setFilter] = useState<'All' | EventCategory>('All');
  const [personalEvents, setPersonalEvents] = useState<CalendarMilestone[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showAddModal, setShowAddModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState('');
  const [newNote, setNewNote] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(personalEvents));
    } catch {}
  }, [personalEvents, storageKey]);

  const allEvents = useMemo(() => {
    const merged = [...personalEvents, ...VU_OFFICIAL_MILESTONES];
    if (filter === 'All') return merged;
    return merged.filter((item) => item.category === filter);
  }, [personalEvents, filter]);

  const handleAddPersonalEvent = () => {
    const title = newTitle.trim();
    if (!title || !newDate) {
      showToast('Please enter a title and date.', 'error');
      return;
    }
    const formattedDate = new Date(newDate + 'T00:00:00').toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const entry: CalendarMilestone = {
      id: `personal-${Date.now()}`,
      title,
      dateLabel: formattedDate,
      isoDate: newDate,
      category: 'Personal',
      description: newNote.trim() || 'Personal academic milestone saved in Academic X.',
      isPersonal: true,
    };
    setPersonalEvents((prev) => [entry, ...prev]);
    setNewTitle('');
    setNewDate('');
    setNewNote('');
    setShowAddModal(false);
    showToast('Personal event added to calendar!', 'success');
  };

  const handleDeletePersonal = (id: string) => {
    setPersonalEvents((prev) => prev.filter((item) => item.id !== id));
    showToast('Removed personal milestone.', 'info');
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header clay-header flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            onClick={onBack}
            className="w-10 h-10 bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well rounded-[14px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-transform shrink-0"
            aria-label="Go Back"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 clay-glass-blue rounded-[12px] flex items-center justify-center text-white shrink-0">
              <Calendar size={19} />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate">
                Academic Calendar
              </h1>
              <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA] truncate">
                VU CSE Semester Milestones
              </p>
            </div>
          </div>
        </div>

        <TapRippleButton
          onClick={() => setShowAddModal(true)}
          className="px-3.5 py-2 gradient-btn rounded-[12px] text-[11px] font-bold flex items-center gap-1.5 shrink-0"
        >
          <Plus size={14} /> Add
        </TapRippleButton>
      </header>

      <div className="p-5 space-y-5">
        {/* Term Hero Summary Card */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="clay-glass-blue rounded-[24px] p-5 text-white relative overflow-hidden"
        >
          <div className="absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/15 blur-2xl pointer-events-none" />
          <div className="flex items-start justify-between gap-3 relative z-10">
            <div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold uppercase tracking-wider mb-2">
                <GraduationCap size={12} /> Sem {user?.semester || '7th'} · Sec {user?.section || 'B'}
              </span>
              <h2 className="text-lg font-extrabold tracking-tight">Semester Study Roadmap</h2>
              <p className="text-xs text-white/85 mt-1 leading-relaxed">
                Track Mid-Terms, Lab Finals, and add your own presentation or exam prep deadlines.
              </p>
            </div>
            <div className="w-12 h-12 rounded-[16px] bg-white/20 backdrop-blur-md flex items-center justify-center shrink-0">
              <Sparkles size={22} />
            </div>
          </div>
        </motion.div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(['All', 'Exams', 'Academic', 'Holiday', 'Personal'] as const).map((cat) => (
            <button
              key={cat}
              onClick={() => setFilter(cat)}
              className={`px-3.5 py-2 rounded-[12px] text-xs font-bold whitespace-nowrap transition-all ${
                filter === cat
                  ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                  : 'clay-glass text-[#475569] dark:text-slate-300'
              }`}
            >
              {cat === 'Personal' ? `My Events (${personalEvents.length})` : cat}
            </button>
          ))}
        </div>

        {/* Milestones Timeline */}
        <div className="space-y-3">
          {allEvents.length === 0 ? (
            <div className="clay-glass rounded-[22px] p-8 text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-[14px] bg-[#EBF3FF] dark:bg-slate-800 clay-icon-well flex items-center justify-center text-[#1A64F0]">
                <BookOpen size={22} />
              </div>
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">No events in this filter</p>
              <p className="text-xs text-[#64748B]">Tap Add above to save a personal CT, Viva, or project date.</p>
            </div>
          ) : (
            allEvents.map((event, idx) => (
              <motion.div
                key={event.id}
                initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03 }}
                className="clay-glass clay-hover rounded-[20px] p-4 flex items-start gap-3.5"
              >
                <div className="w-10 h-10 rounded-[13px] bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#D4E4FC] dark:border-[#1A64F0]/30 clay-icon-well text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0 mt-0.5">
                  <Clock size={18} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                      {event.title}
                    </h3>
                    {event.isPersonal && (
                      <button
                        onClick={() => handleDeletePersonal(event.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition-colors shrink-0"
                        aria-label="Delete personal event"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-2 flex-wrap mt-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${CATEGORY_STYLES[event.category]}`}
                    >
                      {event.category}
                    </span>
                    <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] font-mono tabular-nums">
                      {event.dateLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] dark:text-slate-300 mt-2 leading-relaxed">
                    {event.description}
                  </p>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>

      {/* Add Personal Event Modal */}
      <AnimatePresence>
        {showAddModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              className="clay-glass rounded-[24px] p-6 w-full max-w-sm max-h-[88dvh] overflow-y-auto no-scrollbar space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white">Add Personal Deadline</h2>
                <button
                  onClick={() => setShowAddModal(false)}
                  className="w-8 h-8 rounded-full bg-[#EDF3FC] dark:bg-slate-800 flex items-center justify-center text-slate-500"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Event / Exam Title
                  </label>
                  <input
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. CSE-321 Presentation / CT-2"
                    className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3 rounded-[12px] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3 rounded-[12px] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Notes (Optional)
                  </label>
                  <textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Syllabus chapters, room number, or team notes..."
                    className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3 rounded-[12px] text-xs font-medium text-[#0F172A] dark:text-white outline-none h-20"
                  />
                </div>
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => setShowAddModal(false)}
                  className="flex-1 py-3 bg-[#EDF3FC] dark:bg-slate-800 text-[#475569] dark:text-slate-200 rounded-[12px] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddPersonalEvent}
                  className="flex-1 py-3 gradient-btn rounded-[12px] text-xs font-bold"
                >
                  Save Event
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
