/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState, type FormEvent, type MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  ListTodo,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import { showToast } from '../components/Toast';
import { ModalPortal } from '../components/ModalPortal';
import { SkeletonBone } from '../components/SkeletonLoaders';
import { addDays } from '../utils/calendarDateUtils';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import {
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  type PersonalTask,
  type PersonalTaskInput,
  type TaskCategory,
  type TaskFilterTab,
  type TaskPriority,
  type TaskSubtask,
} from '../types/planner';
import {
  filterPersonalTasks,
  formatTaskDueLabel,
  generatePlannerId,
  isTaskOverdue,
  PLANNER_LIMITS,
  validateTaskInput,
} from '../utils/plannerUtils';

interface TaskPlannerScreenProps {
  onBack: () => void;
}

const EMPTY_TASK_FORM: PersonalTaskInput = {
  title: '',
  description: '',
  priority: 'medium',
  category: 'Study',
  courseCode: '',
  dueDate: '',
  dueTime: '',
  completed: false,
  subtasks: [],
};

const FILTER_TABS: { id: TaskFilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Done' },
];

const PRIORITY_STYLES: Record<
  TaskPriority,
  { label: string; dot: string; ring: string; text: string }
> = {
  high: {
    label: 'High',
    dot: 'bg-rose-500',
    ring: 'border-rose-400 dark:border-rose-500',
    text: 'text-rose-600 dark:text-rose-400',
  },
  medium: {
    label: 'Medium',
    dot: 'bg-[#1A64F0] dark:bg-[#60A5FA]',
    ring: 'border-[#93C5FD] dark:border-[#3B82F6]',
    text: 'text-[#1A64F0] dark:text-[#60A5FA]',
  },
  low: {
    label: 'Low',
    dot: 'bg-slate-400',
    ring: 'border-slate-300 dark:border-slate-600',
    text: 'text-[#64748B] dark:text-slate-400',
  },
};

