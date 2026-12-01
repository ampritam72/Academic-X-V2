/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from './AuthContext';
import { showToast } from '../components/Toast';
import {
  addDays,
  addMonths,
  formatMonthYear,
  getDhakaTodayDateStr,
  parseDateStr,
} from '../utils/calendarDateUtils';
import {
  calculateMonthlyAnalytics,
  formatBDT,
  getMonthKey,
  parseMonthKey,
} from '../utils/spendingMath';
import {
  createSpendingTransaction,
  deleteSpendingTransaction,
  loadCachedSpendingData,
  saveMonthlyBudget,
  saveSpendingPreferences,
  subscribeSpendingPreferences,
  subscribeUserBudgets,
  subscribeUserTransactions,
  updateSpendingTransaction,
} from '../services/spendingService';
import {
  DEFAULT_SPENDING_PREFERENCES,
  type MonthlyAnalyticsSummary,
  type MonthlyBudgetRecord,
  type SpendingPreferences,
  type SpendingTransaction,
  type TransactionInput,
} from '../types/spending';

interface SpendingContextValue {
  transactions: SpendingTransaction[];
  budgets: Record<string, MonthlyBudgetRecord>;
  preferences: SpendingPreferences;
  selectedMonthKey: string;
  selectedDate: string;
  todayStr: string;
  isLoading: boolean;
  isOnline: boolean;
  hasPendingSync: boolean;
  syncError: string | null;
  currentMonthAnalytics: MonthlyAnalyticsSummary;
  selectedMonthAnalytics: MonthlyAnalyticsSummary;
  getEffectiveBudgetMinor: (monthKey: string) => number;
  hasExplicitMonthBudget: (monthKey: string) => boolean;
  getDayTransactions: (dateStr: string) => SpendingTransaction[];
  getDaySummary: (dateStr: string) => {
    expenseMinor: number;
    incomeMinor: number;
    count: number;
  };
  setSelectedMonthKey: (monthKey: string) => void;
  stepSelectedMonth: (delta: number) => void;
  setSelectedDate: (dateStr: string) => void;
  stepSelectedDate: (deltaDays: number) => void;
  jumpToToday: () => void;
  addTransaction: (input: TransactionInput) => Promise<string>;
  editTransaction: (transactionId: string, input: TransactionInput) => Promise<void>;
  removeTransaction: (transactionId: string) => Promise<void>;
  setMonthBudget: (monthKey: string, budgetMajor: number) => Promise<void>;
  updatePreferences: (patch: Partial<SpendingPreferences>) => Promise<void>;
  retrySync: () => void;
}

const SpendingContext = createContext<SpendingContextValue | undefined>(undefined);

function getAlertStorageKey(uid: string, monthKey: string, threshold: 75 | 90 | 100): string {
  return `ax_spending_alert_${uid}_${monthKey}_${threshold}`;
}

