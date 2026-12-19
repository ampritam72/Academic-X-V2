/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo } from 'react';
import {
  ChevronLeft,
  Search,
  X,
  RotateCcw,
  SlidersHorizontal,
  ArrowUpDown,
} from 'lucide-react';
import {
  CATEGORY_META,
  EMPTY_SPENDING_FILTERS,
  EXPENSE_CATEGORY_ORDER,
  INCOME_CATEGORY_ORDER,
  PAYMENT_METHOD_META,
  PAYMENT_METHOD_ORDER,
  type PaymentMethodId,
  type SpendingCategoryId,
  type SpendingFilterState,
  type SpendingSortOption,
  type SpendingTransaction,
} from '../../types/spending';
import {
  countActiveFilters,
  filterAndSortTransactions,
  formatBDT,
} from '../../utils/spendingMath';
import { formatReadableDate, formatTime12h } from '../../utils/calendarDateUtils';
import { PaymentMethodIcon, SpendingCategoryIcon } from './SpendingCategoryIcon';

interface SpendingSearchFilterViewProps {
  transactions: SpendingTransaction[];
  filters: SpendingFilterState;
  enableIncomeTracking: boolean;
  onChangeFilters: (next: SpendingFilterState) => void;
  onSelectTransaction: (tx: SpendingTransaction) => void;
  onBack: () => void;
}