export function TaskPlannerScreen({ onBack }: TaskPlannerScreenProps) {
  const prefersReduced = useReducedMotion();
  const {
    tasks,
    todayStr,
    isLoading,
    stats,
    addTask,
    editTask,
    toggleTaskComplete,
    removeTask,
    clearCompletedTasks,
  } = usePlanner();

  const [tab, setTab] = useState<TaskFilterTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<'All' | TaskCategory>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Quick-add bar state
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('medium');
  const [isQuickSaving, setIsQuickSaving] = useState(false);

  // Full editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [form, setForm] = useState<PersonalTaskInput>(EMPTY_TASK_FORM);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmClearDone, setConfirmClearDone] = useState(false);

  const visibleTasks = useMemo(
    () => filterPersonalTasks(tasks, tab, categoryFilter, searchQuery, todayStr),
    [tasks, tab, categoryFilter, searchQuery, todayStr]
  );

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || isQuickSaving) return;
    setIsQuickSaving(true);
    try {
      const defaultDueDate =
        tab === 'today' ? todayStr : tab === 'upcoming' ? addDays(todayStr, 1) : '';
      await addTask({
        ...EMPTY_TASK_FORM,
        title,
        priority: quickPriority,
        dueDate: defaultDueDate,
        category: categoryFilter === 'All' ? 'Study' : categoryFilter,
      });
      setQuickTitle('');
      showToast('Task added.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not add task.', 'error');
    } finally {
      setIsQuickSaving(false);
    }
  };

  const openCreateModal = () => {
    setEditingTaskId(null);
    setForm({
      ...EMPTY_TASK_FORM,
      dueDate: tab === 'today' ? todayStr : tab === 'upcoming' ? addDays(todayStr, 1) : '',
      category: categoryFilter === 'All' ? 'Study' : categoryFilter,
    });
    setNewSubtaskTitle('');
    setFormError(null);
    setConfirmDelete(false);
    setEditorOpen(true);
  };

  const openEditModal = (task: PersonalTask) => {
    setEditingTaskId(task.id);
    setForm({
      title: task.title,
      description: task.description,
      priority: task.priority,
      category: task.category,
      courseCode: task.courseCode,
      dueDate: task.dueDate,
      dueTime: task.dueTime,
      completed: task.completed,
      subtasks: task.subtasks.map((s) => ({ ...s })),
    });
    setNewSubtaskTitle('');
    setFormError(null);
    setConfirmDelete(false);
    setEditorOpen(true);
  };

  const closeEditor = () => {
    if (isSaving) return;
    setEditorOpen(false);
    setEditingTaskId(null);
    setConfirmDelete(false);
  };

  const handleAddSubtask = () => {
    const title = newSubtaskTitle.trim();
    if (!title) return;
    if (form.subtasks.length >= PLANNER_LIMITS.TASK_SUBTASKS_MAX) {
      showToast(`Maximum ${PLANNER_LIMITS.TASK_SUBTASKS_MAX} steps per task.`, 'error');
      return;
    }
    setForm((prev) => ({
      ...prev,
      subtasks: [
        ...prev.subtasks,
        {
          id: generatePlannerId('sub'),
          title: title.slice(0, PLANNER_LIMITS.TASK_SUBTASK_TITLE_MAX),
          done: false,
        },
      ],
    }));
    setNewSubtaskTitle('');
  };

  const handleToggleFormSubtask = (subId: string) => {
    setForm((prev) => ({
      ...prev,
      subtasks: prev.subtasks.map((s) => (s.id === subId ? { ...s, done: !s.done } : s)),
    }));
  };

  const handleRemoveFormSubtask = (subId: string) => {
    setForm((prev) => ({
      ...prev,
      subtasks: prev.subtasks.filter((s) => s.id !== subId),
    }));
  };

  const handleSave = async () => {
    const pendingStep = newSubtaskTitle.trim();
    const nextForm: PersonalTaskInput =
      pendingStep && form.subtasks.length < PLANNER_LIMITS.TASK_SUBTASKS_MAX
        ? {
            ...form,
            subtasks: [
              ...form.subtasks,
              {
                id: generatePlannerId('sub'),
                title: pendingStep.slice(0, PLANNER_LIMITS.TASK_SUBTASK_TITLE_MAX),
                done: false,
              },
            ],
          }
        : form;

    const errors = validateTaskInput(nextForm);
    const firstError = Object.values(errors)[0];
    if (firstError) {
      setFormError(firstError);
      return;
    }

    if (nextForm !== form) {
      setForm(nextForm);
      setNewSubtaskTitle('');
    }

    setIsSaving(true);
    setFormError(null);
    try {
      if (editingTaskId) {
        await editTask(editingTaskId, nextForm);
        showToast('Task updated.', 'success');
      } else {
        await addTask(nextForm);
        showToast('Task planned.', 'success');
      }
      setEditorOpen(false);
      setEditingTaskId(null);
    } catch (err: any) {
      setFormError(err?.message || 'Could not save task.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingTaskId) return;
    setIsSaving(true);
    try {
      await removeTask(editingTaskId);
      showToast('Task removed.', 'info');
      setEditorOpen(false);
      setEditingTaskId(null);
    } catch {
      showToast('Could not delete task.', 'error');
    } finally {
      setIsSaving(false);
      setConfirmDelete(false);
    }
  };

  const handleToggleDone = async (e: MouseEvent, task: PersonalTask) => {
    e.stopPropagation();
    try {
      await toggleTaskComplete(task.id, !task.completed);
    } catch {
      showToast('Could not update task status.', 'error');
    }
  };

  const handleClearCompleted = async () => {
    try {
      const removed = await clearCompletedTasks();
      setConfirmClearDone(false);
      if (removed > 0) {
        showToast(`Cleared ${removed} completed ${removed === 1 ? 'task' : 'tasks'}.`, 'info');
      }
    } catch {
      showToast('Failed to clear completed tasks.', 'error');
    }
  };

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
                Task Planner
              </h1>
              <p className="text-[11.5px] font-medium text-blue-100/90 mt-0.5 truncate">
                {stats.pendingTasks} pending · {stats.completionPct}% completed
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SaveToDriveButton
              compact
              getPayload={() => {
                if (tasks.length === 0) {
                  showToast('Add a task before uploading to Drive.', 'info');
                  return null;
                }
                const lines = tasks.map(
                  (t) => `[${t.completed ? 'x' : ' '}] ${t.title}${t.dueDate ? ` (Due: ${t.dueDate})` : ''} — ${t.priority.toUpperCase()}`
                );
                return {
                  subfolder: 'Task Planner',
                  fileName: `AcademicX_Tasks_${new Date().toISOString().slice(0, 10)}.txt`,
                  mimeType: 'text/plain',
                  data: lines.join('\n'),
                };
              }}
            />
            <button
              type="button"
              onClick={openCreateModal}
              className="min-h-[40px] px-3.5 rounded-xl bg-white hover:bg-[#EBF3FF] text-[#1A64F0] font-extrabold text-[12px] flex items-center gap-1.5 shadow-sm active:scale-95 transition-transform shrink-0 cursor-pointer"
            >
              <Plus size={16} strokeWidth={2.6} />
              <span>New Task</span>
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
            placeholder="Search tasks, courses, or steps..."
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

        {/* Primary Filter Tabs */}
        <div className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar pb-0.5">
          {FILTER_TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative px-3.5 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors min-h-[34px] cursor-pointer ${
                  active
                    ? 'text-[#1A64F0]'
                    : 'bg-white/15 text-white border border-white/20 hover:bg-white/22'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="taskPlannerFilterTab"
                    transition={
                      prefersReduced
                        ? { duration: 0.1 }
                        : { type: 'spring', stiffness: 440, damping: 32 }
                    }
                    className="absolute inset-0 rounded-full bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="px-5 pt-4 space-y-4">
        {/* Compact Overview Progress Card */}
        <section className="ax-card rounded-[20px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-4">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Pending
                </p>
                <p className="text-[20px] font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums leading-tight">
                  {stats.pendingTasks}
                </p>
              </div>
              <div className="h-7 w-[1px] bg-[#E6EEF9] dark:bg-[#1D3158]" />
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Due Today
                </p>
                <p className="text-[20px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] font-mono tabular-nums leading-tight">
                  {stats.todayPendingTasks}
                </p>
              </div>
              <div className="h-7 w-[1px] bg-[#E6EEF9] dark:bg-[#1D3158]" />
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Completed
                </p>
                <p className="text-[20px] font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums leading-tight">
                  {stats.completedTasks}
                </p>
              </div>
            </div>

            <span className="text-[13px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] font-mono tabular-nums">
              {stats.completionPct}%
            </span>
          </div>

          <div className="h-2 w-full rounded-full bg-[#EBF3FF] dark:bg-[#162344] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1A64F0] dark:bg-[#3B82F6] transition-all duration-300"
              style={{ width: `${stats.completionPct}%` }}
            />
          </div>

          {stats.overdueTasks > 0 && (
            <p className="text-[11.5px] font-bold text-rose-600 dark:text-rose-400">
              {stats.overdueTasks} overdue {stats.overdueTasks === 1 ? 'task' : 'tasks'} need attention
            </p>
          )}
        </section>

        {/* Fast Quick-Add Bar */}
        <form onSubmit={handleQuickAdd} className="ax-card rounded-[18px] p-2.5 flex items-center gap-2">
          <input
            type="text"
            value={quickTitle}
            maxLength={PLANNER_LIMITS.TASK_TITLE_MAX}
            onChange={(e) => setQuickTitle(e.target.value)}
            placeholder="Quick add a task..."
            className="flex-1 min-w-0 bg-transparent px-2.5 py-2 text-[13px] font-semibold text-[#0F172A] dark:text-white placeholder:text-[#64748B] outline-none"
          />

          <button
            type="button"
            onClick={() =>
              setQuickPriority((prev) =>
                prev === 'high' ? 'medium' : prev === 'medium' ? 'low' : 'high'
              )
            }
            title="Cycle priority"
            className="min-h-[36px] px-2.5 rounded-xl bg-[#F0F6FF] dark:bg-[#142345] border border-[#D4E4FC] dark:border-[#244282] text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <span className={`w-2 h-2 rounded-full ${PRIORITY_STYLES[quickPriority].dot}`} />
            <span className="text-[#0F172A] dark:text-slate-100">
              {PRIORITY_STYLES[quickPriority].label}
            </span>
          </button>

          <button
            type="submit"
            disabled={!quickTitle.trim() || isQuickSaving}
            aria-label="Add quick task"
            className="w-10 h-10 rounded-xl gradient-btn flex items-center justify-center shrink-0 disabled:opacity-50 cursor-pointer"
          >
            <Plus size={18} strokeWidth={2.5} />
          </button>
        </form>

        {/* Secondary Category Row + Clear Completed Action */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {(['All', ...TASK_CATEGORIES] as const).map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1A64F0] text-white'
                      : 'ax-card text-[#475569] dark:text-slate-300 hover:border-[#1A64F0]/50'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {stats.completedTasks > 0 && (tab === 'completed' || tab === 'all') && (
            confirmClearDone ? (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleClearCompleted}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-500 text-white text-[11px] font-extrabold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearDone(false)}
                  className="px-2 py-1.5 rounded-xl ax-card text-[11px] font-bold text-[#64748B] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearDone(true)}
                className="text-[11.5px] font-bold text-rose-600 dark:text-rose-400 hover:underline shrink-0 px-1 cursor-pointer"
              >
                Clear Done
              </button>
            )
          )}
        </div>

        {/* Task List */}
        {isLoading ? (
          <div className="space-y-2.5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="ax-card rounded-[18px] p-4 flex items-center gap-3">
                <SkeletonBone className="w-6 h-6 rounded-lg shrink-0" />
                <div className="flex-1 space-y-2">
                  <SkeletonBone className="h-4 w-3/4 rounded-md" />
                  <SkeletonBone className="h-3 w-1/2 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="ax-card rounded-[22px] p-8 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] text-white flex items-center justify-center mb-3 clay-icon-well">
              {tab === 'completed' ? <CheckCircle2 size={22} /> : <ListTodo size={22} />}
            </div>
            <h2 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
              {tab === 'completed'
                ? 'No completed tasks yet'
                : tab === 'today'
                ? 'Nothing due today'
                : 'No tasks planned here'}
            </h2>
            <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-400 mt-1 max-w-[260px] mx-auto leading-relaxed">
              Use the quick bar above or tap New Task to organize assignments, labs, and study sessions.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleTasks.map((task) => {
              const overdue = isTaskOverdue(task, todayStr);
              const subDone = task.subtasks.filter((s) => s.done).length;
              const subTotal = task.subtasks.length;
              const metaParts: string[] = [task.category];
              if (task.courseCode) metaParts.push(task.courseCode);
              metaParts.push(
                overdue
                  ? `Overdue · ${formatTaskDueLabel(task.dueDate, task.dueTime, todayStr)}`
                  : formatTaskDueLabel(task.dueDate, task.dueTime, todayStr)
              );
              if (subTotal > 0) metaParts.push(`${subDone}/${subTotal} steps`);

              return (
                <motion.div
                  key={task.id}
                  role="button"
                  tabIndex={0}
                  whileTap={prefersReduced ? undefined : { scale: 0.99 }}
                  onClick={() => openEditModal(task)}
                  onKeyDown={(e) => {
                    if (
                      (e.key === 'Enter' || e.key === ' ') &&
                      !(e.target as HTMLElement)?.closest('button')
                    ) {
                      e.preventDefault();
                      openEditModal(task);
                    }
                  }}
                  className={`w-full ax-card clay-hover rounded-[18px] p-3.5 text-left flex items-start gap-3 cursor-pointer ${
                    task.completed ? 'opacity-75' : ''
                  }`}
                >
                  {/* 44x44 Touch Hitbox Checkbox */}
                  <button
                    type="button"
                    onClick={(e) => handleToggleDone(e, task)}
                    aria-label={task.completed ? 'Mark task incomplete' : 'Mark task complete'}
                    className="w-11 h-11 -m-2 flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <span
                      className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors ${
                        task.completed
                          ? 'bg-[#1A64F0] border-[#1A64F0] text-white'
                          : `bg-white dark:bg-[#0D1A38] ${PRIORITY_STYLES[task.priority].ring} text-transparent`
                      }`}
                    >
                      <Check size={14} strokeWidth={3} />
                    </span>
                  </button>

                  <div className="flex-1 min-w-0 pt-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3
                        className={`text-[14px] font-bold leading-snug break-words ${
                          task.completed
                            ? 'line-through text-[#94A3B8] dark:text-slate-500'
                            : 'text-[#0F172A] dark:text-white'
                        }`}
                      >
                        {task.title}
                      </h3>

                      <span
                        className={`text-[11px] font-extrabold shrink-0 flex items-center gap-1 ${
                          PRIORITY_STYLES[task.priority].text
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${PRIORITY_STYLES[task.priority].dot}`} />
                        {PRIORITY_STYLES[task.priority].label}
                      </span>
                    </div>

                    <p
                      className={`text-[11.5px] font-medium mt-1 truncate ${
                        overdue && !task.completed
                          ? 'text-rose-600 dark:text-rose-400 font-bold'
                          : 'text-[#64748B] dark:text-slate-400'
                      }`}
                    >
                      {metaParts.join(' · ')}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </main>

      {/* Task Editor Modal */}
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
                {/* Modal Header */}
                <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                      <ListTodo size={17} />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-[16px] font-extrabold text-white truncate">
                        {editingTaskId ? 'Edit Task' : 'New Task'}
                      </h2>
                      <p className="text-[10.5px] font-medium text-blue-100/90 truncate">
                        Personal Academic Planner
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={closeEditor}
                    aria-label="Close modal"
                    className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X size={17} />
                  </button>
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
                      Task Title
                    </label>
                    <input
                      type="text"
                      value={form.title}
                      maxLength={PLANNER_LIMITS.TASK_TITLE_MAX}
                      onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                      placeholder="e.g., Complete CSE-3102 Lab Report 04"
                      className="w-full ax-input rounded-xl px-3.5 py-3 text-[13.5px] font-bold"
                    />
                  </div>

                  {/* Priority Picker */}
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1.5">
                      Priority
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {TASK_PRIORITIES.map((p) => {
                        const active = form.priority === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => setForm((prev) => ({ ...prev, priority: p }))}
                            className={`min-h-[42px] rounded-xl text-[12.5px] font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                                : 'ax-input hover:border-[#1A64F0]/50'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                active ? 'bg-white' : PRIORITY_STYLES[p].dot
                              }`}
                            />
                            {PRIORITY_STYLES[p].label}
                          </button>
                        );
                      })}
                    </div>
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
                            category: e.target.value as TaskCategory,
                          }))
                        }
                        className="w-full ax-input rounded-xl px-3 py-2.5 text-[12.5px] font-bold"
                      >
                        {TASK_CATEGORIES.map((cat) => (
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
                        placeholder="e.g., CSE-3102"
                        className="w-full ax-input rounded-xl px-3 py-2.5 text-[12.5px] font-bold font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1.5">
                        Due Date
                      </label>
                      <input
                        type="date"
                        value={form.dueDate}
                        onChange={(e) => setForm((prev) => ({ ...prev, dueDate: e.target.value }))}
                        className="w-full ax-input rounded-xl px-3 py-2.5 text-[12.5px] font-bold"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1.5">
                        Time (Optional)
                      </label>
                      <input
                        type="time"
                        value={form.dueTime}
                        disabled={!form.dueDate}
                        onChange={(e) => setForm((prev) => ({ ...prev, dueTime: e.target.value }))}
                        className="w-full ax-input rounded-xl px-3 py-2.5 text-[12.5px] font-bold disabled:opacity-50"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 mb-1.5">
                      Details (Optional)
                    </label>
                    <textarea
                      rows={3}
                      value={form.description}
                      maxLength={PLANNER_LIMITS.TASK_DESCRIPTION_MAX}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, description: e.target.value }))
                      }
                      placeholder="Notes, chapters to revise, or submission details..."
                      className="w-full ax-input rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium leading-relaxed resize-y"
                    />
                  </div>

                  {/* Subtasks Section */}
                  <div className="clay-well rounded-2xl p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11.5px] font-extrabold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                        <CalendarDays size={14} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                        Action Steps ({form.subtasks.length})
                      </span>
                    </div>

                    {form.subtasks.length > 0 && (
                      <div className="space-y-1.5">
                        {form.subtasks.map((sub: TaskSubtask) => (
                          <div
                            key={sub.id}
                            className="flex items-center gap-2 bg-white dark:bg-[#0D1A38] border border-[#D4E3FA] dark:border-[#1D3158] rounded-xl px-2.5 py-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleFormSubtask(sub.id)}
                              aria-label={sub.done ? 'Mark step incomplete' : 'Mark step complete'}
                              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                sub.done
                                  ? 'bg-[#1A64F0] text-white'
                                  : 'border border-[#BFD7FC] dark:border-[#244282] text-transparent'
                              }`}
                            >
                              <Check size={13} strokeWidth={3} />
                            </button>
                            <span
                              className={`flex-1 text-[12.5px] font-medium break-words ${
                                sub.done
                                  ? 'line-through text-[#94A3B8] dark:text-slate-500'
                                  : 'text-[#0F172A] dark:text-slate-100'
                              }`}
                            >
                              {sub.title}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveFormSubtask(sub.id)}
                              aria-label="Remove step"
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
                        value={newSubtaskTitle}
                        maxLength={PLANNER_LIMITS.TASK_SUBTASK_TITLE_MAX}
                        onChange={(e) => setNewSubtaskTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddSubtask();
                          }
                        }}
                        placeholder="Add a step..."
                        className="flex-1 ax-input rounded-xl px-3 py-2 text-[12px] font-medium"
                      />
                      <button
                        type="button"
                        onClick={handleAddSubtask}
                        className="min-h-[38px] px-3 rounded-xl bg-[#1A64F0] hover:bg-[#1555D4] text-white text-[12px] font-bold shrink-0 cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#E6EEF9] dark:border-[#1D3158] flex items-center justify-between gap-2.5 shrink-0 bg-white dark:bg-[#0F1B33]">
                  {editingTaskId ? (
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
                        aria-label="Delete task"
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
                    <span>{isSaving ? 'Saving...' : editingTaskId ? 'Save Changes' : 'Add Task'}</span>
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