export function SpendingProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const uid = user?.id || '';

  const [todayStr, setTodayStr] = useState<string>(() => getDhakaTodayDateStr());
  const [selectedDate, setSelectedDateState] = useState<string>(() => getDhakaTodayDateStr());
  const [selectedMonthKey, setSelectedMonthKeyState] = useState<string>(() =>
    getDhakaTodayDateStr().slice(0, 7)
  );

  const [transactions, setTransactions] = useState<SpendingTransaction[]>([]);
  const [budgets, setBudgets] = useState<Record<string, MonthlyBudgetRecord>>({});
  const [preferences, setPreferences] = useState<SpendingPreferences>(DEFAULT_SPENDING_PREFERENCES);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncEpoch, setSyncEpoch] = useState<number>(0);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  // Keep Dhaka date fresh across midnight
  useEffect(() => {
    const interval = window.setInterval(() => {
      const next = getDhakaTodayDateStr();
      setTodayStr((prev) => (prev !== next ? next : prev));
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  // Track online / offline connectivity
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Subscribe to Firestore + hydrate private IndexedDB cache
  useEffect(() => {
    if (!uid) {
      setTransactions([]);
      setBudgets({});
      setPreferences(DEFAULT_SPENDING_PREFERENCES);
      setIsLoading(false);
      setSyncError(null);
      return;
    }

    let cancelled = false;
    let receivedTx = false;

    setIsLoading(true);
    setSyncError(null);

    loadCachedSpendingData(uid)
      .then((cached) => {
        if (cancelled) return;
        if (cached.transactions.length > 0) setTransactions(cached.transactions);
        if (Object.keys(cached.budgets).length > 0) setBudgets(cached.budgets);
        setPreferences(cached.preferences);
        if (cached.transactions.length > 0 || Object.keys(cached.budgets).length > 0) {
          setIsLoading(false);
        }
      })
      .catch(() => {});

    const handleErr = (err: unknown) => {
      if (cancelled) return;
      const msg =
        err instanceof Error && err.message.toLowerCase().includes('permission')
          ? 'Permission error syncing spending records. Please sign in again.'
          : 'Unable to sync spending data with cloud. Working from local data.';
      setSyncError(msg);
      setIsLoading(false);
    };

    const unsubTx = subscribeUserTransactions(
      uid,
      (items) => {
        if (cancelled) return;
        receivedTx = true;
        setTransactions(items);
        setSyncError(null);
        setIsLoading(false);
      },
      handleErr
    );

    const unsubBudgets = subscribeUserBudgets(
      uid,
      (map) => {
        if (cancelled) return;
        setBudgets(map);
      },
      handleErr
    );

    const unsubPrefs = subscribeSpendingPreferences(
      uid,
      (prefs) => {
        if (cancelled) return;
        setPreferences(prefs);
      },
      handleErr
    );

    // Fallback timeout so slow/offline networks never stick in skeleton forever
    const fallbackTimer = window.setTimeout(() => {
      if (!cancelled && !receivedTx) {
        setIsLoading(false);
      }
    }, 3500);

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      unsubTx();
      unsubBudgets();
      unsubPrefs();
    };
  }, [uid, syncEpoch]);

  const getEffectiveBudgetMinor = useCallback(
    (monthKey: string): number => {
      const override = budgets[monthKey];
      if (override !== undefined) {
        return override.budgetMinor;
      }
      if (preferences.autoApplyDefaultBudget && preferences.defaultMonthlyBudgetMinor > 0) {
        return preferences.defaultMonthlyBudgetMinor;
      }
      return 0;
    },
    [budgets, preferences.autoApplyDefaultBudget, preferences.defaultMonthlyBudgetMinor]
  );

  const hasExplicitMonthBudget = useCallback(
    (monthKey: string): boolean => Boolean(budgets[monthKey]),
    [budgets]
  );

  const currentMonthKey = todayStr.slice(0, 7);

  const currentMonthAnalytics = useMemo(() => {
    const budgetMinor = getEffectiveBudgetMinor(currentMonthKey);
    return calculateMonthlyAnalytics(transactions, currentMonthKey, budgetMinor, todayStr);
  }, [transactions, currentMonthKey, getEffectiveBudgetMinor, todayStr]);

  const selectedMonthAnalytics = useMemo(() => {
    const budgetMinor = getEffectiveBudgetMinor(selectedMonthKey);
    return calculateMonthlyAnalytics(transactions, selectedMonthKey, budgetMinor, todayStr);
  }, [transactions, selectedMonthKey, getEffectiveBudgetMinor, todayStr]);

  const hasPendingSync = useMemo(() => {
    if (preferences.pendingSync) return true;
    if (transactions.some((t) => t.pendingSync)) return true;
    return (Object.values(budgets) as MonthlyBudgetRecord[]).some((b) => b.pendingSync);
  }, [transactions, budgets, preferences.pendingSync]);

  // Deduplicated in-app budget threshold alerts (75%, 90%, 100%)
  useEffect(() => {
    if (!uid || isLoading) return;
    const { budget } = currentMonthAnalytics;
    if (budget.budgetMinor <= 0 || budget.spentMinor <= 0) return;

    const parsed = parseMonthKey(currentMonthKey);
    const monthLabel = parsed ? formatMonthYear(parsed.year, parsed.month) : currentMonthKey;

    const tryAlert = (threshold: 75 | 90 | 100, enabled: boolean, message: string, tone: 'error' | 'info') => {
      if (!enabled) return;
      const key = getAlertStorageKey(uid, currentMonthKey, threshold);
      try {
        if (window.localStorage.getItem(key) === '1') return;
        window.localStorage.setItem(key, '1');
        showToast(message, tone);
      } catch {
        // Ignore storage quota errors
      }
    };

    if (budget.utilizationPct >= 100) {
      const overText =
        budget.exceededMinor > 0
          ? `Budget exceeded by ${formatBDT(budget.exceededMinor)} for ${monthLabel}.`
          : `You have reached 100% of your ${monthLabel} budget.`;
      tryAlert(100, preferences.alertAt100, overText, 'error');
    } else if (budget.utilizationPct >= 90) {
      tryAlert(
        90,
        preferences.alertAt90,
        `Budget alert: ${Math.round(budget.utilizationPct)}% of your ${monthLabel} budget used.`,
        'error'
      );
    } else if (budget.utilizationPct >= 75) {
      tryAlert(
        75,
        preferences.alertAt75,
        `Heads up: ${Math.round(budget.utilizationPct)}% of your ${monthLabel} budget used.`,
        'info'
      );
    }
  }, [
    uid,
    isLoading,
    currentMonthKey,
    currentMonthAnalytics,
    preferences.alertAt75,
    preferences.alertAt90,
    preferences.alertAt100,
  ]);

  const setSelectedMonthKey = useCallback((monthKey: string) => {
    const parsed = parseMonthKey(monthKey);
    if (!parsed) return;
    setSelectedMonthKeyState(monthKey);
    // Keep selectedDate synced inside the target month
    setSelectedDateState((prev) => {
      if (prev.startsWith(monthKey)) return prev;
      const todayNow = getDhakaTodayDateStr();
      if (todayNow.startsWith(monthKey)) return todayNow;
      return `${monthKey}-01`;
    });
  }, []);

  const stepSelectedMonth = useCallback(
    (delta: number) => {
      const parsed = parseMonthKey(selectedMonthKey);
      if (!parsed) return;
      const next = addMonths(parsed.year, parsed.month, delta);
      setSelectedMonthKey(getMonthKey(next.year, next.month));
    },
    [selectedMonthKey, setSelectedMonthKey]
  );

  const setSelectedDate = useCallback((dateStr: string) => {
    const parsed = parseDateStr(dateStr);
    if (!parsed) return;
    setSelectedDateState(dateStr);
    const nextMonth = getMonthKey(parsed.year, parsed.month);
    setSelectedMonthKeyState((prev) => (prev !== nextMonth ? nextMonth : prev));
  }, []);

  const stepSelectedDate = useCallback(
    (deltaDays: number) => {
      const next = addDays(selectedDate, deltaDays);
      setSelectedDate(next);
    },
    [selectedDate, setSelectedDate]
  );

  const jumpToToday = useCallback(() => {
    const nowDate = getDhakaTodayDateStr();
    setTodayStr(nowDate);
    setSelectedDateState(nowDate);
    setSelectedMonthKeyState(nowDate.slice(0, 7));
  }, []);

  const getDayTransactions = useCallback(
    (dateStr: string): SpendingTransaction[] => {
      return transactions
        .filter((t) => t.transactionDate === dateStr)
        .sort((a, b) => b.occurredAt - a.occurredAt);
    },
    [transactions]
  );

  const getDaySummary = useCallback(
    (dateStr: string) => {
      let expenseMinor = 0;
      let incomeMinor = 0;
      let count = 0;
      for (const tx of transactions) {
        if (tx.transactionDate !== dateStr) continue;
        count += 1;
        if (tx.type === 'expense') expenseMinor += tx.amountMinor;
        else incomeMinor += tx.amountMinor;
      }
      return { expenseMinor, incomeMinor, count };
    },
    [transactions]
  );

  const updatePreferences = useCallback(
    async (patch: Partial<SpendingPreferences>) => {
      if (!uid) throw new Error('You must be signed in.');
      const next: SpendingPreferences = {
        ...preferences,
        ...patch,
      };
      setPreferences(next);
      await saveSpendingPreferences(uid, next);
    },
    [uid, preferences]
  );

  const addTransaction = useCallback(
    async (input: TransactionInput): Promise<string> => {
      if (!uid) throw new Error('You must be signed in.');
      const id = await createSpendingTransaction(uid, input);

      // Remember last payment method & mark onboarding complete quietly
      if (
        preferences.lastPaymentMethod !== input.paymentMethod ||
        !preferences.onboardingCompleted
      ) {
        saveSpendingPreferences(uid, {
          ...preferences,
          lastPaymentMethod: input.paymentMethod,
          onboardingCompleted: true,
        }).catch(() => {});
      }

      // Focus the date of the newly added entry
      setSelectedDate(input.transactionDate);
      return id;
    },
    [uid, preferences, setSelectedDate]
  );

  const editTransaction = useCallback(
    async (transactionId: string, input: TransactionInput): Promise<void> => {
      if (!uid) throw new Error('You must be signed in.');
      await updateSpendingTransaction(uid, transactionId, input);
    },
    [uid]
  );

  const removeTransaction = useCallback(
    async (transactionId: string): Promise<void> => {
      if (!uid) throw new Error('You must be signed in.');
      await deleteSpendingTransaction(uid, transactionId);
    },
    [uid]
  );

  const setMonthBudget = useCallback(
    async (monthKey: string, budgetMajor: number): Promise<void> => {
      if (!uid) throw new Error('You must be signed in.');
      await saveMonthlyBudget(uid, monthKey, budgetMajor);
      if (!preferences.onboardingCompleted) {
        saveSpendingPreferences(uid, {
          ...preferences,
          onboardingCompleted: true,
        }).catch(() => {});
      }
    },
    [uid, preferences]
  );

  const retrySync = useCallback(() => {
    setSyncError(null);
    setSyncEpoch((prev) => prev + 1);
  }, []);

  const value = useMemo<SpendingContextValue>(
    () => ({
      transactions,
      budgets,
      preferences,
      selectedMonthKey,
      selectedDate,
      todayStr,
      isLoading,
      isOnline,
      hasPendingSync,
      syncError,
      currentMonthAnalytics,
      selectedMonthAnalytics,
      getEffectiveBudgetMinor,
      hasExplicitMonthBudget,
      getDayTransactions,
      getDaySummary,
      setSelectedMonthKey,
      stepSelectedMonth,
      setSelectedDate,
      stepSelectedDate,
      jumpToToday,
      addTransaction,
      editTransaction,
      removeTransaction,
      setMonthBudget,
      updatePreferences,
      retrySync,
    }),
    [
      transactions,
      budgets,
      preferences,
      selectedMonthKey,
      selectedDate,
      todayStr,
      isLoading,
      isOnline,
      hasPendingSync,
      syncError,
      currentMonthAnalytics,
      selectedMonthAnalytics,
      getEffectiveBudgetMinor,
      hasExplicitMonthBudget,
      getDayTransactions,
      getDaySummary,
      setSelectedMonthKey,
      stepSelectedMonth,
      setSelectedDate,
      stepSelectedDate,
      jumpToToday,
      addTransaction,
      editTransaction,
      removeTransaction,
      setMonthBudget,
      updatePreferences,
      retrySync,
    ]
  );

  return <SpendingContext.Provider value={value}>{children}</SpendingContext.Provider>;
}

export function useSpending(): SpendingContextValue {
  const ctx = useContext(SpendingContext);
  if (!ctx) {
    throw new Error('useSpending must be used within a SpendingProvider');
  }
  return ctx;
}
