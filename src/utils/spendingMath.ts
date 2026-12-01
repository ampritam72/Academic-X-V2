/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getDhakaNowParts } from './academicUtils';
import {
  addMonths,
  formatDateStr,
  formatMonthYear,
  formatShortMonthYear,
  getDaysInMonth,
  normalizeTimeTo24h,
  parseDateStr,
} from './calendarDateUtils';
import {
  CATEGORY_META,
  EXPENSE_CATEGORY_ORDER,
  INCOME_CATEGORY_ORDER,
  PAYMENT_METHOD_META,
  type BudgetCalculation,
  type BudgetStatusLevel,
  type CategoryBreakdownItem,
  type DailySpendBar,
  type ExpenseCategoryId,
  type MonthComparisonInfo,
  type MonthlyAnalyticsSummary,
  type PaymentMethodId,
  type SpendingFilterState,
  type SpendingTransaction,
  type TransactionInput,
} from '../types/spending';

const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

export function toMinorUnits(majorAmount: number): number {
  if (!Number.isFinite(majorAmount)) return 0;
  return Math.round(majorAmount * 100);
}

export function fromMinorUnits(minorAmount: number): number {
  if (!Number.isFinite(minorAmount)) return 0;
  return minorAmount / 100;
}

/**
 * Formats integer minor units (poisha) into clean Bangladeshi Taka display (e.g. "৳ 4,250" or "৳ 4,250.50").
 */
