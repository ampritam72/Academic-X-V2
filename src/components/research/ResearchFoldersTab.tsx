/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import {
  Folder,
  FolderPlus,
  Upload,
  Link2,
  ExternalLink,
  Trash2,
  Pencil,
  ChevronRight,
  ChevronLeft,
  HardDrive,
  FileText,
  Check,
  X,
  Loader2,
  History,
  RotateCcw,
  Eye,
  Search,
} from 'lucide-react';
import { ModalPortal } from '../ModalPortal';
import { TapRippleButton } from '../InteractivePrimitives';
import { showToast } from '../Toast';
import type {
  ResearchFileItem,
  ResearchFileVersion,
  ResearchFileVersionEntry,
  ResearchFolder,
  ResearchWorkspace,
} from '../../types/research';
import {
  formatBytes,
  formatRelativeTime,
  makeResearchId,
  appendActivity,
} from '../../utils/researchUtils';
import {
  deleteFileFromDriveIfHosted,
  syncRenameFolderOnDrive,
  uploadFileToResearchFolder,
} from '../../services/researchHubService';
import { isDriveConnected } from '../../lib/googleDriveService';

interface ResearchFoldersTabProps {
  workspace: ResearchWorkspace;
  onUpdateWorkspace: (next: ResearchWorkspace, autoSyncDrive?: boolean) => void;
  onConnectDrive: () => Promise<boolean>;
}

const VERSIONS: ResearchFileVersion[] = ['Draft', 'v1', 'v2', 'v3', 'Final'];

function buildPreviewUrl(item: ResearchFileItem): string | null {
  if (item.storage === 'drive' && item.driveFileId) {
    return `https://drive.google.com/file/d/${encodeURIComponent(item.driveFileId)}/preview`;
  }
  const driveMatch = item.url.match(/\/d\/([a-zA-Z0-9_-]{12,})/);
  if (driveMatch) {
    return `https://drive.google.com/file/d/${encodeURIComponent(driveMatch[1])}/preview`;
  }
  if (/^https?:\/\//i.test(item.url) && /\.(png|jpg|jpeg|webp|gif|pdf)(\?.*)?$/i.test(item.url)) {
    return item.url;
  }
  return null;
}

