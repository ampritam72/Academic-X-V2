/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { getCacheData, setCacheData } from '../lib/cacheDB';
import { normalizeTimeTo24h, parseDateStr } from '../utils/calendarDateUtils';
import {
  computeOccurredAtEpoch,
  getMonthKey,
  parseMonthKey,
  toMinorUnits,
} from '../utils/spendingMath';
import {
  DEFAULT_SPENDING_PREFERENCES,
  EXPENSE_CATEGORY_ORDER,
  INCOME_CATEGORY_ORDER,
  PAYMENT_METHOD_ORDER,
  type MonthlyBudgetRecord,
  type PaymentMethodId,
  type SpendingCategoryId,
  type SpendingPreferences,
  type SpendingTransaction,
  type TransactionInput,
  type TransactionType,
} from '../types/spending';

const recentSubmissions = new Map<string, number>();

function generateTransactionId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `tx_${Date.now().toString(36)}_${rand}`.slice(0, 64);
}

export function getTransactionsCacheKey(userId: string): string {
  return `user_spending_tx_${userId}`;
}

export function getBudgetsCacheKey(userId: string): string {
  return `user_spending_budgets_${userId}`;
}

export function getPrefsCacheKey(userId: string): string {
  return `user_spending_prefs_${userId}`;
}

export async function loadCachedSpendingData(userId: string): Promise<{
  transactions: SpendingTransaction[];
  budgets: Record<string, MonthlyBudgetRecord>;
  preferences: SpendingPreferences;
}> {
  const [tx, budgets, prefs] = await Promise.all([
    getCacheData<SpendingTransaction[]>(getTransactionsCacheKey(userId)),
    getCacheData<Record<string, MonthlyBudgetRecord>>(getBudgetsCacheKey(userId)),
    getCacheData<SpendingPreferences>(getPrefsCacheKey(userId)),
  ]);

  return {
    transactions: Array.isArray(tx) ? tx : [],
    budgets: budgets && typeof budgets === 'object' ? budgets : {},
    preferences: prefs ? { ...DEFAULT_SPENDING_PREFERENCES, ...prefs } : DEFAULT_SPENDING_PREFERENCES,
  };
}

function sanitizeTransactionPayload(userId: string, input: TransactionInput) {
  const type: TransactionType = input.type === 'income' ? 'income' : 'expense';
  const amountMinor = Math.min(1000000000, Math.max(1, toMinorUnits(input.amountMajor)));
  const validCats =
    type === 'expense'
      ? (EXPENSE_CATEGORY_ORDER as readonly string[])
      : (INCOME_CATEGORY_ORDER as readonly string[]);
  const categoryId: SpendingCategoryId = validCats.includes(input.categoryId)
    ? input.categoryId
    : type === 'expense'
    ? 'others_expense'
    : 'others_income';
  const paymentMethod: PaymentMethodId = PAYMENT_METHOD_ORDER.includes(input.paymentMethod)
    ? input.paymentMethod
    : 'cash';

  const parsedDate = parseDateStr(input.transactionDate);
  const transactionDate = parsedDate ? input.transactionDate.trim() : '2026-01-01';
  const monthKey = parsedDate
    ? getMonthKey(parsedDate.year, parsedDate.month)
    : transactionDate.slice(0, 7);
  const transactionTime = normalizeTimeTo24h(input.transactionTime || '') || '12:00';
  const occurredAt = computeOccurredAtEpoch(transactionDate, transactionTime);

  return {
    userId,
    type,
    amountMinor,
    categoryId,
    paymentMethod,
    note: String(input.note || '').trim().slice(0, 240),
    transactionDate,
    monthKey,
    transactionTime,
    occurredAt,
  };
}

function mapDocToTransaction(
  id: string,
  data: Record<string, any>,
  pendingSync: boolean
): SpendingTransaction | null {
  if (!data || typeof data.amountMinor !== 'number' || data.amountMinor <= 0) return null;
  if (!parseDateStr(String(data.transactionDate || ''))) return null;
  const type: TransactionType = data.type === 'income' ? 'income' : 'expense';
  const validCats =
    type === 'expense'
      ? (EXPENSE_CATEGORY_ORDER as readonly string[])
      : (INCOME_CATEGORY_ORDER as readonly string[]);
  const categoryId: SpendingCategoryId = validCats.includes(data.categoryId)
    ? data.categoryId
    : type === 'expense'
    ? 'others_expense'
    : 'others_income';
  const paymentMethod: PaymentMethodId = PAYMENT_METHOD_ORDER.includes(data.paymentMethod)
    ? data.paymentMethod
    : 'cash';

  return {
    id,
    userId: String(data.userId || ''),
    type,
    amountMinor: Math.round(data.amountMinor),
    categoryId,
    paymentMethod,
    note: String(data.note || ''),
    transactionDate: String(data.transactionDate),
    monthKey: String(data.monthKey || String(data.transactionDate).slice(0, 7)),
    transactionTime: String(data.transactionTime || '12:00'),
    occurredAt:
      typeof data.occurredAt === 'number'
        ? data.occurredAt
        : computeOccurredAtEpoch(String(data.transactionDate), String(data.transactionTime || '12:00')),
    pendingSync,
  };
}

export function subscribeUserTransactions(
  userId: string,
  onUpdate: (items: SpendingTransaction[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'users', userId, 'transactions'), limit(800));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const list: SpendingTransaction[] = [];
      snap.docs.forEach((d) => {
        const mapped = mapDocToTransaction(
          d.id,
          d.data() as Record<string, any>,
          d.metadata.hasPendingWrites
        );
        if (mapped) list.push(mapped);
      });
      list.sort((a, b) => b.occurredAt - a.occurredAt);
      onUpdate(list);
      setCacheData(getTransactionsCacheKey(userId), list).catch(() => {});
    },
    (error) => {
      console.warn('Transactions snapshot error:', error);
      onError?.(error);
    }
  );
}

