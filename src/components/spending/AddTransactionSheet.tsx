/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, PanInfo, useReducedMotion } from 'motion/react';
import { X, Calendar, Clock, Loader2, Trash2, AlertCircle } from 'lucide-react';
import {
  CATEGORY_META,
  EXPENSE_CATEGORY_ORDER,
  INCOME_CATEGORY_ORDER,
  PAYMENT_METHOD_META,
  PAYMENT_METHOD_ORDER,
  type PaymentMethodId,
  type SpendingCategoryId,
  type SpendingTransaction,
  type TransactionInput,
  type TransactionType,
} from '../../types/spending';
import {
  fromMinorUnits,
  getDhakaNowTimeHHMM,
  validateTransactionInput,
} from '../../utils/spendingMath';
import { AnimatedCheckmark } from '../InteractivePrimitives';
import { PaymentMethodIcon, SpendingCategoryIcon } from './SpendingCategoryIcon';
import { ModalPortal } from '../ModalPortal';

interface AddTransactionSheetProps {
  isOpen: boolean;
  editingTransaction: SpendingTransaction | null;
  defaultDate: string;
  defaultPaymentMethod: PaymentMethodId;
  enableIncomeTracking: boolean;
  onClose: () => void;
  onSave: (input: TransactionInput, editingId?: string) => Promise<void>;
  onDelete?: (transactionId: string) => Promise<void>;
}

const QUICK_AMOUNTS = [20, 50, 100, 500] as const;

