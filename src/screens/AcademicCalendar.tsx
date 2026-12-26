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
  Edit3,
  X,
  Clock,
  GraduationCap,
  BookOpen,
  Cloud,
  ShieldCheck,
} from 'lucide-react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { TapRippleButton } from '../components/InteractivePrimitives';
import { showToast } from '../components/Toast';
import { ModalPortal } from '../components/ModalPortal';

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
  isDefaultFallback?: boolean;
}

const VU_OFFICIAL_MILESTONES: CalendarMilestone[] = [
  {
    id: 'vu_1',
    title: 'Semester Orientation & Course Advising',
    dateLabel: 'Week 1 · Term Opening',
    isoDate: '2026-01-12',
    category: 'Academic',
    description: 'Course registration confirmation, section verification, and faculty advising hours at Dept. of CSE.',
    isDefaultFallback: true,
  },
  {
    id: 'vu_2',
    title: 'Add / Drop & Credit Adjustment Window',
    dateLabel: 'Week 2 · Advising Office',
    isoDate: '2026-01-20',
    category: 'Academic',
    description: 'Final window for retake enrollment, section swap requests, and backlog course registration.',
    isDefaultFallback: true,
  },
  {
    id: 'vu_3',
    title: 'Mid-Term Examination Window',
    dateLabel: 'Week 7 – 8 · Theory & Viva',
    isoDate: '2026-03-02',
    category: 'Exams',
    description: 'Mandatory 30% Mid-Term assessment across all Theory courses. Minimum 75% attendance recommended.',
    isDefaultFallback: true,
  },
  {
    id: 'vu_4',
    title: 'Mid-Term Break & National Holidays',
    dateLabel: 'Post Mid-Term Recess',
    isoDate: '2026-03-26',
    category: 'Holiday',
    description: 'University administrative recess and scheduled campus holidays (verify notice board for exact circular).',
    isDefaultFallback: true,
  },
  {
    id: 'vu_5',
    title: 'Lab Final, Quiz & Project Defense',
    dateLabel: 'Week 13 · CSE Labs 1–4',
    isoDate: '2026-04-20',
    category: 'Exams',
    description: 'Lab report index submission (LR Cover Maker), practical coding test, and capstone viva evaluation.',
    isDefaultFallback: true,
  },
  {
    id: 'vu_6',
    title: 'Semester Final Examinations',
    dateLabel: 'Week 14 – 16 · Central Schedule',
    isoDate: '2026-05-04',
    category: 'Exams',
    description: '40% Final Exam period across all CSE courses. Carry your Admit Card and VU Student ID.',
    isDefaultFallback: true,
  },
  {
    id: 'vu_7',
    title: 'Result Publication & Transcript Review',
    dateLabel: 'Week 17 · Automation Portal',
    isoDate: '2026-05-25',
    category: 'Academic',
    description: 'Semester GPA & cumulative CGPA synchronization on VU portal and Academic X CGPA Calculator.',
    isDefaultFallback: true,
  },
];

const CATEGORY_STYLES: Record<EventCategory, string> = {
  Exams: 'bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800/60',
  Academic: 'bg-[#EBF3FF] dark:bg-blue-950/40 text-[#1A64F0] dark:text-[#60A5FA] border-[#D4E4FC] dark:border-blue-800/60',
  Holiday: 'bg-emerald-50 dark:bg-emerald-950/35 text-emerald-600 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  Personal: 'bg-amber-50 dark:bg-amber-950/35 text-amber-600 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
};

function sanitizeMilestoneId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return cleaned || `ms_${Date.now()}`;
}