export function ResearchFoldersTab({
  workspace,
  onUpdateWorkspace,
  onConnectDrive,
}: ResearchFoldersTabProps) {
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editingFolderName, setEditingFolderName] = useState('');

  // Search & filters across all folders
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'drive' | 'link'>('all');

  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkName, setLinkName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [fileVersion, setFileVersion] = useState<ResearchFileVersion>('v1');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Version History Modal state
  const [historyFileId, setHistoryFileId] = useState<string | null>(null);
  const [newVerTag, setNewVerTag] = useState<ResearchFileVersion>('v2');
  const [newVerNote, setNewVerNote] = useState('');
  const [newVerLinkUrl, setNewVerLinkUrl] = useState('');
  const [isUploadingVersion, setIsUploadingVersion] = useState(false);
  const versionInputRef = useRef<HTMLInputElement>(null);

  // Preview Modal (tracked by ID so deletion closes it cleanly)
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);

  const selectedFolder = workspace.folders.find((f) => f.id === selectedFolderId) || null;
  const historyFile = workspace.files.find((f) => f.id === historyFileId) || null;
  const previewItem = workspace.files.find((f) => f.id === previewItemId) || null;
  const driveReady = isDriveConnected();
  const isFilteringFiles = searchQuery.trim().length > 0 || sourceFilter !== 'all';

  const globalFilteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.files.filter((f) => {
      if (sourceFilter !== 'all' && f.storage !== sourceFilter) return false;
      if (!q) return sourceFilter !== 'all';
      return (
        f.name.toLowerCase().includes(q) ||
        f.version.toLowerCase().includes(q) ||
        (f.notes || '').toLowerCase().includes(q)
      );
    });
  }, [workspace.files, searchQuery, sourceFilter]);

  const handleCreateFolder = () => {
    const clean = newFolderName.trim();
    if (!clean) return;
    const nextOrder = workspace.folders.length + 1;
    const folder: ResearchFolder = {
      id: makeResearchId('fld'),
      name: clean,
      description: 'Custom research folder',
      hintTypes: 'Any files & links',
      isDefault: false,
      order: nextOrder,
    };
    onUpdateWorkspace(
      {
        ...workspace,
        folders: [...workspace.folders, folder],
        activity: appendActivity(workspace, 'Folder created', clean),
        updatedAt: Date.now(),
      },
      true
    );
    setNewFolderName('');
    setShowNewFolder(false);
    showToast(`Folder "${clean}" created`, 'success');
  };

  const handleDeleteCustomFolder = (folder: ResearchFolder) => {
    if (folder.isDefault) return;
    onUpdateWorkspace(
      {
        ...workspace,
        folders: workspace.folders.filter((f) => f.id !== folder.id),
        files: workspace.files.filter((f) => f.folderId !== folder.id),
        activity: appendActivity(workspace, 'Custom folder removed', folder.name),
        updatedAt: Date.now(),
      },
      true
    );
    showToast('Custom folder removed locally (Drive files remain safe)', 'info');
  };

  const handleSaveRename = async (folder: ResearchFolder) => {
    const clean = editingFolderName.trim();
    if (!clean) {
      setEditingFolderId(null);
      return;
    }
    try {
      if (folder.driveFolderId && isDriveConnected()) {
        await syncRenameFolderOnDrive(folder, clean);
      }
      onUpdateWorkspace(
        {
          ...workspace,
          folders: workspace.folders.map((f) => (f.id === folder.id ? { ...f, name: clean } : f)),
          activity: appendActivity(workspace, 'Folder renamed', `${folder.name} → ${clean}`),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Folder renamed', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not rename folder on Drive', 'error');
    } finally {
      setEditingFolderId(null);
    }
  };

  const handleUploadRealFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedFolder) return;
    e.target.value = '';

    if (!isDriveConnected()) {
      const ok = await onConnectDrive();
      if (!ok) return;
    }

    setIsUploading(true);
    try {
      const { fileItem, updatedWorkspace } = await uploadFileToResearchFolder({
        workspace,
        folder: selectedFolder,
        file,
        version: fileVersion,
      });
      onUpdateWorkspace(
        {
          ...updatedWorkspace,
          activity: appendActivity(
            updatedWorkspace,
            'File uploaded to Drive',
            `${fileItem.name} (${fileItem.version}) → ${selectedFolder.name}`
          ),
        },
        true
      );
      showToast(`Uploaded "${fileItem.name}" to Google Drive!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Google Drive upload failed', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  const handleAddExternalLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFolder || !linkName.trim() || !linkUrl.trim()) return;
    const normalizedUrl = /^https?:\/\//i.test(linkUrl.trim())
      ? linkUrl.trim()
      : `https://${linkUrl.trim()}`;

    const item: ResearchFileItem = {
      id: makeResearchId('lnk'),
      folderId: selectedFolder.id,
      name: linkName.trim(),
      mimeType: 'text/uri-list',
      storage: 'link',
      url: normalizedUrl,
      version: fileVersion,
      createdAt: Date.now(),
    };
    onUpdateWorkspace(
      {
        ...workspace,
        files: [item, ...workspace.files],
        activity: appendActivity(workspace, 'Resource link added', `${item.name} → ${selectedFolder.name}`),
        updatedAt: Date.now(),
      },
      true
    );
    setLinkName('');
    setLinkUrl('');
    setShowLinkForm(false);
    showToast('Resource link saved!', 'success');
  };

  const pushCurrentToHistory = (target: ResearchFileItem): ResearchFileVersionEntry => ({
    id: makeResearchId('ver'),
    version: target.version,
    name: target.name,
    url: target.url,
    downloadUrl: target.downloadUrl,
    driveFileId: target.driveFileId,
    storage: target.storage,
    sizeBytes: target.sizeBytes,
    note: target.notes,
    createdAt: target.createdAt,
  });

  const handleUploadNewVersionToDrive = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !historyFile) return;

    const targetFolder = workspace.folders.find((f) => f.id === historyFile.folderId);
    if (!targetFolder) return;

    if (!isDriveConnected()) {
      const ok = await onConnectDrive();
      if (!ok) return;
    }

    setIsUploadingVersion(true);
    try {
      const { fileItem: uploadedMeta, updatedWorkspace } = await uploadFileToResearchFolder({
        workspace,
        folder: targetFolder,
        file,
        version: newVerTag,
        notes: newVerNote,
      });

      const snapshot = pushCurrentToHistory(historyFile);
      const nextFiles = updatedWorkspace.files
        .filter((f) => f.id !== uploadedMeta.id) // replace in-place on original file record
        .map((f) =>
          f.id === historyFile.id
            ? {
                ...f,
                name: uploadedMeta.name,
                mimeType: uploadedMeta.mimeType,
                sizeBytes: uploadedMeta.sizeBytes,
                storage: 'drive' as const,
                driveFileId: uploadedMeta.driveFileId,
                url: uploadedMeta.url,
                downloadUrl: uploadedMeta.downloadUrl,
                version: newVerTag,
                notes: newVerNote.trim() || f.notes,
                createdAt: Date.now(),
                history: [snapshot, ...(f.history || [])].slice(0, 15),
              }
            : f
        );

      onUpdateWorkspace(
        {
          ...updatedWorkspace,
          files: nextFiles,
          activity: appendActivity(
            updatedWorkspace,
            'New version uploaded',
            `${uploadedMeta.name} (${newVerTag})`
          ),
          updatedAt: Date.now(),
        },
        true
      );
      setNewVerNote('');
      showToast(`Saved ${newVerTag} & archived previous version!`, 'success');
    } catch (err: any) {
      showToast(err?.message || 'Version upload failed', 'error');
    } finally {
      setIsUploadingVersion(false);
    }
  };

  const handleAddNewVersionLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!historyFile || !newVerLinkUrl.trim()) return;
    const normalizedUrl = /^https?:\/\//i.test(newVerLinkUrl.trim())
      ? newVerLinkUrl.trim()
      : `https://${newVerLinkUrl.trim()}`;
    const snapshot = pushCurrentToHistory(historyFile);
    onUpdateWorkspace(
      {
        ...workspace,
        files: workspace.files.map((f) =>
          f.id === historyFile.id
            ? {
                ...f,
                storage: 'link',
                url: normalizedUrl,
                driveFileId: undefined,
                version: newVerTag,
                notes: newVerNote.trim() || f.notes,
                createdAt: Date.now(),
                history: [snapshot, ...(f.history || [])].slice(0, 15),
              }
            : f
        ),
        activity: appendActivity(
          workspace,
          'Version updated',
          `${historyFile.name} → ${newVerTag}`
        ),
        updatedAt: Date.now(),
      },
      true
    );
    setNewVerLinkUrl('');
    setNewVerNote('');
    showToast(`Updated to ${newVerTag}! Previous version saved.`, 'success');
  };

  const handleRestoreVersion = (target: ResearchFileItem, entry: ResearchFileVersionEntry) => {
    const currentSnapshot = pushCurrentToHistory(target);
    const remainingHistory = (target.history || []).filter((h) => h.id !== entry.id);
    onUpdateWorkspace(
      {
        ...workspace,
        files: workspace.files.map((f) =>
          f.id === target.id
            ? {
                ...f,
                name: entry.name,
                url: entry.url,
                downloadUrl: entry.downloadUrl,
                driveFileId: entry.driveFileId,
                storage: entry.storage,
                sizeBytes: entry.sizeBytes,
                version: entry.version,
                notes: entry.note,
                createdAt: Date.now(),
                history: [currentSnapshot, ...remainingHistory].slice(0, 15),
              }
            : f
        ),
        activity: appendActivity(
          workspace,
          'Version restored',
          `${entry.name} restored to ${entry.version}`
        ),
        updatedAt: Date.now(),
      },
      true
    );
    showToast(`Restored ${entry.version}!`, 'success');
  };

  const handleDeleteFile = async (item: ResearchFileItem) => {
    let remoteFailed = false;
    try {
      if (item.storage === 'drive' && item.driveFileId && isDriveConnected()) {
        await deleteFileFromDriveIfHosted(item);
      }
    } catch {
      // Allow local cleanup even if file was already deleted or moved on Google Drive
      remoteFailed = true;
    }
    if (previewItemId === item.id) setPreviewItemId(null);
    if (historyFileId === item.id) setHistoryFileId(null);
    onUpdateWorkspace(
      {
        ...workspace,
        files: workspace.files.filter((f) => f.id !== item.id),
        activity: appendActivity(workspace, 'File removed', item.name),
        updatedAt: Date.now(),
      },
      true
    );
    showToast(
      remoteFailed
        ? 'Removed from workspace list (Drive copy may already be gone)'
        : 'File removed',
      'info'
    );
  };

  const renderFileCard = (item: ResearchFileItem, showFolderBadge = false) => {
    const folderName = showFolderBadge
      ? workspace.folders.find((f) => f.id === item.folderId)?.name
      : undefined;
    const versionCount = (item.history?.length || 0) + 1;
    const canPreview = Boolean(buildPreviewUrl(item));

    return (
      <div
        key={item.id}
        className="ax-card rounded-[16px] p-3 space-y-2"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
            {item.storage === 'drive' ? <HardDrive size={16} /> : <Link2 size={16} />}
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate">
              {item.name}
            </h4>
            <div className="flex items-center flex-wrap gap-1.5 mt-0.5 text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
              <span className="px-1.5 py-0.5 rounded bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] font-bold">
                {item.version}
              </span>
              {folderName && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold truncate max-w-[140px]">
                  {folderName}
                </span>
              )}
              <span>{item.storage === 'drive' ? 'Drive' : 'Link'}</span>
              {item.sizeBytes ? <span>· {formatBytes(item.sizeBytes)}</span> : null}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#EEF3FB] dark:border-[#1E2E52]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHistoryFileId(item.id)}
              className="h-7 px-2 rounded-[9px] bg-[#F1F5FF] dark:bg-[#111B33] text-[#1A64F0] dark:text-[#93C5FD] text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              title="Version History & Upload Revision"
            >
              <History size={12} />
              Versions ({versionCount})
            </button>
            {canPreview && (
              <button
                type="button"
                onClick={() => setPreviewItemId(item.id)}
                className="h-7 px-2 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
              >
                <Eye size={12} />
                Preview
              </button>
            )}
          </div>

          <div className="flex items-center gap-1">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="w-7 h-7 rounded-[9px] bg-[#F1F5FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0"
              title="Open external"
            >
              <ExternalLink size={13} />
            </a>
            <button
              type="button"
              onClick={() => handleDeleteFile(item)}
              className="w-7 h-7 rounded-[9px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
              title="Delete"
            >
              <Trash2 size={13} />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3.5">
      {selectedFolder ? (
        <>
          {/* Folder Breadcrumb */}
          <div className="ax-card rounded-[18px] p-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  setSelectedFolderId(null);
                  setShowLinkForm(false);
                }}
                className="w-9 h-9 rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Back to folders"
              >
                <ChevronLeft size={18} />
              </button>
              <div className="min-w-0">
                <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white truncate">
                  {selectedFolder.name}
                </h3>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                  {workspace.files.filter((f) => f.folderId === selectedFolder.id).length} items ·{' '}
                  {selectedFolder.hintTypes}
                </p>
              </div>
            </div>
            {selectedFolder.driveFolderId && (
              <a
                href={`https://drive.google.com/drive/folders/${selectedFolder.driveFolderId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="h-8 px-2.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[10.5px] font-extrabold inline-flex items-center gap-1 shrink-0"
              >
                <HardDrive size={12} />
                Drive
              </a>
            )}
          </div>

          {/* Version Tag + Upload / Add Link */}
          <div className="ax-card rounded-[18px] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Version Tag
              </span>
              <div className="flex items-center gap-1">
                {VERSIONS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setFileVersion(v)}
                    className={`px-2 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                      fileVersion === v
                        ? 'bg-[#1A64F0] text-white'
                        : 'bg-[#F1F5FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleUploadRealFile}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <TapRippleButton
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="h-10 rounded-[12px] gradient-btn text-[12px] font-extrabold flex items-center justify-center gap-1.5"
              >
                {isUploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
                {isUploading ? 'Uploading...' : 'Upload to Drive'}
              </TapRippleButton>
              <button
                type="button"
                onClick={() => setShowLinkForm((s) => !s)}
                className="h-10 rounded-[12px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#D4E4FC] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[12px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Link2 size={14} />
                Add Link
              </button>
            </div>

            {showLinkForm && (
              <form
                onSubmit={handleAddExternalLink}
                className="space-y-2 pt-2 border-t border-[#E6EEF9] dark:border-[#1E2E52]"
              >
                <input
                  value={linkName}
                  onChange={(e) => setLinkName(e.target.value)}
                  placeholder="Label (e.g., Colab Notebook / GitHub Repo)"
                  className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                />
                <input
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                />
                <button
                  type="submit"
                  className="w-full h-9 rounded-[11px] bg-[#1A64F0] text-white text-[12px] font-bold cursor-pointer"
                >
                  Save Resource Link
                </button>
              </form>
            )}
          </div>

          {(() => {
            const folderFiles = workspace.files.filter((f) => f.folderId === selectedFolder.id);
            if (folderFiles.length === 0) {
              return (
                <div className="ax-card rounded-[18px] p-6 text-center space-y-1.5">
                  <FileText size={22} className="mx-auto text-[#94A3B8]" />
                  <p className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                    Empty folder
                  </p>
                  <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                    Upload directly to Google Drive or attach a GitHub / Colab / Overleaf link.
                  </p>
                </div>
              );
            }
            return <div className="space-y-2">{folderFiles.map((item) => renderFileCard(item))}</div>;
          })()}
        </>
      ) : (
        <>
          {/* Drive Status + Add Custom Folder */}
          <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[18px] p-3.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[11px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center shrink-0">
                <HardDrive size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                  {driveReady ? 'Google Drive Connected' : 'Connect Google Drive'}
                </p>
                <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                  Academic X / Research Hub / {workspace.title}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowNewFolder((s) => !s)}
              className="h-9 px-3 rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#D4E4FC] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11.5px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <FolderPlus size={14} />
              Folder
            </button>
          </div>

          {/* Search Across All Folders */}
          {workspace.files.length > 0 && (
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search files across all 01–09 folders..."
                  className="w-full h-9 pl-9 pr-8 rounded-[11px] bg-white dark:bg-[#0D1A38] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'all' | 'drive' | 'link')}
                className="h-9 px-2.5 rounded-[11px] bg-white dark:bg-[#0D1A38] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-extrabold text-[#0F172A] dark:text-white outline-none"
              >
                <option value="all">All</option>
                <option value="drive">Drive</option>
                <option value="link">Links</option>
              </select>
            </div>
          )}

          {isFilteringFiles ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <p className="text-[11px] font-extrabold text-[#64748B] dark:text-slate-400">
                  {globalFilteredFiles.length} match{globalFilteredFiles.length === 1 ? '' : 'es'}
                  {sourceFilter !== 'all' ? ` · ${sourceFilter === 'drive' ? 'Drive files' : 'Links'}` : ''}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSourceFilter('all');
                  }}
                  className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#93C5FD] cursor-pointer"
                >
                  Clear filter
                </button>
              </div>
              {globalFilteredFiles.length === 0 ? (
                <div className="ax-card rounded-[16px] p-5 text-center text-[12px] text-[#64748B]">
                  No files match the current search or source filter.
                </div>
              ) : (
                globalFilteredFiles.map((item) => renderFileCard(item, true))
              )}
            </div>
          ) : (
            <>
              {showNewFolder && (
                <div className="ax-card rounded-[16px] p-3 flex items-center gap-2">
                  <input
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    placeholder="e.g., 10 - Appendices"
                    className="flex-1 h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                  <button
                    type="button"
                    onClick={handleCreateFolder}
                    className="h-10 px-3.5 rounded-[11px] gradient-btn text-[12px] font-bold shrink-0 cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              )}

              <div className="space-y-2">
                {workspace.folders.map((folder) => {
                  const count = workspace.files.filter((f) => f.folderId === folder.id).length;
                  const isEditing = editingFolderId === folder.id;

                  return (
                    <div
                      key={folder.id}
                      className="ax-card clay-hover rounded-[18px] p-3.5 flex items-center gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => !isEditing && setSelectedFolderId(folder.id)}
                        className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-[12px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                          <Folder size={19} />
                        </div>
                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <input
                              value={editingFolderName}
                              onChange={(e) => setEditingFolderName(e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              autoFocus
                              className="w-full h-8 px-2 rounded-lg bg-[#F5F8FF] dark:bg-[#111B33] border border-[#1A64F0] text-[12.5px] font-bold text-[#0F172A] dark:text-white outline-none"
                            />
                          ) : (
                            <>
                              <div className="flex items-center gap-1.5 min-w-0">
                                <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                                  {folder.name}
                                </h4>
                                {folder.driveFolderId && (
                                  <span className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30 text-[9.5px] font-extrabold">
                                    <HardDrive size={9} />
                                    Drive
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                                {folder.hintTypes} · {count} file{count === 1 ? '' : 's'}
                              </p>
                              {folder.description && folder.isDefault && (
                                <p className="text-[10px] text-[#94A3B8] dark:text-slate-500 truncate mt-0.5">
                                  {folder.description}
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </button>

                      {isEditing ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSaveRename(folder)}
                            className="w-8 h-8 rounded-[9px] bg-emerald-500 text-white flex items-center justify-center cursor-pointer"
                            aria-label="Save name"
                          >
                            <Check size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFolderId(null)}
                            className="w-8 h-8 rounded-[9px] bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
                            aria-label="Cancel rename"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingFolderId(folder.id);
                              setEditingFolderName(folder.name);
                            }}
                            className="w-8 h-8 rounded-[9px] text-[#64748B] hover:text-[#1A64F0] hover:bg-[#EBF3FF] dark:hover:bg-[#1A64F0]/15 flex items-center justify-center cursor-pointer"
                            aria-label="Rename folder"
                          >
                            <Pencil size={13} />
                          </button>
                          {!folder.isDefault && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteCustomFolder(folder);
                              }}
                              className="w-8 h-8 rounded-[9px] text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15 flex items-center justify-center cursor-pointer"
                              aria-label="Delete custom folder"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                          <ChevronRight
                            size={16}
                            onClick={() => setSelectedFolderId(folder.id)}
                            className="text-[#94A3B8] cursor-pointer"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Version History Modal */}
      {historyFile && (
        <ModalPortal>
          <div className="fixed inset-0 z-[88] bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-[420px] max-h-[85dvh] bg-white dark:bg-[#0D162E] rounded-[24px] border border-[#DCE8FA] dark:border-[#1E2E52] overflow-hidden shadow-2xl flex flex-col">
              <div className="px-4 py-3.5 ax-brand-header text-white flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[15px] font-extrabold truncate">Version History</h3>
                  <p className="text-[11px] text-blue-100/90 truncate">{historyFile.name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFileId(null);
                    setNewVerNote('');
                    setNewVerLinkUrl('');
                  }}
                  className="w-8 h-8 rounded-[10px] bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-4">
                {/* Upload / Save New Version */}
                <div className="rounded-[16px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] p-3 space-y-2.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                    Save New Revision
                  </p>
                  <div className="flex gap-1">
                    {VERSIONS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setNewVerTag(v)}
                        className={`flex-1 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer ${
                          newVerTag === v
                            ? 'bg-[#1A64F0] text-white'
                            : 'bg-white dark:bg-[#0D162E] text-[#475569] dark:text-slate-300 border border-[#DCE8FA] dark:border-[#1E2E52]'
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <input
                    value={newVerNote}
                    onChange={(e) => setNewVerNote(e.target.value)}
                    placeholder="What changed? (e.g., Fixed Ch.3 diagrams)"
                    className="w-full h-9 px-3 rounded-[10px] bg-white dark:bg-[#0D162E] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-medium text-[#0F172A] dark:text-white outline-none"
                  />
                  <input
                    ref={versionInputRef}
                    type="file"
                    className="hidden"
                    onChange={handleUploadNewVersionToDrive}
                  />
                  <button
                    type="button"
                    disabled={isUploadingVersion}
                    onClick={() => versionInputRef.current?.click()}
                    className="w-full h-9 rounded-[10px] gradient-btn text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {isUploadingVersion ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <Upload size={13} />
                    )}
                    {isUploadingVersion ? 'Uploading...' : `Upload ${newVerTag} to Drive`}
                  </button>

                  <form onSubmit={handleAddNewVersionLink} className="flex gap-1.5">
                    <input
                      value={newVerLinkUrl}
                      onChange={(e) => setNewVerLinkUrl(e.target.value)}
                      placeholder="Or paste updated URL..."
                      className="flex-1 h-8 px-2.5 rounded-[9px] bg-white dark:bg-[#0D162E] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] text-[#0F172A] dark:text-white outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 h-8 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold cursor-pointer"
                    >
                      Save
                    </button>
                  </form>
                </div>

                {/* Current Active Version */}
                <div className="space-y-2">
                  <div className="rounded-[14px] bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold">
                          {historyFile.version} · Current
                        </span>
                        <span className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                          {formatRelativeTime(historyFile.createdAt)}
                        </span>
                      </div>
                      <p className="text-[12px] font-extrabold text-[#0F172A] dark:text-white truncate mt-1">
                        {historyFile.name}
                      </p>
                      {historyFile.notes && (
                        <p className="text-[11px] text-[#475569] dark:text-slate-300 mt-0.5">
                          {historyFile.notes}
                        </p>
                      )}
                    </div>
                    <a
                      href={historyFile.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-8 h-8 rounded-[9px] bg-white dark:bg-[#0D162E] text-[#1A64F0] flex items-center justify-center shrink-0"
                    >
                      <ExternalLink size={13} />
                    </a>
                  </div>

                  {(historyFile.history || []).map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-[14px] bg-[#F8FAFF] dark:bg-[#111B33] border border-[#E2ECFC] dark:border-[#1E2E52] p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[10px] font-extrabold">
                            {entry.version}
                          </span>
                          <span className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                            {formatRelativeTime(entry.createdAt)}
                          </span>
                        </div>
                        <p className="text-[12px] font-bold text-[#0F172A] dark:text-white truncate mt-1">
                          {entry.name}
                        </p>
                        {entry.note && (
                          <p className="text-[10.5px] text-[#64748B] dark:text-slate-400 mt-0.5">
                            {entry.note}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRestoreVersion(historyFile, entry)}
                          className="h-7 px-2 rounded-[8px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw size={11} />
                          Restore
                        </button>
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-7 h-7 rounded-[8px] bg-white dark:bg-[#0D162E] text-[#64748B] flex items-center justify-center"
                        >
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  ))}
                  {(!historyFile.history || historyFile.history.length === 0) && (
                    <p className="text-[11px] text-center text-[#64748B] dark:text-slate-400 py-1">
                      Previous versions will appear here whenever you upload a revision.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* In-App File Preview Modal */}
      {previewItem && (
        <ModalPortal>
          <div className="fixed inset-0 z-[90] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3">
            <div className="w-full max-w-[680px] h-[82dvh] bg-white dark:bg-[#0D162E] rounded-[22px] border border-[#DCE8FA] dark:border-[#1E2E52] overflow-hidden shadow-2xl flex flex-col">
              <div className="px-4 py-3 ax-brand-header text-white flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-[14px] font-extrabold truncate">{previewItem.name}</h3>
                  <p className="text-[10.5px] text-blue-100/90">{previewItem.version} · In-App Preview</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={previewItem.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-8 px-2.5 rounded-[10px] bg-white/15 border border-white/25 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <ExternalLink size={12} />
                    Open
                  </a>
                  <button
                    type="button"
                    onClick={() => setPreviewItemId(null)}
                    className="w-8 h-8 rounded-[10px] bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="flex-1 bg-slate-100 dark:bg-slate-950">
                <iframe
                  src={buildPreviewUrl(previewItem) || previewItem.url}
                  title={previewItem.name}
                  className="w-full h-full border-0"
                  sandbox="allow-scripts allow-same-origin allow-popups"
                />
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
