/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type TransactionType = 'expense' | 'income';

export type ExpenseCategoryId =
  | 'food_tea'
  | 'transport'
  | 'print_study'
  | 'mess_bills'
  | 'mobile_net'
  | 'hangout_shopping'
  | 'health_medicine'
  | 'others_expense';

export type IncomeCategoryId =
  | 'pocket_money'
  | 'tuition_income'
  | 'scholarship'
  | 'part_time'
  | 'gift'
  | 'others_income';

export type SpendingCategoryId = ExpenseCategoryId | IncomeCategoryId;

export type PaymentMethodId =
  | 'cash'
  | 'bkash'
  | 'nagad'
  | 'rocket'
  | 'bank_card'
  | 'others';

export interface SpendingTransaction {
  id: string;
  userId: string;
  type: TransactionType;
  amountMinor: number; // Integer minor units (poisha = BDT * 100)
  categoryId: SpendingCategoryId;
  paymentMethod: PaymentMethodId;
  note: string;
  transactionDate: string; // YYYY-MM-DD (Asia/Dhaka)
  monthKey: string; // YYYY-MM
  transactionTime: string; // HH:mm (24h, Asia/Dhaka)
  occurredAt: number; // Epoch ms for deterministic chronological ordering
  pendingSync?: boolean;
}

export interface TransactionInput {
  type: TransactionType;
  amountMajor: number;
  categoryId: SpendingCategoryId;
  paymentMethod: PaymentMethodId;
  note: string;
  transactionDate: string;
  transactionTime: string;
}

export interface MonthlyBudgetRecord {
  monthKey: string; // YYYY-MM
  budgetMinor: number;
  pendingSync?: boolean;
}

export interface SpendingPreferences {
  defaultMonthlyBudgetMinor: number;
  autoApplyDefaultBudget: boolean;
  enableIncomeTracking: boolean;
  alertAt75: boolean;
  alertAt90: boolean;
  alertAt100: boolean;
  lastPaymentMethod: PaymentMethodId;
  onboardingCompleted: boolean;
  pendingSync?: boolean;
}

export const DEFAULT_SPENDING_PREFERENCES: SpendingPreferences = {
  defaultMonthlyBudgetMinor: 0,
  autoApplyDefaultBudget: true,
  enableIncomeTracking: true,
  alertAt75: true,
  alertAt90: true,
  alertAt100: true,
  lastPaymentMethod: 'cash',
  onboardingCompleted: false,
};

export interface CategoryMeta {
  id: SpendingCategoryId;
  type: TransactionType;
  label: string;
  shortLabel: string;
  hex: string;
  darkHex: string;
  softBgClass: string;
  tileActiveClass: string;
  badgeClass: string;
  barClass: string;
}

export const EXPENSE_CATEGORY_ORDER: ExpenseCategoryId[] = [
  'food_tea',
  'transport',
  'print_study',
  'mess_bills',
  'mobile_net',
  'hangout_shopping',
  'health_medicine',
  'others_expense',
];

export const INCOME_CATEGORY_ORDER: IncomeCategoryId[] = [
  'pocket_money',
  'tuition_income',
  'scholarship',
  'part_time',
  'gift',
  'others_income',
];

