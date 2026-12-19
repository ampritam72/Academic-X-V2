/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, X, Plus, CalendarCheck2 } from 'lucide-react';
import {
  addMonths,
  formatMonthYear,
  formatReadableDate,
  getMonthMatrix,
  parseDateStr,
  WEEKDAY_HEADERS,
} from '../../utils/calendarDateUtils';
import { formatBDT } from '../../utils/spendingMath';
import type { SpendingTransaction } from '../../types/spending';
import { ModalPortal } from '../ModalPortal';

interface SpendingCalendarModalProps {
  isOpen: boolean;
  selectedDate: string;
  todayStr: string;
  transactions: SpendingTransaction[];
  enableIncomeTracking: boolean;
  onClose: () => void;
  onSelectDate: (dateStr: string) => void;
  onQuickAddForDate: (dateStr: string) => void;
}

export function SpendingCalendarModal({
  isOpen,
  selectedDate,
  todayStr,
  transactions,
  enableIncomeTracking,
  onClose,
  onSelectDate,
  onQuickAddForDate,
}: SpendingCalendarModalProps) {
  const prefersReduced = useReducedMotion();

  const initialParsed = parseDateStr(selectedDate) || parseDateStr(todayStr) || { year: 2026, month: 1, day: 1 };
  const [viewYear, setViewYear] = useState(initialParsed.year);
  const [viewMonth, setViewMonth] = useState(initialParsed.month);
  const [draftDate, setDraftDate] = useState(selectedDate);

  useEffect(() => {
    if (!isOpen) return;
    const p = parseDateStr(selectedDate);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
    setDraftDate(selectedDate);
  }, [isOpen, selectedDate]);

  const cells = useMemo(
    () => getMonthMatrix(viewYear, viewMonth, todayStr),
    [viewYear, viewMonth, todayStr]
  );

  // Map dateStr -> { hasExpense, hasIncome, expenseMinor, incomeMinor, count }
  const activityByDate = useMemo(() => {
    const map = new Map<
      string,
      { hasExpense: boolean; hasIncome: boolean; expenseMinor: number; incomeMinor: number; count: number }
    >();
    for (const tx of transactions) {
      const existing = map.get(tx.transactionDate) || {
        hasExpense: false,
        hasIncome: false,
        expenseMinor: 0,
        incomeMinor: 0,
        count: 0,
      };
      existing.count += 1;
      if (tx.type === 'expense') {
        existing.hasExpense = true;
        existing.expenseMinor += tx.amountMinor;
      } else {
        existing.hasIncome = true;
        existing.incomeMinor += tx.amountMinor;
      }
      map.set(tx.transactionDate, existing);
    }
    return map;
  }, [transactions]);

  const stepMonth = (delta: number) => {
    const next = addMonths(viewYear, viewMonth, delta);
    setViewYear(next.year);
    setViewMonth(next.month);
  };

  const handleJumpToday = () => {
    const p = parseDateStr(todayStr);
    if (p) {
      setViewYear(p.year);
      setViewMonth(p.month);
    }
    setDraftDate(todayStr);
    onSelectDate(todayStr);
    onClose();
  };

  const draftStats = activityByDate.get(draftDate);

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
            onClick={onClose}
          >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.98 }}
            transition={
              prefersReduced
                ? { duration: 0.12 }
                : { type: 'spring', stiffness: 360, damping: 30 }
            }
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Select date calendar"
            className="ax-modal-card w-full max-w-[440px] rounded-t-[28px] md:rounded-[28px] overflow-hidden"
          >
            {/* Header */}
            <div className="ax-brand-header px-5 pt-3 pb-4 text-white">
              <div className="w-11 h-1.5 bg-white/40 rounded-full mx-auto mb-3 md:hidden" />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[17px] font-extrabold text-white tracking-tight">
                    Select Date
                  </h2>
                  <p className="text-[11.5px] font-medium text-blue-100">
                    Tap any day to view or log transactions
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleJumpToday}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11.5px] font-bold cursor-pointer"
                  >
                    <CalendarCheck2 size={13} />
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close calendar"
                    className="w-9 h-9 rounded-full flex items-center justify-center bg-white/15 hover:bg-white/25 border border-white/25 text-white cursor-pointer"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>
            </div>

            <div className="p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]">

            {/* Month & Year Navigation */}
            <div className="flex items-center justify-between px-1 mb-3">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                aria-label="Previous month"
                className="w-9 h-9 rounded-xl border border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-center text-[#475569] dark:text-slate-300 hover:bg-[#F5F8FF] dark:hover:bg-[#172546] cursor-pointer"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="text-[15px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                {formatMonthYear(viewYear, viewMonth)}
              </span>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                aria-label="Next month"
                className="w-9 h-9 rounded-xl border border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-center text-[#475569] dark:text-slate-300 hover:bg-[#F5F8FF] dark:hover:bg-[#172546] cursor-pointer"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            {/* Weekday Header */}
            <div className="grid grid-cols-7 gap-1 text-center mb-1.5">
              {WEEKDAY_HEADERS.map((wd) => (
                <span
                  key={wd}
                  className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400 py-1"
                >
                  {wd}
                </span>
              ))}
            </div>

            {/* Full Monthly Date Grid (1..28/29/30/31 + muted adjacent cells) */}
            <div className="grid grid-cols-7 gap-1">
              {cells.map((cell) => {
                const isSelected = cell.dateStr === draftDate;
                const info = activityByDate.get(cell.dateStr);
                const showExpenseDot = Boolean(info?.hasExpense);
                const showIncomeDot = Boolean(enableIncomeTracking && info?.hasIncome);

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => {
                      setDraftDate(cell.dateStr);
                      onSelectDate(cell.dateStr);
                      onClose();
                    }}
                    aria-label={`${formatReadableDate(cell.dateStr)}${info ? `, ${info.count} transactions` : ''}`}
                    className={`relative h-11 rounded-[13px] flex flex-col items-center justify-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1A64F0] text-white shadow-[0_6px_14px_-4px_rgba(26,100,240,0.55)]'
                        : cell.isToday
                        ? 'bg-[#EBF3FF] dark:bg-[#1A64F0]/22 text-[#1A64F0] dark:text-[#60A5FA] ring-1 ring-[#1A64F0]/50'
                        : cell.isCurrentMonth
                        ? 'text-[#0F172A] dark:text-slate-100 hover:bg-[#F5F8FF] dark:hover:bg-[#172546]'
                        : 'text-[#94A3B8]/60 dark:text-slate-600 hover:bg-[#F8FAFC] dark:hover:bg-[#131F3D]'
                    }`}
                  >
                    <span className="text-[13px] font-bold leading-none font-mono tabular-nums">
                      {cell.day}
                    </span>

                    {/* Activity Indicator Dots */}
                    <span className="flex items-center gap-0.5 mt-1 h-1.5">
                      {showExpenseDot && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-white' : 'bg-rose-500'
                          }`}
                        />
                      )}
                      {showIncomeDot && (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected ? 'bg-emerald-200' : 'bg-emerald-500'
                          }`}
                        />
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Compact Activity Legend */}
            <div className="mt-4 pt-3 border-t border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-between gap-2 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
              <div className="flex items-center gap-3.5">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Expense
                </span>
                {enableIncomeTracking && (
                  <>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      Income
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      Both
                    </span>
                  </>
                )}
              </div>
              {draftStats && (
                <span className="font-mono font-bold text-[#0F172A] dark:text-white">
                  {formatBDT(draftStats.expenseMinor)}
                </span>
              )}
            </div>

            {/* Quick Add for Selected Date */}
            <button
              type="button"
              onClick={() => {
                onClose();
                onQuickAddForDate(draftDate);
              }}
              className="mt-3.5 w-full h-11 rounded-[14px] gradient-btn text-white font-bold text-[13px] flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus size={16} />
              Add Entry for {formatReadableDate(draftDate)}
            </button>
            </div>
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
