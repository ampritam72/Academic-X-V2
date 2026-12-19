/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useMemo, useState } from 'react';
import {
  NotebookPen,
  ListChecks,
  Plus,
  Trash2,
  CalendarPlus,
  Check,
  CalendarCheck2,
  CalendarClock,
  MapPin,
  Pencil,
  Search,
  X,
  Download,
} from 'lucide-react';
import { TapRippleButton } from '../InteractivePrimitives';
import { showToast } from '../Toast';
import { useAcademicCalendar } from '../../context/CalendarContext';
import type {
  ResearchMeetingItem,
  ResearchNote,
  ResearchTask,
  ResearchWorkspace,
} from '../../types/research';
import {
  appendActivity,
  buildIcsForResearchMeetings,
  getDateCountdownLabel,
  makeResearchId,
} from '../../utils/researchUtils';
import { triggerDownloadText } from '../../services/researchHubService';
import { getDhakaNowParts } from '../../utils/academicUtils';

interface ResearchNotesTasksTabProps {
  workspace: ResearchWorkspace;
  onUpdateWorkspace: (next: ResearchWorkspace, autoSyncDrive?: boolean) => void;
}

const NOTE_KIND_META: Record<ResearchNote['kind'], { label: string; className: string }> = {
  idea: {
    label: 'Idea',
    className:
      'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#D4E4FC] dark:border-[#3B82F6]/35',
  },
  observation: {
    label: 'Observation',
    className:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  },
  meeting: {
    label: 'Meeting',
    className:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  },
  journal: {
    label: 'Daily Log',
    className:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
};

const PRIORITY_META: Record<ResearchTask['priority'], { label: string; className: string }> = {
  low: {
    label: 'Low',
    className:
      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  medium: {
    label: 'Medium',
    className:
      'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#D4E4FC] dark:border-[#3B82F6]/35',
  },
  high: {
    label: 'High',
    className:
      'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
  },
};

const MEETING_KIND_META: Record<
  ResearchMeetingItem['kind'],
  { label: string; className: string; calType: 'presentation' | 'assignment' | 'study' }
> = {
  supervisor_meeting: {
    label: 'Supervisor Meeting',
    className:
      'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#D4E4FC] dark:border-[#3B82F6]/35',
    calType: 'study',
  },
  submission: {
    label: 'Submission',
    className:
      'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
    calType: 'assignment',
  },
  presentation: {
    label: 'Presentation / Defense',
    className:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    calType: 'presentation',
  },
  milestone: {
    label: 'Milestone',
    className:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    calType: 'study',
  },
};

export function ResearchNotesTasksTab({
  workspace,
  onUpdateWorkspace,
}: ResearchNotesTasksTabProps) {
  const { createEvent } = useAcademicCalendar();
  const [subView, setSubView] = useState<'notes' | 'tasks' | 'timeline'>('notes');
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [showMeetingForm, setShowMeetingForm] = useState(false);
  const [addingCalId, setAddingCalId] = useState<string | null>(null);

  // Edit IDs
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);

  // Filters
  const [noteSearch, setNoteSearch] = useState('');
  const [noteKindFilter, setNoteKindFilter] = useState<'all' | ResearchNote['kind']>('all');
  const [taskFilter, setTaskFilter] = useState<'all' | 'pending' | 'completed' | 'high'>('all');

  const [noteForm, setNoteForm] = useState({
    kind: 'idea' as ResearchNote['kind'],
    title: '',
    content: '',
  });

  const [taskForm, setTaskForm] = useState({
    title: '',
    dueDate: '',
    priority: 'medium' as ResearchTask['priority'],
  });

  const [meetingForm, setMeetingForm] = useState({
    title: '',
    kind: 'supervisor_meeting' as ResearchMeetingItem['kind'],
    date: getDhakaNowParts().dateStr,
    time: '',
    location: '',
    agenda: '',
  });

  const meetings = useMemo(
    () =>
      [...(workspace.meetings || [])].sort((a, b) =>
        `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`)
      ),
    [workspace.meetings]
  );

  const filteredNotes = useMemo(() => {
    const q = noteSearch.trim().toLowerCase();
    return workspace.notes.filter((n) => {
      if (noteKindFilter !== 'all' && n.kind !== noteKindFilter) return false;
      if (!q) return true;
      return n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q);
    });
  }, [workspace.notes, noteSearch, noteKindFilter]);

  const filteredTasks = useMemo(() => {
    return workspace.tasks.filter((t) => {
      if (taskFilter === 'pending') return !t.completed;
      if (taskFilter === 'completed') return t.completed;
      if (taskFilter === 'high') return t.priority === 'high' && !t.completed;
      return true;
    });
  }, [workspace.tasks, taskFilter]);

  const startEditNote = (note: ResearchNote) => {
    setEditingNoteId(note.id);
    setNoteForm({ kind: note.kind, title: note.title, content: note.content });
    setShowNoteForm(true);
  };

  const startEditTask = (task: ResearchTask) => {
    setEditingTaskId(task.id);
    setTaskForm({
      title: task.title,
      dueDate: task.dueDate || '',
      priority: task.priority,
    });
    setShowTaskForm(true);
  };

  const startEditMeeting = (item: ResearchMeetingItem) => {
    setEditingMeetingId(item.id);
    setMeetingForm({
      title: item.title,
      kind: item.kind,
      date: item.date,
      time: item.time || '',
      location: item.location || '',
      agenda: item.agenda || '',
    });
    setShowMeetingForm(true);
  };

  const handleExportIcs = () => {
    if (meetings.length === 0) {
      showToast('Add at least one schedule event first', 'info');
      return;
    }
    const ics = buildIcsForResearchMeetings(workspace.title, meetings);
    const safeName = workspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'research';
    triggerDownloadText(`${safeName}_schedule.ics`, ics, 'text/calendar');
    showToast('Calendar file (.ics) downloaded!', 'success');
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteForm.title.trim() || !noteForm.content.trim()) {
      showToast('Enter both a note title and content', 'error');
      return;
    }
    const now = Date.now();
    if (editingNoteId) {
      onUpdateWorkspace(
        {
          ...workspace,
          notes: workspace.notes.map((n) =>
            n.id === editingNoteId
              ? {
                  ...n,
                  kind: noteForm.kind,
                  title: noteForm.title.trim(),
                  content: noteForm.content.trim(),
                  updatedAt: now,
                }
              : n
          ),
          activity: appendActivity(workspace, 'Note updated', noteForm.title.trim()),
          updatedAt: now,
        },
        true
      );
      showToast('Research note updated!', 'success');
    } else {
      const note: ResearchNote = {
        id: makeResearchId('note'),
        kind: noteForm.kind,
        title: noteForm.title.trim(),
        content: noteForm.content.trim(),
        dateStr: getDhakaNowParts().dateStr,
        createdAt: now,
        updatedAt: now,
      };
      onUpdateWorkspace(
        {
          ...workspace,
          notes: [note, ...workspace.notes],
          activity: appendActivity(workspace, 'Note added', note.title),
          updatedAt: now,
        },
        true
      );
      showToast('Research note saved!', 'success');
    }
    setNoteForm({ kind: 'idea', title: '', content: '' });
    setEditingNoteId(null);
    setShowNoteForm(false);
  };

  const handleDeleteNote = (note: ResearchNote) => {
    if (editingNoteId === note.id) {
      setEditingNoteId(null);
      setNoteForm({ kind: 'idea', title: '', content: '' });
      setShowNoteForm(false);
    }
    onUpdateWorkspace(
      {
        ...workspace,
        notes: workspace.notes.filter((n) => n.id !== note.id),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim()) {
      showToast('Enter a task title', 'error');
      return;
    }
    if (editingTaskId) {
      onUpdateWorkspace(
        {
          ...workspace,
          tasks: workspace.tasks.map((t) =>
            t.id === editingTaskId
              ? {
                  ...t,
                  title: taskForm.title.trim(),
                  dueDate: taskForm.dueDate || undefined,
                  priority: taskForm.priority,
                }
              : t
          ),
          activity: appendActivity(workspace, 'Task updated', taskForm.title.trim()),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Task updated!', 'success');
    } else {
      const task: ResearchTask = {
        id: makeResearchId('task'),
        title: taskForm.title.trim(),
        dueDate: taskForm.dueDate || undefined,
        priority: taskForm.priority,
        completed: false,
        createdAt: Date.now(),
      };
      onUpdateWorkspace(
        {
          ...workspace,
          tasks: [task, ...workspace.tasks],
          activity: appendActivity(workspace, 'Task created', task.title),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Task added!', 'success');
    }
    setTaskForm({ title: '', dueDate: '', priority: 'medium' });
    setEditingTaskId(null);
    setShowTaskForm(false);
  };

  const toggleTask = (task: ResearchTask) => {
    onUpdateWorkspace(
      {
        ...workspace,
        tasks: workspace.tasks.map((t) =>
          t.id === task.id ? { ...t, completed: !t.completed } : t
        ),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleDeleteTask = (task: ResearchTask) => {
    if (editingTaskId === task.id) {
      setEditingTaskId(null);
      setTaskForm({ title: '', dueDate: '', priority: 'medium' });
      setShowTaskForm(false);
    }
    onUpdateWorkspace(
      {
        ...workspace,
        tasks: workspace.tasks.filter((t) => t.id !== task.id),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleAddTaskToCalendar = async (task: ResearchTask) => {
    const targetDate = task.dueDate || getDhakaNowParts().dateStr;
    setAddingCalId(task.id);
    try {
      await createEvent({
        type: 'study',
        title: `[Research] ${task.title}`,
        course: workspace.title.slice(0, 32),
        date: targetDate,
        startTime: '',
        endTime: '',
        allDay: true,
        room: '',
        teacher: workspace.supervisor !== 'To be assigned' ? workspace.supervisor : '',
        description: `From Research Hub workspace: ${workspace.title}`,
        submissionInstructions: '',
        examSubtype: '',
        presentationMode: '',
        classType: '',
        priority: task.priority,
        reminder: '1d',
      });
      onUpdateWorkspace(
        {
          ...workspace,
          tasks: workspace.tasks.map((t) =>
            t.id === task.id ? { ...t, addedToCalendar: true } : t
          ),
          activity: appendActivity(workspace, 'Task sent to Calendar', `${task.title} (${targetDate})`),
          updatedAt: Date.now(),
        },
        true
      );
      showToast(`Added to Academic Calendar (${targetDate})`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not add task to Calendar', 'error');
    } finally {
      setAddingCalId(null);
    }
  };

  const handleSaveMeeting = (e: React.FormEvent) => {
    e.preventDefault();
    if (!meetingForm.title.trim() || !meetingForm.date) {
      showToast('Enter a title and date', 'error');
      return;
    }
    if (editingMeetingId) {
      onUpdateWorkspace(
        {
          ...workspace,
          meetings: (workspace.meetings || []).map((m) =>
            m.id === editingMeetingId
              ? {
                  ...m,
                  title: meetingForm.title.trim(),
                  kind: meetingForm.kind,
                  date: meetingForm.date,
                  time: meetingForm.time.trim() || undefined,
                  location: meetingForm.location.trim() || undefined,
                  agenda: meetingForm.agenda.trim() || undefined,
                }
              : m
          ),
          activity: appendActivity(workspace, 'Schedule updated', `${meetingForm.title.trim()} (${meetingForm.date})`),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Event updated!', 'success');
    } else {
      const item: ResearchMeetingItem = {
        id: makeResearchId('mtg'),
        title: meetingForm.title.trim(),
        kind: meetingForm.kind,
        date: meetingForm.date,
        time: meetingForm.time.trim() || undefined,
        location: meetingForm.location.trim() || undefined,
        agenda: meetingForm.agenda.trim() || undefined,
        createdAt: Date.now(),
      };
      onUpdateWorkspace(
        {
          ...workspace,
          meetings: [item, ...(workspace.meetings || [])],
          activity: appendActivity(workspace, 'Schedule added', `${item.title} (${item.date})`),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Research event scheduled!', 'success');
    }
    setMeetingForm({
      title: '',
      kind: 'supervisor_meeting',
      date: getDhakaNowParts().dateStr,
      time: '',
      location: '',
      agenda: '',
    });
    setEditingMeetingId(null);
    setShowMeetingForm(false);
  };

  const handleDeleteMeeting = (item: ResearchMeetingItem) => {
    if (editingMeetingId === item.id) {
      setEditingMeetingId(null);
      setMeetingForm({
        title: '',
        kind: 'supervisor_meeting',
        date: getDhakaNowParts().dateStr,
        time: '',
        location: '',
        agenda: '',
      });
      setShowMeetingForm(false);
    }
    onUpdateWorkspace(
      {
        ...workspace,
        meetings: (workspace.meetings || []).filter((m) => m.id !== item.id),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleAddMeetingToCalendar = async (item: ResearchMeetingItem) => {
    setAddingCalId(item.id);
    try {
      const meta = MEETING_KIND_META[item.kind] || MEETING_KIND_META.supervisor_meeting;
      await createEvent({
        type: meta.calType,
        title: `[Research] ${item.title}`,
        course: workspace.title.slice(0, 32),
        date: item.date,
        startTime: item.time || '',
        endTime: '',
        allDay: !item.time,
        room: item.location || '',
        teacher: workspace.supervisor !== 'To be assigned' ? workspace.supervisor : '',
        description: item.agenda || `From Research Hub: ${workspace.title}`,
        submissionInstructions: '',
        examSubtype: '',
        presentationMode: item.kind === 'presentation' ? 'group' : '',
        classType: '',
        priority: item.kind === 'submission' || item.kind === 'presentation' ? 'high' : 'medium',
        reminder: '1d',
      });
      onUpdateWorkspace(
        {
          ...workspace,
          meetings: (workspace.meetings || []).map((m) =>
            m.id === item.id ? { ...m, addedToCalendar: true } : m
          ),
          activity: appendActivity(workspace, 'Event sent to Calendar', item.title),
          updatedAt: Date.now(),
        },
        true
      );
      showToast(`Added to Academic Calendar (${item.date})`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not add event to Calendar', 'error');
    } finally {
      setAddingCalId(null);
    }
  };

  const completedTaskCount = workspace.tasks.filter((t) => t.completed).length;
  const pendingCount = workspace.tasks.length - completedTaskCount;
  const taskProgressPct =
    workspace.tasks.length > 0 ? Math.round((completedTaskCount / workspace.tasks.length) * 100) : 0;

  return (
    <div className="space-y-3.5">
      {/* Switcher + Add Action */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex bg-[#EBF3FF] dark:bg-[#111B33] border border-[#CFE0FC] dark:border-[#1E3A70] p-1 rounded-[12px] gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSubView('notes')}
            className={`px-2.5 py-1.5 rounded-[9px] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
              subView === 'notes'
                ? 'bg-[#1A64F0] text-white shadow-xs'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            <NotebookPen size={12} />
            Notes ({workspace.notes.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('tasks')}
            className={`px-2.5 py-1.5 rounded-[9px] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
              subView === 'tasks'
                ? 'bg-[#1A64F0] text-white shadow-xs'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            <ListChecks size={12} />
            Tasks ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setSubView('timeline')}
            className={`px-2.5 py-1.5 rounded-[9px] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
              subView === 'timeline'
                ? 'bg-[#1A64F0] text-white shadow-xs'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            <CalendarClock size={12} />
            Schedule ({meetings.length})
          </button>
        </div>

        <TapRippleButton
          onClick={() => {
            if (subView === 'notes') {
              if (showNoteForm && !editingNoteId) setShowNoteForm(false);
              else {
                setEditingNoteId(null);
                setNoteForm({ kind: 'idea', title: '', content: '' });
                setShowNoteForm(true);
              }
            } else if (subView === 'tasks') {
              if (showTaskForm && !editingTaskId) setShowTaskForm(false);
              else {
                setEditingTaskId(null);
                setTaskForm({ title: '', dueDate: '', priority: 'medium' });
                setShowTaskForm(true);
              }
            } else {
              if (showMeetingForm && !editingMeetingId) setShowMeetingForm(false);
              else {
                setEditingMeetingId(null);
                setMeetingForm({
                  title: '',
                  kind: 'supervisor_meeting',
                  date: getDhakaNowParts().dateStr,
                  time: '',
                  location: '',
                  agenda: '',
                });
                setShowMeetingForm(true);
              }
            }
          }}
          className="h-9 px-3 rounded-[11px] gradient-btn text-[11.5px] font-extrabold inline-flex items-center gap-1 shrink-0"
        >
          <Plus size={14} />
          {subView === 'notes' ? 'Note' : subView === 'tasks' ? 'Task' : 'Event'}
        </TapRippleButton>
      </div>

      {/* NOTES VIEW */}
      {subView === 'notes' && (
        <>
          {showNoteForm && (
            <form onSubmit={handleSaveNote} className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
              <p className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                {editingNoteId ? 'Edit Research Note' : 'New Research Note'}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(['idea', 'observation', 'meeting', 'journal'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setNoteForm({ ...noteForm, kind })}
                    className={`px-2.5 py-1 rounded-[9px] text-[11px] font-extrabold border cursor-pointer ${
                      noteForm.kind === kind
                        ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                        : 'bg-[#F5F8FF] dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#DCE8FA] dark:border-[#1E2E52]'
                    }`}
                  >
                    {NOTE_KIND_META[kind].label}
                  </button>
                ))}
              </div>
              <input
                value={noteForm.title}
                onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
                placeholder="Note title *"
                className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              <textarea
                rows={4}
                value={noteForm.content}
                onChange={(e) => setNoteForm({ ...noteForm, content: e.target.value })}
                placeholder="Write observations, meeting feedback, or daily research log..."
                className="w-full p-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] resize-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-10 rounded-[12px] gradient-btn text-[12.5px] font-extrabold cursor-pointer"
                >
                  {editingNoteId ? 'Update Note' : 'Save Note'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowNoteForm(false);
                    setEditingNoteId(null);
                  }}
                  className="px-4 h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[12px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {workspace.notes.length > 0 && (
            <div className="space-y-2">
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                />
                <input
                  value={noteSearch}
                  onChange={(e) => setNoteSearch(e.target.value)}
                  placeholder="Search notes..."
                  className="w-full h-9 pl-9 pr-8 rounded-[11px] bg-white dark:bg-[#0D1A38] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                />
                {noteSearch && (
                  <button
                    type="button"
                    onClick={() => setNoteSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {(['all', 'idea', 'observation', 'meeting', 'journal'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setNoteKindFilter(kind)}
                    className={`shrink-0 px-2.5 py-1 rounded-[9px] text-[10.5px] font-extrabold border cursor-pointer ${
                      noteKindFilter === kind
                        ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                        : 'bg-[#F0F6FF] dark:bg-[#111B33] text-[#1E3A8A] dark:text-slate-300 border-[#CFE0FC] dark:border-[#1E3A70]'
                    }`}
                  >
                    {kind === 'all' ? 'All Notes' : NOTE_KIND_META[kind].label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {workspace.notes.length === 0 ? (
            <div className="ax-card rounded-[20px] p-7 text-center space-y-1.5">
              <NotebookPen size={23} className="mx-auto text-[#1A64F0]/75" />
              <p className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                No research notes yet
              </p>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                Keep daily progress logs, supervisor meeting notes & ideas saved inside Drive.
              </p>
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="ax-card rounded-[18px] p-5 text-center text-[12px] text-[#64748B] dark:text-slate-400">
              No notes match the current filter.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredNotes.map((note) => {
                const meta = NOTE_KIND_META[note.kind] || NOTE_KIND_META.idea;
                return (
                  <div key={note.id} className="ax-card rounded-[18px] p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${meta.className}`}>
                          {meta.label}
                        </span>
                        <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
                          {note.dateStr}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditNote(note)}
                          className="w-7 h-7 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center cursor-pointer"
                          title="Edit note"
                        >
                          <Pencil size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(note)}
                          className="w-7 h-7 rounded-[9px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                          title="Delete note"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                    <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                      {note.title}
                    </h4>
                    <p className="text-[12px] text-[#334155] dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {note.content}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* TASKS VIEW */}
      {subView === 'tasks' && (
        <>
          {workspace.tasks.length > 0 && (
            <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[18px] p-3.5 space-y-2">
              <div className="flex items-center justify-between text-[11.5px] font-extrabold">
                <span className="text-[#0F172A] dark:text-white">Task Progress</span>
                <span className="text-[#1A64F0] dark:text-[#93C5FD] tabular-nums">
                  {completedTaskCount}/{workspace.tasks.length} done ({taskProgressPct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#E6EFFC] dark:bg-[#111B33] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#1A64F0] to-[#3B82F6] transition-all duration-300"
                  style={{ width: `${taskProgressPct}%` }}
                />
              </div>
              <div className="flex items-center gap-1.5 pt-0.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'pending', label: `Pending (${pendingCount})` },
                    { id: 'completed', label: `Done (${completedTaskCount})` },
                    { id: 'high', label: 'High Priority' },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setTaskFilter(chip.id)}
                    className={`shrink-0 px-2.5 py-1 rounded-[9px] text-[10.5px] font-extrabold border cursor-pointer ${
                      taskFilter === chip.id
                        ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                        : 'bg-[#F0F6FF] dark:bg-[#111B33] text-[#1E3A8A] dark:text-slate-300 border-[#CFE0FC] dark:border-[#1E3A70]'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {showTaskForm && (
            <form onSubmit={handleSaveTask} className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
              <p className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                {editingTaskId ? 'Edit Task' : 'New Task'}
              </p>
              <input
                value={taskForm.title}
                onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                placeholder="Task title (e.g. Clean dataset missing values) *"
                className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                  className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                />
                <select
                  value={taskForm.priority}
                  onChange={(e) =>
                    setTaskForm({
                      ...taskForm,
                      priority: e.target.value as ResearchTask['priority'],
                    })
                  }
                  className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                </select>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-10 rounded-[12px] gradient-btn text-[12.5px] font-extrabold cursor-pointer"
                >
                  {editingTaskId ? 'Update Task' : 'Add Task'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowTaskForm(false);
                    setEditingTaskId(null);
                  }}
                  className="px-4 h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[12px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {workspace.tasks.length === 0 ? (
            <div className="ax-card rounded-[20px] p-7 text-center space-y-1.5">
              <ListChecks size={23} className="mx-auto text-[#1A64F0]/75" />
              <p className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                No tasks added yet
              </p>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                Break milestones into actionable tasks and send deadlines straight to Academic Calendar.
              </p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="ax-card rounded-[18px] p-5 text-center text-[12px] text-[#64748B] dark:text-slate-400">
              No tasks match this filter.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredTasks.map((task) => {
                const pMeta = PRIORITY_META[task.priority] || PRIORITY_META.medium;
                return (
                  <div
                    key={task.id}
                    className={`ax-card rounded-[16px] p-3.5 flex items-start gap-3 ${
                      task.completed ? 'opacity-75' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTask(task)}
                      aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                      className={`mt-0.5 w-6 h-6 rounded-[8px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        task.completed
                          ? 'bg-emerald-500 border-emerald-500 text-white'
                          : 'border-[#B9CFF5] dark:border-[#2C4270] bg-white dark:bg-[#111B33]'
                      }`}
                    >
                      {task.completed && <Check size={14} />}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p
                        className={`text-[13px] font-extrabold leading-snug ${
                          task.completed
                            ? 'line-through text-[#64748B] dark:text-slate-400'
                            : 'text-[#0F172A] dark:text-white'
                        }`}
                      >
                        {task.title}
                      </p>
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${pMeta.className}`}>
                          {pMeta.label}
                        </span>
                        {task.dueDate && (
                          <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
                            Due {task.dueDate}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditTask(task)}
                        className="w-8 h-8 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center cursor-pointer"
                        title="Edit task"
                      >
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={addingCalId === task.id}
                        onClick={() => handleAddTaskToCalendar(task)}
                        title="Send to Academic Calendar"
                        className={`h-8 px-2 rounded-[9px] text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                          task.addedToCalendar
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD]'
                        }`}
                      >
                        {task.addedToCalendar ? <CalendarCheck2 size={13} /> : <CalendarPlus size={13} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task)}
                        className="w-8 h-8 rounded-[9px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                        title="Delete task"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* RESEARCH SCHEDULE / MEETINGS TIMELINE VIEW */}
      {subView === 'timeline' && (
        <>
          {meetings.length > 0 && (
            <div className="flex items-center justify-between gap-2 px-0.5">
              <p className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                {meetings.length} scheduled item{meetings.length === 1 ? '' : 's'}
              </p>
              <button
                type="button"
                onClick={handleExportIcs}
                className="h-8 px-2.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Download size={12} />
                Export .ics
              </button>
            </div>
          )}

          {showMeetingForm && (
            <form onSubmit={handleSaveMeeting} className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
              <p className="text-[11.5px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                {editingMeetingId ? 'Edit Scheduled Event' : 'Schedule New Event'}
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {(['supervisor_meeting', 'submission', 'presentation', 'milestone'] as const).map(
                  (kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => setMeetingForm({ ...meetingForm, kind })}
                      className={`px-2 py-1.5 rounded-[9px] text-[10.5px] font-extrabold border cursor-pointer ${
                        meetingForm.kind === kind
                          ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                          : 'bg-[#F5F8FF] dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#DCE8FA] dark:border-[#1E2E52]'
                      }`}
                    >
                      {MEETING_KIND_META[kind].label}
                    </button>
                  )
                )}
              </div>
              <input
                value={meetingForm.title}
                onChange={(e) => setMeetingForm({ ...meetingForm, title: e.target.value })}
                placeholder="Event title (e.g. Proposal Defense / Weekly Sync) *"
                className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={meetingForm.date}
                  onChange={(e) => setMeetingForm({ ...meetingForm, date: e.target.value })}
                  className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none"
                />
                <input
                  type="time"
                  value={meetingForm.time}
                  onChange={(e) => setMeetingForm({ ...meetingForm, time: e.target.value })}
                  className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none"
                />
              </div>
              <input
                value={meetingForm.location}
                onChange={(e) => setMeetingForm({ ...meetingForm, location: e.target.value })}
                placeholder="Room / Google Meet link (optional)"
                className="w-full h-9 px-3 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] text-[#0F172A] dark:text-white outline-none"
              />
              <textarea
                rows={2}
                value={meetingForm.agenda}
                onChange={(e) => setMeetingForm({ ...meetingForm, agenda: e.target.value })}
                placeholder="Agenda or deliverables (optional)"
                className="w-full p-2.5 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] text-[#0F172A] dark:text-white outline-none resize-none"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 h-10 rounded-[12px] gradient-btn text-[12.5px] font-extrabold cursor-pointer"
                >
                  {editingMeetingId ? 'Update Event' : 'Save Event'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMeetingForm(false);
                    setEditingMeetingId(null);
                  }}
                  className="px-4 h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[12px] font-bold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {meetings.length === 0 ? (
            <div className="ax-card rounded-[20px] p-7 text-center space-y-1.5">
              <CalendarClock size={23} className="mx-auto text-[#1A64F0]/75" />
              <p className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                No meetings or deadlines scheduled
              </p>
              <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                Schedule supervisor meetings, draft submissions, and defense dates with countdown reminders & .ics export.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {meetings.map((item) => {
                const meta = MEETING_KIND_META[item.kind] || MEETING_KIND_META.supervisor_meeting;
                const countdown = getDateCountdownLabel(item.date);
                const toneClass =
                  countdown.tone === 'overdue'
                    ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : countdown.tone === 'today' || countdown.tone === 'soon'
                    ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD]';
                return (
                  <div key={item.id} className="ax-card rounded-[18px] p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border ${meta.className}`}>
                            {meta.label}
                          </span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${toneClass}`}>
                            {countdown.label}
                          </span>
                        </div>
                        <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                          {item.title}
                        </h4>
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 flex items-center flex-wrap gap-2">
                          <span>
                            {item.date}
                            {item.time ? ` · ${item.time}` : ''}
                          </span>
                          {item.location && (
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin size={11} />
                              {item.location}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditMeeting(item)}
                          className="w-8 h-8 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center cursor-pointer"
                          title="Edit event"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          disabled={addingCalId === item.id}
                          onClick={() => handleAddMeetingToCalendar(item)}
                          title="Send to Academic Calendar"
                          className={`h-8 px-2 rounded-[9px] text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                            item.addedToCalendar
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD]'
                          }`}
                        >
                          {item.addedToCalendar ? <CalendarCheck2 size={13} /> : <CalendarPlus size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMeeting(item)}
                          className="w-8 h-8 rounded-[9px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                          title="Delete event"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    {item.agenda && (
                      <p className="text-[11.5px] text-[#475569] dark:text-slate-300 pt-1 border-t border-[#EEF3FB] dark:border-[#1E2E52]">
                        {item.agenda}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