export function subscribeUserBudgets(
  userId: string,
  onUpdate: (budgets: Record<string, MonthlyBudgetRecord>) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, 'users', userId, 'monthlyBudgets'), limit(60));
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const map: Record<string, MonthlyBudgetRecord> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as Record<string, any>;
        if (!parseMonthKey(d.id)) return;
        map[d.id] = {
          monthKey: d.id,
          budgetMinor: Math.max(0, Math.round(Number(data.budgetMinor) || 0)),
          pendingSync: d.metadata.hasPendingWrites,
        };
      });
      onUpdate(map);
      setCacheData(getBudgetsCacheKey(userId), map).catch(() => {});
    },
    (error) => {
      console.warn('Monthly budgets snapshot error:', error);
      onError?.(error);
    }
  );
}

export function subscribeSpendingPreferences(
  userId: string,
  onUpdate: (prefs: SpendingPreferences) => void,
  onError?: (err: unknown) => void
): () => void {
  const ref = doc(db, 'users', userId, 'spendingSettings', 'preferences');
  return onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_SPENDING_PREFERENCES);
        return;
      }
      const data = snap.data() as Record<string, any>;
      const prefs: SpendingPreferences = {
        defaultMonthlyBudgetMinor: Math.max(
          0,
          Math.round(Number(data.defaultMonthlyBudgetMinor) || 0)
        ),
        autoApplyDefaultBudget: data.autoApplyDefaultBudget !== false,
        enableIncomeTracking: data.enableIncomeTracking !== false,
        alertAt75: data.alertAt75 !== false,
        alertAt90: data.alertAt90 !== false,
        alertAt100: data.alertAt100 !== false,
        lastPaymentMethod: PAYMENT_METHOD_ORDER.includes(data.lastPaymentMethod)
          ? data.lastPaymentMethod
          : 'cash',
        onboardingCompleted: Boolean(data.onboardingCompleted),
        pendingSync: snap.metadata.hasPendingWrites,
      };
      onUpdate(prefs);
      setCacheData(getPrefsCacheKey(userId), prefs).catch(() => {});
    },
    (error) => {
      console.warn('Spending preferences snapshot error:', error);
      onError?.(error);
    }
  );
}

export async function createSpendingTransaction(
  userId: string,
  input: TransactionInput
): Promise<string> {
  const payload = sanitizeTransactionPayload(userId, input);
  const fp = `${userId}|${payload.type}|${payload.amountMinor}|${payload.categoryId}|${payload.paymentMethod}|${payload.transactionDate}|${payload.note.toLowerCase()}`;
  const prevTs = recentSubmissions.get(fp);
  if (prevTs && Date.now() - prevTs < 3500) {
    throw new Error('This exact entry was just saved. Please wait a moment.');
  }
  recentSubmissions.set(fp, Date.now());

  const id = generateTransactionId();
  const path = `users/${userId}/transactions/${id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'transactions', id), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    recentSubmissions.delete(fp);
    handleFirestoreError(error, 'create', path);
    throw error;
  }
}

export async function updateSpendingTransaction(
  userId: string,
  transactionId: string,
  input: TransactionInput
): Promise<void> {
  const payload = sanitizeTransactionPayload(userId, input);
  const path = `users/${userId}/transactions/${transactionId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'transactions', transactionId), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function deleteSpendingTransaction(
  userId: string,
  transactionId: string
): Promise<void> {
  const path = `users/${userId}/transactions/${transactionId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'transactions', transactionId));
  } catch (error) {
    handleFirestoreError(error, 'delete', path);
    throw error;
  }
}

export async function saveMonthlyBudget(
  userId: string,
  monthKey: string,
  budgetMajor: number
): Promise<void> {
  if (!parseMonthKey(monthKey)) {
    throw new Error('Invalid month selected.');
  }
  const budgetMinor = Math.min(1000000000, Math.max(0, toMinorUnits(budgetMajor)));
  const path = `users/${userId}/monthlyBudgets/${monthKey}`;
  try {
    await setDoc(doc(db, 'users', userId, 'monthlyBudgets', monthKey), {
      userId,
      monthKey,
      budgetMinor,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}

export async function saveSpendingPreferences(
  userId: string,
  prefs: SpendingPreferences
): Promise<void> {
  const path = `users/${userId}/spendingSettings/preferences`;
  try {
    await setDoc(doc(db, 'users', userId, 'spendingSettings', 'preferences'), {
      userId,
      defaultMonthlyBudgetMinor: Math.min(
        1000000000,
        Math.max(0, Math.round(prefs.defaultMonthlyBudgetMinor || 0))
      ),
      autoApplyDefaultBudget: Boolean(prefs.autoApplyDefaultBudget),
      enableIncomeTracking: Boolean(prefs.enableIncomeTracking),
      alertAt75: Boolean(prefs.alertAt75),
      alertAt90: Boolean(prefs.alertAt90),
      alertAt100: Boolean(prefs.alertAt100),
      lastPaymentMethod: PAYMENT_METHOD_ORDER.includes(prefs.lastPaymentMethod)
        ? prefs.lastPaymentMethod
        : 'cash',
      onboardingCompleted: Boolean(prefs.onboardingCompleted),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, 'update', path);
    throw error;
  }
}
