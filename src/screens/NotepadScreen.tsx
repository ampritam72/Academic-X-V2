/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState, type MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileText,
  ListChecks,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import { showToast } from '../components/Toast';
import { ModalPortal } from '../components/ModalPortal';
import { SkeletonBone } from '../components/SkeletonLoaders';
import { copyTextToClipboard } from '../utils/clipboard';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import {
  NOTE_CATEGORIES,
  type NoteCategory,
  type NoteChecklistItem,
  type PersonalNote,
  type PersonalNoteInput,
} from '../types/planner';
import {
  filterPersonalNotes,
  formatNoteForExport,
  formatRelativeDate,
  generatePlannerId,
  PLANNER_LIMITS,
  validateNoteInput,
} from '../utils/plannerUtils';

interface NotepadScreenProps {
  onBack: () => void;
}

type NoteFilter = 'All' | 'Pinned' | NoteCategory;

const EMPTY_FORM: PersonalNoteInput = {
  title: '',
  content: '',
  category: 'Lecture',
  courseCode: '',
  pinned: false,
  checklist: [],
};

export function NotepadScreen({ onBack }: NotepadScreenProps) {
  const prefersReduced = useReducedMotion();
  const {
    notes,
    isLoading,
    stats,
    addNote,
    editNote,
    togglePinNote,
    removeNote,
  } = usePlanner();

  const [filter, setFilter] = useState<NoteFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [form, setForm] = useState<PersonalNoteInput>(EMPTY_FORM);
  const [newChecklistText, setNewChecklistText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const visibleNotes = useMemo(
    () => filterPersonalNotes(notes, filter, searchQuery),
    [notes, filter, searchQuery]
  );

  const openCreateModal = () => {
    setEditingNoteId(null);
    setForm({
      ...EMPTY_FORM,
      category: filter !== 'All' && filter !== 'Pinned' ? filter : 'Lecture',
    });
    setNewChecklistText('');
    setFormError(null);
    setConfirmDelete(false);
    setEditorOpen(true);
  };

  const openEditModal = (note: PersonalNote) => {
    setEditingNoteId(note.id);
    setForm({
      title: note.title,
      content: note.content,
      category: note.category,
      courseCode: note.courseCode,
      pinned: note.pinned,
      checklist: note.checklist.map((item) => ({ ...item })),
    });
    setNewChecklistText('');
    setFormError(null);
    setConfirmDelete(false);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    if (isSaving) return;
    setEditorOpen(false);
    setEditingNoteId(null);
    setConfirmDelete(false);
  };

  const handleAddChecklistItem = () => {
    const text = newChecklistText.trim();
    if (!text) return;
    if (form.checklist.length >= PLANNER_LIMITS.NOTE_CHECKLIST_MAX) {
      showToast(`Maximum ${PLANNER_LIMITS.NOTE_CHECKLIST_MAX} checklist items per note.`, 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      checklist: [
        ...prev.checklist,
        {
          id: generatePlannerId('chk'),
          text: text.slice(0, PLANNER_LIMITS.NOTE_CHECKLIST_TEXT_MAX),
          done: false,
        },
      ],
    }));
    setNewChecklistText('');
  };

  const handleToggleFormChecklist = (itemId: string) => {
    setForm((prev) => ({
      ...prev,
      checklist: prev.checklist.map((item) =>
        item.id === itemId ? { ...item, done: !item.done } : item
      ),
    }));
  };

  const handleRemoveFormChecklist = (itemId: string) => {
    setForm((prev) => ({
      ...prev,
      checklist: prev.checklist.filter((item) => item.id !== itemId),
    }));
  };

  const handleSave = async () => {
    const pendingItem = newChecklistText.trim();
    const nextForm: PersonalNoteInput =
      pendingItem && form.checklist.length < PLANNER_LIMITS.NOTE_CHECKLIST_MAX
        ? {
            ...form,
            checklist: [
              ...form.checklist,
              {
                id: generatePlannerId('chk'),
                text: pendingItem.slice(0, PLANNER_LIMITS.NOTE_CHECKLIST_TEXT_MAX),
                done: false,
              },
            ],
          }
        : form;

    const errors = validateNoteInput(nextForm);
    const firstError = Object.values(errors)[0];
    if (firstError) {
      setFormError(firstError);
      return;
    }

    if (nextForm !== form) {
      setForm(nextForm);
      setNewChecklistText('');
    }

    setIsSaving(true);
    setFormError(null);
    try {
      if (editingNoteId) {
        await editNote(editingNoteId, nextForm);
        showToast('Note updated.', 'success');
      } else {
        await addNote(nextForm);
        showToast('Note saved to Notepad.', 'success');
      }
      setEditorOpen(false);
      setEditingNoteId(null);
    } catch (err: any) {
      setFormError(err?.message || 'Could not save note. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingNoteId) return;
    setIsSaving(true);
    try {
      await removeNote(editingNoteId);
      showToast('Note deleted.', 'info');
      setEditorOpen(false);
      setEditingNoteId(null);
    } catch {
      showToast('Failed to delete note.', 'error');
    } finally {
      setIsSaving(false);
      setConfirmDelete(false);
    }
  };

  const handleQuickPin = async (e: MouseEvent, note: PersonalNote) => {
    e.stopPropagation();
    try {
      await togglePinNote(note.id, !note.pinned);
      showToast(note.pinned ? 'Unpinned note.' : 'Pinned to top.', 'info');
    } catch {
      showToast('Could not update pin status.', 'error');
    }
  };

  const handleCopyCurrent = async () => {
    const tempNote: PersonalNote = {
      id: editingNoteId || 'draft',
      userId: '',
      title: form.title || 'Untitled Note',
      content: form.content,
      category: form.category,
      courseCode: form.courseCode,
      pinned: form.pinned,
      checklist: form.checklist,
      updatedEpoch: Date.now(),
    };
    const ok = await copyTextToClipboard(formatNoteForExport(tempNote));
    showToast(ok ? 'Note copied to clipboard.' : 'Could not copy note.', ok ? 'success' : 'error');
  };

  const handleExportTxt = () => {
    const tempNote: PersonalNote = {
      id: editingNoteId || 'draft',
      userId: '',
      title: form.title || 'Untitled Note',
      content: form.content,
      category: form.category,
      courseCode: form.courseCode,
      pinned: form.pinned,
      checklist: form.checklist,
      updatedEpoch: Date.now(),
    };
    const text = formatNoteForExport(tempNote);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeName = (form.title || 'academic-x-note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    a.href = url;
    a.download = `${safeName || 'note'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Exported note as .txt', 'success');
  };

  const filterTabs: NoteFilter[] = ['All', 'Pinned', ...NOTE_CATEGORIES];

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Sticky Academic X Brand Header */}
      <header className="sticky top-0 z-30 px-5 pt-[calc(0.95rem+env(safe-area-inset-top,0px))] pb-3.5 ax-brand-header text-white">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white shrink-0 active:scale-95 transition-transform cursor-pointer"
            >
              <ArrowLeft size={19} strokeWidth={2.3} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[19px] font-extrabold text-white tracking-tight leading-tight truncate">
                Personal Notepad
              </h1>
              <p className="text-[11.5px] font-medium text-blue-100/90 mt-0.5 truncate">
                {stats.totalNotes} {stats.totalNotes === 1 ? 'note' : 'notes'} · {stats.pinnedNotes} pinned
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SaveToDriveButton
              compact
              getPayload={() => {
                if (notes.length === 0) {
                  showToast('Add a note before uploading to Drive.', 'info');
                  return null;
                }
                const combined = notes.map((n) => formatNoteForExport(n)).join('\n\n====================\n\n');
                return {
                  subfolder: 'Personal Notepad',
                  fileName: `AcademicX_Notepad_${new Date().toISOString().slice(0, 10)}.txt`,
                  mimeType: 'text/plain',
                  data: combined,
                };
              }}
            />
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[40px] px-3.5 rounded-xl bg-white hover:bg-[#EBF3FF] text-[#1A64F0] font-extrabold text-[12px] flex items-center gap-1.5 shadow-sm active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              <Plus size={16} strokeWidth={2.6} />
              <span>New Note</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative mt-3.5">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notes, course codes, or checklists..."
            className="w-full h-[42px] rounded-[13px] pl-10 pr-10 text-[13px] font-medium bg-white dark:bg-[#0D1A38] text-[#0F172A] dark:text-white placeholder:text-[#64748B] border border-white/20 outline-none focus:ring-2 focus:ring-white/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar pb-0.5">
          {filterTabs.map((tab) => {
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`relative px-3.5 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors min-h-[34px] cursor-pointer ${
                  active
                    ? 'text-[#1A64F0]'
                    : 'bg-white/15 text-white border border-white/20 hover:bg-white/22'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="notepadFilterTab"
                    transition={
                      prefersReduced
                        ? { duration: 0.1 }
                        : { type: 'spring', stiffness: 440, damping: 32 }
                    }
                    className="absolute inset-0 rounded-full bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="px-5 pt-4 space-y-3">
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="ax-card rounded-[20px] p-4 space-y-2.5">
                <SkeletonBone className="h-4 w-2/3 rounded-md" />
                <SkeletonBone className="h-3 w-1/3 rounded-md" />
                <SkeletonBone className="h-10 w-full rounded-lg" />
              </div>
            ))}
          </div>
        ) : visibleNotes.length === 0 ? (
          <div className="ax-card rounded-[22px] p-8 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] text-white flex items-center justify-center mb-3 clay-icon-well">
              <FileText size={22} />
            </div>
            <h2 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
              {searchQuery || filter !== 'All' ? 'No matching notes found' : 'Your Notepad is empty'}
            </h2>
            <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-400 mt-1 max-w-[260px] mx-auto leading-relaxed">
              {searchQuery || filter !== 'All'
                ? 'Try clearing your filter or search terms.'
                : 'Capture quick lecture points, exam formulas, lab observations, or personal checklists.'}
            </p>
            {!searchQuery && filter === 'All' && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 px-5 py-2.5 min-h-[44px] rounded-xl gradient-btn text-[12.5px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={16} />
                <span>Create First Note</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleNotes.map((note) => {
              const checklistDone = note.checklist.filter((c) => c.done).length;
              const checklistTotal = note.checklist.length;
              const metaParts: string[] = [note.category];
              if (note.courseCode) metaParts.push(note.courseCode);
              metaParts.push(formatRelativeDate(note.updatedEpoch));

              return (
                <motion.div
                  key={note.id}
                  role="button"
                  tabIndex={0}
                  whileTap={prefersReduced ? undefined : { scale: 0.99 }}
                  onClick={() => openEditModal(note)}
                  onKeyDown={(e) => {
                    if (
                      (e.key === 'Enter' || e.key === ' ') &&
                      !(e.target as HTMLElement)?.closest('button')
                    ) {
                      e.preventDefault();
                      openEditModal(note);
                    }
                  }}
                  className="w-full ax-card clay-hover rounded-[20px] p-4 text-left flex flex-col gap-2 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug line-clamp-1">
                        {note.title}
                      </h3>
                      <p className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
                        {metaParts.join(' · ')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleQuickPin(e, note)}
                      aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                      title={note.pinned ? 'Unpin' : 'Pin to top'}
                      className={`w-9 h-9 -mr-1 -mt-1 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        note.pinned
                          ? 'bg-[#EBF3FF] dark:bg-[#172B59] text-[#1A64F0] dark:text-[#60A5FA]'
                          : 'text-[#94A3B8] hover:text-[#1A64F0] dark:hover:text-[#60A5FA]'
                      }`}
                    >
                      {note.pinned ? <Pin size={15} className="fill-current" /> : <Pin size={15} />}
                    </button>
                  </div>

                  {note.content.trim() && (
                    <p className="text-[12.5px] font-medium text-[#475569] dark:text-slate-300 leading-relaxed line-clamp-2 whitespace-pre-line">
                      {note.content.trim()}
                    </p>
                  )}

                  {checklistTotal > 0 && (
                    <div className="flex items-center gap-2 pt-0.5 text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                      <ListChecks size={14} />
                      <span>
                        {checklistDone}/{checklistTotal} checklist {checklistTotal === 1 ? 'item' : 'items'}
                      </span>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      {/* Note Editor / Viewer Modal */}
      <ModalPortal>
        <AnimatePresence>
          {editorOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeEditor}
              className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm pt-[max(1.5rem,env(safe-area-inset-top,0px))] sm:px-4"
            >
              <motion.div
                initial={prefersReduced ? { opacity: 0 } : { y: 28, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { y: 24, opacity: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-md rounded-t-[26px] sm:rounded-[26px] max-h-[90dvh] flex flex-col overflow-hidden"
              >
                {/* Modal Top Bar */}
                <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                      <FileText size={17} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[16px] font-extrabold text-white truncate">
                        {editingNoteId ? 'Edit Note' : 'New Note'}
                      </h2>
                      <p className="text-[10.5px] font-medium text-blue-100/90 truncate">
                        Personal Study Notepad
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setForm((prev) => ({ ...prev, pinned: !prev.pinned }))}
                      aria-label={form.pinned ? 'Unpin note' : 'Pin note'}
                      title={form.pinned ? 'Pinned' : 'Pin to top'}
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                        form.pinned
                          ? 'bg-white text-[#1A64F0] border-white shadow-xs'
                          : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
                      }`}
                    >
                      {form.pinned ? <PinOff size={16} /> : <Pin size={16} />}
                    </button>

                    <button
                      type="button"
                      onClick={handleCopyCurrent}
                      aria-label="Copy note text"
                      title="Copy note"
                      className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Copy size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={handleExportTxt}
                      aria-label="Export note as text"
                      title="Download .txt"
                      className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                    >
                      <Download size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={closeEditor}
                      aria-label="Close editor"
                      className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X size={17} />
                    </button>
                  </div>
                </div>

                {/* Scrollable Body */}
                <div className="p-5 space-y-4 overflow-y-auto no-scrollbar">
                  {formError && (
                    <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 px-3.5 py-2.5 text-[12px] font-bold text-rose-600 dark:text-rose-300">
                      {formError}
                    </div>
                  )}

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1.5">
                      Title
                    </label>
                    <input
                      type="text"
                      value={form.title}
                      maxLength={PLANNER_LIMITS.NOTE_TITLE_MAX}
                      onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                      placeholder="e.g., Operating Systems — Deadlock Summary"
                      className="w-full ax-input rounded-xl px-3.5 py-3 text-[13.5px] font-bold"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1.5">
                        Category
                      </label>
                      <select
                        value={form.category}
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            category: e.target.value as NoteCategory,
                          }))
                        }
                        className="w-full ax-input rounded-xl px-3 py-2.5 text-[12.5px] font-bold"
                      >
                        {NOTE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1.5">
                        Course Tag (Optional)
                      </label>
                      <input
                        type="text"
                        value={form.courseCode}
                        maxLength={PLANNER_LIMITS.COURSE_CODE_MAX}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, courseCode: e.target.value }))
                        }
                        placeholder="e.g., CSE-3101"
                        className="w-full ax-input rounded-xl px-3 py-2.5 text-[12.5px] font-bold font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        Notes
                      </label>
                      <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
                        {form.content.length.toLocaleString()} / {PLANNER_LIMITS.NOTE_CONTENT_MAX.toLocaleString()}
                      </span>
                    </div>
                    <textarea
                      rows={6}
                      value={form.content}
                      maxLength={PLANNER_LIMITS.NOTE_CONTENT_MAX}
                      onChange={(e) => setForm((prev) => ({ ...prev, content: e.target.value }))}
                      placeholder="Write lecture notes, key definitions, formulas, or exam reminders..."
                      className="w-full ax-input rounded-xl px-3.5 py-3 text-[13px] font-medium leading-relaxed resize-y min-h-[140px]"
                    />
                  </div>

                  {/* Inline Checklist Section */}
                  <div className="clay-well rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-extrabold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                        <CheckSquare size={14} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                        Checklist ({form.checklist.length})
                      </span>
                    </div>

                    {form.checklist.length > 0 && (
                      <div className="space-y-1.5">
                        {form.checklist.map((item: NoteChecklistItem) => (
                          <div
                            key={item.id}
                            className="flex items-center gap-2 bg-white dark:bg-[#0D1A38] border border-[#D4E3FA] dark:border-[#1D3158] rounded-xl px-2.5 py-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleFormChecklist(item.id)}
                              aria-label={item.done ? 'Mark item incomplete' : 'Mark item complete'}
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                item.done
                                  ? 'bg-[#1A64F0] text-white'
                                  : 'border border-[#BFD7FC] dark:border-[#244282] text-transparent'
                              }`}
                            >
                              <Check size={13} strokeWidth={3} />
                            </button>
                            <span
                              className={`flex-1 text-[12.5px] font-medium break-words ${
                                item.done
                                  ? 'line-through text-[#94A3B8] dark:text-slate-500'
                                  : 'text-[#0F172A] dark:text-slate-100'
                              }`}
                            >
                              {item.text}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFormChecklist(item.id)}
                              aria-label="Remove checklist item"
                              className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-rose-500 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newChecklistText}
                        maxLength={PLANNER_LIMITS.NOTE_CHECKLIST_TEXT_MAX}
                        onChange={(e) => setNewChecklistText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddChecklistItem();
                          }
                        }}
                        placeholder="Add checklist item..."
                        className="flex-1 ax-input rounded-xl px-3 py-2 text-[12px] font-medium"
                      />
                      <button
                        type="button"
                        onClick={handleAddChecklistItem}
                        className="min-h-[38px] px-3 rounded-xl bg-[#1A64F0] hover:bg-[#1555D4] text-white text-[12px] font-bold shrink-0 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#E6EEF9] dark:border-[#1D3158] flex items-center justify-between gap-2.5 shrink-0 bg-white dark:bg-[#0F1B33]">
                  {editingNoteId ? (
                    confirmDelete ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={isSaving}
                          className="min-h-[42px] px-3.5 rounded-xl bg-rose-500 text-white text-[12px] font-extrabold cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="min-h-[42px] px-3 rounded-xl bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-200 text-[12px] font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        aria-label="Delete note"
                        className="min-h-[42px] px-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 size={14} />
                        <span>Delete</span>
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={closeEditor}
                      className="min-h-[42px] px-4 rounded-xl bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-200 text-[12.5px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving}
                    className="min-h-[42px] px-6 rounded-xl gradient-btn text-[12.5px] flex items-center justify-center gap-1.5 cursor-pointer ml-auto"
                  >
                    <Check size={15} strokeWidth={2.5} />
                    <span>{isSaving ? 'Saving...' : editingNoteId ? 'Save Changes' : 'Save Note'}</span>
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}