export function AddTransactionSheet({
  isOpen,
  editingTransaction,
  defaultDate,
  defaultPaymentMethod,
  enableIncomeTracking,
  onClose,
  onSave,
  onDelete,
}: AddTransactionSheetProps) {
  const prefersReduced = useReducedMotion();

  const [type, setType] = useState<TransactionType>('expense');
  const [amountStr, setAmountStr] = useState('');
  const [categoryId, setCategoryId] = useState<SpendingCategoryId>('food_tea');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(defaultPaymentMethod);
  const [transactionDate, setTransactionDate] = useState(defaultDate);
  const [transactionTime, setTransactionTime] = useState(() => getDhakaNowTimeHHMM());
  const [note, setNote] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const isEditing = Boolean(editingTransaction);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setSubmitError(null);
    setIsSaving(false);
    setIsSaved(false);
    setConfirmDiscard(false);
    setConfirmDelete(false);
    setIsDeleting(false);

    if (editingTransaction) {
      setType(editingTransaction.type);
      const major = fromMinorUnits(editingTransaction.amountMinor);
      setAmountStr(Number.isInteger(major) ? String(major) : major.toFixed(2));
      setCategoryId(editingTransaction.categoryId);
      setPaymentMethod(editingTransaction.paymentMethod);
      setTransactionDate(editingTransaction.transactionDate);
      setTransactionTime(editingTransaction.transactionTime);
      setNote(editingTransaction.note);
    } else {
      setType('expense');
      setAmountStr('');
      setCategoryId('food_tea');
      setPaymentMethod(defaultPaymentMethod || 'cash');
      setTransactionDate(defaultDate);
      setTransactionTime(getDhakaNowTimeHHMM());
      setNote('');
    }
  }, [isOpen, editingTransaction, defaultDate, defaultPaymentMethod]);

  const categories = useMemo(
    () => (type === 'expense' ? EXPENSE_CATEGORY_ORDER : INCOME_CATEGORY_ORDER),
    [type]
  );

  const handleTypeSwitch = (nextType: TransactionType) => {
    if (nextType === type) return;
    setType(nextType);
    setCategoryId(nextType === 'expense' ? 'food_tea' : 'pocket_money');
    setErrors((prev) => ({ ...prev, category: '' }));
  };

  const handleQuickAdd = (delta: number) => {
    const current = parseFloat(amountStr);
    const next = (Number.isFinite(current) && current > 0 ? current : 0) + delta;
    setAmountStr(Number.isInteger(next) ? String(next) : next.toFixed(2));
    setErrors((prev) => ({ ...prev, amount: '' }));
  };

  const hasUnsavedChanges = useMemo(() => {
    if (isSaving || isSaved) return false;
    if (editingTransaction) {
      const origMajor = fromMinorUnits(editingTransaction.amountMinor);
      const currMajor = parseFloat(amountStr) || 0;
      return (
        type !== editingTransaction.type ||
        Math.abs(currMajor - origMajor) > 0.001 ||
        categoryId !== editingTransaction.categoryId ||
        paymentMethod !== editingTransaction.paymentMethod ||
        transactionDate !== editingTransaction.transactionDate ||
        transactionTime !== editingTransaction.transactionTime ||
        note.trim() !== editingTransaction.note.trim()
      );
    }
    return Boolean(amountStr.trim() || note.trim());
  }, [
    isSaving,
    isSaved,
    editingTransaction,
    type,
    amountStr,
    categoryId,
    paymentMethod,
    transactionDate,
    transactionTime,
    note,
  ]);

  const requestClose = () => {
    if (isSaving || isDeleting) return;
    if (hasUnsavedChanges) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 100 || info.velocity.y > 420) {
      requestClose();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const amountMajor = parseFloat(amountStr);
    const payload: TransactionInput = {
      type,
      amountMajor,
      categoryId,
      paymentMethod,
      note: note.trim(),
      transactionDate,
      transactionTime,
    };

    const validationErrors = validateTransactionInput(payload);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSaving(true);
    try {
      await onSave(payload, editingTransaction?.id);
      setIsSaved(true);
      window.setTimeout(() => {
        onClose();
      }, 420);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to save transaction. Please try again.'
      );
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingTransaction || !onDelete || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDelete(editingTransaction.id);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to delete transaction.');
      setIsDeleting(false);
    }
  };

  const showIncomeSwitch = enableIncomeTracking || editingTransaction?.type === 'income';

  return (
    <ModalPortal>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
            onClick={requestClose}
          >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            transition={
              prefersReduced
                ? { duration: 0.14 }
                : { type: 'spring', stiffness: 330, damping: 32 }
            }
            drag={prefersReduced ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 260 }}
            dragElastic={{ top: 0.03, bottom: 0.2 }}
            onDragEnd={handleDragEnd}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={isEditing ? 'Edit Transaction' : 'Add New Entry'}
            className="ax-modal-card w-full max-w-[440px] max-h-[92dvh] flex flex-col rounded-t-[28px] md:rounded-[28px] overflow-hidden"
          >
            {/* Drag Handle & Sticky Sheet Header */}
            <div className="ax-brand-header px-5 pt-3 pb-3.5 text-white shrink-0">
              <div className="w-11 h-1.5 bg-white/40 rounded-full mx-auto mb-3 md:hidden" />
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-[17px] font-extrabold text-white tracking-tight">
                    {isEditing
                      ? type === 'income'
                        ? 'Edit Income'
                        : 'Edit Expense'
                      : 'Add New Entry'}
                  </h2>
                  <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                    Spending &amp; Budget Tracker
                  </p>
                </div>
                <button
                  type="button"
                  onClick={requestClose}
                  aria-label="Close form"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Unsaved Changes Guard Banner */}
            <AnimatePresence>
              {confirmDiscard && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="px-5 py-2.5 bg-amber-50 dark:bg-amber-500/15 border-b border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-2 shrink-0"
                >
                  <span className="text-[12px] font-bold text-amber-800 dark:text-amber-200">
                    Discard unsaved changes?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDiscard(false)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#172546] text-[11px] font-bold text-[#334155] dark:text-slate-200 border border-[#E6EEF9] dark:border-[#1E2E52] cursor-pointer"
                    >
                      Keep Editing
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Discard
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Scrollable Form Body */}
            <form
              id="spending-tx-form"
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-4"
            >
              {/* Expense / Income Toggle */}
              {showIncomeSwitch && (
                <div className="ax-segment p-1 rounded-[15px] grid grid-cols-2 gap-1">
                  {(['expense', 'income'] as const).map((tab) => {
                    const active = type === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => handleTypeSwitch(tab)}
                        className={`relative h-9 rounded-[11px] text-[13px] font-extrabold transition-colors cursor-pointer ${
                          active
                            ? 'text-white'
                            : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="txTypeSwitchPill"
                            transition={
                              prefersReduced
                                ? { duration: 0.1 }
                                : { type: 'spring', stiffness: 420, damping: 30 }
                            }
                            className={`absolute inset-0 rounded-[11px] ${
                              tab === 'income'
                                ? 'bg-emerald-600 shadow-[0_6px_14px_-4px_rgba(16,185,129,0.5)]'
                                : 'bg-[#1A64F0] shadow-[0_6px_14px_-4px_rgba(26,100,240,0.5)]'
                            }`}
                          />
                        )}
                        <span className="relative z-10 capitalize">{tab}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Prominent BDT Numeric Amount Input + Quick Chips */}
              <div className="space-y-2">
                <label
                  htmlFor="tx-amount-input"
                  className="block text-[11.5px] font-bold text-[#475569] dark:text-slate-300"
                >
                  Amount (৳)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[22px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] select-none">
                    ৳
                  </span>
                  <input
                    id="tx-amount-input"
                    type="text"
                    inputMode="decimal"
                    autoFocus={!isEditing}
                    value={amountStr}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9.]/g, '');
                      const parts = raw.split('.');
                      const cleaned =
                        parts.length > 2
                          ? `${parts[0]}.${parts.slice(1).join('')}`
                          : parts[1] !== undefined
                          ? `${parts[0]}.${parts[1].slice(0, 2)}`
                          : raw;
                      setAmountStr(cleaned);
                      if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
                    }}
                    placeholder="0"
                    className={`ax-input w-full h-14 rounded-[16px] pl-10 pr-4 text-[24px] font-extrabold font-mono tabular-nums ${
                      errors.amount ? 'border-rose-500 ring-2 ring-rose-500/20' : ''
                    }`}
                  />
                </div>
                {errors.amount && (
                  <p className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-400">
                    {errors.amount}
                  </p>
                )}

                {/* Quick Amount Chips */}
                <div className="grid grid-cols-4 gap-2">
                  {QUICK_AMOUNTS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => handleQuickAdd(amt)}
                      className="h-9 rounded-[11px] bg-[#EBF3FF] dark:bg-[#172546] hover:bg-[#DBEAFE] dark:hover:bg-[#1E315C] border border-[#D4E4FC] dark:border-[#1E2E52] text-[12px] font-extrabold font-mono text-[#1A64F0] dark:text-[#60A5FA] transition-colors cursor-pointer"
                    >
                      +৳{amt}
                    </button>
                  ))}
                </div>
              </div>

              {/* Category Grid */}
              <div className="space-y-2">
                <span className="block text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Category
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {categories.map((catId) => {
                    const meta = CATEGORY_META[catId];
                    const selected = categoryId === catId;
                    return (
                      <button
                        key={catId}
                        type="button"
                        onClick={() => setCategoryId(catId)}
                        className={`p-2.5 rounded-[14px] border flex flex-col items-center justify-center gap-1.5 text-center transition-all min-h-[68px] cursor-pointer ${
                          selected
                            ? meta.tileActiveClass
                            : 'bg-[#F8FAFF] dark:bg-[#131E3A] border-[#E6EEF9] dark:border-[#1E2E52] text-[#334155] dark:text-slate-300 hover:border-[#1A64F0]/40'
                        }`}
                      >
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center ${meta.softBgClass}`}
                        >
                          <SpendingCategoryIcon categoryId={catId} size={15} />
                        </div>
                        <span className="text-[10.5px] font-bold leading-tight line-clamp-1">
                          {meta.shortLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {errors.category && (
                  <p className="text-[11.5px] font-semibold text-rose-600 dark:text-rose-400">
                    {errors.category}
                  </p>
                )}
              </div>

              {/* Payment Method Chips */}
              <div className="space-y-2">
                <span className="block text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Payment Method
                </span>
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_METHOD_ORDER.map((pmId) => {
                    const pm = PAYMENT_METHOD_META[pmId];
                    const selected = paymentMethod === pmId;
                    return (
                      <button
                        key={pmId}
                        type="button"
                        onClick={() => setPaymentMethod(pmId)}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-[12px] text-[11.5px] font-bold border transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#1A64F0] text-white border-[#1A64F0] shadow-[0_4px_12px_-3px_rgba(26,100,240,0.45)]'
                            : 'bg-[#F8FAFF] dark:bg-[#131E3A] text-[#334155] dark:text-slate-300 border-[#E6EEF9] dark:border-[#1E2E52] hover:border-[#1A64F0]/40'
                        }`}
                      >
                        <PaymentMethodIcon method={pmId} size={13} />
                        {pm.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Date & Time Row */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="tx-date-input"
                    className="flex items-center gap-1 text-[11.5px] font-bold text-[#475569] dark:text-slate-300"
                  >
                    <Calendar size={12} />
                    Date
                  </label>
                  <input
                    id="tx-date-input"
                    type="date"
                    value={transactionDate}
                    onChange={(e) => {
                      setTransactionDate(e.target.value);
                      if (errors.date) setErrors((prev) => ({ ...prev, date: '' }));
                    }}
                    className="ax-input w-full h-11 rounded-[13px] px-3 text-[12.5px] font-semibold"
                  />
                  {errors.date && (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{errors.date}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="tx-time-input"
                    className="flex items-center gap-1 text-[11.5px] font-bold text-[#475569] dark:text-slate-300"
                  >
                    <Clock size={12} />
                    Time
                  </label>
                  <input
                    id="tx-time-input"
                    type="time"
                    value={transactionTime}
                    onChange={(e) => setTransactionTime(e.target.value)}
                    className="ax-input w-full h-11 rounded-[13px] px-3 text-[12.5px] font-semibold"
                  />
                </div>
              </div>

              {/* Optional Note */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="tx-note-input"
                    className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300"
                  >
                    Note (Optional)
                  </label>
                  <span className="text-[10.5px] font-mono text-[#94A3B8]">
                    {note.length}/240
                  </span>
                </div>
                <input
                  id="tx-note-input"
                  type="text"
                  maxLength={240}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={
                    type === 'income'
                      ? 'e.g. Monthly pocket money, tuition fee...'
                      : 'e.g. Lab report print, canteen lunch, bus fare...'
                  }
                  className="ax-input w-full h-11 rounded-[13px] px-3.5 text-[13px] font-medium"
                />
                {errors.note && (
                  <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">{errors.note}</p>
                )}
              </div>

              {/* Error Banner */}
              {submitError && (
                <div className="p-3 rounded-[13px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center gap-2 text-rose-700 dark:text-rose-200 text-[12px] font-semibold">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Inline Delete Action When Editing */}
              {isEditing && onDelete && (
                <div className="pt-1">
                  {confirmDelete ? (
                    <div className="p-3 rounded-[14px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 space-y-2.5">
                      <p className="text-[12px] font-bold text-rose-700 dark:text-rose-200">
                        Delete this transaction permanently?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="flex-1 h-9 rounded-xl bg-white dark:bg-[#172546] border border-[#E6EEF9] dark:border-[#1E2E52] text-[12px] font-bold text-[#334155] dark:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmDelete}
                          disabled={isDeleting}
                          className="flex-1 h-9 rounded-xl bg-rose-600 text-white text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          {isDeleting ? <Loader2 size={14} className="animate-spin" /> : null}
                          Confirm Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="w-full h-11 rounded-[14px] border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 text-[13px] font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 size={15} />
                      Delete Entry
                    </button>
                  )}
                </div>
              )}
            </form>

            {/* Sticky Bottom Submit CTA */}
            <div className="px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#E6EEF9] dark:border-[#1E2E52] bg-white dark:bg-[#0E172E] shrink-0">
              <button
                type="submit"
                form="spending-tx-form"
                disabled={isSaving || isDeleting}
                className={`w-full h-12 rounded-[15px] text-white text-[14px] font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-65 ${
                  type === 'income'
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-[0_10px_20px_-6px_rgba(16,185,129,0.5)]'
                    : 'bg-[#1A64F0] hover:bg-[#1557D6] shadow-[0_10px_20px_-6px_rgba(26,100,240,0.5)]'
                }`}
              >
                {isSaved ? (
                  <>
                    <AnimatedCheckmark size={18} className="text-white" />
                    <span>Saved</span>
                  </>
                ) : isSaving ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>
                    {isEditing
                      ? 'Save Changes'
                      : type === 'income'
                      ? 'Add Income'
                      : 'Add Expense'}
                  </span>
                )}
              </button>
            </div>
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