function formatReadableDate(isoDate: string): string {
  try {
    return new Date(`${isoDate}T00:00:00`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return isoDate;
  }
}

export function AcademicCalendar({ onBack }: AcademicCalendarProps) {
  const { user, hasRole } = useAuth();
  const isAdmin = hasRole('Admin');
  const prefersReduced = useReducedMotion();
  const storageKey = `academicx_personal_calendar_${user?.id || 'guest'}`;

  const [filter, setFilter] = useState<'All' | EventCategory>('All');
  const [cloudOfficialEvents, setCloudOfficialEvents] = useState<CalendarMilestone[] | null>(null);
  const [personalEvents, setPersonalEvents] = useState<CalendarMilestone[]>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [cloudSynced, setCloudSynced] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [showModal, setShowModal] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarMilestone | null>(null);
  const [scope, setScope] = useState<'personal' | 'official'>('personal');
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formDateLabel, setFormDateLabel] = useState('');
  const [formCategory, setFormCategory] = useState<EventCategory>('Personal');
  const [formNote, setFormNote] = useState('');

  // Live subscription to Official VU Milestones in Firestore
  useEffect(() => {
    if (!user?.id) return;
    const officialRef = query(collection(db, 'academicMilestones'), limit(60));
    const unsub = onSnapshot(
      officialRef,
      (snapshot) => {
        if (snapshot.empty) {
          setCloudOfficialEvents([]);
          return;
        }
        const items: CalendarMilestone[] = snapshot.docs.map((d) => {
          const data = d.data();
          const cat: EventCategory = ['Exams', 'Academic', 'Holiday'].includes(data.category)
            ? data.category
            : 'Academic';
          return {
            id: d.id,
            title: String(data.title || ''),
            dateLabel: String(data.dateLabel || formatReadableDate(String(data.isoDate || ''))),
            isoDate: String(data.isoDate || ''),
            category: cat,
            description: String(data.description || ''),
            isPersonal: false,
          };
        });
        items.sort((a, b) => a.isoDate.localeCompare(b.isoDate));
        setCloudOfficialEvents(items);
      },
      (err) => {
        console.warn('Official academic milestones sync fallback:', err);
        setCloudOfficialEvents([]);
      }
    );
    return () => unsub();
  }, [user?.id]);

  // Live subscription to User's Personal Milestones in Firestore + one-time persistent localStorage migration
  useEffect(() => {
    if (!user?.id) return;
    const personalRef = query(collection(db, 'users', user.id, 'academicMilestones'), limit(60));
    const migratedKey = `academicx_calendar_migrated_${user.id}`;

    const unsub = onSnapshot(
      personalRef,
      async (snapshot) => {
        setCloudSynced(true);
        const cloudItems: CalendarMilestone[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: String(data.title || ''),
            dateLabel: String(data.dateLabel || formatReadableDate(String(data.isoDate || ''))),
            isoDate: String(data.isoDate || ''),
            category: 'Personal',
            description: String(data.description || ''),
            isPersonal: true,
          };
        });
        cloudItems.sort((a, b) => a.isoDate.localeCompare(b.isoDate));

        let alreadyMigrated = false;
        try {
          alreadyMigrated = localStorage.getItem(migratedKey) === '1';
        } catch {}

        if (cloudItems.length > 0 && !alreadyMigrated) {
          try {
            localStorage.setItem(migratedKey, '1');
          } catch {}
        } else if (cloudItems.length === 0 && !alreadyMigrated && !snapshot.metadata.fromCache) {
          try {
            localStorage.setItem(migratedKey, '1');
            const rawLocal = localStorage.getItem(storageKey);
            const localParsed = rawLocal ? JSON.parse(rawLocal) : [];
            if (Array.isArray(localParsed) && localParsed.length > 0) {
              const batch = writeBatch(db);
              for (const item of localParsed.slice(0, 30)) {
                if (!item?.title || !item?.isoDate) continue;
                const docId = sanitizeMilestoneId(String(item.id || `personal_${Date.now()}`));
                batch.set(doc(db, 'users', user.id, 'academicMilestones', docId), {
                  userId: user.id,
                  title: String(item.title).trim().slice(0, 180),
                  dateLabel: String(item.dateLabel || formatReadableDate(item.isoDate)).slice(0, 80),
                  isoDate: String(item.isoDate).slice(0, 20),
                  category: 'Personal',
                  description: String(item.description || '').slice(0, 600),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
              await batch.commit();
              return;
            }
          } catch {
            // keep local items if migration fails
          }
        }

        setPersonalEvents(cloudItems);
        try {
          localStorage.setItem(storageKey, JSON.stringify(cloudItems));
        } catch {
          // ignore
        }
      },
      (err) => {
        console.warn('Personal academic milestones sync fallback:', err);
        setCloudSynced(false);
      }
    );

    return () => unsub();
  }, [user?.id, storageKey]);

  const officialEvents = useMemo(() => {
    if (cloudOfficialEvents && cloudOfficialEvents.length > 0) {
      return cloudOfficialEvents;
    }
    return VU_OFFICIAL_MILESTONES;
  }, [cloudOfficialEvents]);

  const usingDefaultOfficials = !cloudOfficialEvents || cloudOfficialEvents.length === 0;

  const allEvents = useMemo(() => {
    const merged = [...personalEvents, ...officialEvents];
    if (filter === 'All') return merged;
    return merged.filter((item) => item.category === filter);
  }, [personalEvents, officialEvents, filter]);

  const openCreateModal = (initialScope: 'personal' | 'official' = 'personal') => {
    setEditingEvent(null);
    setScope(initialScope);
    setFormTitle('');
    setFormDate('');
    setFormDateLabel('');
    setFormCategory(initialScope === 'official' ? 'Exams' : 'Personal');
    setFormNote('');
    setShowModal(true);
  };

  const openEditModal = (event: CalendarMilestone) => {
    setEditingEvent(event);
    const targetScope = event.isPersonal ? 'personal' : 'official';
    setScope(targetScope);
    setFormTitle(event.title);
    setFormDate(event.isoDate);
    setFormDateLabel(event.dateLabel);
    setFormCategory(event.category);
    setFormNote(event.description);
    setShowModal(true);
  };

  const seedDefaultsToCloud = async () => {
    if (!isAdmin || !user?.id) return;
    setIsSaving(true);
    try {
      const batch = writeBatch(db);
      for (const item of VU_OFFICIAL_MILESTONES) {
        batch.set(doc(db, 'academicMilestones', item.id), {
          title: item.title.slice(0, 180),
          dateLabel: item.dateLabel.slice(0, 80),
          isoDate: item.isoDate.slice(0, 20),
          category: item.category,
          description: item.description.slice(0, 600),
          updatedBy: user.id,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      showToast('Official VU milestones synced to cloud for all students!', 'success');
    } catch (err) {
      handleFirestoreError(err, 'write', 'academicMilestones');
      showToast('Could not sync official milestones.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveMilestone = async () => {
    const title = formTitle.trim();
    if (!title || !formDate || !user?.id) {
      showToast('Please enter a title and date.', 'error');
      return;
    }

    const effectiveDateLabel = formDateLabel.trim() || formatReadableDate(formDate);
    const effectiveDesc =
      formNote.trim() ||
      (scope === 'official'
        ? 'Official Varendra University CSE academic milestone.'
        : 'Personal academic milestone synced in Academic X.');

    setIsSaving(true);
    try {
      if (scope === 'official') {
        if (!isAdmin) {
          showToast('Only Admins can modify official university milestones.', 'error');
          return;
        }
        const cat: EventCategory = ['Exams', 'Academic', 'Holiday'].includes(formCategory)
          ? formCategory
          : 'Academic';

        // If editing one of the defaults before seeding, seed the rest so nothing disappears
        if (usingDefaultOfficials) {
          const batch = writeBatch(db);
          for (const def of VU_OFFICIAL_MILESTONES) {
            const isTarget = editingEvent?.id === def.id;
            batch.set(doc(db, 'academicMilestones', def.id), {
              title: (isTarget ? title : def.title).slice(0, 180),
              dateLabel: (isTarget ? effectiveDateLabel : def.dateLabel).slice(0, 80),
              isoDate: (isTarget ? formDate : def.isoDate).slice(0, 20),
              category: isTarget ? cat : def.category,
              description: (isTarget ? effectiveDesc : def.description).slice(0, 600),
              updatedBy: user.id,
              updatedAt: serverTimestamp(),
            });
          }
          if (!editingEvent) {
            const newId = sanitizeMilestoneId(`vu_${Date.now()}`);
            batch.set(doc(db, 'academicMilestones', newId), {
              title: title.slice(0, 180),
              dateLabel: effectiveDateLabel.slice(0, 80),
              isoDate: formDate.slice(0, 20),
              category: cat,
              description: effectiveDesc.slice(0, 600),
              updatedBy: user.id,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } else {
          const docId = editingEvent ? sanitizeMilestoneId(editingEvent.id) : sanitizeMilestoneId(`vu_${Date.now()}`);
          await setDoc(doc(db, 'academicMilestones', docId), {
            title: title.slice(0, 180),
            dateLabel: effectiveDateLabel.slice(0, 80),
            isoDate: formDate.slice(0, 20),
            category: cat,
            description: effectiveDesc.slice(0, 600),
            updatedBy: user.id,
            updatedAt: serverTimestamp(),
          });
        }
        showToast(editingEvent ? 'Official milestone updated!' : 'Official milestone published!', 'success');
      } else {
        const docId = editingEvent
          ? sanitizeMilestoneId(editingEvent.id)
          : sanitizeMilestoneId(`personal_${Date.now()}`);
        await setDoc(doc(db, 'users', user.id, 'academicMilestones', docId), {
          userId: user.id,
          title: title.slice(0, 180),
          dateLabel: effectiveDateLabel.slice(0, 80),
          isoDate: formDate.slice(0, 20),
          category: 'Personal',
          description: effectiveDesc.slice(0, 600),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(
          editingEvent ? 'Personal milestone updated!' : 'Personal milestone synced to cloud!',
          'success'
        );
      }

      setShowModal(false);
      setEditingEvent(null);
    } catch (err) {
      handleFirestoreError(err, 'write', scope === 'official' ? 'academicMilestones' : `users/${user.id}/academicMilestones`);
      showToast('Failed to save milestone. Please retry.', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteEvent = async (event: CalendarMilestone) => {
    if (!user?.id) return;
    try {
      if (event.isPersonal) {
        await deleteDoc(doc(db, 'users', user.id, 'academicMilestones', event.id));
        showToast('Removed personal milestone.', 'info');
      } else if (isAdmin) {
        if (usingDefaultOfficials) {
          // Seed all except the deleted one
          const batch = writeBatch(db);
          for (const def of VU_OFFICIAL_MILESTONES) {
            if (def.id === event.id) continue;
            batch.set(doc(db, 'academicMilestones', def.id), {
              title: def.title.slice(0, 180),
              dateLabel: def.dateLabel.slice(0, 80),
              isoDate: def.isoDate.slice(0, 20),
              category: def.category,
              description: def.description.slice(0, 600),
              updatedBy: user.id,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } else {
          await deleteDoc(doc(db, 'academicMilestones', event.id));
        }
        showToast('Official milestone removed.', 'info');
      }
    } catch (err) {
      handleFirestoreError(err, 'delete', event.isPersonal ? `users/${user.id}/academicMilestones/${event.id}` : `academicMilestones/${event.id}`);
      showToast('Could not delete milestone.', 'error');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
            aria-label="Go Back"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
              <Calendar size={19} />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-extrabold text-white tracking-tight leading-tight truncate">
                Academic Calendar
              </h1>
              <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate flex items-center gap-1">
                <Cloud size={11} />
                {cloudSynced ? 'Cloud Synced · VU CSE Milestones' : 'VU CSE Semester Milestones'}
              </p>
            </div>
          </div>
        </div>

        <TapRippleButton
          onClick={() => openCreateModal('personal')}
          className="px-3.5 py-2 bg-white hover:bg-[#EBF3FF] text-[#1A64F0] rounded-[12px] text-[11.5px] font-extrabold flex items-center gap-1 shadow-sm shrink-0"
        >
          <Plus size={14} strokeWidth={2.6} /> Add
        </TapRippleButton>
      </header>

      <div className="p-5 space-y-5">
        {/* Term Hero Summary Card */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="clay-glass-blue rounded-[24px] p-5 text-white relative overflow-hidden"
        >
          <div className="flex items-start justify-between gap-3 relative z-10">
            <div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-bold uppercase tracking-wider mb-2">
                <GraduationCap size={12} /> Sem {user?.semester || '7th'} · Sec {user?.section || 'B'}
              </span>
              <h2 className="text-lg font-extrabold tracking-tight">Semester Study Roadmap</h2>
              <p className="text-xs text-white/85 mt-1 leading-relaxed">
                Track Mid-Terms, Lab Finals, and cloud-synced personal deadlines across all devices.
              </p>
            </div>
            <div className="w-12 h-12 rounded-[16px] bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Calendar size={22} />
            </div>
          </div>

          {isAdmin && (
            <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between gap-2 relative z-10 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-white/90">
                <ShieldCheck size={13} /> Admin Calendar Controls
              </span>
              <div className="flex items-center gap-2">
                {usingDefaultOfficials && (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={seedDefaultsToCloud}
                    className="px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold transition-colors"
                  >
                    Publish Defaults
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openCreateModal('official')}
                  className="px-3 py-1.5 rounded-lg bg-white text-[#1A64F0] text-[11px] font-extrabold shadow-sm"
                >
                  + Official Date
                </button>
              </div>
            </div>
          )}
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
              <div className="w-12 h-12 mx-auto rounded-[14px] bg-[#1A64F0] clay-icon-well flex items-center justify-center text-white">
                <BookOpen size={22} />
              </div>
              <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">No events in this filter</p>
              <p className="text-xs text-[#64748B]">Tap Add above to save a personal CT, Viva, or project date.</p>
            </div>
          ) : (
            allEvents.map((event, idx) => {
              const canModify = Boolean(event.isPersonal) || isAdmin;
              return (
                <motion.div
                  key={event.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.03, 0.25) }}
                  className="clay-glass clay-hover rounded-[20px] p-4 flex items-start gap-3.5"
                >
                  <div className="w-10 h-10 rounded-[13px] bg-[#1A64F0] border border-[#D4E4FC] dark:border-[#1A64F0]/30 clay-icon-well text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Clock size={18} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                        {event.title}
                      </h3>
                      {canModify && (
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(event)}
                            className="p-1.5 text-slate-400 hover:text-[#1A64F0] rounded-lg transition-colors"
                            aria-label="Edit milestone"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(event)}
                            className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition-colors"
                            aria-label="Delete milestone"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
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
              );
            })
          )}
        </div>
      </div>

      {/* Add / Edit Milestone Modal */}
      <ModalPortal>
        <AnimatePresence>
          {showModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isSaving && setShowModal(false)}
              className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm"
            >
              <motion.div
                initial={{ scale: 0.94, opacity: 0, y: 12 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.94, opacity: 0, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card rounded-[24px] w-full max-w-sm max-h-[88dvh] overflow-hidden flex flex-col"
              >
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-[15.5px] font-extrabold text-white leading-tight truncate">
                    {editingEvent
                      ? scope === 'official'
                        ? 'Edit Official Milestone'
                        : 'Edit Personal Deadline'
                      : scope === 'official'
                      ? 'Add Official VU Milestone'
                      : 'Add Personal Deadline'}
                  </h2>
                  <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                    Academic Calendar &amp; Deadlines
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  aria-label="Close modal"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto no-scrollbar space-y-4">

              {isAdmin && !editingEvent && (
                <div className="grid grid-cols-2 gap-2 p-1 rounded-[12px] bg-[#EDF3FC] dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setScope('personal');
                      setFormCategory('Personal');
                    }}
                    className={`py-2 rounded-[9px] text-xs font-bold transition-all ${
                      scope === 'personal'
                        ? 'bg-white dark:bg-[#111B33] text-[#1A64F0] shadow-sm'
                        : 'text-[#64748B]'
                    }`}
                  >
                    Personal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScope('official');
                      setFormCategory('Exams');
                    }}
                    className={`py-2 rounded-[9px] text-xs font-bold transition-all ${
                      scope === 'official'
                        ? 'bg-white dark:bg-[#111B33] text-[#1A64F0] shadow-sm'
                        : 'text-[#64748B]'
                    }`}
                  >
                    Official (VU)
                  </button>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Event / Exam Title
                  </label>
                  <input
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. CSE-321 Presentation / Mid-Term Exam"
                    className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3 rounded-[12px] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                </div>

                {scope === 'official' && (
                  <div>
                    <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                      Category
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as EventCategory)}
                      className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3 rounded-[12px] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    >
                      <option value="Exams">Exams</option>
                      <option value="Academic">Academic</option>
                      <option value="Holiday">Holiday</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3 rounded-[12px] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                </div>

                {scope === 'official' && (
                  <div>
                    <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                      Display Label (Optional)
                    </label>
                    <input
                      value={formDateLabel}
                      onChange={(e) => setFormDateLabel(e.target.value)}
                      placeholder="e.g. Week 7 – 8 · Theory & Viva"
                      className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3 rounded-[12px] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>
                )}

                <div>
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                    Notes (Optional)
                  </label>
                  <textarea
                    value={formNote}
                    onChange={(e) => setFormNote(e.target.value)}
                    placeholder="Syllabus chapters, room number, or circular details..."
                    className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3 rounded-[12px] text-xs font-medium text-[#0F172A] dark:text-white outline-none h-20"
                  />
                </div>
              </div>
              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => setShowModal(false)}
                  disabled={isSaving}
                  className="flex-1 py-3 bg-[#EDF3FC] dark:bg-slate-800 text-[#475569] dark:text-slate-200 rounded-[12px] text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveMilestone}
                  disabled={isSaving}
                  className="flex-1 py-3 gradient-btn rounded-[12px] text-xs font-bold"
                >
                  {isSaving ? 'Saving...' : 'Save Milestone'}
                </button>
              </div>
              </div>
            </motion.div>
          </motion.div>
        )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}
