/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  Cloud,
  CloudUpload,
  Download,
  RefreshCw,
  Trash2,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ALL_DRIVE_SUBFOLDERS,
  connectGoogleDrive,
  deleteDriveFile,
  DriveFileMeta,
  initializeDriveWorkspaceFolders,
  isDriveConnected,
  listFilesInDriveFolder,
  readDriveFileJson,
  subscribeDriveConnection,
  uploadFileToDrive,
} from '../lib/googleDriveService';
import {
  AcademicBackupPayload,
  collectAcademicBackupPayload,
  restoreAcademicBackupPayload,
} from '../lib/academicBackupService';
import { DriveConfirmModal } from './DriveConfirmModal';
import { showToast } from './Toast';

type PendingConfirm =
  | {
      kind: 'overwrite';
      existingFile: DriveFileMeta;
      payload: AcademicBackupPayload;
      fileName: string;
    }
  | {
      kind: 'restore';
      file: DriveFileMeta;
      backup: AcademicBackupPayload;
    }
  | {
      kind: 'delete';
      file: DriveFileMeta;
    }
  | null;

export function DriveBackupPanel() {
  const { user } = useAuth();
  const [connected, setConnected] = useState(() => isDriveConnected());
  const [isConnecting, setIsConnecting] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isLoadingBackups, setIsLoadingBackups] = useState(false);
  const [backups, setBackups] = useState<DriveFileMeta[]>([]);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  useEffect(() => {
    const unsub = subscribeDriveConnection((next) => {
      setConnected(next);
      if (!next) setBackups([]);
    });
    return unsub;
  }, []);

  const refreshBackups = async () => {
    if (!isDriveConnected()) return;
    setIsLoadingBackups(true);
    try {
      const files = await listFilesInDriveFolder('Backups', 'AcademicX_Backup_');
      setBackups(files);
    } catch (err: any) {
      showToast(err?.message || 'Could not load backups from Google Drive.', 'error');
    } finally {
      setIsLoadingBackups(false);
    }
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const token = await connectGoogleDrive();
      const { folderCount } = await initializeDriveWorkspaceFolders(token);
      showToast(
        `Google Drive synced! Created Academic X with ${folderCount} organized folders.`,
        'success'
      );
      await refreshBackups();
    } catch (err: any) {
      showToast(err?.message || 'Google Drive connection cancelled.', 'error');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleBackupClick = async () => {
    if (!user?.id || isBackingUp) return;
    setIsBackingUp(true);
    try {
      if (!isDriveConnected()) {
        await connectGoogleDrive();
      }
      const [payload, existingFiles] = await Promise.all([
        collectAcademicBackupPayload(user),
        listFilesInDriveFolder('Backups', 'AcademicX_Backup_'),
      ]);
      setBackups(existingFiles);

      const safeKey = (user.studentId || user.id).replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `AcademicX_Backup_${safeKey}.json`;
      const existingMatch = existingFiles.find((f) => f.name === fileName);

      if (existingMatch) {
        setPendingConfirm({
          kind: 'overwrite',
          existingFile: existingMatch,
          payload,
          fileName,
        });
        setIsBackingUp(false);
        return;
      }

      await uploadFileToDrive({
        subfolder: 'Backups',
        fileName,
        mimeType: 'application/json',
        data: JSON.stringify(payload, null, 2),
      });
      showToast('Academic backup saved to your Google Drive!', 'success');
      await refreshBackups();
    } catch (err: any) {
      showToast(err?.message || 'Failed to create Google Drive backup.', 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handlePrepareRestore = async (file: DriveFileMeta) => {
    setIsLoadingBackups(true);
    try {
      const backup = await readDriveFileJson<AcademicBackupPayload>(file.id);
      if (!backup || backup.schemaVersion !== 1) {
        throw new Error('This file is not a valid Academic X backup.');
      }
      setPendingConfirm({
        kind: 'restore',
        file,
        backup,
      });
    } catch (err: any) {
      showToast(err?.message || 'Could not read backup file.', 'error');
    } finally {
      setIsLoadingBackups(false);
    }
  };

  const handleExecuteConfirm = async () => {
    if (!pendingConfirm || !user?.id) return;
    setIsConfirmBusy(true);
    try {
      if (pendingConfirm.kind === 'overwrite') {
        await uploadFileToDrive({
          subfolder: 'Backups',
          fileName: pendingConfirm.fileName,
          mimeType: 'application/json',
          data: JSON.stringify(pendingConfirm.payload, null, 2),
          existingFileId: pendingConfirm.existingFile.id,
        });
        showToast('Google Drive backup updated!', 'success');
        await refreshBackups();
      } else if (pendingConfirm.kind === 'restore') {
        const res = await restoreAcademicBackupPayload(user.id, pendingConfirm.backup);
        showToast(
          `Restored ${res.semestersRestored} semester(s), ${res.coursesRestored} attendance course(s), and ${res.notesAdded} note(s)!`,
          'success'
        );
      } else if (pendingConfirm.kind === 'delete') {
        await deleteDriveFile(pendingConfirm.file.id);
        showToast('Backup file deleted from Google Drive.', 'info');
        setBackups((prev) => prev.filter((b) => b.id !== pendingConfirm.file.id));
      }
      setPendingConfirm(null);
    } catch (err: any) {
      showToast(err?.message || 'Operation failed.', 'error');
    } finally {
      setIsConfirmBusy(false);
    }
  };

  return (
    <div className="clay-glass rounded-[20px] p-4 space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] clay-icon-well rounded-[12px] flex items-center justify-center text-white shrink-0">
            <Cloud size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#0F172A] dark:text-slate-100">
              Personal Google Drive Backup
            </p>
            <p className="text-[10px] text-[#64748B] dark:text-slate-400 font-medium leading-snug">
              One central sync creates <span className="font-bold text-[#1A64F0] dark:text-[#60A5FA]">Academic X</span> with {ALL_DRIVE_SUBFOLDERS.length} data-wise folders across the whole app
            </p>
          </div>
        </div>
        {connected && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0">
            <CheckCircle2 size={11} /> Connected
          </span>
        )}
      </div>

      {!connected ? (
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleConnect}
            disabled={isConnecting}
            className="w-full h-[44px] px-4 rounded-[12px] bg-white dark:bg-[#111B33] border border-[#DADCE0] dark:border-slate-700 hover:bg-[#F5F8FF] dark:hover:bg-slate-800 flex items-center justify-center gap-3 shadow-sm transition-all active:scale-[0.98] disabled:opacity-50"
          >
            <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 48 48">
              <path
                fill="#EA4335"
                d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
              />
              <path
                fill="#4285F4"
                d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
              />
              <path
                fill="#FBBC05"
                d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
              />
              <path
                fill="#34A853"
                d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
              />
            </svg>
            <span className="text-xs font-bold text-[#1F1F1F] dark:text-slate-100">
              {isConnecting ? 'Connecting...' : 'Sign in with Google to Sync Drive'}
            </span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleBackupClick}
              disabled={isBackingUp}
              className="flex-1 py-3 px-3 rounded-[12px] gradient-btn text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {isBackingUp ? (
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <CloudUpload size={15} />
              )}
              {isBackingUp ? 'Backing up...' : 'Back Up Now'}
            </button>
            <button
              type="button"
              onClick={refreshBackups}
              disabled={isLoadingBackups}
              className="px-3.5 py-3 rounded-[12px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] text-xs font-bold flex items-center gap-1.5 active:scale-95 transition-transform disabled:opacity-50"
              title="Load saved backups from Drive"
            >
              <RefreshCw size={14} className={isLoadingBackups ? 'animate-spin' : ''} />
              Backups
            </button>
          </div>

          {backups.length > 0 && (
            <div className="space-y-2 pt-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] px-1">
                Saved in Academic X / Backups
              </p>
              {backups.map((file) => (
                <div
                  key={file.id}
                  className="p-3 rounded-[14px] bg-[#F5F8FF] dark:bg-slate-800/70 border border-[#DCE8FA] dark:border-slate-700 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A] dark:text-slate-100 truncate">
                      {file.name}
                    </p>
                    <p className="text-[10px] text-[#64748B] font-medium">
                      {file.modifiedTime
                        ? new Date(file.modifiedTime).toLocaleString()
                        : 'Saved on Drive'}
                      {file.size ? ` · ${(Number(file.size) / 1024).toFixed(1)} KB` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {file.webViewLink && (
                      <a
                        href={file.webViewLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-8 h-8 rounded-lg bg-[#1A64F0] text-white flex items-center justify-center clay-icon-well"
                        title="View in Google Drive"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handlePrepareRestore(file)}
                      className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center"
                      title="Restore from this backup"
                    >
                      <Download size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingConfirm({ kind: 'delete', file })}
                      className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-500 flex items-center justify-center"
                      title="Delete backup from Drive"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <DriveConfirmModal
        isOpen={Boolean(pendingConfirm)}
        isBusy={isConfirmBusy}
        tone={
          pendingConfirm?.kind === 'delete'
            ? 'danger'
            : pendingConfirm?.kind === 'overwrite'
            ? 'warning'
            : 'primary'
        }
        title={
          pendingConfirm?.kind === 'overwrite'
            ? 'Overwrite Existing Drive Backup?'
            : pendingConfirm?.kind === 'restore'
            ? 'Restore Academic Backup?'
            : 'Delete Backup from Google Drive?'
        }
        description={
          pendingConfirm?.kind === 'overwrite'
            ? `This will update "${pendingConfirm.fileName}" in your Google Drive with ${pendingConfirm.payload.cgpa.semesters.length} semester(s), ${pendingConfirm.payload.attendance.courses.length} attendance course(s), and ${pendingConfirm.payload.studyNotes.length} saved note(s).`
            : pendingConfirm?.kind === 'restore'
            ? `Restore data from "${pendingConfirm.file.name}" (${new Date(
                pendingConfirm.backup.exportedAt
              ).toLocaleDateString()})?\n\nIncludes: ${
                pendingConfirm.backup.cgpa?.semesters?.length || 0
              } CGPA semester(s), ${
                pendingConfirm.backup.attendance?.courses?.length || 0
              } attendance course(s), and ${
                pendingConfirm.backup.studyNotes?.length || 0
              } study note(s).`
            : pendingConfirm?.kind === 'delete'
            ? `Are you sure you want to permanently delete "${pendingConfirm.file.name}" from your Google Drive? This action cannot be undone.`
            : ''
        }
        confirmLabel={
          pendingConfirm?.kind === 'overwrite'
            ? 'Overwrite Backup'
            : pendingConfirm?.kind === 'restore'
            ? 'Restore Data'
            : 'Delete File'
        }
        onCancel={() => !isConfirmBusy && setPendingConfirm(null)}
        onConfirm={handleExecuteConfirm}
      />
    </div>
  );
}
