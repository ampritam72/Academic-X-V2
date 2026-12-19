/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Calendar as CalendarIcon,
  Settings,
  FileText,
  Plus,
  CloudOff,
  CloudUpload,
  AlertCircle,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  Wallet,
  CalendarCheck2,
  Receipt,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSpending } from '../context/SpendingContext';
import { showToast } from '../components/Toast';
import { SkeletonBone } from '../components/SkeletonLoaders';
import {
  addDays,
  formatDayHeading,
  formatMonthYear,
  formatReadableDate,
  formatTime12h,
  getDaysInMonth,
} from '../utils/calendarDateUtils';
import { formatBDT, parseMonthKey } from '../utils/spendingMath';
import {
  CATEGORY_META,
  EMPTY_SPENDING_FILTERS,
  PAYMENT_METHOD_META,
  type ExpenseCategoryId,
  type SpendingFilterState,
  type SpendingTransaction,
  type TransactionInput,
} from '../types/spending';
import { BudgetHeroCard } from '../components/spending/BudgetHeroCard';
import { MonthlyAnalyticsView } from '../components/spending/MonthlyAnalyticsView';
import { SpendingCalendarModal } from '../components/spending/SpendingCalendarModal';
import { AddTransactionSheet } from '../components/spending/AddTransactionSheet';
import { TransactionDetailSheet } from '../components/spending/TransactionDetailSheet';
import { SpendingSearchFilterView } from '../components/spending/SpendingSearchFilterView';
import { MonthlyReportView } from '../components/spending/MonthlyReportView';
import { SpendingSettingsView } from '../components/spending/SpendingSettingsView';
import { SpendingCategoryIcon } from '../components/spending/SpendingCategoryIcon';
import { SaveToDriveButton } from '../components/SaveToDriveButton';

interface SpendingTrackerScreenProps {
  onBack: () => void;
}

type ActiveSubView = 'dashboard' | 'search' | 'report' | 'settings';
type DashboardTab = 'daily' | 'monthly';

