/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  CloudCheck,
  CloudOff,
  History,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  SpellCheck2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ModalPortal } from '../components/ModalPortal';
import { showToast } from '../components/Toast';
import {
  connectGoogleDrive,
  isDriveConnected,
  subscribeDriveConnection,
} from '../lib/googleDriveService';
import {
  ensureWritingStudioDriveFolders,
  loadLocalWritingStudio,
  pullWritingStudioFromDrive,
  removeWritingDocumentFromDrive,
  saveLocalWritingStudio,
  syncWritingDocumentToDrive,
  uploadSourceToWritingDrive,
} from '../services/writing/writingStorage.service';
import type {
  ParaphraseMode,
  WritingDocument,
  WritingStudioDriveMeta,
  WritingStudioTab,
  WritingToolId,
} from '../types/writing';
import { createWritingDocument, duplicateWritingDocument } from '../utils/writingUtils';
import { extractWritingFile } from '../utils/writingFileIO';
import { generateContent } from '../services/geminiService';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { StudioOverviewTab } from '../components/writing/StudioOverviewTab';
import { WritingHistoryTab } from '../components/writing/WritingHistoryTab';
import { ParaphraserTab } from '../components/writing/ParaphraserTab';
import { GrammarAssistantTab } from '../components/writing/GrammarAssistantTab';
import { AiDetectorTab } from '../components/writing/AiDetectorTab';
import { PlagiarismCheckerTab } from '../components/writing/PlagiarismCheckerTab';
import type { ContextualActionKind } from '../components/writing/ContextualSelectionMenu';

interface WritingStudioProps {
  onBack: () => void;
}

const STUDIO_TABS: ReadonlyArray<{
  id: WritingStudioTab;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'paraphraser', label: 'Paraphraser', icon: Sparkles },
  { id: 'grammar', label: 'Grammar', icon: SpellCheck2 },
  { id: 'ai-detector', label: 'AI Detect', icon: ScanSearch },
  { id: 'plagiarism', label: 'Plagiarism', icon: ShieldCheck },
  { id: 'history', label: 'History', icon: History },
];

type LiveSyncState = 'idle' | 'syncing' | 'synced' | 'pending' | 'error';

