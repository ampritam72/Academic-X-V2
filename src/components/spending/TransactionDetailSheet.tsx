/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  X,
  Pencil,
  Trash2,
  Calendar,
  Clock,
  FileText,
  CloudCheck,
  CloudUpload,
  Loader2,
} from 'lucide-react';
import {
  CATEGORY_META,
  PAYMENT_METHOD_META,
  type SpendingTransaction,
} from '../../types/spending';
import { formatBDT } from '../../utils/spendingMath';
import { formatLongReadableDate, formatTime12h } from '../../utils/calendarDateUtils';
import { PaymentMethodIcon, SpendingCategoryIcon } from './SpendingCategoryIcon';
import { ModalPortal } from '../ModalPortal';

interface TransactionDetailSheetProps {
  transaction: SpendingTransaction | null;
  onClose: () => void;
  onEdit: (transaction: SpendingTransaction) => void;
  onDelete: (transactionId: string) => Promise<void>;
}

export function TransactionDetailSheet({
  transaction,
  onClose,
  onEdit,
  onDelete,
}: TransactionDetailSheetProps) {
  const prefersReduced = useReducedMotion();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    setIsDeleting(false);
  }, [transaction?.id]);

  const handleDelete = async () => {
    if (!transaction || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(transaction.id);
      onClose();
    } catch {
      setIsDeleting(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {transaction && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
            onClick={onClose}
          >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            transition={
              prefersReduced
                ? { duration: 0.12 }
                : { type: 'spring', stiffness: 340, damping: 32 }
            }
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Transaction Details"
            className="w-full max-w-[440px] bg-white dark:bg-[#0E172E] border-t md:border border-[#E6EEF9] dark:border-[#1E2E52] rounded-t-[28px] md:rounded-[28px] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] shadow-2xl"
          >
            {(() => {
              const cat = CATEGORY_META[transaction.categoryId];
              const pm = PAYMENT_METHOD_META[transaction.paymentMethod];
              const isIncome = transaction.type === 'income';

              return (
                <div className="space-y-4">
                  <div className="w-11 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto md:hidden" />

                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 ${cat.softBgClass}`}
                      >
                        <SpendingCategoryIcon categoryId={transaction.categoryId} size={22} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white truncate">
                            {cat.label}
                          </h3>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                              isIncome
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                            }`}
                          >
                            {isIncome ? 'Income' : 'Expense'}
                          </span>
                        </div>
                        <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400 mt-0.5 inline-flex items-center gap-1">
                          {transaction.pendingSync ? (
                            <>
                              <CloudUpload size={12} className="text-amber-500" />
                              Pending cloud sync
                            </>
                          ) : (
                            <>
                              <CloudCheck size={12} className="text-emerald-500" />
                              Synced to cloud
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close details"
                      className="w-8 h-8 rounded-full bg-[#F1F5FF] dark:bg-[#172546] text-[#475569] dark:text-slate-300 flex items-center justify-center cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  {/* Amount Hero Block */}
                  <div className="rounded-[18px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] p-4 text-center">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      {isIncome ? 'Amount Received' : 'Amount Spent'}
                    </p>
                    <p
                      className={`text-[28px] font-extrabold font-mono tabular-nums mt-1 ${
                        isIncome
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-[#0F172A] dark:text-white'
                      }`}
                    >
                      {isIncome ? '+' : '-'}
                      {formatBDT(transaction.amountMinor)}
                    </p>
                  </div>

                  {/* Metadata Rows */}
                  <div className="rounded-[18px] border border-[#E6EEF9] dark:border-[#1E2E52] divide-y divide-[#E6EEF9] dark:divide-[#1E2E52] text-[12.5px]">
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-[#64748B] dark:text-slate-400 font-medium">
                        <Calendar size={14} />
                        Date
                      </span>
                      <span className="font-bold text-[#0F172A] dark:text-white">
                        {formatLongReadableDate(transaction.transactionDate)}
                      </span>
                    </div>

                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-[#64748B] dark:text-slate-400 font-medium">
                        <Clock size={14} />
                        Time
                      </span>
                      <span className="font-bold text-[#0F172A] dark:text-white font-mono">
                        {formatTime12h(transaction.transactionTime)}
                      </span>
                    </div>

                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-[#64748B] dark:text-slate-400 font-medium">
                        <PaymentMethodIcon method={transaction.paymentMethod} size={14} />
                        Payment Method
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11.5px] font-bold ${pm.pillClass}`}
                      >
                        {pm.label}
                      </span>
                    </div>

                    <div className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                      <span className="inline-flex items-center gap-2 text-[#64748B] dark:text-slate-400 font-medium shrink-0">
                        <FileText size={14} />
                        Note
                      </span>
                      <span className="font-semibold text-[#0F172A] dark:text-white text-right break-words">
                        {transaction.note || 'No note added'}
                      </span>
                    </div>
                  </div>

                  {/* Delete Confirmation OR Action Buttons */}
                  {confirmDelete ? (
                    <div className="p-3.5 rounded-[16px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 space-y-2.5">
                      <p className="text-[12.5px] font-bold text-rose-700 dark:text-rose-200">
                        Permanently delete this entry? Budget and analytics will update immediately.
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="flex-1 h-10 rounded-xl bg-white dark:bg-[#172546] border border-[#E6EEF9] dark:border-[#1E2E52] text-[12.5px] font-bold text-[#334155] dark:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={isDeleting}
                          className="flex-1 h-10 rounded-xl bg-rose-600 text-white text-[12.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {isDeleting && <Loader2 size={14} className="animate-spin" />}
                          Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => onEdit(transaction)}
                        className="h-11 rounded-[14px] bg-[#1A64F0] hover:bg-[#1557D6] text-white text-[13px] font-bold flex items-center justify-center gap-1.5 shadow-[0_8px_16px_-6px_rgba(26,100,240,0.5)] cursor-pointer"
                      >
                        <Pencil size={15} />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="h-11 rounded-[14px] border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-[13px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 size={15} />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