export function SpendingTrackerScreen({ onBack }: SpendingTrackerScreenProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();

  const {
    transactions,
    preferences,
    selectedMonthKey,
    selectedDate,
    todayStr,
    isLoading,
    isOnline,
    hasPendingSync,
    syncError,
    selectedMonthAnalytics,
    getDayTransactions,
    getDaySummary,
    stepSelectedMonth,
    setSelectedDate,
    stepSelectedDate,
    jumpToToday,
    addTransaction,
    editTransaction,
    removeTransaction,
    retrySync,
  } = useSpending();

  const [subView, setSubView] = useState<ActiveSubView>('dashboard');
  const [activeTab, setActiveTab] = useState<DashboardTab>('daily');
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);

  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<SpendingTransaction | null>(null);
  const [addDefaultDate, setAddDefaultDate] = useState<string>(selectedDate);
  const [detailTx, setDetailTx] = useState<SpendingTransaction | null>(null);

  const [searchFilters, setSearchFilters] = useState<SpendingFilterState>(EMPTY_SPENDING_FILTERS);

  const parsedMonth = parseMonthKey(selectedMonthKey) || { year: 2026, month: 1 };
  const monthLabel = formatMonthYear(parsedMonth.year, parsedMonth.month);

  const dayTransactions = useMemo(
    () => getDayTransactions(selectedDate),
    [getDayTransactions, selectedDate]
  );

  const daySummary = useMemo(
    () => getDaySummary(selectedDate),
    [getDaySummary, selectedDate]
  );

  const prevDaySummary = useMemo(
    () => getDaySummary(addDays(selectedDate, -1)),
    [getDaySummary, selectedDate]
  );

  const dayDeltaPct = useMemo(() => {
    if (prevDaySummary.expenseMinor <= 0) return null;
    return Math.round(
      ((daySummary.expenseMinor - prevDaySummary.expenseMinor) / prevDaySummary.expenseMinor) * 100
    );
  }, [daySummary.expenseMinor, prevDaySummary.expenseMinor]);

  const monthTransactions = useMemo(
    () => transactions.filter((t) => t.monthKey === selectedMonthKey),
    [transactions, selectedMonthKey]
  );

  const openAddModal = (targetDate?: string) => {
    setEditingTx(null);
    setAddDefaultDate(targetDate || selectedDate);
    setIsAddSheetOpen(true);
  };

  const handleSaveTransaction = async (input: TransactionInput, editingId?: string) => {
    if (editingId) {
      await editTransaction(editingId, input);
      showToast('Transaction updated.', 'success');
    } else {
      await addTransaction(input);
      showToast(
        input.type === 'income' ? 'Income recorded.' : 'Expense added.',
        'success'
      );
    }
  };

  const handleDeleteTransaction = async (txId: string) => {
    await removeTransaction(txId);
    showToast('Transaction deleted.', 'info');
  };

  const handleCategoryDrillDown = (categoryId: ExpenseCategoryId) => {
    const days = getDaysInMonth(parsedMonth.year, parsedMonth.month);
    setSearchFilters({
      ...EMPTY_SPENDING_FILTERS,
      type: 'expense',
      categories: [categoryId],
      fromDate: `${selectedMonthKey}-01`,
      toDate: `${selectedMonthKey}-${String(days).padStart(2, '0')}`,
    });
    setSubView('search');
  };

  const showOnboarding =
    !isLoading &&
    !preferences.onboardingCompleted &&
    transactions.length === 0 &&
    selectedMonthAnalytics.budget.budgetMinor === 0;

  // Sub-views (Search & Filter, Monthly Report, Budget Settings)
  if (subView === 'search') {
    return (
      <>
        <SpendingSearchFilterView
          transactions={transactions}
          filters={searchFilters}
          enableIncomeTracking={preferences.enableIncomeTracking}
          onChangeFilters={setSearchFilters}
          onSelectTransaction={(tx) => setDetailTx(tx)}
          onBack={() => setSubView('dashboard')}
        />
        <TransactionDetailSheet
          transaction={detailTx}
          onClose={() => setDetailTx(null)}
          onEdit={(tx) => {
            setDetailTx(null);
            setEditingTx(tx);
            setIsAddSheetOpen(true);
          }}
          onDelete={handleDeleteTransaction}
        />
        <AddTransactionSheet
          isOpen={isAddSheetOpen}
          editingTransaction={editingTx}
          defaultDate={addDefaultDate}
          defaultPaymentMethod={preferences.lastPaymentMethod}
          enableIncomeTracking={preferences.enableIncomeTracking}
          onClose={() => setIsAddSheetOpen(false)}
          onSave={handleSaveTransaction}
          onDelete={handleDeleteTransaction}
        />
      </>
    );
  }

  if (subView === 'report') {
    return (
      <MonthlyReportView
        analytics={selectedMonthAnalytics}
        monthTransactions={monthTransactions}
        studentName={user?.fullName || 'Student'}
        enableIncomeTracking={preferences.enableIncomeTracking}
        onBack={() => setSubView('dashboard')}
      />
    );
  }

  if (subView === 'settings') {
    return (
      <SpendingSettingsView
        onOpenReport={() => setSubView('report')}
        onBack={() => setSubView('dashboard')}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Top Sticky Academic X Brand Header */}
      <header className="sticky top-0 z-30 px-4 safe-top-header pb-3 ax-brand-header text-white">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Tools"
              className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer shrink-0"
            >
              <ChevronLeft size={19} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[18px] font-extrabold text-white tracking-tight truncate leading-tight">
                Spending Tracker
              </h1>
              <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
                Daily &amp; monthly student finance
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchFilters(EMPTY_SPENDING_FILTERS);
                setSubView('search');
              }}
              aria-label="Search and filter transactions"
              className="w-9 h-9 rounded-[11px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
            >
              <Search size={16} />
            </button>
            <button
              type="button"
              onClick={() => setSubView('report')}
              aria-label="Monthly PDF Report"
              className="w-9 h-9 rounded-[11px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
            >
              <FileText size={16} />
            </button>
            <SaveToDriveButton
              compact
              getPayload={() => {
                if (transactions.length === 0) {
                  showToast('No transactions to upload yet.', 'info');
                  return null;
                }
                return {
                  subfolder: 'Spending Tracker',
                  fileName: `AcademicX_Spending_${selectedMonthKey}.json`,
                  mimeType: 'application/json',
                  data: JSON.stringify({ month: selectedMonthKey, transactions }, null, 2),
                };
              }}
            />
            <button
              type="button"
              onClick={() => setSubView('settings')}
              aria-label="Budget settings"
              className="w-9 h-9 rounded-[11px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
            >
              <Settings size={16} />
            </button>
          </div>
        </div>

        {/* Month Selector Bar */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 bg-white/15 border border-white/25 rounded-xl p-1">
            <button
              type="button"
              onClick={() => stepSelectedMonth(-1)}
              aria-label="Previous month"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white hover:bg-white/20 cursor-pointer transition-colors"
            >
              <ChevronLeft size={16} />
            </button>
            <span className="px-2 text-[13.5px] font-extrabold text-white tracking-tight">
              {monthLabel}
            </span>
            <button
              type="button"
              onClick={() => stepSelectedMonth(1)}
              aria-label="Next month"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white hover:bg-white/20 cursor-pointer transition-colors"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsCalendarOpen(true)}
            aria-label="Open full month calendar"
            className="inline-flex items-center gap-1.5 h-10 px-3 rounded-xl bg-white hover:bg-[#EBF3FF] text-[12px] font-extrabold text-[#1A64F0] shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <CalendarIcon size={15} />
            Calendar
          </button>
        </div>
      </header>

      <main className="px-4 pt-3.5 pb-14 space-y-4">
        {/* Offline / Pending Sync / Sync Error Banners */}
        {!isOnline && (
          <div className="px-3.5 py-2.5 rounded-[15px] bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center gap-2 text-amber-800 dark:text-amber-200 text-[12px] font-semibold">
            <CloudOff size={15} className="shrink-0" />
            <span>Offline mode — changes are stored locally and will sync automatically.</span>
          </div>
        )}

        {isOnline && hasPendingSync && (
          <div className="px-3.5 py-2 rounded-[14px] bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 flex items-center gap-2 text-blue-700 dark:text-blue-200 text-[11.5px] font-semibold">
            <CloudUpload size={14} className="shrink-0" />
            <span>Syncing pending entries to cloud...</span>
          </div>
        )}

        {syncError && (
          <div className="px-3.5 py-2.5 rounded-[15px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center justify-between gap-2 text-rose-700 dark:text-rose-200 text-[12px] font-semibold">
            <span className="inline-flex items-center gap-2 min-w-0">
              <AlertCircle size={15} className="shrink-0" />
              <span className="truncate">{syncError}</span>
            </span>
            <button
              type="button"
              onClick={retrySync}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#172546] text-rose-600 dark:text-rose-300 text-[11px] font-bold shrink-0 cursor-pointer"
            >
              <RefreshCw size={12} />
              Retry
            </button>
          </div>
        )}

        {/* Loading Skeleton State */}
        {isLoading ? (
          <div className="space-y-4" aria-busy="true" aria-label="Loading spending tracker">
            <div className="ax-card rounded-[24px] p-5 space-y-3">
              <SkeletonBone className="h-20 w-full rounded-2xl" />
              <SkeletonBone className="h-9 w-full rounded-xl" />
            </div>
            <SkeletonBone className="h-11 w-full rounded-[15px]" />
            <div className="space-y-2.5">
              {[0, 1, 2].map((i) => (
                <div key={i}>
                  <SkeletonBone className="h-16 w-full rounded-[18px]" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* First-Time Student Onboarding Card */}
            {showOnboarding && (
              <section className="ax-card rounded-[22px] p-4 border-[#BFDBFE] dark:border-[#1E3A8A] bg-gradient-to-br from-[#F0F7FF] to-white dark:from-[#101E3F] dark:to-[#0E172E] space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#1A64F0] text-white flex items-center justify-center shrink-0">
                    <Wallet size={19} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
                      Welcome to Spending Tracker
                    </h2>
                    <p className="text-[12px] font-medium text-[#475569] dark:text-slate-300 mt-0.5 leading-relaxed">
                      Start by setting your monthly student budget or logging your first meal,
                      transport, or print cost.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSubView('settings')}
                    className="h-10 rounded-xl bg-white dark:bg-[#172546] border border-[#D4E4FC] dark:border-[#1E2E52] text-[#1A64F0] dark:text-[#60A5FA] text-[12px] font-extrabold cursor-pointer"
                  >
                    Set Monthly Budget
                  </button>
                  <button
                    type="button"
                    onClick={() => openAddModal(todayStr)}
                    className="h-10 rounded-xl bg-[#1A64F0] text-white text-[12px] font-extrabold cursor-pointer"
                  >
                    + Add First Expense
                  </button>
                </div>
              </section>
            )}

            {/* Monthly Budget Hero Card */}
            <BudgetHeroCard
              analytics={selectedMonthAnalytics}
              onConfigureBudget={() => setSubView('settings')}
            />

            {/* Animated Daily | Monthly Segmented Control */}
            <div className="ax-segment p-1 rounded-[16px] grid grid-cols-2 gap-1">
              {(
                [
                  { id: 'daily' as const, label: 'Daily' },
                  { id: 'monthly' as const, label: 'Monthly' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative h-10 rounded-[12px] text-[13px] font-extrabold transition-colors cursor-pointer ${
                      active
                        ? 'text-white'
                        : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="spendingViewSegPill"
                        transition={
                          prefersReduced
                            ? { duration: 0.1 }
                            : { type: 'spring', stiffness: 420, damping: 30 }
                        }
                        className="absolute inset-0 rounded-[12px] bg-[#1A64F0] shadow-[0_6px_16px_-4px_rgba(26,100,240,0.48)]"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Active Tab View */}
            <AnimatePresence mode="wait">
              {activeTab === 'daily' ? (
                <motion.div
                  key="daily-view"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                  className="space-y-3.5"
                >
                  {/* Date Navigation Bar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <button
                        type="button"
                        onClick={() => stepSelectedDate(-1)}
                        aria-label="Previous day"
                        className="w-9 h-9 rounded-xl bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-center text-[#475569] dark:text-slate-300 shrink-0 cursor-pointer"
                      >
                        <ChevronLeft size={17} />
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsCalendarOpen(true)}
                        className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-center gap-1.5 text-[12.5px] font-extrabold text-[#0F172A] dark:text-white truncate cursor-pointer"
                      >
                        <span className="truncate">{formatDayHeading(selectedDate, todayStr)}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => stepSelectedDate(1)}
                        aria-label="Next day"
                        className="w-9 h-9 rounded-xl bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-center text-[#475569] dark:text-slate-300 shrink-0 cursor-pointer"
                      >
                        <ChevronRight size={17} />
                      </button>
                    </div>

                    {selectedDate !== todayStr && (
                      <button
                        type="button"
                        onClick={jumpToToday}
                        className="inline-flex items-center gap-1 h-9 px-2.5 rounded-xl bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] text-[11.5px] font-bold shrink-0 cursor-pointer"
                      >
                        <CalendarCheck2 size={13} />
                        Today
                      </button>
                    )}
                  </div>

                  {/* Selected Day Summary Card */}
                  <section className="ax-card rounded-[20px] p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[11.5px] font-bold text-[#64748B] dark:text-slate-400">
                          {selectedDate === todayStr
                            ? "Today's Spending"
                            : `Spending on ${formatReadableDate(selectedDate)}`}
                        </p>
                        <p className="text-[24px] font-extrabold font-mono tabular-nums text-[#0F172A] dark:text-white leading-tight mt-0.5">
                          {formatBDT(daySummary.expenseMinor)}
                        </p>
                      </div>

                      <div className="text-right space-y-1">
                        <span className="inline-block px-2.5 py-0.5 rounded-lg bg-[#F5F8FF] dark:bg-[#131E3A] border border-[#E6EEF9] dark:border-[#1E2E52] text-[11px] font-bold text-[#475569] dark:text-slate-300">
                          {daySummary.count} entr{daySummary.count === 1 ? 'y' : 'ies'}
                        </span>
                        {dayDeltaPct !== null && (
                          <div
                            className={`flex items-center justify-end gap-1 text-[11px] font-bold font-mono ${
                              dayDeltaPct > 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {dayDeltaPct > 0 ? (
                              <TrendingUp size={12} />
                            ) : (
                              <TrendingDown size={12} />
                            )}
                            <span>
                              {dayDeltaPct > 0 ? '+' : ''}
                              {dayDeltaPct}% vs prev day
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {preferences.enableIncomeTracking && daySummary.incomeMinor > 0 && (
                      <div className="pt-2 border-t border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-between text-[12px]">
                        <span className="font-semibold text-[#64748B] dark:text-slate-400">
                          Income logged on this day
                        </span>
                        <span className="font-extrabold font-mono text-emerald-600 dark:text-emerald-400">
                          +{formatBDT(daySummary.incomeMinor)}
                        </span>
                      </div>
                    )}
                  </section>

                  {/* Chronological Daily Transaction List */}
                  {dayTransactions.length === 0 ? (
                    <div className="ax-card rounded-[22px] p-7 text-center space-y-2.5">
                      <div className="w-12 h-12 rounded-2xl bg-[#1A64F0] text-white flex items-center justify-center mx-auto clay-icon-well">
                        <Receipt size={22} />
                      </div>
                      <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
                        No transactions on {formatReadableDate(selectedDate)}
                      </h3>
                      <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 max-w-[260px] mx-auto">
                        Tap below to record meals, bus fare, printing, or pocket money for this day.
                      </p>
                      <button
                        type="button"
                        onClick={() => openAddModal(selectedDate)}
                        className="mt-1 inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#1A64F0] hover:bg-[#1557D6] text-white text-[12.5px] font-bold shadow-[0_8px_16px_-6px_rgba(26,100,240,0.5)] cursor-pointer"
                      >
                        <Plus size={15} />
                        Add Entry
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {dayTransactions.map((tx) => {
                        const cat = CATEGORY_META[tx.categoryId];
                        const pm = PAYMENT_METHOD_META[tx.paymentMethod];
                        const isIncome = tx.type === 'income';
                        return (
                          <button
                            key={tx.id}
                            type="button"
                            onClick={() => setDetailTx(tx)}
                            className="w-full ax-card rounded-[18px] p-3.5 flex items-center justify-between gap-3 text-left hover:border-[#1A64F0]/40 active:scale-[0.99] transition-all cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0 ${cat.softBgClass}`}
                              >
                                <SpendingCategoryIcon categoryId={tx.categoryId} size={18} />
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                                    {cat.label}
                                  </p>
                                  {tx.pendingSync && (
                                    <CloudUpload
                                      size={12}
                                      className="text-amber-500 shrink-0"
                                      aria-label="Pending sync"
                                    />
                                  )}
                                </div>
                                <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                                  {tx.note ? `${tx.note} · ` : ''}
                                  {pm.label} · {formatTime12h(tx.transactionTime)}
                                </p>
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <span
                                className={`text-[14px] font-extrabold font-mono tabular-nums block ${
                                  isIncome
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-[#0F172A] dark:text-white'
                                }`}
                              >
                                {isIncome ? '+' : '-'}
                                {formatBDT(tx.amountMinor)}
                              </span>
                              <span
                                className={`text-[10px] font-bold uppercase tracking-wider ${
                                  isIncome
                                    ? 'text-emerald-600/80 dark:text-emerald-400/80'
                                    : 'text-[#94A3B8]'
                                }`}
                              >
                                {isIncome ? 'Income' : 'Expense'}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="monthly-view"
                  initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.18 }}
                >
                  <MonthlyAnalyticsView
                    analytics={selectedMonthAnalytics}
                    selectedDate={selectedDate}
                    enableIncomeTracking={preferences.enableIncomeTracking}
                    onSelectCategory={handleCategoryDrillDown}
                    onJumpToDay={(dateStr) => {
                      setSelectedDate(dateStr);
                      setActiveTab('daily');
                    }}
                    onOpenReport={() => setSubView('report')}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </main>

      {/* Floating Quick-Add Action Button positioned comfortably above BottomNav */}
      <div className="fixed inset-x-0 bottom-[calc(5.2rem+env(safe-area-inset-bottom,0px))] max-w-[440px] mx-auto px-4 pointer-events-none z-30 flex justify-end">
        <motion.button
          type="button"
          whileHover={prefersReduced ? undefined : { scale: 1.06 }}
          whileTap={prefersReduced ? undefined : { scale: 0.94 }}
          onClick={() => openAddModal(selectedDate)}
          aria-label="Add new spending transaction"
          className="pointer-events-auto w-13 h-13 rounded-full bg-[#1A64F0] hover:bg-[#1557D6] text-white shadow-[0_12px_26px_-6px_rgba(26,100,240,0.65)] flex items-center justify-center cursor-pointer"
        >
          <Plus size={24} strokeWidth={2.6} />
        </motion.button>
      </div>

      {/* Modals & Bottom Sheets */}
      <SpendingCalendarModal
        isOpen={isCalendarOpen}
        selectedDate={selectedDate}
        todayStr={todayStr}
        transactions={transactions}
        enableIncomeTracking={preferences.enableIncomeTracking}
        onClose={() => setIsCalendarOpen(false)}
        onSelectDate={(dateStr) => {
          setSelectedDate(dateStr);
          setActiveTab('daily');
        }}
        onQuickAddForDate={(dateStr) => openAddModal(dateStr)}
      />

      <AddTransactionSheet
        isOpen={isAddSheetOpen}
        editingTransaction={editingTx}
        defaultDate={addDefaultDate}
        defaultPaymentMethod={preferences.lastPaymentMethod}
        enableIncomeTracking={preferences.enableIncomeTracking}
        onClose={() => setIsAddSheetOpen(false)}
        onSave={handleSaveTransaction}
        onDelete={handleDeleteTransaction}
      />

      <TransactionDetailSheet
        transaction={detailTx}
        onClose={() => setDetailTx(null)}
        onEdit={(tx) => {
          setDetailTx(null);
          setEditingTx(tx);
          setIsAddSheetOpen(true);
        }}
        onDelete={handleDeleteTransaction}
      />
    </div>
  );
}