export function WritingStudio({ onBack }: WritingStudioProps) {
  const { user } = useAuth();
  const uid = user?.id || '';

  const [activeTab, setActiveTab] = useState<WritingStudioTab>('overview');
  const [documents, setDocuments] = useState<WritingDocument[]>([]);
  const [driveMeta, setDriveMeta] = useState<WritingStudioDriveMeta>({ folderIds: {} });
  const [isLoadingLocal, setIsLoadingLocal] = useState(true);
  const [driveConnected, setDriveConnected] = useState(() => isDriveConnected());
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncState, setSyncState] = useState<LiveSyncState>('idle');
  const [pendingCount, setPendingCount] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<WritingDocument | null>(null);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [aiHelperModal, setAiHelperModal] = useState<{
    title: string;
    excerpt: string;
    loading: boolean;
    answer: string;
    error: string;
  } | null>(null);

  const docsRef = useRef<WritingDocument[]>([]);
  const driveMetaRef = useRef<WritingStudioDriveMeta>({ folderIds: {} });
  const syncTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const inFlightRef = useRef<Set<string>>(new Set());
  const pendingDocsRef = useRef<Map<string, WritingDocument>>(new Map());
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const aiAbortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      aiAbortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    docsRef.current = documents;
  }, [documents]);

  useEffect(() => {
    driveMetaRef.current = driveMeta;
  }, [driveMeta]);

  useEffect(() => {
    return subscribeDriveConnection(setDriveConnected);
  }, []);

  useEffect(() => {
    let active = true;
    if (!uid) {
      setDocuments([]);
      setDriveMeta({ folderIds: {} });
      setIsLoadingLocal(false);
      return;
    }
    setIsLoadingLocal(true);
    loadLocalWritingStudio(uid)
      .then((state) => {
        if (!active) return;
        const sorted = [...state.documents].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        setDocuments(sorted);
        setDriveMeta(state.driveMeta || { folderIds: {} });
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
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const persistLocal = useCallback(
    async (nextDocs: WritingDocument[], nextMeta: WritingStudioDriveMeta) => {
      if (!uid) return;
      try {
        await saveLocalWritingStudio(uid, { documents: nextDocs, driveMeta: nextMeta });
      } catch (err) {
        console.warn('Could not save Writing Studio cache locally:', err);
      }
    },
    [uid]
  );

  const syncSingleDoc = useCallback(
    async (doc: WritingDocument, showSuccessToast = false) => {
      if (!isDriveConnected()) {
        pendingDocsRef.current.set(doc.id, doc);
        setPendingCount(pendingDocsRef.current.size);
        setSyncState('pending');
        return;
      }

      if (inFlightRef.current.has(doc.id)) {
        pendingDocsRef.current.set(doc.id, doc);
        setPendingCount(pendingDocsRef.current.size);
        setSyncState('syncing');
        return;
      }

      inFlightRef.current.add(doc.id);
      pendingDocsRef.current.delete(doc.id);
      setPendingCount(pendingDocsRef.current.size);
      setIsSyncing(true);
      setSyncState('syncing');

      try {
        const { syncedDoc, nextMeta } = await syncWritingDocumentToDrive(
          doc,
          docsRef.current,
          driveMetaRef.current
        );
        setDriveMeta(nextMeta);
        driveMetaRef.current = nextMeta;
        setDocuments((prev) => {
          const next = prev.map((item) => {
            if (item.id !== syncedDoc.id) return item;
            if (item.updatedAt > doc.updatedAt) {
              return {
                ...item,
                driveFileId: syncedDoc.driveFileId,
                driveFolderKey: syncedDoc.driveFolderKey,
                lastSyncedAt: syncedDoc.lastSyncedAt,
              };
            }
            return syncedDoc;
          });
          void persistLocal(next, nextMeta);
          return next;
        });

        const queued = pendingDocsRef.current.get(doc.id);
        if (queued) {
          pendingDocsRef.current.set(doc.id, {
            ...queued,
            driveFileId: syncedDoc.driveFileId ?? queued.driveFileId,
          });
        } else if (inFlightRef.current.size === 1) {
          setSyncState('synced');
        }

        if (showSuccessToast) {
          showToast('Saved to Google Drive (Writing Studio folders ready)!', 'success');
        }
      } catch (err: any) {
        pendingDocsRef.current.set(doc.id, doc);
        setPendingCount(pendingDocsRef.current.size);
        setSyncState(isDriveConnected() ? 'error' : 'pending');
        if (showSuccessToast) {
          showToast(err?.message || 'Drive sync failed. Saved offline locally.', 'error');
        }
      } finally {
        inFlightRef.current.delete(doc.id);
        const followUp = pendingDocsRef.current.get(doc.id);
        if (followUp && isDriveConnected()) {
          void syncSingleDoc(followUp, false);
        } else if (inFlightRef.current.size === 0) {
          setIsSyncing(false);
        }
      }
    },
    [persistLocal]
  );

  // Auto-flush queued/unsynced docs immediately when Drive reconnects
  useEffect(() => {
    if (!driveConnected) return;
    const toFlush = new Map<string, WritingDocument>(pendingDocsRef.current);
    for (const d of docsRef.current) {
      if (!d.lastSyncedAt || d.updatedAt > d.lastSyncedAt) {
        if (!toFlush.has(d.id)) toFlush.set(d.id, d);
      }
    }
    if (toFlush.size > 0) {
      toFlush.forEach((d) => {
        void syncSingleDoc(d, false);
      });
    }
  }, [driveConnected, syncSingleDoc]);

  const queueDocumentUpdate = useCallback(
    (nextDoc: WritingDocument) => {
      setDocuments((prev) => {
        const exists = prev.some((d) => d.id === nextDoc.id);
        const nextList = exists
          ? prev.map((d) => (d.id === nextDoc.id ? nextDoc : d))
          : [nextDoc, ...prev];
        nextList.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        void persistLocal(nextList, driveMetaRef.current);
        return nextList;
      });

      pendingDocsRef.current.set(nextDoc.id, nextDoc);
      setPendingCount(pendingDocsRef.current.size);

      if (!isDriveConnected()) {
        setSyncState('pending');
        return;
      }

      setSyncState('syncing');
      const prevTimer = syncTimersRef.current.get(nextDoc.id);
      if (prevTimer) clearTimeout(prevTimer);
      const timer = setTimeout(() => {
        syncTimersRef.current.delete(nextDoc.id);
        const latest = pendingDocsRef.current.get(nextDoc.id) || nextDoc;
        void syncSingleDoc(latest, false);
      }, 400);
      syncTimersRef.current.set(nextDoc.id, timer);
    },
    [persistLocal, syncSingleDoc]
  );

  const handleConnectAndEnsureFolders = useCallback(async () => {
    try {
      setIsSyncing(true);
      setSyncState('syncing');
      if (!isDriveConnected()) {
        await connectGoogleDrive();
        setDriveConnected(true);
      }
      const nextMeta = await ensureWritingStudioDriveFolders(driveMetaRef.current);
      setDriveMeta(nextMeta);
      driveMetaRef.current = nextMeta;
      await persistLocal(docsRef.current, nextMeta);
      setSyncState('synced');
      showToast('Google Drive connected — 01–05 Writing Studio folders ready!', 'success');
    } catch (err: any) {
      setSyncState(isDriveConnected() ? 'error' : 'idle');
      showToast(err?.message || 'Google Drive connection cancelled', 'error');
    } finally {
      setIsSyncing(false);
    }
  }, [persistLocal]);

  const handlePullFromDrive = useCallback(async () => {
    if (!uid) return;
    try {
      setIsSyncing(true);
      setSyncState('syncing');
      if (!isDriveConnected()) {
        await connectGoogleDrive();
        setDriveConnected(true);
      }
      const { merged, pulledCount } = await pullWritingStudioFromDrive(uid, {
        documents: docsRef.current,
        driveMeta: driveMetaRef.current,
      });
      setDocuments(merged.documents);
      setDriveMeta(merged.driveMeta);
      driveMetaRef.current = merged.driveMeta;
      setSyncState('synced');
      showToast(
        pulledCount > 0
          ? `Loaded ${pulledCount} document${pulledCount > 1 ? 's' : ''} from Google Drive!`
          : 'Folders verified! No saved Writing Studio files found in Drive yet.',
        'success'
      );
    } catch (err: any) {
      setSyncState(isDriveConnected() ? 'error' : 'pending');
      showToast(err?.message || 'Could not pull from Google Drive', 'error');
    } finally {
      setIsSyncing(false);
    }
  }, [uid]);

  const handleCreateDocument = (tool: WritingToolId, initialText = '') => {
    const newDoc = createWritingDocument({ tool, inputText: initialText });
    setActiveDocId(newDoc.id);
    queueDocumentUpdate(newDoc);
    if (tool === 'paraphraser') setActiveTab('paraphraser');
    else if (tool === 'grammar') setActiveTab('grammar');
    else if (tool === 'ai-detector') setActiveTab('ai-detector');
    else setActiveTab('plagiarism');
    showToast('Draft created locally & queued for Drive sync!', 'success');
  };

  const handleQuickPaste = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        const text = await navigator.clipboard.readText();
        if (text.trim()) {
          handleCreateDocument('paraphraser', text.trim());
          return;
        }
      }
    } catch {
      // clipboard permission may be denied in iframe or Android WebView
    }
    handleCreateDocument('paraphraser', '');
    showToast('Ready — long-press inside the Paraphraser box and tap Paste.', 'info');
  };

  const handleQuickUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await extractWritingFile(file);
    if (res.error && !res.plainText) {
      showToast(res.error, 'error');
      return;
    }
    const doc = createWritingDocument({
      title: res.title,
      tool: 'grammar',
      inputText: res.plainText,
      richHtml: res.richHtml,
    });
    setActiveDocId(doc.id);
    queueDocumentUpdate(doc);
    setActiveTab('grammar');
    if (isDriveConnected()) {
      try {
        const { nextMeta } = await uploadSourceToWritingDrive(driveMetaRef.current, file);
        setDriveMeta(nextMeta);
        driveMetaRef.current = nextMeta;
        await persistLocal(docsRef.current, nextMeta);
        showToast(`Imported "${file.name}" & saved source to Drive (05)!`, 'success');
        return;
      } catch {
        // non-blocking Drive copy failure
      }
    }
    showToast(`Imported "${file.name}" (${res.format.toUpperCase()}) into Grammar Assistant!`, 'success');
    if (res.error) showToast(res.error, 'info');
  };

  const handleDriveMetaUpdate = useCallback(
    (nextMeta: WritingStudioDriveMeta) => {
      setDriveMeta(nextMeta);
      driveMetaRef.current = nextMeta;
      void persistLocal(docsRef.current, nextMeta);
    },
    [persistLocal]
  );

  const ensureActiveToolDoc = (tool: 'paraphraser' | 'grammar'): WritingDocument => {
    const matched = documents.find((d) => d.id === activeDocId && d.tool === tool);
    if (matched) return matched;
    const latest = documents.find((d) => d.tool === tool);
    if (latest) return latest;
    return createWritingDocument({ tool });
  };

  const handleContextualAction = async (
    action: ContextualActionKind,
    text: string,
    mode?: ParaphraseMode
  ) => {
    if (action === 'ask' || action === 'explain') {
      const title = action === 'explain' ? 'Explain Selection' : 'Ask Xyra AI';
      aiAbortControllerRef.current?.abort();
      const controller = new AbortController();
      aiAbortControllerRef.current = controller;
      setAiHelperModal({
        title,
        excerpt: text,
        loading: true,
        answer: '',
        error: '',
      });
      try {
        const prompt =
          action === 'explain'
            ? `Explain the following academic excerpt clearly and concisely:\n\n"${text}"`
            : `Review and improve/answer questions about this academic excerpt with concrete guidance:\n\n"${text}"`;
        const answer = await generateContent(prompt, undefined, undefined, 'general', controller.signal);
        if (controller.signal.aborted) return;
        setAiHelperModal((prev) =>
          prev ? { ...prev, loading: false, answer: answer || 'No response received.' } : null
        );
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        setAiHelperModal((prev) =>
          prev
            ? {
                ...prev,
                loading: false,
                error: err?.message || 'Could not get Xyra AI response.',
              }
            : null
        );
      } finally {
        if (aiAbortControllerRef.current === controller) aiAbortControllerRef.current = null;
      }
      return;
    }
    if (action === 'grammar') {
      const nextDoc = createWritingDocument({
        title: 'Selected Excerpt Check',
        tool: 'grammar',
        inputText: text,
      });
      setActiveDocId(nextDoc.id);
      queueDocumentUpdate(nextDoc);
      setActiveTab('grammar');
      showToast('Opened selected text inside Grammar Assistant!', 'success');
      return;
    }
    const nextDoc = createWritingDocument({
      title: 'Selected Excerpt Rewrite',
      tool: 'paraphraser',
      inputText: text,
    });
    nextDoc.paraphraseMode = mode || 'standard';
    setActiveDocId(nextDoc.id);
    queueDocumentUpdate(nextDoc);
    setActiveTab('paraphraser');
    showToast(`Opened selection in Paraphraser (${mode || 'standard'} mode)!`, 'success');
  };

  const handleOpenDocument = (doc: WritingDocument) => {
    setActiveDocId(doc.id);
    setActiveTab(doc.tool === 'paraphraser' ? 'paraphraser' : doc.tool === 'grammar' ? 'grammar' : doc.tool);
  };

  const handleRenameDocument = (docId: string, newTitle: string) => {
    const target = documents.find((d) => d.id === docId);
    if (!target) return;
    queueDocumentUpdate({ ...target, title: newTitle, updatedAt: Date.now() });
    showToast('Document renamed!', 'success');
  };

  const handleDuplicateDocument = (doc: WritingDocument) => {
    const cloned = duplicateWritingDocument(doc);
    queueDocumentUpdate(cloned);
    showToast(`Duplicated "${doc.title}"!`, 'success');
  };

  const confirmDeleteDocument = async () => {
    if (!deleteTarget) return;
    const prevTimer = syncTimersRef.current.get(deleteTarget.id);
    if (prevTimer) {
      clearTimeout(prevTimer);
      syncTimersRef.current.delete(deleteTarget.id);
    }
    if (pendingDocsRef.current.delete(deleteTarget.id)) {
      setPendingCount(pendingDocsRef.current.size);
    }
    const nextDocs = documents.filter((d) => d.id !== deleteTarget.id);
    setDocuments(nextDocs);
    await persistLocal(nextDocs, driveMetaRef.current);

    if (deleteTarget.driveFileId && isDriveConnected()) {
      try {
        await removeWritingDocumentFromDrive(deleteTarget.driveFileId);
      } catch {
        // non-blocking
      }
    }

    setDeleteTarget(null);
    showToast('Document removed.', 'success');
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <input
        ref={uploadInputRef}
        type="file"
        accept=".txt,.md,.pdf,.docx"
        className="hidden"
        onChange={handleQuickUploadFile}
      />

      {/* Sticky Academic X Brand Blue Header */}
      <header className="sticky top-0 z-30 px-4 safe-top-header ax-brand-header text-white">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft size={19} className="text-white" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
                Writing Studio
              </h1>
              <p className="text-[11px] font-medium text-blue-100/90 truncate">
                Xyra · Write. Refine. Verify.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleConnectAndEnsureFolders}
            disabled={isSyncing}
            title={
              !driveConnected
                ? 'Connect Google Drive for auto-sync'
                : 'Writing Studio Drive auto-sync active'
            }
            className={`h-9 px-2.5 rounded-[12px] border text-[10.5px] font-extrabold inline-flex items-center gap-1.5 shrink-0 active:scale-95 transition-all cursor-pointer ${
              syncState === 'error'
                ? 'bg-rose-500/25 border-rose-300/50 text-white'
                : driveConnected && syncState === 'synced'
                ? 'bg-emerald-500/25 border-emerald-300/50 text-white'
                : 'bg-white/15 hover:bg-white/25 border-white/25 text-white'
            }`}
          >
            {isSyncing || syncState === 'syncing' ? (
              <>
                <Loader2 size={14} className="text-white animate-spin" />
                <span className="hidden sm:inline">Syncing…</span>
              </>
            ) : !driveConnected ? (
              <>
                <CloudOff size={14} className="text-white" />
                <span>{pendingCount > 0 ? `${pendingCount} Pending` : 'Drive'}</span>
              </>
            ) : syncState === 'error' ? (
              <>
                <AlertTriangle size={14} className="text-white" />
                <span>Retry</span>
              </>
            ) : syncState === 'synced' ? (
              <>
                <CloudCheck size={14} className="text-white" />
                <span className="hidden sm:inline">Synced</span>
              </>
            ) : (
              <>
                <RefreshCw size={14} className="text-white" />
                <span className="hidden sm:inline">Drive</span>
              </>
            )}
          </button>
        </div>

        {/* Horizontal Tab Switcher */}
        <div className="flex items-center gap-1.5 mt-3 overflow-x-auto no-scrollbar pb-0.5">
          {STUDIO_TABS.map((tab) => {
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
                    layoutId="writingStudioTabPill"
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
      </header>

      <main className="px-4 pt-4 pb-8 space-y-4">
        {isLoadingLocal ? (
          <div className="ax-card rounded-[20px] p-6 text-center text-[12px] font-semibold text-[#64748B]">
            Loading local Writing Studio cache...
          </div>
        ) : activeTab === 'overview' ? (
          <StudioOverviewTab
            documents={documents}
            driveConnected={driveConnected}
            driveMeta={driveMeta}
            isSyncing={isSyncing}
            onSelectTab={setActiveTab}
            onConnectDrive={handleConnectAndEnsureFolders}
            onPullDrive={handlePullFromDrive}
            onQuickStart={(tool) => handleCreateDocument(tool)}
            onQuickPaste={() => void handleQuickPaste()}
            onQuickUpload={() => uploadInputRef.current?.click()}
            onOpenDocument={handleOpenDocument}
          />
        ) : activeTab === 'paraphraser' ? (
          <ParaphraserTab
            doc={ensureActiveToolDoc('paraphraser')}
            driveConnected={driveConnected}
            driveMeta={driveMeta}
            onUpdateDoc={(next) => {
              setActiveDocId(next.id);
              queueDocumentUpdate(next);
            }}
            onCreateNew={() => handleCreateDocument('paraphraser')}
            onDriveMetaUpdate={handleDriveMetaUpdate}
            onContextualAction={handleContextualAction}
          />
        ) : activeTab === 'grammar' ? (
          <GrammarAssistantTab
            uid={uid}
            doc={ensureActiveToolDoc('grammar')}
            driveConnected={driveConnected}
            driveMeta={driveMeta}
            onUpdateDoc={(next) => {
              setActiveDocId(next.id);
              queueDocumentUpdate(next);
            }}
            onCreateNew={() => handleCreateDocument('grammar')}
            onDriveMetaUpdate={handleDriveMetaUpdate}
            onContextualAction={handleContextualAction}
          />
        ) : activeTab === 'ai-detector' ? (
          <AiDetectorTab
            doc={documents.find((d) => d.id === activeDocId) || documents[0] || null}
            onOpenParaphraser={() => setActiveTab('paraphraser')}
            onOpenGrammar={() => setActiveTab('grammar')}
          />
        ) : activeTab === 'plagiarism' ? (
          <PlagiarismCheckerTab
            doc={documents.find((d) => d.id === activeDocId) || documents[0] || null}
            onOpenParaphraser={() => setActiveTab('paraphraser')}
            onOpenGrammar={() => setActiveTab('grammar')}
          />
        ) : activeTab === 'history' ? (
          <WritingHistoryTab
            documents={documents}
            onOpenDocument={handleOpenDocument}
            onCreateDocument={(tool) => handleCreateDocument(tool)}
            onRenameDocument={handleRenameDocument}
            onDuplicateDocument={handleDuplicateDocument}
            onDeleteDocument={setDeleteTarget}
          />
        ) : null}
      </main>

      {deleteTarget && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setDeleteTarget(null)}
          >
            <div
              className="ax-modal-card w-full max-w-[360px] rounded-[24px] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3.5 ax-brand-header text-white flex items-center justify-between">
                <h3 className="text-[15px] font-extrabold">Delete Document?</h3>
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
                  Remove <strong className="text-[#0F172A] dark:text-white">{deleteTarget.title}</strong> from Writing Studio?
                  {deleteTarget.driveFileId && driveConnected
                    ? ' Its copy in Google Drive will also be deleted.'
                    : ' Any previously synced Drive copy will stay untouched while disconnected.'}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void confirmDeleteDocument()}
                    className="flex-1 h-10 rounded-[12px] bg-rose-600 hover:bg-rose-700 text-white text-[12.5px] font-extrabold cursor-pointer"
                  >
                    Delete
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
      {aiHelperModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setAiHelperModal(null)}
          >
            <div
              className="ax-modal-card w-full max-w-[420px] rounded-[24px] overflow-hidden max-h-[82dvh] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3.5 ax-brand-header text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles size={16} className="shrink-0" />
                  <h3 className="text-[15px] font-extrabold truncate">{aiHelperModal.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAiHelperModal(null)}
                  className="w-8 h-8 rounded-[10px] bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="p-4 space-y-3 overflow-y-auto">
                <div className="rounded-[12px] bg-[#F5F8FF] dark:bg-[#0E1B3B] border border-[#DCE8FA] dark:border-[#1E3466] p-2.5 text-[11.5px] text-[#475569] dark:text-slate-300 italic line-clamp-3">
                  “{aiHelperModal.excerpt}”
                </div>
                {aiHelperModal.loading ? (
                  <div className="py-6 flex items-center justify-center gap-2 text-[12.5px] font-bold text-[#1A64F0]">
                    <Loader2 size={16} className="animate-spin" />
                    Thinking with Xyra AI…
                  </div>
                ) : aiHelperModal.error ? (
                  <p className="text-[12.5px] font-semibold text-rose-600 dark:text-rose-400">
                    {aiHelperModal.error}
                  </p>
                ) : (
                  <div className="text-[13px] text-[#0F172A] dark:text-slate-100 leading-relaxed">
                    <SafeMarkdown content={aiHelperModal.answer} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