export function formatBDT(
  minorAmount: number,
  options: { showSign?: boolean; asciiCurrency?: boolean; compact?: boolean } = {}
): string {
  const safeMinor = Number.isFinite(minorAmount) ? Math.round(minorAmount) : 0;
  const isNegative = safeMinor < 0;
  const absMinor = Math.abs(safeMinor);
  const hasPoisha = absMinor % 100 !== 0;
  const major = absMinor / 100;

  let formattedNumber: string;
  if (options.compact && major >= 100000) {
    formattedNumber = `${(major / 100000).toFixed(1).replace(/\.0$/, '')}L`;
  } else if (options.compact && major >= 10000) {
    formattedNumber = `${(major / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  } else {
    formattedNumber = major.toLocaleString('en-US', {
      minimumFractionDigits: hasPoisha ? 2 : 0,
      maximumFractionDigits: 2,
    });
  }

  const symbol = options.asciiCurrency ? 'BDT ' : '৳ ';
  const sign = isNegative ? '-' : options.showSign && safeMinor > 0 ? '+' : '';
  return `${sign}${symbol}${formattedNumber}`;
}

export function getDhakaNowTimeHHMM(): string {
  const { hours, minutes } = getDhakaNowParts();
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function getMonthKey(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export function parseMonthKey(monthKey: string): { year: number; month: number } | null {
  const match = String(monthKey || '').trim().match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (month < 1 || month > 12) return null;
  return { year, month };
}

export function computeOccurredAtEpoch(dateStr: string, timeHHMM: string): number {
  const parsed = parseDateStr(dateStr);
  if (!parsed) return Date.now();
  const norm = normalizeTimeTo24h(timeHHMM);
  let hours = 12;
  let mins = 0;
  if (norm) {
    const [h, m] = norm.split(':');
    hours = parseInt(h, 10);
    mins = parseInt(m, 10);
  }
  return Date.UTC(parsed.year, parsed.month - 1, parsed.day, hours, mins, 0, 0) - DHAKA_OFFSET_MS;
}

/**
 * Computes monthly budget metrics safely handling unset (0), exceeded (>100%),
 * current month remaining days (including today), past months (0 remaining days), and future months.
 */
export function calculateBudgetMetrics(
  budgetMinor: number,
  spentMinor: number,
  monthKey: string,
  todayStr?: string
): BudgetCalculation {
  const safeBudget = Math.max(0, Math.round(budgetMinor || 0));
  const safeSpent = Math.max(0, Math.round(spentMinor || 0));
  const resolvedToday = todayStr || getDhakaNowParts().dateStr;
  const todayParsed = parseDateStr(resolvedToday);
  const targetParsed = parseMonthKey(monthKey);

  let remainingDaysInMonth = 0;
  if (targetParsed && todayParsed) {
    const totalDays = getDaysInMonth(targetParsed.year, targetParsed.month);
    const targetMonthKey = getMonthKey(targetParsed.year, targetParsed.month);
    const currentMonthKey = getMonthKey(todayParsed.year, todayParsed.month);

    if (targetMonthKey === currentMonthKey) {
      // Remaining calendar days INCLUDING today
      remainingDaysInMonth = Math.max(1, totalDays - todayParsed.day + 1);
    } else if (targetMonthKey > currentMonthKey) {
      remainingDaysInMonth = totalDays;
    } else {
      remainingDaysInMonth = 0;
    }
  }

  if (safeBudget <= 0) {
    return {
      budgetMinor: 0,
      spentMinor: safeSpent,
      remainingMinor: 0,
      exceededMinor: 0,
      utilizationPct: 0,
      status: 'unset',
      remainingDaysInMonth,
      safeDailyLimitMinor: 0,
    };
  }

  const remainingMinor = safeBudget - safeSpent;
  const exceededMinor = Math.max(0, safeSpent - safeBudget);
  const utilizationPct = (safeSpent / safeBudget) * 100;

  let status: BudgetStatusLevel = 'safe';
  if (utilizationPct > 100) status = 'exceeded';
  else if (utilizationPct >= 90) status = 'danger';
  else if (utilizationPct >= 75) status = 'warning';

  const safeDailyLimitMinor =
    remainingDaysInMonth > 0
      ? Math.max(0, Math.floor(remainingMinor / remainingDaysInMonth))
      : 0;

  return {
    budgetMinor: safeBudget,
    spentMinor: safeSpent,
    remainingMinor,
    exceededMinor,
    utilizationPct,
    status,
    remainingDaysInMonth,
    safeDailyLimitMinor,
  };
}

/**
 * Computes complete monthly financial analytics, category breakdown, full daily series,
 * and fair month-over-month comparison from real stored transactions only.
 */
export function calculateMonthlyAnalytics(
  allTransactions: SpendingTransaction[],
  monthKey: string,
  budgetMinor: number,
  todayStr?: string
): MonthlyAnalyticsSummary {
  const resolvedToday = todayStr || getDhakaNowParts().dateStr;
  const todayParsed = parseDateStr(resolvedToday) || { year: 2026, month: 1, day: 1 };
  const target = parseMonthKey(monthKey) || { year: todayParsed.year, month: todayParsed.month };
  const daysInMonth = getDaysInMonth(target.year, target.month);
  const currentMonthKey = getMonthKey(todayParsed.year, todayParsed.month);

  // Elapsed calendar days: today's day-of-month for current month, full days for completed months, 0 for future months
  let elapsedDays = daysInMonth;
  if (monthKey === currentMonthKey) {
    elapsedDays = Math.min(daysInMonth, Math.max(1, todayParsed.day));
  } else if (monthKey > currentMonthKey) {
    elapsedDays = 0;
  }

  const monthTx = allTransactions.filter((t) => t.monthKey === monthKey);

  let totalExpenseMinor = 0;
  let totalIncomeMinor = 0;
  let expenseCount = 0;
  let incomeCount = 0;

  const categoryTotals = new Map<ExpenseCategoryId, { amountMinor: number; count: number }>();
  const paymentCounts = new Map<PaymentMethodId, { count: number; totalMinor: number }>();
  const dailyMap = new Map<number, { expenseMinor: number; incomeMinor: number; count: number }>();

  for (const tx of monthTx) {
    const parsedDate = parseDateStr(tx.transactionDate);
    const dayNum = parsedDate?.day || 1;
    const dayBucket = dailyMap.get(dayNum) || { expenseMinor: 0, incomeMinor: 0, count: 0 };
    dayBucket.count += 1;

    if (tx.type === 'expense') {
      totalExpenseMinor += tx.amountMinor;
      expenseCount += 1;
      dayBucket.expenseMinor += tx.amountMinor;

      const catKey = (EXPENSE_CATEGORY_ORDER.includes(tx.categoryId as ExpenseCategoryId)
        ? tx.categoryId
        : 'others_expense') as ExpenseCategoryId;
      const catBucket = categoryTotals.get(catKey) || { amountMinor: 0, count: 0 };
      catBucket.amountMinor += tx.amountMinor;
      catBucket.count += 1;
      categoryTotals.set(catKey, catBucket);

      const pmBucket = paymentCounts.get(tx.paymentMethod) || { count: 0, totalMinor: 0 };
      pmBucket.count += 1;
      pmBucket.totalMinor += tx.amountMinor;
      paymentCounts.set(tx.paymentMethod, pmBucket);
    } else {
      totalIncomeMinor += tx.amountMinor;
      incomeCount += 1;
      dayBucket.incomeMinor += tx.amountMinor;
    }
    dailyMap.set(dayNum, dayBucket);
  }

  // Full daily series (1..daysInMonth) with genuine 0s for days with no entries
  const dailySeries: DailySpendBar[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const bucket = dailyMap.get(day) || { expenseMinor: 0, incomeMinor: 0, count: 0 };
    dailySeries.push({
      day,
      dateStr: formatDateStr(target.year, target.month, day),
      expenseMinor: bucket.expenseMinor,
      incomeMinor: bucket.incomeMinor,
      count: bucket.count,
    });
  }

  // Category breakdown sorted descending by spend
  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(categoryTotals.entries())
    .map(([categoryId, stats]) => ({
      categoryId,
      label: CATEGORY_META[categoryId].label,
      amountMinor: stats.amountMinor,
      percentage: totalExpenseMinor > 0 ? (stats.amountMinor / totalExpenseMinor) * 100 : 0,
      count: stats.count,
      hex: CATEGORY_META[categoryId].hex,
    }))
    .sort((a, b) => b.amountMinor - a.amountMinor);

  const highestCategory = categoryBreakdown[0] || null;

  // Busiest spending day (highest non-zero expense)
  const busiestDay =
    dailySeries.reduce<DailySpendBar | null>((best, curr) => {
      if (curr.expenseMinor <= 0) return best;
      if (!best || curr.expenseMinor > best.expenseMinor) return curr;
      return best;
    }, null);

  // Most frequently used payment method for expenses
  let mostUsedPaymentMethod: MonthlyAnalyticsSummary['mostUsedPaymentMethod'] = null;
  paymentCounts.forEach((stats, method) => {
    if (
      !mostUsedPaymentMethod ||
      stats.count > mostUsedPaymentMethod.count ||
      (stats.count === mostUsedPaymentMethod.count &&
        stats.totalMinor > mostUsedPaymentMethod.totalMinor)
    ) {
      mostUsedPaymentMethod = { method, count: stats.count, totalMinor: stats.totalMinor };
    }
  });

  const averageDailySpendMinor =
    elapsedDays > 0 && totalExpenseMinor > 0 ? Math.round(totalExpenseMinor / elapsedDays) : 0;

  // Fair Month-over-Month comparison
  const prevYM = addMonths(target.year, target.month, -1);
  const prevMonthKey = getMonthKey(prevYM.year, prevYM.month);
  const prevDaysInMonth = getDaysInMonth(prevYM.year, prevYM.month);
  const isPartialCurrentMonth = monthKey === currentMonthKey && elapsedDays < daysInMonth;
  const compareEndDay = isPartialCurrentMonth
    ? Math.min(elapsedDays, prevDaysInMonth)
    : prevDaysInMonth;

  const currentPeriodMinor = isPartialCurrentMonth
    ? dailySeries
        .filter((d) => d.day <= elapsedDays)
        .reduce((sum, d) => sum + d.expenseMinor, 0)
    : totalExpenseMinor;

  const prevMonthExpenses = allTransactions.filter((t) => {
    if (t.monthKey !== prevMonthKey || t.type !== 'expense') return false;
    if (!isPartialCurrentMonth) return true;
    const p = parseDateStr(t.transactionDate);
    return p ? p.day <= compareEndDay : false;
  });

  const previousPeriodMinor = prevMonthExpenses.reduce((sum, t) => sum + t.amountMinor, 0);
  const prevShortName = formatShortMonthYear(prevYM.year, prevYM.month);
  const periodLabel = isPartialCurrentMonth
    ? `Days 1–${elapsedDays} vs ${prevShortName} (1–${compareEndDay})`
    : `Full month vs ${formatMonthYear(prevYM.year, prevYM.month)}`;

  const comparison: MonthComparisonInfo = {
    available: previousPeriodMinor > 0 || currentPeriodMinor > 0,
    previousMonthKey: prevMonthKey,
    currentPeriodMinor,
    previousPeriodMinor,
    deltaMinor: currentPeriodMinor - previousPeriodMinor,
    deltaPct:
      previousPeriodMinor > 0
        ? ((currentPeriodMinor - previousPeriodMinor) / previousPeriodMinor) * 100
        : null,
    periodLabel,
  };

  const budget = calculateBudgetMetrics(budgetMinor, totalExpenseMinor, monthKey, resolvedToday);
  const netCashFlowMinor = totalIncomeMinor - totalExpenseMinor;

  // Genuine data-driven contextual tip
  let contextualTip = 'Log your daily meals, transport, and print costs to unlock smart spending tips.';
  if (budget.status === 'exceeded') {
    contextualTip = `You exceeded this month's budget by ${formatBDT(budget.exceededMinor)}. Review your top category (${highestCategory?.label || 'expenses'}) to adjust next month's target.`;
  } else if (budget.status === 'danger') {
    contextualTip = `You have used ${Math.round(budget.utilizationPct)}% of your budget. Keep daily spending under ${formatBDT(budget.safeDailyLimitMinor)} for the remaining ${budget.remainingDaysInMonth} days.`;
  } else if (highestCategory && highestCategory.percentage >= 35) {
    contextualTip = `${highestCategory.label} accounts for ${Math.round(highestCategory.percentage)}% of your monthly spending (${formatBDT(highestCategory.amountMinor)}). Setting a small weekly cap here can help you save.`;
  } else if (totalExpenseMinor > 0 && budget.status === 'safe') {
    contextualTip = `Great pacing! You are well within budget with a safe daily allowance of ${formatBDT(budget.safeDailyLimitMinor)}/day.`;
  } else if (totalExpenseMinor > 0 && budget.status === 'unset') {
    contextualTip = 'Set a monthly budget in Settings to track your utilization % and safe daily spending limit.';
  }

  return {
    monthKey,
    year: target.year,
    month: target.month,
    daysInMonth,
    elapsedDays,
    totalExpenseMinor,
    totalIncomeMinor,
    netCashFlowMinor,
    expenseCount,
    incomeCount,
    budget,
    categoryBreakdown,
    dailySeries,
    averageDailySpendMinor,
    highestCategory,
    busiestDay,
    mostUsedPaymentMethod,
    comparison,
    contextualTip,
  };
}

/**
 * Applies combined filters and sorting to transactions.
 */
export function filterAndSortTransactions(
  transactions: SpendingTransaction[],
  filters: SpendingFilterState
): SpendingTransaction[] {
  const searchLower = filters.search.trim().toLowerCase();
  const minMajor = parseFloat(filters.minAmountMajor);
  const maxMajor = parseFloat(filters.maxAmountMajor);
  const minMinor = Number.isFinite(minMajor) && minMajor >= 0 ? toMinorUnits(minMajor) : null;
  const maxMinor = Number.isFinite(maxMajor) && maxMajor >= 0 ? toMinorUnits(maxMajor) : null;

  const filtered = transactions.filter((tx) => {
    if (filters.type !== 'all' && tx.type !== filters.type) return false;
    if (filters.categories.length > 0 && !filters.categories.includes(tx.categoryId)) return false;
    if (filters.paymentMethods.length > 0 && !filters.paymentMethods.includes(tx.paymentMethod)) {
      return false;
    }
    if (filters.fromDate && tx.transactionDate < filters.fromDate) return false;
    if (filters.toDate && tx.transactionDate > filters.toDate) return false;
    if (minMinor !== null && tx.amountMinor < minMinor) return false;
    if (maxMinor !== null && tx.amountMinor > maxMinor) return false;

    if (searchLower) {
      const catLabel = CATEGORY_META[tx.categoryId]?.label.toLowerCase() || '';
      const pmLabel = PAYMENT_METHOD_META[tx.paymentMethod]?.label.toLowerCase() || '';
      const note = tx.note.toLowerCase();
      if (
        !note.includes(searchLower) &&
        !catLabel.includes(searchLower) &&
        !pmLabel.includes(searchLower)
      ) {
        return false;
      }
    }

    return true;
  });

  return filtered.sort((a, b) => {
    switch (filters.sortBy) {
      case 'oldest':
        return a.occurredAt - b.occurredAt;
      case 'highest':
        return b.amountMinor - a.amountMinor || b.occurredAt - a.occurredAt;
      case 'lowest':
        return a.amountMinor - b.amountMinor || b.occurredAt - a.occurredAt;
      case 'newest':
      default:
        return b.occurredAt - a.occurredAt;
    }
  });
}

export function countActiveFilters(filters: SpendingFilterState): number {
  let count = 0;
  if (filters.search.trim()) count += 1;
  if (filters.type !== 'all') count += 1;
  if (filters.categories.length > 0) count += 1;
  if (filters.paymentMethods.length > 0) count += 1;
  if (filters.fromDate || filters.toDate) count += 1;
  if (filters.minAmountMajor.trim() || filters.maxAmountMajor.trim()) count += 1;
  if (filters.sortBy !== 'newest') count += 1;
  return count;
}

export function validateTransactionInput(input: TransactionInput): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!Number.isFinite(input.amountMajor) || input.amountMajor <= 0) {
    errors.amount = 'Enter a valid amount greater than ৳ 0.';
  } else if (toMinorUnits(input.amountMajor) > 1000000000) {
    errors.amount = 'Amount exceeds the maximum allowed limit (৳ 10,000,000).';
  }

  if (!parseDateStr(input.transactionDate)) {
    errors.date = 'Select a valid date.';
  }

  const validCats =
    input.type === 'expense'
      ? (EXPENSE_CATEGORY_ORDER as readonly string[])
      : (INCOME_CATEGORY_ORDER as readonly string[]);
  if (!validCats.includes(input.categoryId)) {
    errors.category = 'Select a valid category.';
  }

  if (input.note && input.note.trim().length > 240) {
    errors.note = 'Note must be 240 characters or fewer.';
  }

  return errors;
}
