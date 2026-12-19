/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardPaste,
  CloudOff,
  FileText,
  FolderOpen,
  Globe,
  HardDrive,
  History,
  Lock,
  PenLine,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  SpellCheck2,
  Upload,
} from 'lucide-react';
import { TapRippleButton } from '../InteractivePrimitives';
import {
  ACADEMIC_INTEGRITY_NOTICE,
  WRITING_DRIVE_FOLDERS,
  WRITING_TOOLS_CATALOG,
  type WritingDocument,
  type WritingStudioDriveMeta,
  type WritingStudioTab,
  type WritingToolId,
} from '../../types/writing';
import { formatWritingRelativeTime } from '../../utils/writingUtils';

interface StudioOverviewTabProps {
  documents: WritingDocument[];
  driveConnected: boolean;
  driveMeta: WritingStudioDriveMeta;
  isSyncing: boolean;
  onSelectTab: (tab: WritingStudioTab) => void;
  onConnectDrive: () => void;
  onPullDrive: () => void;
  onQuickStart: (tool: WritingToolId) => void;
  onQuickPaste: () => void;
  onQuickUpload: () => void;
  onOpenDocument: (doc: WritingDocument) => void;
}

const TOOL_ICONS: Record<WritingToolId, React.ComponentType<{ size?: number; className?: string }>> = {
  paraphraser: Sparkles,
  grammar: SpellCheck2,
  'ai-detector': ScanSearch,
  plagiarism: ShieldCheck,
};

