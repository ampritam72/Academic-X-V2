/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Plus,
  HardDrive,
  RefreshCw,
  Download,
  Upload,
  FolderOpen,
  BookOpen,
  FlaskConical,
  NotebookPen,
  Sparkles,
  CheckCircle2,
  Clock,
  Circle,
  FileDown,
  ExternalLink,
  Trash2,
  Users,
  CalendarClock,
  ShieldAlert,
  Pencil,
  Check,
  X,
  LayoutDashboard,
  Lock,
  Loader2,
  History,
  CloudOff,
  FileText,
  AlertTriangle,
  CalendarDays,
  Copy,
  Search,
  ShieldCheck,
  GitBranch,
  Presentation,
  BookMarked,
  CloudCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ModalPortal } from '../components/ModalPortal';
import { RadialGauge, TapRippleButton } from '../components/InteractivePrimitives';
import { showToast } from '../components/Toast';
import {
  connectGoogleDrive,
  isDriveConnected,
  subscribeDriveConnection,
} from '../lib/googleDriveService';
import {
  loadLocalWorkspaces,
  pullWorkspacesFromDrive,
  saveLocalWorkspaces,
  syncWorkspaceToDrive,
  triggerDownloadJson,
  triggerDownloadText,
} from '../services/researchHubService';
import {
  CHAPTER_STATUS_META,
  COMING_SOON_RESEARCH_FEATURES,
  RESEARCH_PROJECT_TYPE_LABELS,
  type ResearchChapter,
  type ResearchChapterStatus,
  type ResearchWorkspace,
  type RoadmapStatus,
} from '../types/research';
import {
  appendActivity,
  buildDefenseSlideOutlineMarkdown,
  buildWorkspaceMarkdownSummary,
  computeChapterWritingStats,
  computeRoadmapProgress,
  createWorkspaceFromTemplate,
  duplicateWorkspace,
  formatRelativeTime,
  generateDefenseSlideOutlinePdf,
  generateSupervisorBriefPdf,
  getDateCountdownLabel,
  getDefaultChapters,
  getDefenseChecklistItems,
  getPaperReadingFunnel,
  makeResearchId,
  validateImportedWorkspace,
} from '../utils/researchUtils';
import { CreateWorkspaceModal } from '../components/research/CreateWorkspaceModal';
import { ResearchFoldersTab } from '../components/research/ResearchFoldersTab';
import { ResearchPapersTab } from '../components/research/ResearchPapersTab';
import { ResearchExperimentsTab } from '../components/research/ResearchExperimentsTab';
import { ResearchNotesTasksTab } from '../components/research/ResearchNotesTasksTab';
import { ResearchXyraTab } from '../components/research/ResearchXyraTab';

interface ResearchHubProps {
  onBack: () => void;
}

type DetailTab = 'overview' | 'folders' | 'papers' | 'experiments' | 'notes' | 'xyra';

const DETAIL_TABS: Array<{ id: DetailTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'folders', label: 'Folders', icon: FolderOpen },
  { id: 'papers', label: 'Papers', icon: BookOpen },
  { id: 'experiments', label: 'Experiments', icon: FlaskConical },
  { id: 'notes', label: 'Notes & Schedule', icon: NotebookPen },
  { id: 'xyra', label: 'Xyra AI', icon: Sparkles },
];

const ROADMAP_CYCLE: Record<RoadmapStatus, RoadmapStatus> = {
  pending: 'in_progress',
  in_progress: 'completed',
  completed: 'pending',
};

const CHAPTER_CYCLE: Record<ResearchChapterStatus, ResearchChapterStatus> = {
  not_started: 'drafting',
  drafting: 'review',
  review: 'done',
  done: 'not_started',
};

type LiveSyncStatus = 'idle' | 'syncing' | 'synced' | 'pending' | 'error';