export function SpendingSearchFilterView({
  transactions,
  filters,
  enableIncomeTracking,
  onChangeFilters,
  onSelectTransaction,
  onBack,
}: SpendingSearchFilterViewProps) {
  const activeCount = useMemo(() => countActiveFilters(filters), [filters]);

  const filtered = useMemo(
    () => filterAndSortTransactions(transactions, filters),
    [transactions, filters]
  );

  const totals = useMemo(() => {
    let expenseMinor = 0;
    let incomeMinor = 0;
    for (const tx of filtered) {
      if (tx.type === 'expense') expenseMinor += tx.amountMinor;
      else incomeMinor += tx.amountMinor;
    }
    return { expenseMinor, incomeMinor };
  }, [filtered]);

  const visibleCategories: SpendingCategoryId[] = useMemo(() => {
    if (filters.type === 'expense') return EXPENSE_CATEGORY_ORDER;
    if (filters.type === 'income') return INCOME_CATEGORY_ORDER;
    return enableIncomeTracking
      ? [...EXPENSE_CATEGORY_ORDER, ...INCOME_CATEGORY_ORDER]
      : EXPENSE_CATEGORY_ORDER;
  }, [filters.type, enableIncomeTracking]);

  const toggleCategory = (catId: SpendingCategoryId) => {
    const exists = filters.categories.includes(catId);
    const categories = exists
      ? filters.categories.filter((c) => c !== catId)
      : [...filters.categories, catId];
    onChangeFilters({ ...filters, categories });
  };

  const togglePayment = (pmId: PaymentMethodId) => {
    const exists = filters.paymentMethods.includes(pmId);
    const paymentMethods = exists
      ? filters.paymentMethods.filter((p) => p !== pmId)
      : [...filters.paymentMethods, pmId];
    onChangeFilters({ ...filters, paymentMethods });
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll">
      {/* Header */}
      <header className="sticky top-0 z-30 px-4 safe-top-header pb-3 ax-brand-header text-white">
        <div className="flex items-center justify-between gap-2">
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
              <div className="flex items-center gap-2">
                <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
                  Search &amp; Filter
                </h1>
                {activeCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-white text-[#1A64F0] text-[10.5px] font-extrabold font-mono shadow-xs">
                    {activeCount}
                  </span>
                )}
              </div>
              <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
                Find specific expenses or income
              </p>
            </div>
          </div>

          {activeCount > 0 && (
            <button
              type="button"
              onClick={() => onChangeFilters(EMPTY_SPENDING_FILTERS)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[11px] bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11.5px] font-bold cursor-pointer shrink-0 transition-all"
            >
              <RotateCcw size={12} />
              Clear All
            </button>
          )}
        </div>

        {/* Search Input */}
        <div className="relative mt-3">
          <Search
            size={15}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
            placeholder="Search note, category, or payment method..."
            className="w-full h-11 rounded-[14px] bg-white dark:bg-[#0B1426] border border-white/30 dark:border-white/15 pl-10 pr-9 text-[13px] font-medium text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-slate-400 outline-none shadow-sm focus:ring-2 focus:ring-white/60"
          />
          {filters.search && (
            <button
              type="button"
              onClick={() => onChangeFilters({ ...filters, search: '' })}
              aria-label="Clear search text"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#64748B] dark:text-slate-400 cursor-pointer"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </header>

      <main className="px-4 pt-3.5 space-y-4">
        {/* Filter Controls Card */}
        <section className="ax-card rounded-[20px] p-4 space-y-4">
          {/* Type Filter & Sort */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {enableIncomeTracking ? (
              <div className="flex items-center gap-1.5">
                {(['all', 'expense', 'income'] as const).map((t) => {
                  const active = filters.type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onChangeFilters({ ...filters, type: t })}
                      className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold capitalize border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                          : 'bg-[#F8FAFF] dark:bg-[#131E3A] text-[#475569] dark:text-slate-300 border-[#E6EEF9] dark:border-[#1E2E52]'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[12px] font-bold text-[#475569] dark:text-slate-300">
                <SlidersHorizontal size={13} />
                Filter Expenses
              </span>
            )}

            <div className="inline-flex items-center gap-1.5">
              <ArrowUpDown size={13} className="text-[#64748B]" />
              <select
                aria-label="Sort transactions"
                value={filters.sortBy}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    sortBy: e.target.value as SpendingSortOption,
                  })
                }
                className="ax-input h-8 rounded-xl px-2.5 text-[11.5px] font-bold"
              >
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="highest">Highest amount</option>
                <option value="lowest">Lowest amount</option>
              </select>
            </div>
          </div>

          {/* Categories */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
              Filter by Category
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onChangeFilters({ ...filters, categories: [] })}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                  filters.categories.length === 0
                    ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                    : 'bg-[#F8FAFF] dark:bg-[#131E3A] text-[#475569] dark:text-slate-300 border-[#E6EEF9] dark:border-[#1E2E52]'
                }`}
              >
                All
              </button>
              {visibleCategories.map((catId) => {
                const meta = CATEGORY_META[catId];
                const active = filters.categories.includes(catId);
                return (
                  <button
                    key={catId}
                    type="button"
                    onClick={() => toggleCategory(catId)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                        : 'bg-[#F8FAFF] dark:bg-[#131E3A] text-[#334155] dark:text-slate-300 border-[#E6EEF9] dark:border-[#1E2E52]'
                    }`}
                  >
                    <SpendingCategoryIcon categoryId={catId} size={12} />
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Methods */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
              Filter by Payment Method
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onChangeFilters({ ...filters, paymentMethods: [] })}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                  filters.paymentMethods.length === 0
                    ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                    : 'bg-[#F8FAFF] dark:bg-[#131E3A] text-[#475569] dark:text-slate-300 border-[#E6EEF9] dark:border-[#1E2E52]'
                }`}
              >
                All
              </button>
              {PAYMENT_METHOD_ORDER.map((pmId) => {
                const pm = PAYMENT_METHOD_META[pmId];
                const active = filters.paymentMethods.includes(pmId);
                return (
                  <button
                    key={pmId}
                    type="button"
                    onClick={() => togglePayment(pmId)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                        : 'bg-[#F8FAFF] dark:bg-[#131E3A] text-[#334155] dark:text-slate-300 border-[#E6EEF9] dark:border-[#1E2E52]'
                    }`}
                  >
                    <PaymentMethodIcon method={pmId} size={12} />
                    {pm.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date Range */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                From Date
              </label>
              <input
                type="date"
                value={filters.fromDate}
                onChange={(e) => onChangeFilters({ ...filters, fromDate: e.target.value })}
                className="ax-input w-full h-10 rounded-xl px-2.5 text-[12px] font-semibold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                To Date
              </label>
              <input
                type="date"
                value={filters.toDate}
                onChange={(e) => onChangeFilters({ ...filters, toDate: e.target.value })}
                className="ax-input w-full h-10 rounded-xl px-2.5 text-[12px] font-semibold"
              />
            </div>
          </div>

          {/* Amount Range */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                Min Amount (৳)
              </label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                value={filters.minAmountMajor}
                onChange={(e) =>
                  onChangeFilters({ ...filters, minAmountMajor: e.target.value })
                }
                placeholder="0"
                className="ax-input w-full h-10 rounded-xl px-3 text-[12.5px] font-mono font-semibold"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-[#64748B] dark:text-slate-400">
                Max Amount (৳)
              </label>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                value={filters.maxAmountMajor}
                onChange={(e) =>
                  onChangeFilters({ ...filters, maxAmountMajor: e.target.value })
                }
                placeholder="Any"
                className="ax-input w-full h-10 rounded-xl px-3 text-[12.5px] font-mono font-semibold"
              />
            </div>
          </div>
        </section>

        {/* Filtered Summary Bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-[16px] bg-[#EBF3FF]/90 dark:bg-[#131E3A] border-[1.5px] border-[#8BB8FE] dark:border-[#2563EB] shadow-[0_4px_14px_-4px_rgba(26,100,240,0.2)]">
          <span className="text-[12px] font-extrabold text-[#0F172A] dark:text-white">
            {filtered.length} matching result{filtered.length === 1 ? '' : 's'}
          </span>
          <div className="flex items-center gap-2.5 text-[12px] font-extrabold font-mono tabular-nums">
            <span className="text-[#1A64F0] dark:text-[#60A5FA]">
              -{formatBDT(totals.expenseMinor)}
            </span>
            {enableIncomeTracking && totals.incomeMinor > 0 && (
              <span className="text-emerald-600 dark:text-emerald-400">
                +{formatBDT(totals.incomeMinor)}
              </span>
            )}
          </div>
        </div>

        {/* Filtered Transaction List */}
        {filtered.length === 0 ? (
          <div className="ax-card rounded-[20px] p-8 text-center space-y-2">
            <p className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
              No matching transactions
            </p>
            <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400">
              Try adjusting your search keywords, date range, or category filters.
            </p>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={() => onChangeFilters(EMPTY_SPENDING_FILTERS)}
                className="mt-2 px-4 py-2 rounded-xl bg-[#1A64F0] text-white text-[12px] font-bold cursor-pointer"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((tx) => {
              const cat = CATEGORY_META[tx.categoryId];
              const pm = PAYMENT_METHOD_META[tx.paymentMethod];
              const isIncome = tx.type === 'income';
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => onSelectTransaction(tx)}
                  className="w-full ax-card rounded-[18px] p-3.5 flex items-center justify-between gap-3 text-left hover:border-[#1A64F0]/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0 ${cat.softBgClass}`}
                    >
                      <SpendingCategoryIcon categoryId={tx.categoryId} size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate">
                        {tx.note || cat.label}
                      </p>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                        {cat.shortLabel} · {pm.label} · {formatReadableDate(tx.transactionDate)} ·{' '}
                        {formatTime12h(tx.transactionTime)}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[13.5px] font-extrabold font-mono tabular-nums shrink-0 ${
                      isIncome
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#0F172A] dark:text-white'
                    }`}
                  >
                    {isIncome ? '+' : '-'}
                    {formatBDT(tx.amountMinor)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