export function StudioOverviewTab({
  documents,
  driveConnected,
  driveMeta,
  isSyncing,
  onSelectTab,
  onConnectDrive,
  onPullDrive,
  onQuickStart,
  onQuickPaste,
  onQuickUpload,
  onOpenDocument,
}: StudioOverviewTabProps) {
  const recentDocs = documents.slice(0, 3);
  const historyPreview = documents.slice(0, 4);
  const totalWords = documents.reduce((acc, d) => acc + (d.wordCount || 0), 0);
  const paraphraseCount = documents.filter((d) => d.tool === 'paraphraser').length;
  const grammarCount = documents.filter((d) => d.tool === 'grammar').length;
  const folderReadyCount = WRITING_DRIVE_FOLDERS.filter((f) => Boolean(driveMeta.folderIds[f.key])).length;

  return (
    <div className="space-y-4">
      {/* Welcome Brand Hero */}
      <section className="ax-hero-blue rounded-[24px] p-5 text-white shadow-[0_14px_30px_-10px_rgba(26,100,240,0.45)] space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/18 border border-white/25 text-[10px] font-extrabold uppercase tracking-wider">
              {driveConnected ? <HardDrive size={11} /> : <CloudOff size={11} />}
              {driveConnected ? 'Drive Auto-Sync Active' : 'Local Cache Mode'}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/14 border border-white/20 text-[10px] font-bold">
              Write · Refine · Verify
            </span>
          </div>
          <h2 className="text-[19px] font-extrabold tracking-tight leading-snug">
            Welcome to Xyra Writing Studio
          </h2>
          <p className="text-[12px] text-blue-100/95 leading-relaxed">
            Academic writing workspace built for assignments, reports, and thesis drafts. Everything saves privately in your Google Drive—zero Firestore storage.
          </p>
        </div>

        {/* Studio Metrics Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2 text-center">
            <p className="text-[17px] font-extrabold tabular-nums leading-tight">{documents.length}</p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">Documents</p>
          </div>
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2 text-center">
            <p className="text-[17px] font-extrabold tabular-nums leading-tight">
              {totalWords.toLocaleString()}
            </p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">Total Words</p>
          </div>
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2 text-center">
            <p className="text-[17px] font-extrabold tabular-nums leading-tight">
              {folderReadyCount}/5
            </p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">Drive Folders</p>
          </div>
        </div>

        {/* Drive Connect / Restore Actions */}
        <div className="grid grid-cols-2 gap-2">
          <TapRippleButton
            onClick={onConnectDrive}
            disabled={isSyncing}
            className="h-10 rounded-[12px] bg-white text-[#1A64F0] text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm"
          >
            <HardDrive size={14} />
            {driveConnected ? 'Verify Drive Folders' : 'Connect Google Drive'}
          </TapRippleButton>
          <TapRippleButton
            onClick={onPullDrive}
            disabled={isSyncing}
            className="h-10 rounded-[12px] bg-white/16 hover:bg-white/24 border border-white/25 text-white text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5"
          >
            <FolderOpen size={14} />
            Pull from Drive
          </TapRippleButton>
        </div>
      </section>

      {/* Quick Actions */}
      <section className="space-y-2">
        <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white tracking-tight px-0.5">
          Quick Actions
        </h3>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={onQuickPaste}
            className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] border-t-[3px] border-t-[#1A64F0] rounded-[16px] p-3 flex flex-col items-center gap-1.5 text-center cursor-pointer"
          >
            <div className="w-9 h-9 rounded-[11px] bg-[#1A64F0] text-white shadow-xs flex items-center justify-center">
              <ClipboardPaste size={16} />
            </div>
            <span className="text-[11px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
              Paste Text
            </span>
          </button>

          <button
            type="button"
            onClick={onQuickUpload}
            className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] border-t-[3px] border-t-[#1A64F0] rounded-[16px] p-3 flex flex-col items-center gap-1.5 text-center cursor-pointer"
          >
            <div className="w-9 h-9 rounded-[11px] bg-[#1555D4] text-white shadow-xs flex items-center justify-center">
              <Upload size={16} />
            </div>
            <span className="text-[11px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
              Upload Doc
            </span>
          </button>

          <button
            type="button"
            onClick={() => onQuickStart('grammar')}
            className="ax-card clay-hover border-[#CFE0FC] dark:border-[#1E3A70] border-t-[3px] border-t-[#1A64F0] rounded-[16px] p-3 flex flex-col items-center gap-1.5 text-center cursor-pointer"
          >
            <div className="w-9 h-9 rounded-[11px] bg-[#1D4ED8] text-white shadow-xs flex items-center justify-center">
              <PenLine size={16} />
            </div>
            <span className="text-[11px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
              Start Writing
            </span>
          </button>
        </div>
      </section>

      {/* Four Main Tool Cards */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
            Writing Tools
          </h3>
          <span className="text-[10.5px] font-extrabold text-[#1A64F0] dark:text-[#93C5FD]">
            4 Modules
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          {WRITING_TOOLS_CATALOG.map((tool) => {
            const Icon = TOOL_ICONS[tool.id];
            const isComingSoon = tool.launchStatus === 'coming_soon';
            return (
              <TapRippleButton
                key={tool.id}
                onClick={() => onSelectTab(tool.tab)}
                className={`w-full ax-card clay-hover border-t-[3px] rounded-[20px] p-4 flex items-center gap-3.5 text-left group ${
                  isComingSoon
                    ? 'border-t-slate-400 dark:border-t-slate-600 border-[#DCE8FA] dark:border-[#1E2E52]'
                    : 'border-t-[#1A64F0] border-[#CFE0FC] dark:border-[#1E3A70]'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-[14px] flex items-center justify-center shrink-0 shadow-xs ${
                    isComingSoon
                      ? 'bg-[#F0F6FF] dark:bg-[#111B33] text-[#1A64F0] dark:text-[#93C5FD] border border-[#CFE0FC] dark:border-[#1E3A70]'
                      : 'bg-[#1A64F0] text-white'
                  }`}
                >
                  <Icon size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center flex-wrap gap-1.5 mb-0.5">
                    <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                      {tool.displayName}
                    </h4>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9.5px] font-extrabold uppercase tracking-wider ${
                        isComingSoon
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                          : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] border-[#C7DCFB] dark:border-[#3B82F6]/35'
                      }`}
                    >
                      {isComingSoon && <Lock size={9} />}
                      {tool.badgeLabel}
                    </span>
                  </div>
                  <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400 leading-snug">
                    {tool.subtitle}
                  </p>
                </div>
                <ArrowRight
                  size={16}
                  className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </TapRippleButton>
            );
          })}
        </div>
      </section>

      {/* Auto-Created Google Drive Folder Tree */}
      <section className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white flex items-center justify-center shrink-0">
              <HardDrive size={15} />
            </div>
            <div className="min-w-0">
              <h3 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white leading-tight truncate">
                Google Drive Vault (01–05)
              </h3>
              <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                Academic X / Writing Studio
              </p>
            </div>
          </div>
          {driveMeta.rootFolderId && (
            <a
              href={`https://drive.google.com/drive/folders/${driveMeta.rootFolderId}`}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 px-2.5 py-1 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[10.5px] font-extrabold text-[#1A64F0] dark:text-[#93C5FD]"
            >
              Open →
            </a>
          )}
        </div>

        <div className="space-y-1.5">
          {WRITING_DRIVE_FOLDERS.map((folder) => {
            const exists = Boolean(driveMeta.folderIds[folder.key]);
            return (
              <div
                key={folder.key}
                className="px-3 py-2 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[11.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                    {folder.key}
                  </p>
                  <p className="text-[10px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                    {folder.description}
                  </p>
                </div>
                {exists ? (
                  <CheckCircle2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[9.5px] font-extrabold uppercase">
                    Auto
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent Documents */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
            Recent Documents
          </h3>
          <button
            type="button"
            onClick={() => onSelectTab('history')}
            className="text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            View History →
          </button>
        </div>

        {recentDocs.length === 0 ? (
          <div className="ax-card rounded-[18px] p-5 text-center space-y-1.5 border-[#DCE8FA] dark:border-[#1E2E52]">
            <FileText size={22} className="mx-auto text-[#1A64F0]/70" />
            <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white">
              No drafts saved yet
            </p>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Start writing, paste text, or upload a PDF / DOCX / TXT file to create your first document.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {recentDocs.map((doc) => (
              <TapRippleButton
                key={doc.id}
                onClick={() => onOpenDocument(doc)}
                className="w-full ax-card clay-hover rounded-[16px] p-3 flex items-center gap-3 text-left"
              >
                <div className="w-9 h-9 rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                  <FileText size={16} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                    {doc.title}
                  </h4>
                  <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                    {doc.tool === 'paraphraser' ? 'Paraphraser' : 'Grammar Assistant'} · {doc.wordCount} words ·{' '}
                    {formatWritingRelativeTime(doc.updatedAt)}
                  </p>
                </div>
                <ArrowRight size={14} className="text-[#94A3B8] shrink-0" />
              </TapRippleButton>
            ))}
          </div>
        )}
      </section>

      {/* Supported Languages & Usage Overview */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="ax-card border-[#CFE0FC] dark:border-[#1E3A70] border-t-[3px] border-t-[#1A64F0] rounded-[18px] p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[#1A64F0] dark:text-[#60A5FA]">
            <Globe size={15} />
            <h4 className="text-[12px] font-extrabold text-[#0F172A] dark:text-white">
              Languages
            </h4>
          </div>
          <div className="space-y-1">
            <span className="inline-flex w-full items-center justify-between px-2 py-1 rounded-md bg-[#F0F6FF] dark:bg-[#0F1E42] border border-[#CFE0FC] dark:border-[#1E3A70] text-[10.5px] font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
              English <span className="text-[9.5px] font-extrabold">US / UK</span>
            </span>
            <span className="inline-flex w-full items-center justify-between px-2 py-1 rounded-md bg-[#F0F6FF] dark:bg-[#0F1E42] border border-[#CFE0FC] dark:border-[#1E3A70] text-[10.5px] font-bold text-[#1E3A8A] dark:text-[#93C5FD]">
              বাংলা <span className="text-[9.5px] font-extrabold">Bangla</span>
            </span>
          </div>
        </div>

        <div className="ax-card border-[#CFE0FC] dark:border-[#1E3A70] border-t-[3px] border-t-[#1A64F0] rounded-[18px] p-3.5 space-y-2">
          <div className="flex items-center gap-1.5 text-[#1A64F0] dark:text-[#60A5FA]">
            <BarChart3 size={15} />
            <h4 className="text-[12px] font-extrabold text-[#0F172A] dark:text-white">
              Usage Overview
            </h4>
          </div>
          <div className="space-y-1 text-[10.5px]">
            <div className="flex items-center justify-between text-[#334155] dark:text-slate-200 font-semibold">
              <span>Paraphraser</span>
              <span className="font-extrabold text-[#1A64F0] dark:text-[#93C5FD] tabular-nums">
                {paraphraseCount}
              </span>
            </div>
            <div className="flex items-center justify-between text-[#334155] dark:text-slate-200 font-semibold">
              <span>Grammar Docs</span>
              <span className="font-extrabold text-[#1A64F0] dark:text-[#93C5FD] tabular-nums">
                {grammarCount}
              </span>
            </div>
          </div>
          <p className="text-[9.5px] font-bold text-[#64748B] dark:text-slate-400 leading-snug pt-0.5 border-t border-[#E6EEFC] dark:border-[#1E3466]">
            AI quota connects with backend
          </p>
        </div>
      </div>

      {/* Compact Writing History Preview */}
      {historyPreview.length > 0 && (
        <section className="ax-card rounded-[18px] p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <History size={14} className="text-[#1A64F0]" />
              <h4 className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white">
                Recent Sessions
              </h4>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('history')}
              className="text-[10.5px] font-extrabold text-[#1A64F0] dark:text-[#93C5FD] cursor-pointer"
            >
              Manage →
            </button>
          </div>
          <div className="divide-y divide-[#EEF3FB] dark:divide-[#1E2E52]">
            {historyPreview.map((d) => (
              <div key={d.id} className="py-1.5 flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-[#0F172A] dark:text-white truncate">{d.title}</span>
                <span className="shrink-0 text-[10px] font-semibold text-[#64748B] dark:text-slate-400 capitalize">
                  {d.status} · {formatWritingRelativeTime(d.updatedAt)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Academic Integrity Notice */}
      <div className="px-3.5 py-3 rounded-[16px] bg-[#F0F6FF] dark:bg-[#0F1E42] border border-[#CFE0FC] dark:border-[#1E3A70] flex items-start gap-2.5 text-[#1E3A8A] dark:text-[#BFDBFE]">
        <ShieldCheck size={16} className="shrink-0 mt-0.5 text-[#1A64F0] dark:text-[#60A5FA]" />
        <div className="space-y-0.5">
          <p className="text-[11px] font-extrabold">Academic Integrity Notice</p>
          <p className="text-[11px] font-medium leading-relaxed opacity-90">
            {ACADEMIC_INTEGRITY_NOTICE}
          </p>
        </div>
      </div>
    </div>
  );
}
