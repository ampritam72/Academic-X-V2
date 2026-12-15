/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  X,
  Download,
  ExternalLink,
  Bookmark,
  Check,
  Copy,
  Pencil,
  Trash2,
  ZoomIn,
  ZoomOut,
  FileText,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import type { QuestionPaper } from '../../types/questionBank';
import { formatSessionLabel, getEmbedPreviewUrl } from '../../utils/questionBankUtils';
import { isValidSafeExternalUrl } from '../../utils/academicUtils';
import { showToast } from '../Toast';
import { ModalPortal } from '../ModalPortal';
import { copyTextToClipboard } from '../../utils/clipboard';

interface QuestionPaperViewerModalProps {
  paper: QuestionPaper | null;
  isBookmarked: boolean;
  canModerate: boolean;
  currentUserId: string;
  onClose: () => void;
  onToggleBookmark: (paperId: string) => void;
  onEdit: (paper: QuestionPaper) => void;
  onApprove?: (paper: QuestionPaper) => Promise<void>;
  onDelete: (paperId: string) => Promise<void>;
}

export function QuestionPaperViewerModal({
  paper,
  isBookmarked,
  canModerate,
  currentUserId,
  onClose,
  onToggleBookmark,
  onEdit,
  onApprove,
  onDelete,
}: QuestionPaperViewerModalProps) {
  const prefersReduced = useReducedMotion();
  const [copied, setCopied] = useState(false);
  const [imageZoomed, setImageZoomed] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isApproving, setIsApproving] = useState(false);

  useEffect(() => {
    setCopied(false);
    setImageZoomed(false);
    setImageFailed(false);
    setConfirmDelete(false);
    setIsDeleting(false);
    setIsApproving(false);
  }, [paper?.id]);

  if (!paper) return null;

  const preview = getEmbedPreviewUrl(paper.fileUrl, paper.fileType, paper.driveFileId);
  const safeOpenUrl = isValidSafeExternalUrl(paper.fileUrl) ? paper.fileUrl.trim() : '';
  const safeDownloadUrl = isValidSafeExternalUrl(preview.downloadUrl)
    ? preview.downloadUrl.trim()
    : safeOpenUrl;
  const canDelete =
    canModerate || (paper.uploadedBy === currentUserId && paper.status === 'pending');

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(paper.fileUrl);
    if (ok) {
      setCopied(true);
      showToast('Question link copied', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      showToast('Unable to copy link', 'error');
    }
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(paper.id);
      onClose();
    } catch {
      setIsDeleting(false);
    }
  };

  const handleApprove = async () => {
    if (!onApprove || isApproving) return;
    setIsApproving(true);
    try {
      await onApprove(paper);
      onClose();
    } catch {
      setIsApproving(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
          onClick={onClose}
        >
        <motion.div
          initial={prefersReduced ? { opacity: 0 } : { y: 32, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { y: 32, opacity: 0 }}
          transition={
            prefersReduced ? { duration: 0.12 } : { type: 'spring', stiffness: 340, damping: 32 }
          }
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label={paper.title}
          className="w-full max-w-[460px] md:max-w-2xl h-[92dvh] md:h-[86dvh] bg-white dark:bg-[#0E172E] border-t md:border border-[#E6EEF9] dark:border-[#1E2E52] rounded-t-[28px] md:rounded-[28px] flex flex-col overflow-hidden shadow-2xl"
        >
          {/* Compact Top Bar */}
          <div className="px-4 pt-3.5 pb-3 border-b border-[#E6EEF9] dark:border-[#1E2E52] flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] font-mono tabular-nums flex-wrap">
                <span>{paper.courseCode}</span>
                <span aria-hidden="true" className="text-[#CBD5E1] dark:text-slate-600">
                  ·
                </span>
                <span>{paper.semester} Sem</span>
                <span aria-hidden="true" className="text-[#CBD5E1] dark:text-slate-600">
                  ·
                </span>
                <span>{formatSessionLabel(paper.sessionTerm, paper.sessionYear)}</span>
                <span aria-hidden="true" className="text-[#CBD5E1] dark:text-slate-600">
                  ·
                </span>
                <span
                  className={
                    paper.examType === 'Final'
                      ? 'text-[#1A64F0] dark:text-[#60A5FA]'
                      : 'text-amber-600 dark:text-amber-400'
                  }
                >
                  {paper.examType}
                </span>
                {paper.paperLabel && (
                  <>
                    <span aria-hidden="true" className="text-[#CBD5E1] dark:text-slate-600">
                      ·
                    </span>
                    <span className="text-[#475569] dark:text-slate-300">{paper.paperLabel}</span>
                  </>
                )}
              </div>
              <h2 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-snug mt-0.5 line-clamp-2">
                {paper.title}
              </h2>
              <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
                {paper.courseTitle}
                {paper.teacherName ? ` · ${paper.teacherName}` : ''}
                {' · '}
                {paper.status === 'pending' ? 'Pending CR Review' : `By ${paper.uploaderName}`}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close paper viewer"
              className="w-11 h-11 rounded-full bg-[#F1F5FF] dark:bg-[#172546] text-[#475569] dark:text-slate-300 flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Pending Approval Banner for CR/Admin */}
          {paper.status === 'pending' && canModerate && onApprove && (
            <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[12px] font-bold text-amber-800 dark:text-amber-200">
                Student submission awaiting review
              </span>
              <button
                type="button"
                onClick={handleApprove}
                disabled={isApproving}
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold cursor-pointer disabled:opacity-60 shrink-0"
              >
                {isApproving ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <CheckCircle2 size={14} />
                )}
                Approve &amp; Publish
              </button>
            </div>
          )}

          {/* Optional Notes Strip */}
          {paper.notes && (
            <div className="px-4 py-2 bg-[#F8FAFF] dark:bg-[#131E3A] border-b border-[#E6EEF9] dark:border-[#1E2E52] text-[12px] font-medium text-[#475569] dark:text-slate-300 shrink-0">
              {paper.notes}
            </div>
          )}

          {/* Preview Canvas */}
          <div className="flex-1 bg-[#F1F5F9] dark:bg-[#070D1F] relative overflow-auto">
            {preview.mode === 'iframe' && preview.src ? (
              <iframe
                title={paper.title}
                src={preview.src}
                sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                referrerPolicy="no-referrer"
                className="w-full h-full border-0 bg-white dark:bg-[#0B1328]"
                allow="autoplay"
              />
            ) : preview.mode === 'image' && preview.src && !imageFailed ? (
              <div className="w-full h-full flex items-center justify-center p-4 overflow-auto">
                <img
                  src={preview.src}
                  alt={paper.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className={`rounded-xl shadow-lg transition-transform duration-200 ${
                    imageZoomed ? 'max-w-none w-[160%]' : 'max-h-full max-w-full object-contain'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setImageZoomed((z) => !z)}
                  aria-label={imageZoomed ? 'Zoom out' : 'Zoom in'}
                  className="absolute bottom-3 right-3 w-11 h-11 rounded-full bg-slate-900/80 text-white flex items-center justify-center shadow-lg cursor-pointer"
                >
                  {imageZoomed ? <ZoomOut size={18} /> : <ZoomIn size={18} />}
                </button>
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center">
                  <FileText size={26} />
                </div>
                <div className="space-y-1 max-w-xs">
                  <p className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
                    Open Paper in Browser
                  </p>
                  <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400">
                    This link opens directly in a new tab for full-screen viewing and printing.
                  </p>
                </div>
                {safeOpenUrl ? (
                  <a
                    href={safeOpenUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-[#1A64F0] text-white text-[13px] font-bold shadow-md"
                  >
                    <ExternalLink size={15} />
                    Open Question Paper
                  </a>
                ) : (
                  <p className="text-[12px] font-bold text-rose-500">
                    Invalid or unsupported link format.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Delete Confirmation Bar */}
          {confirmDelete && (
            <div className="px-4 py-3 bg-rose-50 dark:bg-rose-500/15 border-t border-rose-200 dark:border-rose-500/30 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[12px] font-bold text-rose-700 dark:text-rose-200">
                Delete this question paper permanently?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 h-9 rounded-xl bg-white dark:bg-[#172546] border border-[#E6EEF9] dark:border-[#1E2E52] text-[12px] font-bold text-[#334155] dark:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="px-3 h-9 rounded-xl bg-rose-600 text-white text-[12px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {isDeleting && <Loader2 size={13} className="animate-spin" />}
                  Delete
                </button>
              </div>
            </div>
          )}

          {/* Thumb-Zone Bottom Action Bar */}
          <div className="px-4 pt-2.5 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] border-t border-[#E6EEF9] dark:border-[#1E2E52] bg-white dark:bg-[#0E172E] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleBookmark(paper.id)}
                aria-label={isBookmarked ? 'Remove bookmark' : 'Save paper'}
                className={`h-11 px-3 rounded-xl border text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isBookmarked
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-[#F8FAFF] dark:bg-[#131E3A] border-[#E6EEF9] dark:border-[#1E2E52] text-[#334155] dark:text-slate-300'
                }`}
              >
                <Bookmark size={15} className={isBookmarked ? 'fill-current' : ''} />
                <span>{isBookmarked ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                aria-label="Copy link"
                className="w-11 h-11 rounded-xl bg-[#F8FAFF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >
                {copied ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
              </button>

              {canModerate && (
                <button
                  type="button"
                  onClick={() => onEdit(paper)}
                  aria-label="Edit paper"
                  className="w-11 h-11 rounded-xl bg-[#F8FAFF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300 flex items-center justify-center cursor-pointer"
                >
                  <Pencil size={15} />
                </button>
              )}

              {canDelete && (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label="Delete paper"
                  className="w-11 h-11 rounded-xl bg-[#F8FAFF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] text-rose-500 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 size={15} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {safeOpenUrl && (
                <a
                  href={safeOpenUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open in new tab"
                  className="w-11 h-11 rounded-xl bg-[#EBF3FF] dark:bg-[#172546] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center"
                >
                  <ExternalLink size={16} />
                </a>
              )}
              {safeDownloadUrl && (
                <a
                  href={safeDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-4 rounded-xl bg-[#1A64F0] hover:bg-[#1557D6] text-white text-[12.5px] font-bold inline-flex items-center gap-1.5 shadow-[0_6px_16px_-4px_rgba(26,100,240,0.48)]"
                >
                  <Download size={15} />
                  <span>Download</span>
                </a>
              )}
            </div>
          </div>
        </motion.div>
      </motion.div>
      </AnimatePresence>
    </ModalPortal>
  );
}
