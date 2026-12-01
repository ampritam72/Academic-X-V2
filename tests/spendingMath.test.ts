/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  calculateBudgetMetrics,
  calculateMonthlyAnalytics,
  countActiveFilters,
  filterAndSortTransactions,
  formatBDT,
  fromMinorUnits,
  toMinorUnits,
  validateTransactionInput,
} from '../src/utils/spendingMath';
import {
  EMPTY_SPENDING_FILTERS,
  type SpendingTransaction,
} from '../src/types/spending';

function makeTx(overrides: Partial<SpendingTransaction> = {}): SpendingTransaction {
  return {
    id: overrides.id || 'tx_1',
    userId: overrides.userId || 'uid_1',
    type: overrides.type || 'expense',
    amountMinor: overrides.amountMinor ?? 10000, // ৳ 100
    categoryId: overrides.categoryId || 'food_tea',
    paymentMethod: overrides.paymentMethod || 'cash',
    note: overrides.note ?? 'Lunch',
    transactionDate: overrides.transactionDate || '2026-12-10',
    monthKey: overrides.monthKey || '2026-12',
    transactionTime: overrides.transactionTime || '13:00',
    occurredAt: overrides.occurredAt ?? 1796900400000,
  };
}

describe('Spending Math — Minor Units & Formatting', () => {
  it('converts major/minor units safely without floating-point drift', () => {
    expect(toMinorUnits(19.99)).toBe(1999);
    expect(toMinorUnits(4250)).toBe(425000);
    expect(fromMinorUnits(425050)).toBe(4250.5);
  });

  it('formats BDT cleanly for UI and ASCII PDF mode', () => {
    expect(formatBDT(425000)).toBe('৳ 4,250');
    expect(formatBDT(425050)).toBe('৳ 4,250.50');
    expect(formatBDT(-12500)).toBe('-৳ 125');
    expect(formatBDT(50000, { showSign: true })).toBe('+৳ 500');
    expect(formatBDT(425000, { asciiCurrency: true })).toBe('BDT 4,250');
  });
});

describe('Spending Math — Budget Calculations', () => {
  it('handles unset (zero) budget safely', () => {
    const res = calculateBudgetMetrics(0, 150000, '2026-12', '2026-12-17');
    expect(res.status).toBe('unset');
    expect(res.utilizationPct).toBe(0);
    expect(res.remainingMinor).toBe(0);
    expect(res.safeDailyLimitMinor).toBe(0);
    // Dec 17..Dec 31 inclusive = 15 days
    expect(res.remainingDaysInMonth).toBe(15);
  });

  it('calculates safe (<75%), warning (75-89%), danger (90-100%), and exceeded (>100%) accurately', () => {
    // 4250 / 8000 = 53.125%, 15 days remaining (Dec 17..31 inclusive), 3750 / 15 = 250/day
    const safe = calculateBudgetMetrics(800000, 425000, '2026-12', '2026-12-17');
    expect(safe.status).toBe('safe');
    expect(safe.remainingMinor).toBe(375000);
    expect(safe.remainingDaysInMonth).toBe(15);
    expect(safe.safeDailyLimitMinor).toBe(25000);

    const warn = calculateBudgetMetrics(1000000, 750000, '2026-12', '2026-12-20');
    expect(warn.status).toBe('warning');

    const danger = calculateBudgetMetrics(1000000, 920000, '2026-12', '2026-12-20');
    expect(danger.status).toBe('danger');

    const exceeded = calculateBudgetMetrics(800000, 950000, '2026-12', '2026-12-20');
    expect(exceeded.status).toBe('exceeded');
    expect(exceeded.exceededMinor).toBe(150000);
    expect(exceeded.safeDailyLimitMinor).toBe(0);
  });

  it('handles leap-year February and month-end boundary (1 remaining day including today)', () => {
    const leapEnd = calculateBudgetMetrics(500000, 400000, '2028-02', '2028-02-29');
    expect(leapEnd.remainingDaysInMonth).toBe(1);
    expect(leapEnd.safeDailyLimitMinor).toBe(100000);

    const pastMonth = calculateBudgetMetrics(500000, 400000, '2026-10', '2026-12-17');
    expect(pastMonth.remainingDaysInMonth).toBe(0);
    expect(pastMonth.safeDailyLimitMinor).toBe(0);
  });
});

