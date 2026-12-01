/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, useReducedMotion } from 'motion/react';
import { Wallet, ChevronRight, TrendingUp, AlertTriangle } from 'lucide-react';
import { useSpending } from '../../context/SpendingContext';
import { formatBDT } from '../../utils/spendingMath';
import { formatShortMonthYear } from '../../utils/calendarDateUtils';
import { TapRippleButton } from '../InteractivePrimitives';
import { SkeletonBone } from '../SkeletonLoaders';

interface ToolsSpendingCardProps {
  onOpen: () => void;
}

export function ToolsSpendingCard({ onOpen }: ToolsSpendingCardProps) {
  const { currentMonthAnalytics, isLoading } = useSpending();
  const prefersReduced = useReducedMotion();

  const { budget, totalExpenseMinor, year, month } = currentMonthAnalytics;
  const hasBudget = budget.budgetMinor > 0;
  const clampedPct = hasBudget ? Math.min(100, Math.max(0, budget.utilizationPct)) : 0;
  const displayPct = Math.round(budget.utilizationPct);

  const statusColor =
    budget.status === 'exceeded' || budget.status === 'danger'
      ? {
          bar: 'bg-rose-500',
          badge: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200/80 dark:border-rose-500/30',
        }
      : budget.status === 'warning'
      ? {
          bar: 'bg-amber-500',
          badge: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30',
        }
      : {
          bar: 'bg-emerald-500',
          badge: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30',
        };

  return (
    <TapRippleButton
      whileTapScale={0.98}
      onClick={onOpen}
      aria-label="Open Spending Tracker"
      className="w-full clay-glass clay-hover rounded-[22px] p-4 text-left border border-[#D4E4FC] dark:border-[#1E2E52] transition-all group"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-[15px] bg-gradient-to-br from-[#2D7CFF] via-[#1A64F0] to-[#1549C8] text-white clay-icon-well flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
            <Wallet size={20} strokeWidth={2.2} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-tight truncate">
                Spending Tracker
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
                {formatShortMonthYear(year, month)}
              </span>
            </div>
            <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
              Track your daily and monthly expenses
            </p>
          </div>
        </div>
        <div className="w-8 h-8 rounded-full bg-[#F1F5FF] dark:bg-[#172546] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] shrink-0 group-hover:translate-x-0.5 transition-transform">
          <ChevronRight size={17} />
        </div>
      </div>

      {/* Live Financial Progress Strip */}
      <div className="mt-3.5 pt-3 border-t border-[#E6EEF9] dark:border-[#1E2E52]">
        {isLoading ? (
          <div className="space-y-2">
            <div className="flex justify-between">
              <SkeletonBone className="h-4 w-28 rounded-md" />
              <SkeletonBone className="h-4 w-12 rounded-md" />
            </div>
            <SkeletonBone className="h-2 w-full rounded-full" />
          </div>
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <div className="flex items-baseline gap-1.5 min-w-0">
                <span className="text-[15.5px] font-extrabold font-mono tabular-nums text-[#0F172A] dark:text-white">
                  {formatBDT(totalExpenseMinor)}
                </span>
                {hasBudget ? (
                  <span className="text-[11.5px] font-semibold font-mono tabular-nums text-[#64748B] dark:text-slate-400 truncate">
                    / {formatBDT(budget.budgetMinor)}
                  </span>
                ) : (
                  <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                    spent · No budget set
                  </span>
                )}
              </div>

              {hasBudget ? (
                <span
                  className={`inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-md border shrink-0 font-mono tabular-nums ${statusColor.badge}`}
                >
                  {budget.status === 'exceeded' && <AlertTriangle size={11} />}
                  {displayPct}%
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
                  <TrendingUp size={12} />
                  Set budget
                </span>
              )}
            </div>

            {/* Compact Animated Progress Bar */}
            <div className="mt-2 h-2 w-full rounded-full bg-[#E6EEF9] dark:bg-[#172546] overflow-hidden">
              <motion.div
                initial={prefersReduced ? false : { width: 0 }}
                animate={{
                  width: hasBudget
                    ? `${clampedPct}%`
                    : totalExpenseMinor > 0
                    ? '18%'
                    : '0%',
                }}
                transition={
                  prefersReduced
                    ? { duration: 0 }
                    : { type: 'spring', stiffness: 120, damping: 22 }
                }
                className={`h-full rounded-full ${
                  hasBudget ? statusColor.bar : 'bg-[#1A64F0]'
                }`}
              />
            </div>
          </>
        )}
      </div>
    </TapRippleButton>
  );
}
