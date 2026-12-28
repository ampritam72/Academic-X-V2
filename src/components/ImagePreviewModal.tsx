/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import { downloadDataUrlOrUrl } from '../utils/fileDownloader';
import { showToast } from './Toast';

export interface PreviewItem {
  url: string;
  title?: string;
  type: 'image' | 'pdf';
  fileName?: string;
}

interface ImagePreviewModalProps {
  item: PreviewItem | null;
  onClose: () => void;
}

function dataUrlToBlobUrl(dataUrl: string): string | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/data:([^;]+);/);
    const mime = mimeMatch ? mimeMatch[1] : 'application/pdf';
    const binary = atob(parts[1].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export function ImagePreviewModal({ item, onClose }: ImagePreviewModalProps) {
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  useEffect(() => {
    if (!item || item.type !== 'pdf') {
      setPdfBlobUrl(null);
      return;
    }
    if (item.url.startsWith('data:')) {
      const created = dataUrlToBlobUrl(item.url);
      setPdfBlobUrl(created);
      return () => {
        if (created) URL.revokeObjectURL(created);
      };
    }
    setPdfBlobUrl(item.url);
  }, [item]);

  const handleDownload = async () => {
    if (!item) return;
    const fileName = item.fileName || item.title || (item.type === 'pdf' ? 'document.pdf' : 'photo.png');
    try {
      const outcome = await downloadDataUrlOrUrl(pdfBlobUrl || item.url, fileName);
      if (outcome === 'downloaded') showToast('Saved to your device!', 'success');
    } catch {
      showToast('Could not save this file. Try opening it externally.', 'error');
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {item && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-[140] bg-slate-950/88 backdrop-blur-md flex flex-col pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] px-4"
            role="dialog"
            aria-modal="true"
            aria-label={item.title || 'Preview'}
          >
            {/* Top Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="ax-brand-header rounded-[18px] px-4 py-2.5 border border-[#60A5FA]/40 shadow-lg flex items-center justify-between gap-3 shrink-0"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {item.type === 'pdf' && (
                  <span className="w-8 h-8 rounded-xl bg-white/15 border border-white/25 text-white flex items-center justify-center shrink-0">
                    <FileText size={16} />
                  </span>
                )}
                <p className="text-[13.5px] font-extrabold text-white truncate">
                  {item.title || (item.type === 'pdf' ? 'PDF Document' : 'Photo Preview')}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer active:scale-90 transition-all"
                  aria-label="Download"
                  title="Download"
                >
                  <Download size={16} />
                </button>
                {item.type === 'pdf' && !item.url.startsWith('data:') && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer active:scale-90 transition-all"
                    aria-label="Open in new tab"
                    title="Open externally"
                  >
                    <ExternalLink size={16} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 text-white flex items-center justify-center cursor-pointer active:scale-90 transition-all"
                  aria-label="Close preview"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex-1 min-h-0 flex items-center justify-center py-3"
            >
              {item.type === 'image' ? (
                <motion.img
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.92, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  src={item.url}
                  alt={item.title || 'Preview'}
                  className="max-w-full max-h-full rounded-[20px] object-contain shadow-[0_14px_40px_rgba(26,100,240,0.42)] border-2 border-[#60A5FA]/60 bg-slate-900/60"
                />
              ) : (
                <motion.div
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  className="w-full max-w-[440px] h-full rounded-[20px] overflow-hidden bg-white dark:bg-[#0B142E] shadow-[0_14px_40px_rgba(26,100,240,0.42)] border-2 border-[#60A5FA]/60 flex flex-col"
                >
                  {pdfBlobUrl ? (
                    <iframe
                      src={pdfBlobUrl}
                      title={item.title || 'PDF Preview'}
                      className="w-full h-full border-0"
                    />
                  ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-3 text-slate-700 dark:text-slate-200">
                      <FileText size={38} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                      <p className="text-sm font-bold">Tap download to open this PDF</p>
                      <button
                        type="button"
                        onClick={handleDownload}
                        className="px-5 py-2.5 rounded-xl bg-[#1A64F0] text-white text-xs font-extrabold cursor-pointer"
                      >
                        Download PDF
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
