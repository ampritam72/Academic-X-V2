/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Check, CloudUpload, ExternalLink } from 'lucide-react';
import { DriveSubfolder, uploadFileToDrive } from '../lib/googleDriveService';
import { showToast } from './Toast';

interface SaveToDriveButtonProps {
  getPayload: () =>
    | Promise<{
        subfolder: DriveSubfolder;
        fileName: string;
        mimeType: string;
        data: Blob | string;
      } | null>
    | {
        subfolder: DriveSubfolder;
        fileName: string;
        mimeType: string;
        data: Blob | string;
      }
    | null;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function SaveToDriveButton({
  getPayload,
  label = 'Upload to Drive',
  compact = false,
  className = '',
}: SaveToDriveButtonProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);

  const handleSave = async () => {
    if (isUploading) return;
    setIsUploading(true);
    try {
      const payload = await getPayload();
      if (!payload) {
        setIsUploading(false);
        return;
      }
      const uploaded = await uploadFileToDrive({
        subfolder: payload.subfolder,
        fileName: payload.fileName,
        mimeType: payload.mimeType,
        data: payload.data,
      });
      setSavedUrl(uploaded.webViewLink || null);
      showToast(`Saved to Google Drive (Academic X/${payload.subfolder})!`, 'success');
    } catch (err: any) {
      console.error('Google Drive upload error:', err);
      showToast(err?.message || 'Could not save to Google Drive.', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  if (savedUrl && !compact) {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        <button
          type="button"
          onClick={handleSave}
          disabled={isUploading}
          className="flex-1 py-3.5 px-3 rounded-[14px] bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-95 transition-all"
        >
          <Check size={15} />
          Saved to Drive
        </button>
        <a
          href={savedUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="py-3.5 px-3.5 rounded-[14px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] font-bold text-xs flex items-center justify-center gap-1 active:scale-95 transition-all"
          title="Open in Google Drive"
        >
          <ExternalLink size={14} />
        </a>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={handleSave}
      disabled={isUploading}
      title={savedUrl ? 'Saved to Google Drive (Tap to save new copy)' : 'Save to your Google Drive'}
      className={
        compact
          ? `w-9 h-9 rounded-[11px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] active:scale-95 transition-transform disabled:opacity-50 ${className}`
          : `py-3.5 px-4 rounded-[14px] bg-[#EBF3FF] dark:bg-slate-800 hover:bg-[#E0EEFF] dark:hover:bg-slate-700/80 border border-[#D4E4FC] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 ${className}`
      }
    >
      {isUploading ? (
        <span className="w-4 h-4 border-2 border-[#1A64F0]/30 border-t-[#1A64F0] rounded-full animate-spin" />
      ) : savedUrl ? (
        <Check size={compact ? 15 : 16} className="text-emerald-500" />
      ) : (
        <CloudUpload size={compact ? 15 : 16} />
      )}
      {!compact && <span>{isUploading ? 'Saving to Drive...' : label}</span>}
    </button>
  );
}