export function ResearchHub({ onBack }: ResearchHubProps) {
  const { user } = useAuth();
  const uid = user?.id || '';

  const [workspaces, setWorkspaces] = useState<ResearchWorkspace[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [isLoadingLocal, setIsLoadingLocal] = useState(true);
  const [driveConnected, setDriveConnected] = useState(() => isDriveConnected());
  const [isSyncing, setIsSyncing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ResearchWorkspace | null>(null);
  const [xyraPrefill, setXyraPrefill] = useState<string | null>(null);
  const [editingStepDateId, setEditingStepDateId] = useState<string | null>(null);
  const [draftStepDate, setDraftStepDate] = useState('');
  const [homeSearch, setHomeSearch] = useState('');
  const [homeStatusFilter, setHomeStatusFilter] = useState<'all' | 'active' | 'completed' | 'paused'>('all');
  const [liveSyncStatus, setLiveSyncStatus] = useState<LiveSyncStatus>('idle');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [newChapterTitle, setNewChapterTitle] = useState('');

  const [isEditingMeta, setIsEditingMeta] = useState(false);
  const [metaDraft, setMetaDraft] = useState({
    title: '',
    supervisor: '',
    teamMembers: '',
    abstract: '',
    objectives: '',
    upcomingDeadlineTitle: '',
    upcomingDeadlineDate: '',
    githubUrl: '',
  });

  const syncTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const inFlightSyncRef = useRef<Set<string>>(new Set());
  const pendingSyncWsRef = useRef<Map<string, ResearchWorkspace>>(new Map());
  const workspacesRef = useRef<ResearchWorkspace[]>([]);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    workspacesRef.current = workspaces;
  }, [workspaces]);

  useEffect(() => {
    return subscribeDriveConnection(setDriveConnected);
  }, []);

  useEffect(() => {
    let active = true;
    if (!uid) {
      setWorkspaces([]);
      setIsLoadingLocal(false);
      return;
    }
    setIsLoadingLocal(true);
    loadLocalWorkspaces(uid)
      .then((list) => {
        if (!active) return;
        setWorkspaces(list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoadingLocal(false);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  useEffect(() => {
    const timers = syncTimersRef.current;
    return () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === selectedId) || null,
    [workspaces, selectedId]
  );

  const persistLocal = useCallback(
    async (list: ResearchWorkspace[]) => {
      if (!uid) return;
      try {
        await saveLocalWorkspaces(uid, list);
      } catch (err) {
        console.warn('Could not save Research Hub cache locally:', err);
      }
    },
    [uid]
  );

  const handleConnectDrive = useCallback(async (): Promise<boolean> => {
    try {
      await connectGoogleDrive();
      setDriveConnected(true);
      showToast('Google Drive connected! Your folders will stay organized.', 'success');
      return true;
    } catch (err: any) {
      showToast(err?.message || 'Google Drive connection cancelled', 'error');
      return false;
    }
  }, []);

  const updatePendingBadge = useCallback(() => {
    const count = pendingSyncWsRef.current.size;
    setPendingSyncCount(count);
    return count;
  }, []);

  const syncSingleWorkspace = useCallback(
    async (ws: ResearchWorkspace, showSuccessToast = false) => {
      if (!isDriveConnected()) {
        pendingSyncWsRef.current.set(ws.id, ws);
        updatePendingBadge();
        setLiveSyncStatus('pending');
        if (showSuccessToast) {
          showToast('Saved locally. Reconnect Google Drive to auto-sync.', 'info');
        }
        return;
      }

      // If this workspace already has an in-flight request, queue the latest snapshot
      // so it immediately runs after the current sync finishes without losing edits.
      if (inFlightSyncRef.current.has(ws.id)) {
        pendingSyncWsRef.current.set(ws.id, ws);
        updatePendingBadge();
        setLiveSyncStatus('syncing');
        return;
      }

      inFlightSyncRef.current.add(ws.id);
      pendingSyncWsRef.current.delete(ws.id);
      updatePendingBadge();
      setIsSyncing(true);
      setLiveSyncStatus('syncing');

      try {
        const synced = await syncWorkspaceToDrive(ws, { createAllSubfolders: true });
        setWorkspaces((prev) => {
          const next = prev.map((item) => {
            if (item.id !== synced.id) return item;
            // Preserve newer local edits if user kept typing during the Drive upload
            if (item.updatedAt > ws.updatedAt) {
              return {
                ...item,
                driveFolderId: synced.driveFolderId,
                driveJsonFileId: synced.driveJsonFileId,
                lastSyncedAt: synced.lastSyncedAt,
                folders: item.folders.map((f) => {
                  const sf = synced.folders.find((x) => x.id === f.id);
                  return sf?.driveFolderId ? { ...f, driveFolderId: sf.driveFolderId } : f;
                }),
              };
            }
            return synced;
          });
          void persistLocal(next);
          return next;
        });

        const queued = pendingSyncWsRef.current.get(ws.id);
        if (queued) {
          // Ensure follow-up queued snapshot carries the freshly assigned Drive IDs
          pendingSyncWsRef.current.set(ws.id, {
            ...queued,
            driveFolderId: synced.driveFolderId ?? queued.driveFolderId,
            driveJsonFileId: synced.driveJsonFileId ?? queued.driveJsonFileId,
          });
        } else if (inFlightSyncRef.current.size === 1) {
          setLiveSyncStatus('synced');
        }

        if (showSuccessToast) {
          showToast('Synced to Google Drive (01–09 folders ready)!', 'success');
        }
      } catch (err: any) {
        pendingSyncWsRef.current.set(ws.id, ws);
        updatePendingBadge();
        setLiveSyncStatus(isDriveConnected() ? 'error' : 'pending');
        if (showSuccessToast) {
          showToast(err?.message || 'Drive sync failed. Saved offline locally.', 'error');
        }
      } finally {
        inFlightSyncRef.current.delete(ws.id);
        const followUp = pendingSyncWsRef.current.get(ws.id);
        if (followUp && isDriveConnected()) {
          // Immediately flush the latest queued edit after the in-flight upload finishes
          void syncSingleWorkspace(followUp, false);
        } else if (inFlightSyncRef.current.size === 0) {
          setIsSyncing(false);
        }
      }
    },
    [persistLocal, updatePendingBadge]
  );

  // Auto-flush any pending / unsynced edits immediately whenever Drive reconnects
  useEffect(() => {
    if (!driveConnected) return;
    const toFlush = new Map<string, ResearchWorkspace>(pendingSyncWsRef.current);
    for (const ws of workspacesRef.current) {
      if (ws.driveFolderId && (!ws.lastSyncedAt || ws.updatedAt > ws.lastSyncedAt)) {
        if (!toFlush.has(ws.id)) toFlush.set(ws.id, ws);
      }
    }
    if (toFlush.size > 0) {
      toFlush.forEach((ws) => {
        void syncSingleWorkspace(ws, false);
      });
    }
  }, [driveConnected, syncSingleWorkspace]);

  const handleUpdateWorkspace = useCallback(
    (nextWs: ResearchWorkspace, autoSyncDrive = true) => {
      setWorkspaces((prev) => {
        const nextList = prev
          .map((item) => (item.id === nextWs.id ? nextWs : item))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        void persistLocal(nextList);
        return nextList;
      });

      if (!autoSyncDrive) return;

      // Live instant auto-sync: queue immediately and debounce 400ms to coalesce rapid edits
      pendingSyncWsRef.current.set(nextWs.id, nextWs);
      updatePendingBadge();

      if (!isDriveConnected()) {
        setLiveSyncStatus('pending');
        return;
      }

      setLiveSyncStatus('syncing');
      const prevTimer = syncTimersRef.current.get(nextWs.id);
      if (prevTimer) clearTimeout(prevTimer);
      const timer = setTimeout(() => {
        syncTimersRef.current.delete(nextWs.id);
        const latest = pendingSyncWsRef.current.get(nextWs.id) || nextWs;
        void syncSingleWorkspace(latest, false);
      }, 400);
      syncTimersRef.current.set(nextWs.id, timer);
    },
    [persistLocal, syncSingleWorkspace, updatePendingBadge]
  );

  const handleCreateWorkspace = async (payload: {
    title: string;
    type: ResearchWorkspace['type'];
    template: ResearchWorkspace['template'];
    supervisor: string;
    year: string;
    abstract: string;
    objectives: string;
  }) => {
    const newWs = createWorkspaceFromTemplate({
      ...payload,
      ownerName: user?.name,
    });
    const nextList = [newWs, ...workspaces];
    setWorkspaces(nextList);
    await persistLocal(nextList);
    setSelectedId(newWs.id);
    setActiveTab('overview');
    showToast('Workspace created with 9 folders & 10 roadmap steps!', 'success');

    if (isDriveConnected()) {
      void syncSingleWorkspace(newWs, true);
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const imported = validateImportedWorkspace(parsed);
      const nextList = [
        imported,
        ...workspaces.filter((w) => w.id !== imported.id),
      ];
      setWorkspaces(nextList);
      await persistLocal(nextList);
      setSelectedId(imported.id);
      setActiveTab('overview');
      showToast(`Imported "${imported.title}" successfully!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not import backup JSON file.', 'error');
    }
  };

  const handlePullFromDrive = async () => {
    if (!uid) return;
    if (!isDriveConnected()) {
      const ok = await handleConnectDrive();
      if (!ok) return;
    }
    setIsSyncing(true);
    try {
      const { merged, pulledCount } = await pullWorkspacesFromDrive(uid, workspaces);
      setWorkspaces(merged);
      showToast(
        pulledCount > 0
          ? `Loaded ${pulledCount} project${pulledCount > 1 ? 's' : ''} from Google Drive!`
          : 'No existing Research Hub projects found in Drive yet.',
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not pull from Google Drive', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleManualSync = async () => {
    if (!isDriveConnected()) {
      const ok = await handleConnectDrive();
      if (!ok) return;
    }
    if (activeWorkspace) {
      await syncSingleWorkspace(activeWorkspace, true);
      return;
    }
    if (workspaces.length === 0) {
      await handlePullFromDrive();
      return;
    }
    setIsSyncing(true);
    try {
      let current = [...workspaces];
      for (const ws of workspaces) {
        const synced = await syncWorkspaceToDrive(ws, { createAllSubfolders: true });
        current = current.map((item) => (item.id === synced.id ? synced : item));
      }
      setWorkspaces(current);
      await persistLocal(current);
      showToast('All workspaces synced to Google Drive!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Drive sync failed', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleDeleteWorkspace = async () => {
    if (!deleteTarget) return;
    const prevTimer = syncTimersRef.current.get(deleteTarget.id);
    if (prevTimer) {
      clearTimeout(prevTimer);
      syncTimersRef.current.delete(deleteTarget.id);
    }
    if (pendingSyncWsRef.current.delete(deleteTarget.id)) {
      updatePendingBadge();
    }
    const nextList = workspaces.filter((w) => w.id !== deleteTarget.id);
    setWorkspaces(nextList);
    await persistLocal(nextList);
    if (selectedId === deleteTarget.id) setSelectedId(null);
    setDeleteTarget(null);
    showToast('Removed from device cache. Drive files remain safe in your Drive.', 'success');
  };

  const startEditMeta = () => {
    if (!activeWorkspace) return;
    setMetaDraft({
      title: activeWorkspace.title,
      supervisor: activeWorkspace.supervisor,
      teamMembers: activeWorkspace.teamMembers.join(', '),
      abstract: activeWorkspace.abstract,
      objectives: activeWorkspace.objectives,
      upcomingDeadlineTitle: activeWorkspace.upcomingDeadlineTitle || '',
      upcomingDeadlineDate: activeWorkspace.upcomingDeadlineDate || '',
      githubUrl: activeWorkspace.githubUrl || '',
    });
    setIsEditingMeta(true);
  };

  const saveMeta = () => {
    if (!activeWorkspace) return;
    if (!metaDraft.title.trim()) {
      showToast('Project title cannot be empty', 'error');
      return;
    }
    const nextWs: ResearchWorkspace = {
      ...activeWorkspace,
      title: metaDraft.title.trim(),
      supervisor: metaDraft.supervisor.trim() || 'To be assigned',
      teamMembers: metaDraft.teamMembers
        .split(',')
        .map((m) => m.trim())
        .filter(Boolean),
      abstract: metaDraft.abstract.trim(),
      objectives: metaDraft.objectives.trim(),
      upcomingDeadlineTitle: metaDraft.upcomingDeadlineTitle.trim(),
      upcomingDeadlineDate: metaDraft.upcomingDeadlineDate.trim(),
      githubUrl: metaDraft.githubUrl.trim(),
      activity: appendActivity(activeWorkspace, 'Details updated', 'Project overview edited'),
      updatedAt: Date.now(),
    };
    handleUpdateWorkspace(nextWs, true);
    setIsEditingMeta(false);
    showToast('Project overview updated!', 'success');
  };

  const cycleRoadmapStep = (stepId: string) => {
    if (!activeWorkspace) return;
    const target = activeWorkspace.roadmap.find((s) => s.id === stepId);
    if (!target) return;
    const nextStatus = ROADMAP_CYCLE[target.status];
    handleUpdateWorkspace(
      {
        ...activeWorkspace,
        roadmap: activeWorkspace.roadmap.map((s) =>
          s.id === stepId ? { ...s, status: nextStatus } : s
        ),
        activity: appendActivity(
          activeWorkspace,
          'Roadmap updated',
          `${target.title} → ${
            nextStatus === 'completed'
              ? 'Completed'
              : nextStatus === 'in_progress'
              ? 'In Progress'
              : 'Pending'
          }`
        ),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const updateRoadmapStepDate = (stepId: string, dueDate: string) => {
    if (!activeWorkspace) return;
    handleUpdateWorkspace(
      {
        ...activeWorkspace,
        roadmap: activeWorkspace.roadmap.map((s) =>
          s.id === stepId ? { ...s, dueDate: dueDate || undefined } : s
        ),
        updatedAt: Date.now(),
      },
      true
    );
    setEditingStepDateId(null);
  };

  const handleExportPdf = () => {
    if (!activeWorkspace) return;
    try {
      const doc = generateSupervisorBriefPdf(activeWorkspace);
      const safeName = activeWorkspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'research';
      doc.save(`${safeName}_Meeting_Brief.pdf`);
      showToast('Supervisor Meeting Brief PDF downloaded!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not generate PDF', 'error');
    }
  };

  const handleExportMarkdown = () => {
    if (!activeWorkspace) return;
    const md = buildWorkspaceMarkdownSummary(activeWorkspace);
    const safeName = activeWorkspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'research';
    triggerDownloadText(`${safeName}_summary.md`, md, 'text/markdown');
    showToast('Markdown summary (.md) downloaded!', 'success');
  };

  const handleExportJson = () => {
    if (!activeWorkspace) return;
    const safeName = activeWorkspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'workspace';
    triggerDownloadJson(`${safeName}_workspace.json`, activeWorkspace);
    showToast('Workspace backup (.json) downloaded!', 'success');
  };

  const handleExportSlidesPdf = () => {
    if (!activeWorkspace) return;
    try {
      const doc = generateDefenseSlideOutlinePdf(activeWorkspace);
      const safeName = activeWorkspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'defense';
      doc.save(`${safeName}_Defense_Slides_Outline.pdf`);
      showToast('10-slide Defense Outline PDF downloaded!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not generate slides PDF', 'error');
    }
  };

  const handleExportSlidesMd = () => {
    if (!activeWorkspace) return;
    const md = buildDefenseSlideOutlineMarkdown(activeWorkspace);
    const safeName = activeWorkspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'defense';
    triggerDownloadText(`${safeName}_defense_slides.md`, md, 'text/markdown');
    showToast('Defense slide outline (.md) downloaded!', 'success');
  };

  const handleInitChapters = () => {
    if (!activeWorkspace) return;
    const chapters = getDefaultChapters(activeWorkspace.type);
    handleUpdateWorkspace(
      {
        ...activeWorkspace,
        chapters,
        activity: appendActivity(activeWorkspace, 'Chapters initialized', `Added ${chapters.length} thesis chapters`),
        updatedAt: Date.now(),
      },
      true
    );
    showToast('5 thesis chapters ready to track!', 'success');
  };

  const handleUpdateChapter = (chapterId: string, patch: Partial<ResearchChapter>) => {
    if (!activeWorkspace) return;
    const list = activeWorkspace.chapters || [];
    handleUpdateWorkspace(
      {
        ...activeWorkspace,
        chapters: list.map((ch) => (ch.id === chapterId ? { ...ch, ...patch } : ch)),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleCycleChapterStatus = (chapter: ResearchChapter) => {
    handleUpdateChapter(chapter.id, { status: CHAPTER_CYCLE[chapter.status] || 'drafting' });
  };

  const handleAddChapter = () => {
    if (!activeWorkspace) return;
    const title = newChapterTitle.trim();
    if (!title) {
      showToast('Enter a chapter title first', 'error');
      return;
    }
    const existing = activeWorkspace.chapters || [];
    const nextChapter: ResearchChapter = {
      id: makeResearchId('ch'),
      order: existing.length + 1,
      title,
      targetWords: 1500,
      currentWords: 0,
      status: 'not_started',
    };
    handleUpdateWorkspace(
      {
        ...activeWorkspace,
        chapters: [...existing, nextChapter],
        activity: appendActivity(activeWorkspace, 'Chapter added', title),
        updatedAt: Date.now(),
      },
      true
    );
    setNewChapterTitle('');
    showToast('Chapter added!', 'success');
  };

  const handleDeleteChapter = (chapterId: string) => {
    if (!activeWorkspace) return;
    const nextList = (activeWorkspace.chapters || [])
      .filter((c) => c.id !== chapterId)
      .map((c, idx) => ({ ...c, order: idx + 1 }));
    handleUpdateWorkspace(
      {
        ...activeWorkspace,
        chapters: nextList,
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleAskXyraFromChild = useCallback((prompt: string) => {
    setXyraPrefill(prompt);
    setActiveTab('xyra');
  }, []);

  const handleDuplicateWorkspace = async (ws: ResearchWorkspace) => {
    const cloned = duplicateWorkspace(ws);
    const nextList = [cloned, ...workspaces];
    setWorkspaces(nextList);
    await persistLocal(nextList);
    showToast(`Duplicated "${ws.title}"!`, 'success');
  };

  const handleSetWorkspaceStatus = (status: ResearchWorkspace['status']) => {
    if (!activeWorkspace || activeWorkspace.status === status) return;
    handleUpdateWorkspace(
      {
        ...activeWorkspace,
        status,
        activity: appendActivity(activeWorkspace, 'Status changed', `Marked as ${status}`),
        updatedAt: Date.now(),
      },
      true
    );
    showToast(`Workspace marked as ${status}`, 'success');
  };

  const handleToggleDefenseCheck = (itemId: string, currentValue: boolean) => {
    if (!activeWorkspace) return;
    const prev = activeWorkspace.defenseChecklist || {};
    handleUpdateWorkspace(
      {
        ...activeWorkspace,
        defenseChecklist: { ...prev, [itemId]: !currentValue },
        updatedAt: Date.now(),
      },
      true
    );
  };

  const safeExternalUrl = (raw?: string): string | null => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return null;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
    return `https://${trimmed}`;
  };

  const filteredHomeWorkspaces = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    return workspaces.filter((w) => {
      const wsStatus = w.status || 'active';
      if (homeStatusFilter !== 'all' && wsStatus !== homeStatusFilter) return false;
      if (!q) return true;
      return (
        w.title.toLowerCase().includes(q) ||
        w.supervisor.toLowerCase().includes(q) ||
        w.year.toLowerCase().includes(q)
      );
    });
  }, [workspaces, homeSearch, homeStatusFilter]);

  const stats = useMemo(() => {
    let totalFiles = 0;
    let totalPapers = 0;
    let totalExps = 0;
    for (const w of workspaces) {
      totalFiles += w.files.length;
      totalPapers += w.papers.length;
      totalExps += w.experiments.length;
    }
    return { totalFiles, totalPapers, totalExps };
  }, [workspaces]);

  const handleHeaderBack = () => {
    if (selectedId) {
      setIsEditingMeta(false);
      setSelectedId(null);
    } else {
      onBack();
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportJson}
      />

      {/* Top Academic X Brand Header */}
      <header className="sticky top-0 z-30 px-4 safe-top-header ax-brand-header text-white">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleHeaderBack}
              aria-label={selectedId ? 'Back to workspaces' : 'Back'}
              className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft size={19} className="text-white" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
                {activeWorkspace ? activeWorkspace.title : 'Research Hub'}
              </h1>
              <p className="text-[11.5px] font-medium text-blue-100/90 truncate">
                {activeWorkspace
                  ? `${RESEARCH_PROJECT_TYPE_LABELS[activeWorkspace.type]} · ${activeWorkspace.year} · ${
                      activeWorkspace.lastSyncedAt
                        ? `Synced ${formatRelativeTime(activeWorkspace.lastSyncedAt)}`
                        : 'Saved locally'
                    }`
                  : 'Your ideas. Your research. Your progress.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleManualSync}
              disabled={isSyncing}
              title={
                !driveConnected
                  ? 'Connect Google Drive for live auto-sync'
                  : liveSyncStatus === 'error'
                  ? 'Auto-sync failed — tap to retry'
                  : 'Instant Drive auto-sync active — tap to sync now'
              }
              className={`h-9 px-2.5 rounded-[12px] border text-[10.5px] font-extrabold inline-flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer ${
                liveSyncStatus === 'error'
                  ? 'bg-rose-500/25 border-rose-300/50 text-white'
                  : driveConnected && liveSyncStatus === 'synced'
                  ? 'bg-emerald-500/25 border-emerald-300/50 text-white'
                  : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
              }`}
            >
              {isSyncing || liveSyncStatus === 'syncing' ? (
                <>
                  <Loader2 size={14} className="text-white animate-spin" />
                  <span className="hidden sm:inline">Syncing…</span>
                </>
              ) : !driveConnected ? (
                <>
                  <CloudOff size={14} className="text-white" />
                  <span className="hidden sm:inline">
                    {pendingSyncCount > 0 ? `${pendingSyncCount} Pending` : 'Connect'}
                  </span>
                </>
              ) : liveSyncStatus === 'error' ? (
                <>
                  <AlertTriangle size={14} className="text-white" />
                  <span className="hidden sm:inline">Retry</span>
                </>
              ) : liveSyncStatus === 'synced' ? (
                <>
                  <CloudCheck size={14} className="text-white" />
                  <span className="hidden sm:inline">Auto-synced</span>
                </>
              ) : (
                <>
                  <RefreshCw size={14} className="text-white" />
                  <span className="hidden sm:inline">Auto-sync</span>
                </>
              )}
            </button>
            {!activeWorkspace && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="h-9 px-3 rounded-[12px] bg-white text-[#1A64F0] text-[12px] font-extrabold inline-flex items-center gap-1 shadow-sm active:scale-95 transition-transform cursor-pointer"
              >
                <Plus size={14} />
                New
              </button>
            )}
          </div>
        </div>

        {/* Workspace Detail Tab Switcher */}
        {activeWorkspace && (
          <div className="flex items-center gap-1.5 mt-3 overflow-x-auto no-scrollbar pb-0.5">
            {DETAIL_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative shrink-0 h-8 px-3 rounded-[10px] text-[11.5px] font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#1A64F0]'
                      : 'text-white/90 hover:text-white bg-white/12 border border-white/15'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="researchTabPill"
                      className="absolute inset-0 rounded-[10px] bg-white shadow-sm"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    />
                  )}
                  <Icon size={13} className="relative z-10" />
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="px-4 pt-4 pb-8 space-y-4">
        {!activeWorkspace ? (
          /* ===================== HOME VIEW ===================== */
          <>
            <section className="ax-hero-blue rounded-[24px] p-5 text-white shadow-[0_14px_30px_-10px_rgba(26,100,240,0.45)] space-y-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/18 border border-white/25 text-[10.5px] font-extrabold uppercase tracking-wider">
                  {driveConnected ? <HardDrive size={11} /> : <CloudOff size={11} />}
                  {driveConnected ? 'Google Drive Connected' : 'Local Cache Mode'}
                </div>
                <h2 className="text-[18px] font-extrabold tracking-tight leading-snug">
                  Private Drive Research Vault
                </h2>
                <p className="text-[11.5px] text-blue-100/95 leading-relaxed">
                  Zero Firestore storage. Every project creates organized folders (01–09) inside{' '}
                  <span className="font-bold text-white">Academic X / Research Hub</span> in your own Google Drive.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Workspaces', value: workspaces.length },
                  { label: 'Files', value: stats.totalFiles },
                  { label: 'Papers', value: stats.totalPapers },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-[14px] bg-white/14 border border-white/20 px-3 py-2 text-center"
                  >
                    <p className="text-[17px] font-extrabold tabular-nums leading-tight">
                      {stat.value}
                    </p>
                    <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">{stat.label}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <TapRippleButton
                  onClick={() => setShowCreateModal(true)}
                  className="h-10 rounded-[12px] bg-white text-[#1A64F0] text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Plus size={14} />
                  New Project
                </TapRippleButton>
                <TapRippleButton
                  onClick={handleManualSync}
                  disabled={isSyncing}
                  className="h-10 rounded-[12px] bg-white/16 hover:bg-white/24 border border-white/25 text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <HardDrive size={14} />
                  {driveConnected ? 'Sync Drive' : 'Connect'}
                </TapRippleButton>
                <TapRippleButton
                  onClick={handlePullFromDrive}
                  disabled={isSyncing}
                  className="h-10 rounded-[12px] bg-white/16 hover:bg-white/24 border border-white/25 text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <Download size={14} />
                  Pull Drive
                </TapRippleButton>
                <TapRippleButton
                  onClick={() => importInputRef.current?.click()}
                  className="h-10 rounded-[12px] bg-white/16 hover:bg-white/24 border border-white/25 text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5"
                >
                  <Upload size={14} />
                  Import .json
                </TapRippleButton>
              </div>
            </section>

            {/* My Workspaces */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                  My Workspaces
                </h2>
                <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#93C5FD]">
                  {filteredHomeWorkspaces.length} of {workspaces.length}
                </span>
              </div>

              {workspaces.length > 0 && (
                <div className="space-y-2">
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#1A64F0]/70 pointer-events-none"
                    />
                    <input
                      value={homeSearch}
                      onChange={(e) => setHomeSearch(e.target.value)}
                      placeholder="Search workspaces by title, supervisor, or year..."
                      className="w-full h-9 pl-9 pr-8 rounded-[11px] bg-white dark:bg-[#0D1A38] border border-[#CFE0FC] dark:border-[#1E3A70] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                    {homeSearch && (
                      <button
                        type="button"
                        onClick={() => setHomeSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    {(['all', 'active', 'completed', 'paused'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setHomeStatusFilter(status)}
                        className={`shrink-0 px-2.5 py-1 rounded-[9px] text-[10.5px] font-extrabold border capitalize cursor-pointer transition-colors ${
                          homeStatusFilter === status
                            ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                            : 'bg-[#F0F6FF] dark:bg-[#111B33] text-[#1E3A8A] dark:text-slate-300 border-[#CFE0FC] dark:border-[#1E3A70]'
                        }`}
                      >
                        {status === 'all' ? 'All' : status}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isLoadingLocal ? (
                <div className="ax-card rounded-[20px] p-6 text-center text-[12px] font-semibold text-[#64748B]">
                  Loading local workspace cache...
                </div>
              ) : workspaces.length === 0 ? (
                <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[22px] p-7 text-center space-y-3">
                  <div className="w-12 h-12 rounded-[16px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center mx-auto">
                    <FolderOpen size={24} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
                      Start your first Thesis or Project
                    </h3>
                    <p className="text-[12px] text-[#64748B] dark:text-slate-400 max-w-[300px] mx-auto leading-relaxed">
                      Pick a template (ML/AI, Software, or Survey Paper) to auto-create 9 Drive folders, 10 roadmap steps, version history, charts & Xyra AI.
                    </p>
                  </div>
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-2 pt-1">
                    <TapRippleButton
                      onClick={() => setShowCreateModal(true)}
                      className="w-full sm:w-auto h-10 px-5 rounded-[12px] gradient-btn text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <Plus size={15} />
                      Create Workspace
                    </TapRippleButton>
                    <button
                      type="button"
                      onClick={handlePullFromDrive}
                      className="w-full sm:w-auto h-10 px-4 rounded-[12px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[12px] font-extrabold cursor-pointer"
                    >
                      Restore from Drive
                    </button>
                  </div>
                </div>
              ) : filteredHomeWorkspaces.length === 0 ? (
                <div className="ax-card rounded-[18px] p-5 text-center text-[12px] text-[#64748B] dark:text-slate-400">
                  No workspaces match this search or status filter.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredHomeWorkspaces.map((ws) => {
                    const prog = computeRoadmapProgress(ws.roadmap);
                    const wsStatus = ws.status || 'active';
                    const topRailClass =
                      wsStatus === 'completed'
                        ? 'border-t-emerald-500'
                        : wsStatus === 'paused'
                        ? 'border-t-amber-500'
                        : 'border-t-[#1A64F0]';
                    const statusBadgeClass =
                      wsStatus === 'completed'
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : wsStatus === 'paused'
                        ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                        : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#C7DCFB] dark:border-[#3B82F6]/35';

                    return (
                      <div
                        key={ws.id}
                        className={`ax-card clay-hover border-t-[3px] ${topRailClass} rounded-[22px] p-4 space-y-3 cursor-pointer`}
                        onClick={() => {
                          setSelectedId(ws.id);
                          setActiveTab('overview');
                        }}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center flex-wrap gap-1.5">
                              <span className="px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[10px] font-extrabold uppercase">
                                {RESEARCH_PROJECT_TYPE_LABELS[ws.type]} · {ws.year}
                              </span>
                              <span className={`px-2 py-0.5 rounded-md border text-[10px] font-extrabold capitalize ${statusBadgeClass}`}>
                                {wsStatus}
                              </span>
                              {ws.driveFolderId && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-extrabold">
                                  <HardDrive size={10} />
                                  Drive
                                </span>
                              )}
                            </div>
                            <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                              {ws.title}
                            </h3>
                            <p className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                              Supervisor: {ws.supervisor}
                            </p>
                          </div>

                          <RadialGauge
                            progress={prog.pct}
                            size={52}
                            strokeWidth={5}
                            fromColor="#1A64F0"
                            toColor="#3B82F6"
                          >
                            <span className="text-[11px] font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                              {prog.pct}%
                            </span>
                          </RadialGauge>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6EFFC] dark:border-[#1E2E52]">
                          <div className="flex items-center gap-3 text-[11px] font-bold text-[#475569] dark:text-slate-300">
                            <span className="inline-flex items-center gap-1">
                              <FolderOpen size={12} className="text-[#1A64F0]" />
                              {ws.files.length} Files
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <BookOpen size={12} className="text-[#1A64F0]" />
                              {ws.papers.length} Papers
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <FlaskConical size={12} className="text-[#1A64F0]" />
                              {ws.experiments.length} Runs
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDuplicateWorkspace(ws);
                              }}
                              aria-label={`Duplicate ${ws.title}`}
                              title="Duplicate workspace structure"
                              className="w-7 h-7 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Copy size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(ws);
                              }}
                              aria-label={`Remove ${ws.title}`}
                              className="w-7 h-7 rounded-[9px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>

                        {ws.upcomingDeadlineDate && (
                          <div className="px-3 py-1.5 rounded-[11px] bg-[#F0F6FF] dark:bg-[#0F1E42] border border-[#CFE0FC] dark:border-[#1E3A70] flex items-center justify-between gap-2 text-[11px] font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <CalendarClock size={13} className="shrink-0 text-[#1A64F0]" />
                              <span className="truncate">
                                {ws.upcomingDeadlineTitle || 'Next deadline'} · {ws.upcomingDeadlineDate}
                              </span>
                            </span>
                            <span className="shrink-0 text-[10px] uppercase">
                              {getDateCountdownLabel(ws.upcomingDeadlineDate).label}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Future Works (Coming Soon) */}
            <section className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between px-0.5">
                <h2 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                  Future Works
                </h2>
                <span className="px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#93C5FD]">
                  Coming Soon
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {COMING_SOON_RESEARCH_FEATURES.map((item) => (
                  <div
                    key={item.id}
                    className="ax-card border-[#D7E6FD] dark:border-[#1E3A70]/80 bg-[#F8FBFF] dark:bg-[#0D1A38] rounded-[18px] p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="w-7 h-7 rounded-[9px] bg-[#1A64F0]/12 dark:bg-[#1A64F0]/25 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                        <Lock size={13} />
                      </span>
                      <span className="px-1.5 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#1A64F0]/18 text-[#1E3A8A] dark:text-[#93C5FD] text-[9.5px] font-extrabold uppercase">
                        {item.eta}
                      </span>
                    </div>
                    <h3 className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                      {item.title}
                    </h3>
                    <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 leading-snug">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : (
          /* ===================== WORKSPACE DETAIL VIEW ===================== */
          <>
            {activeTab === 'overview' && (
              <div className="space-y-4">
                {/* Quick Export & Sync Actions */}
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] rounded-[16px] p-2.5 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center">
                      <FileDown size={15} />
                    </div>
                    <span className="text-[10.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                      Brief PDF
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportSlidesPdf}
                    className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] rounded-[16px] p-2.5 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center">
                      <Presentation size={15} />
                    </div>
                    <span className="text-[10.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                      Slides PDF
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportSlidesMd}
                    className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] rounded-[16px] p-2.5 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center">
                      <FileText size={15} />
                    </div>
                    <span className="text-[10.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                      Slides .md
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] rounded-[16px] p-2.5 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center">
                      <FileText size={15} />
                    </div>
                    <span className="text-[10.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                      Export .md
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] rounded-[16px] p-2.5 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center">
                      <Download size={15} />
                    </div>
                    <span className="text-[10.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                      Backup .json
                    </span>
                  </button>

                  {activeWorkspace.driveFolderId ? (
                    <a
                      href={`https://drive.google.com/drive/folders/${activeWorkspace.driveFolderId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="ax-card clay-hover border-emerald-200 dark:border-emerald-500/30 rounded-[16px] p-2.5 flex flex-col items-center gap-1.5 text-center"
                    >
                      <div className="w-8 h-8 rounded-[10px] bg-emerald-600 text-white shadow-sm flex items-center justify-center">
                        <ExternalLink size={15} />
                      </div>
                      <span className="text-[10.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                        Open Drive
                      </span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={handleManualSync}
                      disabled={isSyncing}
                      className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] rounded-[16px] p-2.5 flex flex-col items-center gap-1.5 text-center cursor-pointer"
                    >
                      <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center">
                        {isSyncing ? <Loader2 size={15} className="animate-spin" /> : <HardDrive size={15} />}
                      </div>
                      <span className="text-[10.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                        {driveConnected ? 'Sync Drive' : 'Connect'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Live Drive Auto-Sync Info Strip */}
                {!driveConnected && pendingSyncCount > 0 && (
                  <button
                    type="button"
                    onClick={handleConnectDrive}
                    className="w-full px-3.5 py-2 rounded-[13px] bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border border-[#C7DCFB] dark:border-[#3B82F6]/35 flex items-center justify-between gap-2 text-[11px] font-bold text-[#1E3A8A] dark:text-[#93C5FD] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <HardDrive size={13} className="text-[#1A64F0] shrink-0" />
                      <span className="truncate">
                        {pendingSyncCount} unsynced change{pendingSyncCount > 1 ? 's' : ''} saved locally — reconnect to auto-sync live
                      </span>
                    </span>
                    <span className="shrink-0 font-extrabold text-[#1A64F0] dark:text-[#60A5FA]">
                      Connect →
                    </span>
                  </button>
                )}

                {/* Thesis Readiness Analytics Card */}
                {(() => {
                  const funnel = getPaperReadingFunnel(activeWorkspace.papers);
                  const pendingHighTasks = activeWorkspace.tasks.filter(
                    (t) => !t.completed && t.priority === 'high'
                  ).length;
                  const nextMeeting = [...(activeWorkspace.meetings || [])]
                    .sort((a, b) => a.date.localeCompare(b.date))
                    .find((m) => getDateCountdownLabel(m.date).daysDiff >= 0);

                  return (
                    <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                          Thesis Readiness Snapshot
                        </h3>
                        {pendingHighTasks > 0 && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 text-[10px] font-extrabold">
                            {pendingHighTasks} Urgent Task{pendingHighTasks > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 text-center">
                        {[
                          { label: 'To Read', val: funnel.toRead },
                          { label: 'Reading', val: funnel.reading },
                          { label: 'Read', val: funnel.read },
                          { label: 'Cited', val: funnel.cited },
                        ].map((b) => (
                          <div
                            key={b.label}
                            className="rounded-[12px] bg-[#F0F6FF] dark:bg-[#0F1E42] border border-[#CFE0FC] dark:border-[#1E3A70] py-2 px-1"
                          >
                            <p className="text-[15px] font-extrabold tabular-nums text-[#1A64F0] dark:text-[#93C5FD]">
                              {b.val}
                            </p>
                            <p className="text-[9.5px] font-bold text-[#64748B] dark:text-slate-400">
                              {b.label}
                            </p>
                          </div>
                        ))}
                      </div>

                      {funnel.unverified > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('papers')}
                          className="w-full px-3 py-2 rounded-[11px] bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-2 text-amber-800 dark:text-amber-200 text-[11px] font-bold cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <AlertTriangle size={13} />
                            {funnel.unverified} citation{funnel.unverified > 1 ? 's' : ''} need manual verification
                          </span>
                          <span className="font-extrabold">Review →</span>
                        </button>
                      )}

                      {nextMeeting && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('notes')}
                          className="w-full px-3 py-2 rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border border-[#C7DCFB] dark:border-[#3B82F6]/35 flex items-center justify-between gap-2 text-[#1E3A8A] dark:text-[#93C5FD] text-[11px] font-bold cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <CalendarDays size={13} className="shrink-0 text-[#1A64F0]" />
                            <span className="truncate">{nextMeeting.title} · {nextMeeting.date}</span>
                          </span>
                          <span className="shrink-0 font-extrabold">
                            {getDateCountdownLabel(nextMeeting.date).label}
                          </span>
                        </button>
                      )}
                    </div>
                  );
                })()}

                {/* Project Overview Card */}
                <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[22px] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                      Project Overview
                    </h3>
                    {!isEditingMeta ? (
                      <button
                        type="button"
                        onClick={startEditMeta}
                        className="h-8 px-2.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil size={12} />
                        Edit
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={saveMeta}
                          className="h-8 px-2.5 rounded-[10px] bg-[#1A64F0] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check size={12} />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsEditingMeta(false)}
                          className="w-8 h-8 rounded-[10px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 flex items-center justify-center cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Workspace Status Pills */}
                  {!isEditingMeta && (
                    <div className="flex items-center gap-1.5">
                      {(['active', 'completed', 'paused'] as const).map((st) => {
                        const isCurrent = (activeWorkspace.status || 'active') === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleSetWorkspaceStatus(st)}
                            className={`px-2.5 py-1 rounded-[9px] text-[10.5px] font-extrabold capitalize border cursor-pointer transition-colors ${
                              isCurrent
                                ? st === 'completed'
                                  ? 'bg-emerald-600 text-white border-emerald-600'
                                  : st === 'paused'
                                  ? 'bg-amber-500 text-white border-amber-500'
                                  : 'bg-[#1A64F0] text-white border-[#1A64F0]'
                                : 'bg-[#F0F6FF] dark:bg-[#111B33] text-[#475569] dark:text-slate-300 border-[#CFE0FC] dark:border-[#1E3A70]'
                            }`}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {isEditingMeta ? (
                    <div className="space-y-2.5">
                      <input
                        value={metaDraft.title}
                        onChange={(e) => setMetaDraft({ ...metaDraft, title: e.target.value })}
                        placeholder="Project title"
                        className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          value={metaDraft.supervisor}
                          onChange={(e) => setMetaDraft({ ...metaDraft, supervisor: e.target.value })}
                          placeholder="Supervisor"
                          className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                        />
                        <input
                          value={metaDraft.teamMembers}
                          onChange={(e) => setMetaDraft({ ...metaDraft, teamMembers: e.target.value })}
                          placeholder="Team members (comma-separated)"
                          className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                        />
                      </div>
                      <textarea
                        rows={3}
                        value={metaDraft.abstract}
                        onChange={(e) => setMetaDraft({ ...metaDraft, abstract: e.target.value })}
                        placeholder="Abstract / problem summary"
                        className="w-full p-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] resize-none"
                      />
                      <textarea
                        rows={2}
                        value={metaDraft.objectives}
                        onChange={(e) => setMetaDraft({ ...metaDraft, objectives: e.target.value })}
                        placeholder="Key objectives"
                        className="w-full p-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] resize-none"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          value={metaDraft.upcomingDeadlineTitle}
                          onChange={(e) =>
                            setMetaDraft({ ...metaDraft, upcomingDeadlineTitle: e.target.value })
                          }
                          placeholder="Next deadline title (e.g. Proposal Defense)"
                          className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                        />
                        <input
                          type="date"
                          value={metaDraft.upcomingDeadlineDate}
                          onChange={(e) =>
                            setMetaDraft({ ...metaDraft, upcomingDeadlineDate: e.target.value })
                          }
                          className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                        />
                      </div>
                      <input
                        value={metaDraft.githubUrl}
                        onChange={(e) => setMetaDraft({ ...metaDraft, githubUrl: e.target.value })}
                        placeholder="GitHub / Overleaf / Colab URL (optional)"
                        className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                      />
                    </div>
                  ) : (
                    <div className="space-y-2.5 text-[12px]">
                      <div className="flex flex-wrap gap-3 text-[#475569] dark:text-slate-300 font-semibold">
                        <span>
                          Supervisor:{' '}
                          <strong className="text-[#0F172A] dark:text-white">
                            {activeWorkspace.supervisor}
                          </strong>
                        </span>
                        {activeWorkspace.teamMembers.length > 0 && (
                          <span className="inline-flex items-center gap-1">
                            <Users size={13} className="text-[#1A64F0]" />
                            {activeWorkspace.teamMembers.join(', ')}
                          </span>
                        )}
                      </div>

                      {activeWorkspace.abstract ? (
                        <p className="text-[#334155] dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                          {activeWorkspace.abstract}
                        </p>
                      ) : (
                        <p className="text-[#64748B] dark:text-slate-400 italic">
                          No abstract added yet. Tap Edit to add your abstract, objectives & deadline.
                        </p>
                      )}

                      {activeWorkspace.objectives && (
                        <div className="p-3 rounded-[12px] bg-[#F0F6FF] dark:bg-[#0F1E42] border border-[#CFE0FC] dark:border-[#1E3A70]">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] mb-1">
                            Objectives
                          </p>
                          <p className="text-[11.5px] text-[#334155] dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {activeWorkspace.objectives}
                          </p>
                        </div>
                      )}

                      {activeWorkspace.upcomingDeadlineDate && (
                        <div className="flex items-center gap-2 text-[11.5px] font-bold text-[#1A64F0] dark:text-[#93C5FD]">
                          <CalendarClock size={14} />
                          <span>
                            {activeWorkspace.upcomingDeadlineTitle || 'Upcoming Deadline'} ·{' '}
                            {activeWorkspace.upcomingDeadlineDate} (
                            {getDateCountdownLabel(activeWorkspace.upcomingDeadlineDate).label})
                          </span>
                        </div>
                      )}

                      {(() => {
                        const repoHref = safeExternalUrl(activeWorkspace.githubUrl);
                        if (!repoHref) return null;
                        return (
                          <a
                            href={repoHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11.5px] font-extrabold hover:bg-[#DCEBFF] dark:hover:bg-[#1A64F0]/30 transition-colors"
                          >
                            <GitBranch size={13} />
                            GitHub / Repo Link
                            <ExternalLink size={11} />
                          </a>
                        );
                      })()}
                    </div>
                  )}
                </div>

                {/* Chapter Writing Tracker */}
                {(() => {
                  const chapters = activeWorkspace.chapters || [];
                  const chStats = computeChapterWritingStats(chapters);
                  return (
                    <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[22px] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center shrink-0">
                            <BookMarked size={16} />
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                              Chapter Writing Tracker
                            </h3>
                            <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
                              {chapters.length > 0
                                ? `${chStats.totalWords.toLocaleString()} / ${chStats.totalTarget.toLocaleString()} words (${chStats.pct}%) · ${chStats.doneCount}/${chapters.length} done`
                                : 'Track word counts & status for Chapters 1–5'}
                            </p>
                          </div>
                        </div>
                        {chapters.length === 0 && (
                          <button
                            type="button"
                            onClick={handleInitChapters}
                            className="shrink-0 h-8 px-2.5 rounded-[10px] bg-[#1A64F0] text-white text-[11px] font-extrabold cursor-pointer"
                          >
                            Start 5 Chapters
                          </button>
                        )}
                      </div>

                      {chapters.length > 0 && (
                        <>
                          <div className="h-2 rounded-full bg-[#E6EFFC] dark:bg-[#111B33] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#1A64F0] to-[#3B82F6] transition-all duration-300"
                              style={{ width: `${chStats.pct}%` }}
                            />
                          </div>

                          <div className="space-y-2">
                            {chapters.map((ch) => {
                              const meta = CHAPTER_STATUS_META[ch.status] || CHAPTER_STATUS_META.not_started;
                              const rowPct =
                                ch.targetWords > 0
                                  ? Math.min(100, Math.round((Math.max(0, ch.currentWords) / ch.targetWords) * 100))
                                  : 0;
                              return (
                                <div
                                  key={ch.id}
                                  className="rounded-[13px] bg-[#F8FBFF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] p-2.5 space-y-2"
                                >
                                  <div className="flex items-center gap-2">
                                    <input
                                      value={ch.title}
                                      onChange={(e) => handleUpdateChapter(ch.id, { title: e.target.value })}
                                      aria-label={`Chapter ${ch.order} title`}
                                      className="flex-1 min-w-0 bg-transparent text-[12px] font-extrabold text-[#0F172A] dark:text-white outline-none focus:underline"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleCycleChapterStatus(ch)}
                                      className={`shrink-0 px-2 py-0.5 rounded-md border text-[9.5px] font-extrabold cursor-pointer ${meta.className}`}
                                      title="Tap to cycle chapter status"
                                    >
                                      {meta.label}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteChapter(ch.id)}
                                      aria-label={`Remove ${ch.title}`}
                                      className="w-6 h-6 rounded-[7px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <label className="text-[10px] font-bold text-[#64748B] dark:text-slate-400 shrink-0">
                                      Words:
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      value={ch.currentWords}
                                      onChange={(e) =>
                                        handleUpdateChapter(ch.id, {
                                          currentWords: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      className="w-20 h-7 px-2 rounded-[8px] bg-white dark:bg-[#0D162E] border border-[#CFE0FC] dark:border-[#1E3A70] text-[11px] font-bold tabular-nums text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                                    />
                                    <span className="text-[10.5px] font-bold text-[#64748B]">/</span>
                                    <input
                                      type="number"
                                      min={100}
                                      value={ch.targetWords}
                                      onChange={(e) =>
                                        handleUpdateChapter(ch.id, {
                                          targetWords: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      className="w-20 h-7 px-2 rounded-[8px] bg-white dark:bg-[#0D162E] border border-[#CFE0FC] dark:border-[#1E3A70] text-[11px] font-bold tabular-nums text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                                    />
                                    <span className="ml-auto text-[10.5px] font-extrabold tabular-nums text-[#1A64F0] dark:text-[#93C5FD]">
                                      {rowPct}%
                                    </span>
                                  </div>
                                  <div className="h-1.5 rounded-full bg-[#E6EFFC] dark:bg-[#0D162E] overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-[#1A64F0] transition-all duration-300"
                                      style={{ width: `${rowPct}%` }}
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2 pt-0.5">
                            <input
                              value={newChapterTitle}
                              onChange={(e) => setNewChapterTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddChapter();
                                }
                              }}
                              placeholder="Add custom chapter (e.g. Appendix)..."
                              className="flex-1 h-8 px-2.5 rounded-[9px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                            />
                            <button
                              type="button"
                              onClick={handleAddChapter}
                              className="h-8 px-2.5 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0"
                            >
                              <Plus size={12} />
                              Add
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()}

                {/* Final Defense Readiness Checklist */}
                {(() => {
                  const items = getDefenseChecklistItems(activeWorkspace);
                  const savedMap = activeWorkspace.defenseChecklist || {};
                  const checkedCount = items.filter((item) =>
                    savedMap[item.id] !== undefined ? savedMap[item.id] : Boolean(item.autoDone)
                  ).length;
                  const pct = Math.round((checkedCount / items.length) * 100);

                  return (
                    <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[22px] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center shrink-0">
                            <ShieldCheck size={16} />
                          </div>
                          <div>
                            <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                              Final Defense Checklist
                            </h3>
                            <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
                              {checkedCount} of {items.length} ready ({pct}%)
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="h-2 rounded-full bg-[#E6EFFC] dark:bg-[#111B33] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#1A64F0] to-[#3B82F6] transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="space-y-1.5">
                        {items.map((item) => {
                          const isChecked =
                            savedMap[item.id] !== undefined ? savedMap[item.id] : Boolean(item.autoDone);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => handleToggleDefenseCheck(item.id, isChecked)}
                              className={`w-full px-3 py-2 rounded-[12px] border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                                isChecked
                                  ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                                  : 'bg-[#F8FBFF] dark:bg-[#111B33] border-[#DCE8FA] dark:border-[#1E2E52]'
                              }`}
                            >
                              <span
                                className={`w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 ${
                                  isChecked
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-[#B9CFF5] dark:border-[#2C4270] bg-white dark:bg-[#0D162E]'
                                }`}
                              >
                                {isChecked && <Check size={12} />}
                              </span>
                              <span
                                className={`text-[11.5px] font-bold flex-1 ${
                                  isChecked
                                    ? 'line-through text-emerald-800/80 dark:text-emerald-200/80'
                                    : 'text-[#0F172A] dark:text-white'
                                }`}
                              >
                                {item.label}
                              </span>
                              {item.autoDone && savedMap[item.id] === undefined && (
                                <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#EBF3FF] dark:bg-[#1A64F0]/25 text-[#1A64F0] dark:text-[#93C5FD] text-[9px] font-extrabold uppercase">
                                  Auto
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* 10-Step Thesis Roadmap with Per-Step Due Dates */}
                {(() => {
                  const prog = computeRoadmapProgress(activeWorkspace.roadmap);
                  return (
                    <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[22px] p-4 space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                            Thesis Roadmap
                          </h3>
                          <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                            {prog.completed} of {prog.total} done · Tap step to cycle status
                          </p>
                        </div>
                        <RadialGauge
                          progress={prog.pct}
                          size={48}
                          strokeWidth={5}
                          fromColor="#1A64F0"
                          toColor="#3B82F6"
                        >
                          <span className="text-[10.5px] font-extrabold tabular-nums text-[#0F172A] dark:text-white">
                            {prog.pct}%
                          </span>
                        </RadialGauge>
                      </div>

                      <div className="space-y-1.5">
                        {activeWorkspace.roadmap.map((step) => {
                          const isDone = step.status === 'completed';
                          const isInProg = step.status === 'in_progress';
                          const isEditingDate = editingStepDateId === step.id;
                          return (
                            <div
                              key={step.id}
                              className={`px-3 py-2.5 rounded-[13px] border transition-colors space-y-2 ${
                                isDone
                                  ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30'
                                  : isInProg
                                  ? 'bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border-[#C8DEFD] dark:border-[#3B82F6]/35'
                                  : 'bg-[#F8FAFF] dark:bg-[#111B33] border-[#E6EEF9] dark:border-[#1E2E52]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => cycleRoadmapStep(step.id)}
                                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  {isDone ? (
                                    <CheckCircle2 size={17} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  ) : isInProg ? (
                                    <Clock size={17} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                                  ) : (
                                    <Circle size={17} className="text-slate-300 dark:text-slate-600 shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <p
                                      className={`text-[12.5px] font-extrabold truncate ${
                                        isDone
                                          ? 'text-emerald-800 dark:text-emerald-200'
                                          : isInProg
                                          ? 'text-[#0F172A] dark:text-white'
                                          : 'text-[#475569] dark:text-slate-300'
                                      }`}
                                    >
                                      {step.order}. {step.title}
                                    </p>
                                    {step.dueDate && (
                                      <p className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400">
                                        Target: {step.dueDate} ({getDateCountdownLabel(step.dueDate).label})
                                      </p>
                                    )}
                                  </div>
                                </button>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (isEditingDate) {
                                        setEditingStepDateId(null);
                                      } else {
                                        setDraftStepDate(step.dueDate || '');
                                        setEditingStepDateId(step.id);
                                      }
                                    }}
                                    className="w-7 h-7 rounded-[8px] bg-white/80 dark:bg-[#0D162E] text-[#64748B] hover:text-[#1A64F0] flex items-center justify-center cursor-pointer"
                                    title="Set step target date"
                                  >
                                    <CalendarDays size={13} />
                                  </button>
                                  <span
                                    className={`text-[9.5px] font-extrabold uppercase ${
                                      isDone
                                        ? 'text-emerald-700 dark:text-emerald-300'
                                        : isInProg
                                        ? 'text-[#1A64F0] dark:text-[#93C5FD]'
                                        : 'text-[#94A3B8]'
                                    }`}
                                  >
                                    {isDone ? 'Done' : isInProg ? 'Active' : 'Pending'}
                                  </span>
                                </div>
                              </div>
                              {isEditingDate && (
                                <div className="flex items-center gap-1.5 pt-1">
                                  <input
                                    type="date"
                                    value={draftStepDate}
                                    onChange={(e) => setDraftStepDate(e.target.value)}
                                    className="flex-1 h-8 px-2.5 rounded-[8px] bg-white dark:bg-[#0D162E] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => updateRoadmapStepDate(step.id, draftStepDate)}
                                    className="h-8 px-2.5 rounded-[8px] bg-[#1A64F0] text-white text-[10.5px] font-extrabold cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  {step.dueDate && (
                                    <button
                                      type="button"
                                      onClick={() => updateRoadmapStepDate(step.id, '')}
                                      className="h-8 px-2.5 rounded-[8px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[10.5px] font-bold cursor-pointer"
                                    >
                                      Clear
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Activity Timeline */}
                {activeWorkspace.activity.length > 0 && (
                  <div className="ax-card rounded-[20px] p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <History size={15} className="text-[#1A64F0]" />
                      <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                        Recent Activity
                      </h3>
                    </div>
                    <div className="space-y-2">
                      {activeWorkspace.activity.slice(0, 8).map((act) => (
                        <div
                          key={act.id}
                          className="flex items-start justify-between gap-2 text-[11.5px] pb-2 last:pb-0 border-b last:border-b-0 border-[#EEF3FB] dark:border-[#1E2E52]"
                        >
                          <div className="min-w-0">
                            <p className="font-extrabold text-[#0F172A] dark:text-white">
                              {act.action}
                            </p>
                            <p className="text-[#64748B] dark:text-slate-400 truncate">
                              {act.detail}
                            </p>
                          </div>
                          <span className="text-[10px] font-semibold text-[#94A3B8] shrink-0">
                            {formatRelativeTime(act.timestamp)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="px-3.5 py-2.5 rounded-[14px] bg-[#F4F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] flex items-start gap-2 text-[11px] font-semibold text-[#475569] dark:text-slate-300">
                  <ShieldAlert size={14} className="text-[#1A64F0] shrink-0 mt-0.5" />
                  <span>
                    Supervisor Portal, Plagiarism Checker, AI Detector & Live Team Sync remain planned under Future Works (Coming Soon).
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'folders' && (
              <ResearchFoldersTab
                workspace={activeWorkspace}
                onUpdateWorkspace={handleUpdateWorkspace}
                onConnectDrive={handleConnectDrive}
              />
            )}

            {activeTab === 'papers' && (
              <ResearchPapersTab
                workspace={activeWorkspace}
                onUpdateWorkspace={handleUpdateWorkspace}
                onAskXyra={handleAskXyraFromChild}
              />
            )}

            {activeTab === 'experiments' && (
              <ResearchExperimentsTab
                workspace={activeWorkspace}
                onUpdateWorkspace={handleUpdateWorkspace}
              />
            )}

            {activeTab === 'notes' && (
              <ResearchNotesTasksTab
                workspace={activeWorkspace}
                onUpdateWorkspace={handleUpdateWorkspace}
              />
            )}

            {activeTab === 'xyra' && (
              <ResearchXyraTab
                workspace={activeWorkspace}
                onUpdateWorkspace={handleUpdateWorkspace}
                initialPrompt={xyraPrefill}
                onConsumeInitialPrompt={() => setXyraPrefill(null)}
              />
            )}
          </>
        )}
      </main>

      <CreateWorkspaceModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreate={handleCreateWorkspace}
      />

      {deleteTarget && (
        <ModalPortal>
          <div className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-[360px] bg-white dark:bg-[#0D162E] rounded-[24px] border border-[#DCE8FA] dark:border-[#1E2E52] overflow-hidden shadow-2xl">
              <div className="px-4 py-3.5 ax-brand-header text-white flex items-center justify-between">
                <h3 className="text-[15px] font-extrabold">Remove Workspace?</h3>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="w-8 h-8 rounded-[10px] bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <p className="text-[12.5px] font-medium text-[#334155] dark:text-slate-300 leading-relaxed">
                  Remove <strong className="text-[#0F172A] dark:text-white">{deleteTarget.title}</strong> from this device? Any folders and files already saved inside your Google Drive remain safe and can be restored anytime via <strong>Pull Drive</strong>.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteWorkspace}
                    className="flex-1 h-10 rounded-[12px] bg-rose-600 hover:bg-rose-700 text-white text-[12.5px] font-extrabold cursor-pointer"
                  >
                    Remove Locally
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="px-4 h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[12px] font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