describe('Spending Math — Monthly Analytics & Fair Comparison', () => {
  it('separates Net Cash Flow from Remaining Budget and builds complete daily series', () => {
    const txs: SpendingTransaction[] = [
      makeTx({ id: '1', type: 'expense', amountMinor: 12000, categoryId: 'food_tea', paymentMethod: 'bkash', transactionDate: '2026-12-01', monthKey: '2026-12' }),
      makeTx({ id: '2', type: 'expense', amountMinor: 20000, categoryId: 'print_study', paymentMethod: 'bkash', transactionDate: '2026-12-01', monthKey: '2026-12' }),
      makeTx({ id: '3', type: 'expense', amountMinor: 8000, categoryId: 'transport', paymentMethod: 'cash', transactionDate: '2026-12-05', monthKey: '2026-12' }),
      makeTx({ id: '4', type: 'income', amountMinor: 600000, categoryId: 'pocket_money', paymentMethod: 'bank_card', transactionDate: '2026-12-01', monthKey: '2026-12' }),
      // Previous month (Nov 2026) — day 3 (inside partial comparison 1..10) & day 25 (excluded from 1..10 fair comparison!)
      makeTx({ id: '5', type: 'expense', amountMinor: 20000, categoryId: 'food_tea', paymentMethod: 'cash', transactionDate: '2026-11-03', monthKey: '2026-11' }),
      makeTx({ id: '6', type: 'expense', amountMinor: 90000, categoryId: 'mess_bills', paymentMethod: 'cash', transactionDate: '2026-11-25', monthKey: '2026-11' }),
    ];

    const summary = calculateMonthlyAnalytics(txs, '2026-12', 800000, '2026-12-10');

    expect(summary.totalExpenseMinor).toBe(40000);
    expect(summary.totalIncomeMinor).toBe(600000);
    expect(summary.netCashFlowMinor).toBe(560000); // income - expense
    expect(summary.budget.remainingMinor).toBe(760000); // budget - expense (distinct from net cash flow!)

    expect(summary.dailySeries).toHaveLength(31);
    expect(summary.dailySeries[0].expenseMinor).toBe(32000); // Dec 1
    expect(summary.dailySeries[1].expenseMinor).toBe(0); // Dec 2 zero-expense day present
    expect(summary.elapsedDays).toBe(10);
    expect(summary.averageDailySpendMinor).toBe(4000); // 400 / 10 days = 40/day
    expect(summary.highestCategory?.categoryId).toBe('print_study');
    expect(summary.busiestDay?.dateStr).toBe('2026-12-01');
    expect(summary.mostUsedPaymentMethod?.method).toBe('bkash');

    // Fair MoM comparison: Days 1-10 Dec (400) vs Days 1-10 Nov (200) -> +100%
    expect(summary.comparison.previousPeriodMinor).toBe(20000);
    expect(summary.comparison.currentPeriodMinor).toBe(40000);
    expect(summary.comparison.deltaPct).toBe(100);
  });

  it('never produces NaN or Infinity when previous month had zero spending', () => {
    const txs = [makeTx({ amountMinor: 25000, transactionDate: '2026-12-04', monthKey: '2026-12' })];
    const summary = calculateMonthlyAnalytics(txs, '2026-12', 500000, '2026-12-10');
    expect(summary.comparison.previousPeriodMinor).toBe(0);
    expect(summary.comparison.deltaPct).toBeNull();
  });
});

describe('Spending Math — Search, Combined Filters & Validation', () => {
  it('combines category, payment method, date range, amount bounds, text search, and sort', () => {
    const txs: SpendingTransaction[] = [
      makeTx({ id: 'a', categoryId: 'food_tea', paymentMethod: 'bkash', amountMinor: 15000, note: 'Canteen biryani', transactionDate: '2026-12-02', occurredAt: 100 }),
      makeTx({ id: 'b', categoryId: 'food_tea', paymentMethod: 'bkash', amountMinor: 35000, note: 'Canteen lunch', transactionDate: '2026-12-05', occurredAt: 200 }),
      makeTx({ id: 'c', categoryId: 'food_tea', paymentMethod: 'cash', amountMinor: 25000, note: 'Canteen tea', transactionDate: '2026-12-05', occurredAt: 300 }),
      makeTx({ id: 'd', categoryId: 'transport', paymentMethod: 'bkash', amountMinor: 20000, note: 'Bus', transactionDate: '2026-12-05', occurredAt: 400 }),
    ];

    const filters = {
      ...EMPTY_SPENDING_FILTERS,
      search: 'canteen',
      categories: ['food_tea' as const],
      paymentMethods: ['bkash' as const],
      fromDate: '2026-12-01',
      toDate: '2026-12-10',
      minAmountMajor: '100',
      maxAmountMajor: '400',
      sortBy: 'highest' as const,
    };

    const result = filterAndSortTransactions(txs, filters);
    expect(result.map((r) => r.id)).toEqual(['b', 'a']);
    expect(countActiveFilters(filters)).toBe(6);
  });

  it('rejects invalid amounts, mismatched category/type, invalid dates, and long notes', () => {
    const errs = validateTransactionInput({
      type: 'expense',
      amountMajor: -50,
      categoryId: 'pocket_money', // income category on expense!
      paymentMethod: 'cash',
      note: 'a'.repeat(245),
      transactionDate: '2026-02-30', // invalid date
      transactionTime: '12:00',
    });

    expect(errs.amount).toBeTruthy();
    expect(errs.category).toBeTruthy();
    expect(errs.date).toBeTruthy();
    expect(errs.note).toBeTruthy();
  });
});
