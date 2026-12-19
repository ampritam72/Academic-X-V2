/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Cloud, Trash2, RefreshCw } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

interface DriveConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger' | 'warning';
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DriveConfirmModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  isBusy = false,
  onConfirm,
  onCancel,
}: DriveConfirmModalProps) {
  const Icon = tone === 'danger' ? Trash2 : tone === 'warning' ? AlertTriangle : RefreshCw;
  const iconBoxStyle =
    tone === 'danger'
      ? 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/20 text-rose-500'
      : tone === 'warning'
      ? 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20 text-amber-500'
      : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border-[#D4E4FC] dark:border-[#1A64F0]/30 text-[#1A64F0] dark:text-[#60A5FA]';

  const confirmBtnStyle =
    tone === 'danger'
      ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-md'
      : 'gradient-btn text-white';

  return (
    <ModalPortal>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => !isBusy && onCancel()}
            className="fixed inset-0 z-[110] flex items-center justify-center px-5 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="ax-modal-card rounded-[24px] w-full max-w-sm overflow-hidden"
            >
            <div className="ax-brand-header px-5 py-3 text-white flex items-center justify-center gap-2">
              <Cloud size={15} />
              <span className="text-[11px] font-extrabold uppercase tracking-wider">
                Google Drive Confirmation
              </span>
            </div>

            <div className="p-6">
            <div className={`w-14 h-14 clay-icon-well rounded-[16px] flex items-center justify-center mx-auto mb-4 border ${iconBoxStyle}`}>
              <Icon size={24} />
            </div>

            <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white text-center mb-2">
              {title}
            </h3>
            <p className="text-xs text-[#64748B] dark:text-slate-300 text-center mb-5 leading-relaxed whitespace-pre-line">
              {description}
            </p>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onCancel}
                disabled={isBusy}
                className="flex-1 py-3 bg-[#EDF3FC] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 text-[#475569] dark:text-slate-200 rounded-[12px] font-bold text-xs disabled:opacity-50 cursor-pointer"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={isBusy}
                className={`flex-1 py-3 rounded-[12px] font-bold text-xs disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer ${confirmBtnStyle}`}
              >
                {isBusy ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  confirmLabel
                )}
              </button>
            </div>
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
