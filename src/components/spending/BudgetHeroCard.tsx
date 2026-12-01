/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { CalendarClock, AlertTriangle, Settings2, CheckCircle2 } from 'lucide-react';
import { RadialGauge } from '../InteractivePrimitives';
import { formatBDT } from '../../utils/spendingMath';
import { formatMonthYear } from '../../utils/calendarDateUtils';
import type { MonthlyAnalyticsSummary } from '../../types/spending';

interface BudgetHeroCardProps {
  analytics: MonthlyAnalyticsSummary;
  onConfigureBudget: () => void;
}

export function BudgetHeroCard({ analytics, onConfigureBudget }: BudgetHeroCardProps) {
  const { budget, year, month } = analytics;
  const hasBudget = budget.budgetMinor > 0;
  const clampedPct = hasBudget ? Math.min(100, Math.max(0, budget.utilizationPct)) : 0;
  const roundedPct = Math.round(budget.utilizationPct);

  const ringColors =
    budget.status === 'exceeded' || budget.status === 'danger'
      ? { from: '#FB7185', to: '#F43F5E' }
      : budget.status === 'warning'
      ? { from: '#FCD34D', to: '#F59E0B' }
      : { from: '#34D399', to: '#10B981' };

  return (
    <section
      aria-label="Monthly budget overview"
      className="ax-hero-blue rounded-[24px] p-5 text-white relative overflow-hidden"
    >
      {/* Subtle Architectural Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full bg-white/10 blur-2xl"
      />

      <div className="relative z-10 flex items-center gap-4">
        {/* Left: Animated Radial Progress Indicator */}
        <RadialGauge
          progress={hasBudget ? clampedPct : 0}
          size={92}
          strokeWidth={8}
          trackClassName="text-white/20"
          fromColor={hasBudget ? ringColors.from : '#93C5FD'}
          toColor={hasBudget ? ringColors.to : '#60A5FA'}
        >
          <div className="flex flex-col items-center justify-center text-center leading-none">
            {hasBudget ? (
              <>
                <span className="text-[19px] font-extrabold font-mono tabular-nums tracking-tight text-white">
                  {roundedPct}%
                </span>
                <span className="text-[10px] font-semibold text-blue-100/90 mt-0.5">
                  {budget.status === 'exceeded' ? 'Over' : 'Used'}
                </span>
              </>
            ) : (
              <>
                <span className="text-[11px] font-extrabold text-white">No Cap</span>
                <span className="text-[9.5px] font-medium text-blue-100/80 mt-0.5">Budget</span>
              </>
            )}
          </div>
        </RadialGauge>

        {/* Right: Structured Financial Figures */}
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-blue-100/90 tracking-tight truncate">
              {formatMonthYear(year, month)}
            </span>
            <button
              type="button"
              onClick={onConfigureBudget}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[10.5px] font-bold text-white transition-colors cursor-pointer shrink-0"
            >
              <Settings2 size={11} />
              {hasBudget ? 'Edit' : 'Set Budget'}
            </button>
          </div>

          <div className="space-y-1.5 text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-blue-100/80 font-medium">Spent</span>
              <span className="font-extrabold font-mono tabular-nums text-[15px] text-white">
                {formatBDT(budget.spentMinor)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-blue-100/80 font-medium">Budget</span>
              <span className="font-bold font-mono tabular-nums text-white/95">
                {hasBudget ? formatBDT(budget.budgetMinor) : 'Not set'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/15">
              {budget.status === 'exceeded' ? (
                <>
                  <span className="text-rose-200 font-bold inline-flex items-center gap-1">
                    <AlertTriangle size={12} />
                    Exceeded
                  </span>
                  <span className="font-extrabold font-mono tabular-nums text-rose-200">
                    +{formatBDT(budget.exceededMinor)}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-blue-100/80 font-medium">Remaining</span>
                  <span
                    className={`font-extrabold font-mono tabular-nums ${
                      hasBudget ? 'text-emerald-200' : 'text-blue-100/75'
                    }`}
                  >
                    {hasBudget ? formatBDT(budget.remainingMinor) : '—'}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Status Strip: Remaining Days & Safe Daily Limit */}
      <div className="relative z-10 mt-4 pt-3 border-t border-white/15">
        {!hasBudget ? (
          <button
            type="button"
            onClick={onConfigureBudget}
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 transition-colors text-left cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <CalendarClock size={15} className="text-blue-100 shrink-0" />
              <span className="text-[11.5px] font-semibold text-white/95 truncate">
                Set a monthly budget to unlock safe daily limits
              </span>
            </div>
            <span className="text-[11px] font-extrabold text-white shrink-0">Configure →</span>
          </button>
        ) : budget.status === 'exceeded' ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/30 border border-rose-300/35">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle size={15} className="text-rose-100 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11.5px] font-extrabold text-white leading-tight">
                  Monthly budget exceeded by {formatBDT(budget.exceededMinor)}
                </p>
                <p className="text-[10.5px] font-medium text-rose-100/90 mt-0.5">
                  {budget.remainingDaysInMonth > 0
                    ? `${budget.remainingDaysInMonth} day${budget.remainingDaysInMonth === 1 ? '' : 's'} left · Safe daily limit: ৳ 0/day`
                    : 'Month ended over budget'}
                </p>
              </div>
            </div>
          </div>
        ) : budget.remainingDaysInMonth > 0 ? (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/12">
            <div className="flex items-center gap-2 min-w-0">
              <CalendarClock size={15} className="text-blue-100 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11.5px] font-bold text-white leading-tight">
                  {budget.remainingDaysInMonth} day{budget.remainingDaysInMonth === 1 ? '' : 's'} left
                </p>
                <p className="text-[10.5px] font-medium text-blue-100/90 mt-0.5">
                  Safe daily limit:{' '}
                  <span className="font-extrabold font-mono text-white">
                    {formatBDT(budget.safeDailyLimitMinor)}/day
                  </span>
                </p>
              </div>
            </div>
            {budget.status === 'safe' && (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-emerald-400/20 text-emerald-100 shrink-0">
                <CheckCircle2 size={11} />
                On track
              </span>
            )}
            {budget.status === 'warning' && (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-amber-400/25 text-amber-100 shrink-0">
                Watch pace
              </span>
            )}
            {budget.status === 'danger' && (
              <span className="inline-flex items-center gap-1 text-[10.5px] font-bold px-2 py-0.5 rounded-md bg-rose-500/35 text-rose-100 shrink-0">
                Near limit
              </span>
            )}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/12">
            <span className="text-[11.5px] font-semibold text-blue-100/95">
              Completed month · Finished with {formatBDT(budget.remainingMinor)} under budget
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
