/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Check, Download, FileCode2, FileText, HardDrive, Loader2 } from 'lucide-react';
import { showToast } from '../Toast';
import type { WritingDocument, WritingStudioDriveMeta } from '../../types/writing';
import {
  buildWritingDocumentMarkdown,
  generateWritingDocumentPdf,
  sanitizeDriveFileName,
  stripHtmlToText,
} from '../../utils/writingUtils';
import {
  triggerTextDownload,
  uploadExportToWritingDrive,
} from '../../services/writing/writingStorage.service';

interface FileImportExportBarProps {
  doc: WritingDocument;
  driveConnected: boolean;
  driveMeta: WritingStudioDriveMeta;
  onDriveMetaUpdate: (nextMeta: WritingStudioDriveMeta) => void;
  compact?: boolean;
}

export function FileImportExportBar({
  doc,
  driveConnected,
  driveMeta,
  onDriveMetaUpdate,
  compact = false,
}: FileImportExportBarProps) {
  const [busyFormat, setBusyFormat] = useState<'pdf' | 'md' | 'txt' | null>(null);
  const [saveToDrive, setSaveToDrive] = useState(true);

  const handleExport = async (format: 'pdf' | 'md' | 'txt') => {
    try {
      setBusyFormat(format);
      const fileName = sanitizeDriveFileName(doc.title, format);
      let blob: Blob | string;
      let mimeType = 'text/plain';

      if (format === 'pdf') {
        const pdf = generateWritingDocumentPdf(doc);
        pdf.save(fileName);
        blob = pdf.output('blob');
        mimeType = 'application/pdf';
      } else if (format === 'md') {
        const md = buildWritingDocumentMarkdown(doc);
        triggerTextDownload(fileName, md, 'text/markdown');
        blob = md;
        mimeType = 'text/markdown';
      } else {
        const body =
          doc.tool === 'paraphraser' && doc.outputText?.trim()
            ? `Original Text:\n${doc.inputText.trim()}\n\nParaphrased Text:\n${doc.outputText.trim()}\n`
            : `${(doc.inputText || stripHtmlToText(doc.richHtml || '')).trim()}\n`;
        const txt = `${doc.title}\n${'='.repeat(Math.min(48, doc.title.length || 12))}\n\n${body}`;
        triggerTextDownload(fileName, txt, 'text/plain');
        blob = txt;
        mimeType = 'text/plain';
      }

      if (driveConnected && saveToDrive) {
        try {
          const { nextMeta } = await uploadExportToWritingDrive(driveMeta, fileName, mimeType, blob);
          onDriveMetaUpdate(nextMeta);
          showToast(`Exported ${format.toUpperCase()} & saved to Drive (04 - Exports)!`, 'success');
        } catch {
          showToast(`Downloaded ${fileName} (Drive upload skipped).`, 'info');
        }
      } else {
        showToast(`Downloaded ${fileName}!`, 'success');
      }
    } catch (err: any) {
      showToast(err?.message || 'Export failed', 'error');
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${compact ? '' : 'pt-1'}`}>
      <button
        type="button"
        onClick={() => void handleExport('pdf')}
        disabled={busyFormat !== null}
        className="h-8 px-2.5 rounded-[10px] bg-[#1A64F0] hover:bg-[#1555D4] text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap disabled:opacity-60 cursor-pointer"
      >
        {busyFormat === 'pdf' ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
        PDF
      </button>
      <button
        type="button"
        onClick={() => void handleExport('md')}
        disabled={busyFormat !== null}
        className="h-8 px-2.5 rounded-[10px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap disabled:opacity-60 cursor-pointer"
      >
        {busyFormat === 'md' ? <Loader2 size={12} className="animate-spin" /> : <FileCode2 size={12} />}
        .md
      </button>
      <button
        type="button"
        onClick={() => void handleExport('txt')}
        disabled={busyFormat !== null}
        className="h-8 px-2.5 rounded-[10px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap disabled:opacity-60 cursor-pointer"
      >
        {busyFormat === 'txt' ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />}
        TXT
      </button>
      {driveConnected && (
        <button
          type="button"
          onClick={() => setSaveToDrive((v) => !v)}
          className={`h-8 px-2 rounded-[10px] border text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition-colors ${
            saveToDrive
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          }`}
          title="Also upload exported copy to Google Drive 04 - Exports folder"
        >
          {saveToDrive ? <Check size={11} /> : <HardDrive size={11} />}
          04 - Exports
        </button>
      )}
    </div>
  );
}
