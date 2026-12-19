/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  Download,
  Loader2,
  CheckCircle2,
  FileText,
  GraduationCap,
  AlertCircle,
} from 'lucide-react';
import {
  PAYMENT_METHOD_META,
  type MonthlyAnalyticsSummary,
  type SpendingTransaction,
} from '../../types/spending';
import { formatBDT } from '../../utils/spendingMath';
import { formatMonthYear, formatReadableDate } from '../../utils/calendarDateUtils';
import { generateSpendingReportPDF } from '../../utils/spendingPdfGenerator';
import { showToast } from '../Toast';

interface MonthlyReportViewProps {
  analytics: MonthlyAnalyticsSummary;
  monthTransactions: SpendingTransaction[];
  studentName: string;
  enableIncomeTracking: boolean;
  onBack: () => void;
}

export function MonthlyReportView({
  analytics,
  monthTransactions,
  studentName,
  enableIncomeTracking,
  onBack,
}: MonthlyReportViewProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const monthLabel = formatMonthYear(analytics.year, analytics.month);

  // Donut preview arcs
  const size = 112;
  const stroke = 16;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    let offset = 0;
    return analytics.categoryBreakdown.map((item) => {
      const len = (circumference * Math.max(0, item.percentage)) / 100;
      const seg = {
        ...item,
        dashArray: `${Math.max(0, len - 1.2)} ${circumference}`,
        dashOffset: -offset,
      };
      offset += len;
      return seg;
    });
  }, [analytics.categoryBreakdown, circumference]);

  const handleDownloadPDF = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportError(null);
    try {
      const fileName = await generateSpendingReportPDF(
        analytics,
        monthTransactions,
        studentName,
        enableIncomeTracking
      );
      showToast(`Report downloaded: ${fileName}`, 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to generate PDF report right now.';
      setExportError(msg);
      showToast(msg, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll">
      {/* Header */}
      <header className="sticky top-0 z-30 px-4 safe-top-header pb-3 ax-brand-header text-white flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Spending Tracker"
            className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer shrink-0"
          >
            <ChevronLeft size={19} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Monthly Report
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              {monthLabel} · A4 PDF Preview
            </p>
          </div>
        </div>
        <div className="w-10 h-10 rounded-[13px] bg-white/15 border border-white/25 flex items-center justify-center text-white shrink-0">
          <FileText size={18} />
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4">
        {/* Document Preview Card */}
        <article className="ax-card rounded-[24px] p-5 space-y-5">
          {/* Document Brand Header */}
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E6EEF9] dark:border-[#1E2E52]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#1A64F0] text-white flex items-center justify-center shrink-0">
                <GraduationCap size={19} />
              </div>
              <div>
                <p className="text-[15px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
                  Academic X
                </p>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  {studentName || 'Student Account'}
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white">
                Spending Report
              </p>
              <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA]">
                {monthLabel}
              </p>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-[14px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] p-2.5">
              <p className="text-[10px] font-bold text-[#64748B] dark:text-slate-400">
                Total Spent
              </p>
              <p className="text-[13px] font-extrabold font-mono text-[#1A64F0] dark:text-[#60A5FA] mt-1 truncate">
                {formatBDT(analytics.totalExpenseMinor)}
              </p>
            </div>
            <div className="rounded-[14px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] p-2.5">
              <p className="text-[10px] font-bold text-[#64748B] dark:text-slate-400">Budget</p>
              <p className="text-[13px] font-extrabold font-mono text-[#0F172A] dark:text-white mt-1 truncate">
                {analytics.budget.budgetMinor > 0
                  ? formatBDT(analytics.budget.budgetMinor)
                  : 'Not set'}
              </p>
            </div>
            <div className="rounded-[14px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] p-2.5">
              <p className="text-[10px] font-bold text-[#64748B] dark:text-slate-400">
                {analytics.budget.status === 'exceeded' ? 'Exceeded' : 'Remaining'}
              </p>
              <p
                className={`text-[13px] font-extrabold font-mono mt-1 truncate ${
                  analytics.budget.budgetMinor <= 0
                    ? 'text-[#64748B]'
                    : analytics.budget.status === 'exceeded'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {analytics.budget.budgetMinor <= 0
                  ? '—'
                  : analytics.budget.status === 'exceeded'
                  ? `+${formatBDT(analytics.budget.exceededMinor)}`
                  : formatBDT(analytics.budget.remainingMinor)}
              </p>
            </div>
          </div>

          {enableIncomeTracking && (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-[13px] bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/70 dark:border-emerald-500/20 px-3 py-2 flex items-center justify-between">
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  Income
                </span>
                <span className="text-[12.5px] font-extrabold font-mono text-emerald-700 dark:text-emerald-300">
                  {formatBDT(analytics.totalIncomeMinor, { showSign: true })}
                </span>
              </div>
              <div className="rounded-[13px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] px-3 py-2 flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#475569] dark:text-slate-300">
                  Net Flow
                </span>
                <span
                  className={`text-[12.5px] font-extrabold font-mono ${
                    analytics.netCashFlowMinor >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatBDT(analytics.netCashFlowMinor, { showSign: true })}
                </span>
              </div>
            </div>
          )}

          {/* Category Breakdown Preview */}
          <div className="space-y-3">
            <h2 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
              Spending by Category
            </h2>
            {analytics.categoryBreakdown.length === 0 ? (
              <p className="text-[12px] text-[#64748B] dark:text-slate-400">
                No expenses recorded for {monthLabel}.
              </p>
            ) : (
              <div className="flex items-center gap-4">
                <svg
                  width={size}
                  height={size}
                  viewBox={`0 0 ${size} ${size}`}
                  className="-rotate-90 shrink-0"
                >
                  <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="transparent"
                    stroke="currentColor"
                    strokeWidth={stroke}
                    className="text-slate-100 dark:text-slate-800"
                  />
                  {segments.map((seg) => (
                    <circle
                      key={seg.categoryId}
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="transparent"
                      stroke={seg.hex}
                      strokeWidth={stroke}
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                    />
                  ))}
                </svg>

                <div className="flex-1 min-w-0 space-y-1.5">
                  {analytics.categoryBreakdown.map((item) => (
                    <div
                      key={item.categoryId}
                      className="flex items-center justify-between gap-2 text-[11.5px]"
                    >
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: item.hex }}
                        />
                        <span className="font-semibold text-[#334155] dark:text-slate-200 truncate">
                          {item.label}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#0F172A] dark:text-white shrink-0">
                        {Math.round(item.percentage)}% ({formatBDT(item.amountMinor)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Key Insights Preview */}
          <div className="space-y-2 pt-3 border-t border-[#E6EEF9] dark:border-[#1E2E52]">
            <h2 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
              Key Insights
            </h2>
            <ul className="space-y-1.5 text-[12px] font-medium text-[#334155] dark:text-slate-300">
              <li className="flex items-start gap-2">
                <CheckCircle2 size={14} className="text-[#1A64F0] shrink-0 mt-0.5" />
                <span>
                  Daily Average: <strong>{formatBDT(analytics.averageDailySpendMinor)}/day</strong>{' '}
                  ({analytics.elapsedDays} elapsed days)
                </span>
              </li>
              {analytics.highestCategory && (
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={14} className="text-[#1A64F0] shrink-0 mt-0.5" />
                  <span>
                    Highest Category: <strong>{analytics.highestCategory.label}</strong> (
                    {formatBDT(analytics.highestCategory.amountMinor)})
                  </span>
                </li>
              )}
              {analytics.busiestDay && (
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={14} className="text-[#1A64F0] shrink-0 mt-0.5" />
                  <span>
                    Busiest Day:{' '}
                    <strong>{formatReadableDate(analytics.busiestDay.dateStr)}</strong> (
                    {formatBDT(analytics.busiestDay.expenseMinor)})
                  </span>
                </li>
              )}
              {analytics.mostUsedPaymentMethod && (
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={14} className="text-[#1A64F0] shrink-0 mt-0.5" />
                  <span>
                    Top Payment Method:{' '}
                    <strong>
                      {PAYMENT_METHOD_META[analytics.mostUsedPaymentMethod.method].label}
                    </strong>{' '}
                    ({analytics.mostUsedPaymentMethod.count} entries)
                  </span>
                </li>
              )}
              <li className="flex items-start gap-2">
                <CheckCircle2 size={14} className="text-[#1A64F0] shrink-0 mt-0.5" />
                <span>
                  Included History:{' '}
                  <strong>
                    {monthTransactions.length} transaction
                    {monthTransactions.length === 1 ? '' : 's'}
                  </strong>{' '}
                  paginated cleanly on A4
                </span>
              </li>
            </ul>
          </div>
        </article>

        {exportError && (
          <div className="p-3.5 rounded-[16px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center gap-2 text-rose-700 dark:text-rose-200 text-[12px] font-semibold">
            <AlertCircle size={16} className="shrink-0" />
            <span>{exportError}</span>
          </div>
        )}

        {/* Download PDF CTA */}
        <button
          type="button"
          onClick={handleDownloadPDF}
          disabled={isExporting}
          className="w-full h-12 rounded-[16px] bg-[#1A64F0] hover:bg-[#1557D6] text-white text-[14px] font-extrabold flex items-center justify-center gap-2 shadow-[0_10px_22px_-6px_rgba(26,100,240,0.55)] transition-all cursor-pointer disabled:opacity-65"
        >
          {isExporting ? (
            <>
              <Loader2 size={17} className="animate-spin" />
              <span>Generating PDF...</span>
            </>
          ) : (
            <>
              <Download size={17} />
              <span>Download PDF Report</span>
            </>
          )}
        </button>

        <p className="text-center text-[11px] font-medium text-[#64748B] dark:text-slate-400">
          File saves as Academic-X-Spending-Report-{analytics.monthKey}.pdf
        </p>
      </main>
    </div>
  );
}