export const CATEGORY_META: Record<SpendingCategoryId, CategoryMeta> = {
  // Expense Categories
  food_tea: {
    id: 'food_tea',
    type: 'expense',
    label: 'Food & Tea',
    shortLabel: 'Food',
    hex: '#EF4444',
    darkHex: '#F87171',
    softBgClass: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300',
    tileActiveClass: 'bg-rose-50 dark:bg-rose-500/20 border-rose-400 dark:border-rose-400 text-rose-700 dark:text-rose-200 ring-2 ring-rose-500/20',
    badgeClass: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
    barClass: 'bg-[#EF4444]',
  },
  transport: {
    id: 'transport',
    type: 'expense',
    label: 'Transport',
    shortLabel: 'Transport',
    hex: '#2563EB',
    darkHex: '#60A5FA',
    softBgClass: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300',
    tileActiveClass: 'bg-blue-50 dark:bg-blue-500/20 border-blue-500 dark:border-blue-400 text-blue-700 dark:text-blue-200 ring-2 ring-blue-500/20',
    badgeClass: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
    barClass: 'bg-[#2563EB]',
  },
  print_study: {
    id: 'print_study',
    type: 'expense',
    label: 'Print & Study',
    shortLabel: 'Study',
    hex: '#1A64F0',
    darkHex: '#60A5FA',
    softBgClass: 'bg-[#EBF3FF] dark:bg-[#1A64F0]/15 text-[#1A64F0] dark:text-[#60A5FA]',
    tileActiveClass: 'bg-[#EBF3FF] dark:bg-[#1A64F0]/25 border-[#1A64F0] dark:border-[#60A5FA] text-[#134AC0] dark:text-blue-200 ring-2 ring-[#1A64F0]/20',
    badgeClass: 'bg-[#EBF3FF] dark:bg-[#1A64F0]/15 text-[#1A64F0] dark:text-[#60A5FA] border-[#C8DCFB] dark:border-[#1A64F0]/30',
    barClass: 'bg-[#1A64F0]',
  },
  mess_bills: {
    id: 'mess_bills',
    type: 'expense',
    label: 'Mess, Rent & Bills',
    shortLabel: 'Mess & Bills',
    hex: '#F59E0B',
    darkHex: '#FBBF24',
    softBgClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300',
    tileActiveClass: 'bg-amber-50 dark:bg-amber-500/20 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-200 ring-2 ring-amber-500/20',
    badgeClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    barClass: 'bg-[#F59E0B]',
  },
  mobile_net: {
    id: 'mobile_net',
    type: 'expense',
    label: 'Mobile & Internet',
    shortLabel: 'Mobile & Net',
    hex: '#10B981',
    darkHex: '#34D399',
    softBgClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    tileActiveClass: 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 dark:border-emerald-400 text-emerald-700 dark:text-emerald-200 ring-2 ring-emerald-500/20',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    barClass: 'bg-[#10B981]',
  },
  hangout_shopping: {
    id: 'hangout_shopping',
    type: 'expense',
    label: 'Hangout & Shopping',
    shortLabel: 'Hangout',
    hex: '#0284C7',
    darkHex: '#38BDF8',
    softBgClass: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300',
    tileActiveClass: 'bg-sky-50 dark:bg-sky-500/20 border-sky-500 dark:border-sky-400 text-sky-700 dark:text-sky-200 ring-2 ring-sky-500/20',
    badgeClass: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
    barClass: 'bg-[#0284C7]',
  },
  health_medicine: {
    id: 'health_medicine',
    type: 'expense',
    label: 'Health & Medicine',
    shortLabel: 'Health',
    hex: '#0D9488',
    darkHex: '#2DD4BF',
    softBgClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    tileActiveClass: 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 dark:border-emerald-400 text-emerald-700 dark:text-emerald-200 ring-2 ring-emerald-500/20',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    barClass: 'bg-[#0D9488]',
  },
  others_expense: {
    id: 'others_expense',
    type: 'expense',
    label: 'Others',
    shortLabel: 'Others',
    hex: '#64748B',
    darkHex: '#94A3B8',
    softBgClass: 'bg-slate-100 dark:bg-slate-700/40 text-slate-600 dark:text-slate-300',
    tileActiveClass: 'bg-slate-100 dark:bg-slate-700/60 border-slate-500 dark:border-slate-400 text-slate-800 dark:text-slate-100 ring-2 ring-slate-500/20',
    badgeClass: 'bg-slate-100 dark:bg-slate-700/40 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600',
    barClass: 'bg-[#64748B]',
  },

  // Income Categories
  pocket_money: {
    id: 'pocket_money',
    type: 'income',
    label: 'Pocket Money',
    shortLabel: 'Pocket Money',
    hex: '#10B981',
    darkHex: '#34D399',
    softBgClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
    tileActiveClass: 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 dark:border-emerald-400 text-emerald-700 dark:text-emerald-200 ring-2 ring-emerald-500/20',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    barClass: 'bg-[#10B981]',
  },
  tuition_income: {
    id: 'tuition_income',
    type: 'income',
    label: 'Tuition Income',
    shortLabel: 'Tuition',
    hex: '#2563EB',
    darkHex: '#60A5FA',
    softBgClass: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300',
    tileActiveClass: 'bg-blue-50 dark:bg-blue-500/20 border-blue-500 dark:border-blue-400 text-blue-700 dark:text-blue-200 ring-2 ring-blue-500/20',
    badgeClass: 'bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
    barClass: 'bg-[#2563EB]',
  },
  scholarship: {
    id: 'scholarship',
    type: 'income',
    label: 'Scholarship',
    shortLabel: 'Scholarship',
    hex: '#134AC0',
    darkHex: '#60A5FA',
    softBgClass: 'bg-[#EBF3FF] dark:bg-[#1A64F0]/15 text-[#134AC0] dark:text-[#60A5FA]',
    tileActiveClass: 'bg-[#EBF3FF] dark:bg-[#1A64F0]/25 border-[#134AC0] dark:border-[#60A5FA] text-[#134AC0] dark:text-blue-200 ring-2 ring-[#1A64F0]/20',
    badgeClass: 'bg-[#EBF3FF] dark:bg-[#1A64F0]/15 text-[#134AC0] dark:text-[#60A5FA] border-[#C8DCFB] dark:border-[#1A64F0]/30',
    barClass: 'bg-[#134AC0]',
  },
  part_time: {
    id: 'part_time',
    type: 'income',
    label: 'Part-time Income',
    shortLabel: 'Part-time',
    hex: '#0EA5E9',
    darkHex: '#38BDF8',
    softBgClass: 'bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300',
    tileActiveClass: 'bg-sky-50 dark:bg-sky-500/20 border-sky-500 dark:border-sky-400 text-sky-700 dark:text-sky-200 ring-2 ring-sky-500/20',
    badgeClass: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
    barClass: 'bg-[#0EA5E9]',
  },
  gift: {
    id: 'gift',
    type: 'income',
    label: 'Gift',
    shortLabel: 'Gift',
    hex: '#F59E0B',
    darkHex: '#FBBF24',
    softBgClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-300',
    tileActiveClass: 'bg-amber-50 dark:bg-amber-500/20 border-amber-500 dark:border-amber-400 text-amber-700 dark:text-amber-200 ring-2 ring-amber-500/20',
    badgeClass: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    barClass: 'bg-[#F59E0B]',
  },
  others_income: {
    id: 'others_income',
    type: 'income',
    label: 'Others',
    shortLabel: 'Others',
    hex: '#475569',
    darkHex: '#94A3B8',
    softBgClass: 'bg-slate-100 dark:bg-slate-700/40 text-slate-600 dark:text-slate-300',
    tileActiveClass: 'bg-slate-100 dark:bg-slate-700/60 border-slate-500 dark:border-slate-400 text-slate-800 dark:text-slate-100 ring-2 ring-slate-500/20',
    badgeClass: 'bg-slate-100 dark:bg-slate-700/40 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600',
    barClass: 'bg-[#475569]',
  },
};

export interface PaymentMethodMeta {
  id: PaymentMethodId;
  label: string;
  accentHex: string;
  pillClass: string;
}

export const PAYMENT_METHOD_ORDER: PaymentMethodId[] = [
  'cash',
  'bkash',
  'nagad',
  'rocket',
  'bank_card',
  'others',
];

export const PAYMENT_METHOD_META: Record<PaymentMethodId, PaymentMethodMeta> = {
  cash: {
    id: 'cash',
    label: 'Cash',
    accentHex: '#10B981',
    pillClass: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  },
  bkash: {
    id: 'bkash',
    label: 'bKash',
    accentHex: '#E2136E',
    pillClass: 'bg-pink-50 dark:bg-pink-500/15 text-pink-700 dark:text-pink-300 border-pink-200 dark:border-pink-500/30',
  },
  nagad: {
    id: 'nagad',
    label: 'Nagad',
    accentHex: '#F97316',
    pillClass: 'bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30',
  },
  rocket: {
    id: 'rocket',
    label: 'Rocket',
    accentHex: '#7C3AED',
    pillClass: 'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-500/30',
  },
  bank_card: {
    id: 'bank_card',
    label: 'Bank / Card',
    accentHex: '#2563EB',
    pillClass: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-500/30',
  },
  others: {
    id: 'others',
    label: 'Others',
    accentHex: '#64748B',
    pillClass: 'bg-slate-100 dark:bg-slate-700/40 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600',
  },
};

export type BudgetStatusLevel = 'unset' | 'safe' | 'warning' | 'danger' | 'exceeded';

export interface BudgetCalculation {
  budgetMinor: number;
  spentMinor: number;
  remainingMinor: number;
  exceededMinor: number;
  utilizationPct: number;
  status: BudgetStatusLevel;
  remainingDaysInMonth: number;
  safeDailyLimitMinor: number;
}

export interface CategoryBreakdownItem {
  categoryId: ExpenseCategoryId;
  label: string;
  amountMinor: number;
  percentage: number; // 0..100
  count: number;
  hex: string;
}

export interface DailySpendBar {
  day: number;
  dateStr: string;
  expenseMinor: number;
  incomeMinor: number;
  count: number;
}

export interface MonthComparisonInfo {
  available: boolean;
  previousMonthKey: string;
  currentPeriodMinor: number;
  previousPeriodMinor: number;
  deltaMinor: number;
  deltaPct: number | null; // null when previousPeriodMinor == 0
  periodLabel: string;
}

export interface MonthlyAnalyticsSummary {
  monthKey: string;
  year: number;
  month: number;
  daysInMonth: number;
  elapsedDays: number;
  totalExpenseMinor: number;
  totalIncomeMinor: number;
  netCashFlowMinor: number; // income - expense (distinct from remaining budget!)
  expenseCount: number;
  incomeCount: number;
  budget: BudgetCalculation;
  categoryBreakdown: CategoryBreakdownItem[];
  dailySeries: DailySpendBar[];
  averageDailySpendMinor: number;
  highestCategory: CategoryBreakdownItem | null;
  busiestDay: DailySpendBar | null;
  mostUsedPaymentMethod: { method: PaymentMethodId; count: number; totalMinor: number } | null;
  comparison: MonthComparisonInfo;
  contextualTip: string;
}

export type SpendingSortOption = 'newest' | 'oldest' | 'highest' | 'lowest';

export interface SpendingFilterState {
  search: string;
  type: 'all' | TransactionType;
  categories: SpendingCategoryId[];
  paymentMethods: PaymentMethodId[];
  fromDate: string;
  toDate: string;
  minAmountMajor: string;
  maxAmountMajor: string;
  sortBy: SpendingSortOption;
}

export const EMPTY_SPENDING_FILTERS: SpendingFilterState = {
  search: '',
  type: 'all',
  categories: [],
  paymentMethods: [],
  fromDate: '',
  toDate: '',
  minAmountMajor: '',
  maxAmountMajor: '',
  sortBy: 'newest',
};
