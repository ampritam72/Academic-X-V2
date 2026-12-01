/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  TrendingUp,
  TrendingDown,
  BarChart3,
  Trophy,
  CalendarDays,
  CreditCard,
  Lightbulb,
  ChevronRight,
  PieChart as PieChartIcon,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import { formatBDT } from '../../utils/spendingMath';
import { formatMonthYear, formatReadableDate } from '../../utils/calendarDateUtils';
import {
  CATEGORY_META,
  PAYMENT_METHOD_META,
  type ExpenseCategoryId,
  type MonthlyAnalyticsSummary,
} from '../../types/spending';
import { SpendingCategoryIcon } from './SpendingCategoryIcon';

interface MonthlyAnalyticsViewProps {
  analytics: MonthlyAnalyticsSummary;
  selectedDate: string;
  enableIncomeTracking: boolean;
  onSelectCategory: (categoryId: ExpenseCategoryId) => void;
  onJumpToDay: (dateStr: string) => void;
  onOpenReport: () => void;
}

export function MonthlyAnalyticsView({
  analytics,
  selectedDate,
  enableIncomeTracking,
  onSelectCategory,
  onJumpToDay,
  onOpenReport,
}: MonthlyAnalyticsViewProps) {
  const prefersReduced = useReducedMotion();
  const [activeBarDay, setActiveBarDay] = useState<number | null>(null);

  const {
    year,
    month,
    totalExpenseMinor,
    totalIncomeMinor,
    netCashFlowMinor,
    budget,
    categoryBreakdown,
    dailySeries,
    averageDailySpendMinor,
    elapsedDays,
    highestCategory,
    busiestDay,
    mostUsedPaymentMethod,
    comparison,
    contextualTip,
  } = analytics;

  // Compute SVG Donut arcs cleanly
  const donutSize = 144;
  const donutStroke = 20;
  const donutRadius = (donutSize - donutStroke) / 2;
  const donutCircumference = 2 * Math.PI * donutRadius;

  const donutSegments = useMemo(() => {
    let offset = 0;
    return categoryBreakdown.map((item) => {
      const length = (donutCircumference * Math.max(0, item.percentage)) / 100;
      const seg = {
        ...item,
        dashArray: `${Math.max(0, length - 1.5)} ${donutCircumference}`,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    });
  }, [categoryBreakdown, donutCircumference]);

  const maxDailyExpenseMinor = useMemo(() => {
    return dailySeries.reduce((max, d) => (d.expenseMinor > max ? d.expenseMinor : max), 0);
  }, [dailySeries]);

  const inspectedBar = useMemo(() => {
    if (activeBarDay !== null) {
      return dailySeries.find((d) => d.day === activeBarDay) || null;
    }
    return busiestDay || null;
  }, [activeBarDay, dailySeries, busiestDay]);

  const monthLabel = formatMonthYear(year, month);

  return (
    <div className="space-y-4">
      {/* 1. Monthly Overview Financial Summary */}
      <section className="ax-card rounded-[22px] p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
              Monthly Overview
            </h3>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              {monthLabel} summary
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenReport}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold hover:opacity-90 cursor-pointer"
          >
            PDF Report
            <ArrowUpRight size={13} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-[14px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
              Spent
            </p>
            <p className="text-[13.5px] font-extrabold font-mono tabular-nums text-[#1A64F0] dark:text-[#60A5FA] mt-1 truncate">
              {formatBDT(totalExpenseMinor)}
            </p>
          </div>

          <div className="rounded-[14px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
              Budget
            </p>
            <p className="text-[13.5px] font-extrabold font-mono tabular-nums text-[#0F172A] dark:text-white mt-1 truncate">
              {budget.budgetMinor > 0 ? formatBDT(budget.budgetMinor) : 'Not set'}
            </p>
          </div>

          <div className="rounded-[14px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] p-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
              {budget.status === 'exceeded' ? 'Exceeded' : 'Remaining'}
            </p>
            <p
              className={`text-[13.5px] font-extrabold font-mono tabular-nums mt-1 truncate ${
                budget.budgetMinor <= 0
                  ? 'text-[#64748B] dark:text-slate-400'
                  : budget.status === 'exceeded'
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {budget.budgetMinor <= 0
                ? '—'
                : budget.status === 'exceeded'
                ? `+${formatBDT(budget.exceededMinor)}`
                : formatBDT(budget.remainingMinor)}
            </p>
          </div>
        </div>

        {/* Income & Net Cash Flow (clearly distinct from Remaining Budget) */}
        {enableIncomeTracking && (
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="rounded-[14px] bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/25 p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  Total Income
                </p>
                <p className="text-[13.5px] font-extrabold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5 truncate">
                  {formatBDT(totalIncomeMinor, { showSign: true })}
                </p>
              </div>
              <TrendingUp size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>

            <div
              className={`rounded-[14px] border p-2.5 flex items-center justify-between gap-2 ${
                netCashFlowMinor >= 0
                  ? 'bg-sky-50/70 dark:bg-sky-500/10 border-sky-200/70 dark:border-sky-500/25'
                  : 'bg-rose-50/70 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/25'
              }`}
            >
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#475569] dark:text-slate-300">
                  Net Cash Flow
                </p>
                <p
                  className={`text-[13.5px] font-extrabold font-mono tabular-nums mt-0.5 truncate ${
                    netCashFlowMinor >= 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-rose-600 dark:text-rose-300'
                  }`}
                >
                  {formatBDT(netCashFlowMinor, { showSign: true })}
                </p>
              </div>
              {netCashFlowMinor >= 0 ? (
                <TrendingUp size={16} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <TrendingDown size={16} className="text-rose-600 dark:text-rose-400 shrink-0" />
              )}
            </div>
          </div>
        )}
      </section>

      {/* 2. Spending by Category — Animated Donut + Clickable Breakdown */}
      <section className="ax-card rounded-[22px] p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
              Spending by Category
            </h3>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Tap a category to view matching entries
            </p>
          </div>
          <PieChartIcon size={17} className="text-[#1A64F0] dark:text-[#60A5FA]" />
        </div>

        {categoryBreakdown.length === 0 ? (
          <div className="py-7 text-center space-y-1.5">
            <p className="text-[13px] font-bold text-[#0F172A] dark:text-white">
              No expenses recorded in {monthLabel}
            </p>
            <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
              Category proportions will appear automatically once you log expenses.
            </p>
          </div>
        ) : (
          <>
            {/* Donut + Compact Legend Row */}
            <div className="flex items-center gap-4">
              <div
                className="relative shrink-0"
                style={{ width: donutSize, height: donutSize }}
                role="img"
                aria-label={`Category spending donut chart totaling ${formatBDT(totalExpenseMinor)}`}
              >
                <svg
                  width={donutSize}
                  height={donutSize}
                  viewBox={`0 0 ${donutSize} ${donutSize}`}
                  className="-rotate-90"
                >
                  <circle
                    cx={donutSize / 2}
                    cy={donutSize / 2}
                    r={donutRadius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth={donutStroke}
                    className="text-slate-100 dark:text-slate-800"
                  />
                  {donutSegments.map((seg) => (
                    <motion.circle
                      key={seg.categoryId}
                      cx={donutSize / 2}
                      cy={donutSize / 2}
                      r={donutRadius}
                      fill="transparent"
                      stroke={seg.hex}
                      strokeWidth={donutStroke}
                      initial={
                        prefersReduced
                          ? false
                          : { strokeDasharray: `0 ${donutCircumference}` }
                      }
                      animate={{
                        strokeDasharray: seg.dashArray,
                        strokeDashoffset: seg.dashOffset,
                      }}
                      transition={
                        prefersReduced
                          ? { duration: 0 }
                          : { duration: 0.65, ease: [0.22, 1, 0.36, 1] }
                      }
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none">
                  <span className="text-[13.5px] font-extrabold font-mono tabular-nums text-[#0F172A] dark:text-white leading-tight">
                    {formatBDT(totalExpenseMinor, { compact: totalExpenseMinor >= 10000000 })}
                  </span>
                  <span className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400 mt-0.5">
                    Total
                  </span>
                </div>
              </div>

              {/* Accessible Legend */}
              <div className="flex-1 min-w-0 space-y-1.5">
                {categoryBreakdown.slice(0, 6).map((item) => (
                  <button
                    key={item.categoryId}
                    type="button"
                    onClick={() => onSelectCategory(item.categoryId)}
                    className="w-full flex items-center justify-between gap-2 text-left hover:opacity-80 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.hex }}
                      />
                      <span className="text-[11.5px] font-semibold text-[#334155] dark:text-slate-200 truncate">
                        {item.label}
                      </span>
                    </span>
                    <span className="text-[11.5px] font-bold font-mono tabular-nums text-[#0F172A] dark:text-white shrink-0">
                      {Math.round(item.percentage)}%
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Category Horizontal Bars */}
            <div className="space-y-2 pt-2 border-t border-[#E6EEF9] dark:border-[#1E2E52]">
              {categoryBreakdown.map((item) => {
                const meta = CATEGORY_META[item.categoryId];
                return (
                  <button
                    key={item.categoryId}
                    type="button"
                    onClick={() => onSelectCategory(item.categoryId)}
                    className="w-full p-2.5 rounded-[14px] bg-[#F8FAFF] dark:bg-[#131E3A]/80 hover:bg-[#EBF3FF]/70 dark:hover:bg-[#172546] border border-[#E6EEF9] dark:border-[#1E2E52] transition-colors text-left cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ${meta.softBgClass}`}
                        >
                          <SpendingCategoryIcon categoryId={item.categoryId} size={15} />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-bold text-[#0F172A] dark:text-white truncate">
                            {item.label}
                          </p>
                          <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400">
                            {item.count} transaction{item.count === 1 ? '' : 's'} ·{' '}
                            {item.percentage.toFixed(1)}%
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[13px] font-extrabold font-mono tabular-nums text-[#0F172A] dark:text-white">
                          {formatBDT(item.amountMinor)}
                        </span>
                        <ChevronRight
                          size={14}
                          className="text-[#94A3B8] group-hover:translate-x-0.5 transition-transform"
                        />
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-[#E6EEF9] dark:bg-[#1E2E52] overflow-hidden">
                      <motion.div
                        initial={prefersReduced ? false : { width: 0 }}
                        animate={{ width: `${Math.max(2, item.percentage)}%` }}
                        transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        className="h-full rounded-full"
                        style={{ backgroundColor: item.hex }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* 3. Daily Spending Bar Chart (Every Valid Day 1..daysInMonth) */}
      <section className="ax-card rounded-[22px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
              Daily Spending ({monthLabel})
            </h3>
            <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              All {dailySeries.length} days · Tap any bar to inspect
            </p>
          </div>
          <BarChart3 size={17} className="text-[#1A64F0] dark:text-[#60A5FA]" />
        </div>

        {/* Active Day Inspection Bar */}
        {inspectedBar && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[13px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52]">
            <div className="min-w-0">
              <p className="text-[11.5px] font-bold text-[#0F172A] dark:text-white truncate">
                {formatReadableDate(inspectedBar.dateStr)}
              </p>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                Spent{' '}
                <span className="font-mono font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                  {formatBDT(inspectedBar.expenseMinor)}
                </span>{' '}
                · {inspectedBar.count} entr{inspectedBar.count === 1 ? 'y' : 'ies'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onJumpToDay(inspectedBar.dateStr)}
              className="px-2.5 py-1.5 rounded-xl bg-[#1A64F0] text-white text-[11px] font-bold shrink-0 hover:bg-[#1557D6] cursor-pointer"
            >
              View Day
            </button>
          </div>
        )}

        {/* Bar Chart Canvas */}
        <div
          className="pt-2 pb-1 overflow-x-auto no-scrollbar"
          role="img"
          aria-label={`Daily spending bar chart for ${monthLabel}`}
        >
          <div className="min-w-[340px] flex items-end justify-between gap-[3px] h-[116px] px-0.5">
            {dailySeries.map((bar) => {
              const heightPct =
                maxDailyExpenseMinor > 0 && bar.expenseMinor > 0
                  ? Math.max(8, (bar.expenseMinor / maxDailyExpenseMinor) * 100)
                  : 0;
              const isSelected = bar.dateStr === selectedDate;
              const isInspected = inspectedBar?.day === bar.day;
              const showLabel =
                bar.day === 1 ||
                bar.day % 5 === 0 ||
                bar.day === dailySeries.length;

              return (
                <button
                  key={bar.day}
                  type="button"
                  onClick={() => setActiveBarDay(bar.day)}
                  aria-label={`${formatReadableDate(bar.dateStr)}: ${formatBDT(bar.expenseMinor)}`}
                  className="flex-1 h-full flex flex-col items-center justify-end group cursor-pointer focus:outline-none"
                >
                  <div className="w-full flex-1 flex items-end justify-center pb-1">
                    {heightPct > 0 ? (
                      <motion.div
                        initial={prefersReduced ? false : { height: 0 }}
                        animate={{ height: `${heightPct}%` }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                        className={`w-full max-w-[10px] rounded-t-[4px] transition-colors ${
                          isInspected
                            ? 'bg-[#1A64F0] dark:bg-[#60A5FA]'
                            : isSelected
                            ? 'bg-indigo-500 dark:bg-indigo-400'
                            : 'bg-[#60A5FA]/80 dark:bg-[#3B82F6]/65 group-hover:bg-[#1A64F0]'
                        }`}
                      />
                    ) : (
                      <div
                        className={`w-full max-w-[10px] h-[3px] rounded-full ${
                          isInspected
                            ? 'bg-[#1A64F0]'
                            : 'bg-slate-200 dark:bg-slate-700/80'
                        }`}
                      />
                    )}
                  </div>
                  <span
                    className={`text-[9px] font-mono tabular-nums leading-none h-3 ${
                      isInspected
                        ? 'font-extrabold text-[#1A64F0] dark:text-[#60A5FA]'
                        : showLabel
                        ? 'font-semibold text-[#64748B] dark:text-slate-400'
                        : 'text-transparent'
                    }`}
                  >
                    {bar.day}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. Smart Insights */}
      <section className="ax-card rounded-[22px] p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Sparkles size={16} className="text-[#1A64F0] dark:text-[#60A5FA]" />
          <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
            Smart Insights
          </h3>
        </div>

        <div className="space-y-2.5">
          {/* Daily Average */}
          <div className="flex items-center gap-3 p-3 rounded-[16px] bg-blue-50/75 dark:bg-blue-500/10 border border-blue-200/70 dark:border-blue-500/20">
            <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-500/20 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
              <BarChart3 size={17} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-blue-700/80 dark:text-blue-300">
                Daily Average
              </p>
              <p className="text-[13.5px] font-extrabold font-mono tabular-nums text-[#0F172A] dark:text-white">
                {formatBDT(averageDailySpendMinor)} / day
              </p>
              <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400">
                Averaged over {elapsedDays} elapsed day{elapsedDays === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          {/* Highest Spending Category */}
          <div className="flex items-center gap-3 p-3 rounded-[16px] bg-amber-50/75 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/20">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Trophy size={17} />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-amber-700/85 dark:text-amber-300">
                Highest Spending Category
              </p>
              {highestCategory ? (
                <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate">
                  {highestCategory.label}{' '}
                  <span className="font-mono tabular-nums">
                    ({formatBDT(highestCategory.amountMinor)} · {Math.round(highestCategory.percentage)}%)
                  </span>
                </p>
              ) : (
                <p className="text-[12px] font-semibold text-[#64748B] dark:text-slate-400">
                  No expenses logged yet
                </p>
              )}
            </div>
          </div>

          {/* Busiest Day */}
          <div className="flex items-center gap-3 p-3 rounded-[16px] bg-violet-50/75 dark:bg-violet-500/10 border border-violet-200/70 dark:border-violet-500/20">
            <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-500/20 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0">
              <CalendarDays size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-violet-700/85 dark:text-violet-300">
                Busiest Day
              </p>
              {busiestDay ? (
                <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate">
                  {formatReadableDate(busiestDay.dateStr)}{' '}
                  <span className="font-mono tabular-nums">
                    ({formatBDT(busiestDay.expenseMinor)})
                  </span>
                </p>
              ) : (
                <p className="text-[12px] font-semibold text-[#64748B] dark:text-slate-400">
                  No peak spending day yet
                </p>
              )}
            </div>
          </div>

          {/* Fair Month-over-Month Comparison */}
          <div
            className={`flex items-center gap-3 p-3 rounded-[16px] border ${
              comparison.deltaMinor > 0
                ? 'bg-rose-50/75 dark:bg-rose-500/10 border-rose-200/70 dark:border-rose-500/20'
                : 'bg-emerald-50/75 dark:bg-emerald-500/10 border-emerald-200/70 dark:border-emerald-500/20'
            }`}
          >
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                comparison.deltaMinor > 0
                  ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-300'
                  : 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
              }`}
            >
              {comparison.deltaMinor > 0 ? <TrendingUp size={17} /> : <TrendingDown size={17} />}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#475569] dark:text-slate-300">
                vs. Last Month
              </p>
              {comparison.previousPeriodMinor <= 0 && comparison.currentPeriodMinor <= 0 ? (
                <p className="text-[12px] font-semibold text-[#64748B] dark:text-slate-400">
                  Not enough history to compare yet
                </p>
              ) : comparison.deltaPct === null ? (
                <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white">
                  {formatBDT(comparison.currentPeriodMinor)} spent (৳ 0 in prior period)
                </p>
              ) : (
                <p
                  className={`text-[13px] font-extrabold font-mono tabular-nums ${
                    comparison.deltaMinor > 0
                      ? 'text-rose-600 dark:text-rose-300'
                      : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {comparison.deltaPct >= 0 ? '+' : ''}
                  {Math.round(comparison.deltaPct)}%{' '}
                  {comparison.deltaMinor > 0 ? 'higher' : 'lower'}
                </p>
              )}
              <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 mt-0.5">
                {comparison.periodLabel} ·{' '}
                <span className="font-mono">
                  {formatBDT(comparison.previousPeriodMinor)} → {formatBDT(comparison.currentPeriodMinor)}
                </span>
              </p>
            </div>
          </div>

          {/* Most Used Payment Method */}
          {mostUsedPaymentMethod && (
            <div className="flex items-center gap-3 p-3 rounded-[16px] bg-slate-50 dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52]">
              <div className="w-9 h-9 rounded-xl bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                <CreditCard size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                  Most Used Payment Method
                </p>
                <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
                  {PAYMENT_METHOD_META[mostUsedPaymentMethod.method].label}{' '}
                  <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
                    ({mostUsedPaymentMethod.count}x · {formatBDT(mostUsedPaymentMethod.totalMinor)})
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* Contextual Tip */}
          <div className="flex items-start gap-3 p-3.5 rounded-[16px] bg-[#EBF3FF]/80 dark:bg-[#1A64F0]/15 border border-[#D4E4FC] dark:border-[#1A64F0]/30">
            <div className="w-8 h-8 rounded-xl bg-[#1A64F0] text-white flex items-center justify-center shrink-0 mt-0.5">
              <Lightbulb size={15} />
            </div>
            <div className="min-w-0">
              <p className="text-[11.5px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA]">
                Tip for you
              </p>
              <p className="text-[12px] font-medium text-[#334155] dark:text-slate-200 leading-relaxed mt-0.5">
                {contextualTip}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
