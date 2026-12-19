/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  Wallet,
  Bell,
  CloudCheck,
  CloudOff,
  CloudUpload,
  RefreshCw,
  FileDown,
  Loader2,
  TrendingUp,
} from 'lucide-react';
import { useSpending } from '../../context/SpendingContext';
import { formatMonthYear } from '../../utils/calendarDateUtils';
import { formatBDT, fromMinorUnits, parseMonthKey, toMinorUnits } from '../../utils/spendingMath';
import { showToast } from '../Toast';

interface SpendingSettingsViewProps {
  onOpenReport: () => void;
  onBack: () => void;
}

const BUDGET_PRESETS = [5000, 8000, 10000, 15000] as const;

export function SpendingSettingsView({ onOpenReport, onBack }: SpendingSettingsViewProps) {
  const {
    selectedMonthKey,
    preferences,
    getEffectiveBudgetMinor,
    hasExplicitMonthBudget,
    setMonthBudget,
    updatePreferences,
    isOnline,
    hasPendingSync,
    syncError,
    retrySync,
  } = useSpending();

  const parsedMonth = parseMonthKey(selectedMonthKey);
  const monthLabel = parsedMonth
    ? formatMonthYear(parsedMonth.year, parsedMonth.month)
    : selectedMonthKey;

  const currentEffectiveMinor = getEffectiveBudgetMinor(selectedMonthKey);
  const [monthBudgetInput, setMonthBudgetInput] = useState<string>(() =>
    currentEffectiveMinor > 0 ? String(Math.round(fromMinorUnits(currentEffectiveMinor))) : ''
  );
  const [defaultBudgetInput, setDefaultBudgetInput] = useState<string>(() =>
    preferences.defaultMonthlyBudgetMinor > 0
      ? String(Math.round(fromMinorUnits(preferences.defaultMonthlyBudgetMinor)))
      : ''
  );
  const [isSavingMonth, setIsSavingMonth] = useState(false);
  const [isSavingDefault, setIsSavingDefault] = useState(false);

  useEffect(() => {
    setMonthBudgetInput(
      currentEffectiveMinor > 0 ? String(Math.round(fromMinorUnits(currentEffectiveMinor))) : ''
    );
  }, [currentEffectiveMinor, selectedMonthKey]);

  useEffect(() => {
    setDefaultBudgetInput(
      preferences.defaultMonthlyBudgetMinor > 0
        ? String(Math.round(fromMinorUnits(preferences.defaultMonthlyBudgetMinor)))
        : ''
    );
  }, [preferences.defaultMonthlyBudgetMinor]);

  const handleSaveMonthBudget = async () => {
    const num = monthBudgetInput.trim() === '' ? 0 : parseFloat(monthBudgetInput);
    if (!Number.isFinite(num) || num < 0 || num > 10_000_000) {
      showToast('Enter a valid budget between ৳ 0 and ৳ 10,000,000.', 'error');
      return;
    }
    setIsSavingMonth(true);
    try {
      await setMonthBudget(selectedMonthKey, num);
      showToast(
        num > 0
          ? `${monthLabel} budget updated to ${formatBDT(toMinorUnits(num))}.`
          : `${monthLabel} budget cleared.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save budget.', 'error');
    } finally {
      setIsSavingMonth(false);
    }
  };

  const handleSaveDefaultBudget = async () => {
    const num = defaultBudgetInput.trim() === '' ? 0 : parseFloat(defaultBudgetInput);
    if (!Number.isFinite(num) || num < 0 || num > 10_000_000) {
      showToast('Enter a valid default budget between ৳ 0 and ৳ 10,000,000.', 'error');
      return;
    }
    setIsSavingDefault(true);
    try {
      await updatePreferences({
        defaultMonthlyBudgetMinor: toMinorUnits(num),
        onboardingCompleted: true,
      });
      showToast('Recurring default monthly budget saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save default budget.', 'error');
    } finally {
      setIsSavingDefault(false);
    }
  };

  const togglePref = async (
    key: 'autoApplyDefaultBudget' | 'enableIncomeTracking' | 'alertAt75' | 'alertAt90' | 'alertAt100',
    value: boolean
  ) => {
    try {
      await updatePreferences({ [key]: value });
    } catch {
      showToast('Could not update setting right now.', 'error');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll">
      {/* Header */}
      <header className="sticky top-0 z-30 px-4 safe-top-header pb-3 ax-brand-header text-white flex items-center gap-2.5">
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
            Budget &amp; Settings
          </h1>
          <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
            Configure limits, alerts, and preferences
          </p>
        </div>
      </header>

      <main className="px-4 pt-4 space-y-4">
        {/* 1. Selected Month Budget */}
        <section className="ax-card rounded-[22px] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wallet size={17} className="text-[#1A64F0] dark:text-[#60A5FA]" />
              <div>
                <h2 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                  {monthLabel} Budget
                </h2>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                  {hasExplicitMonthBudget(selectedMonthKey)
                    ? 'Custom budget set for this month'
                    : preferences.autoApplyDefaultBudget &&
                      preferences.defaultMonthlyBudgetMinor > 0
                    ? 'Using recurring default monthly budget'
                    : 'No budget set for this month'}
                </p>
              </div>
            </div>
          </div>

          <div className="relative">
            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA]">
              ৳
            </span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              value={monthBudgetInput}
              onChange={(e) => setMonthBudgetInput(e.target.value)}
              placeholder="e.g. 8000"
              className="ax-input w-full h-12 rounded-[14px] pl-9 pr-4 text-[18px] font-extrabold font-mono tabular-nums"
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {BUDGET_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setMonthBudgetInput(String(preset))}
                className="h-9 rounded-xl bg-[#EBF3FF] dark:bg-[#172546] border border-[#8BB8FE] dark:border-[#2563EB] hover:bg-[#DBEAFE] text-[11.5px] font-extrabold font-mono text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
              >
                ৳{preset.toLocaleString()}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleSaveMonthBudget}
            disabled={isSavingMonth}
            className="w-full h-11 rounded-[14px] gradient-btn text-[13px] font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {isSavingMonth && <Loader2 size={15} className="animate-spin" />}
            Save {monthLabel} Budget
          </button>
        </section>

        {/* 2. Recurring Default Monthly Budget */}
        <section className="ax-card rounded-[22px] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                Recurring Monthly Budget
              </h2>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                Automatically apply this default cap to new months
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.autoApplyDefaultBudget}
              onClick={() =>
                togglePref('autoApplyDefaultBudget', !preferences.autoApplyDefaultBudget)
              }
              className={`w-12 h-7 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                preferences.autoApplyDefaultBudget
                  ? 'bg-[#1A64F0]'
                  : 'bg-slate-300 dark:bg-slate-700'
              }`}
            >
              <span
                className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                  preferences.autoApplyDefaultBudget ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[15px] font-extrabold text-[#64748B]">
                ৳
              </span>
              <input
                type="number"
                inputMode="decimal"
                min={0}
                value={defaultBudgetInput}
                onChange={(e) => setDefaultBudgetInput(e.target.value)}
                placeholder="Default monthly amount"
                className="ax-input w-full h-11 rounded-[13px] pl-8 pr-3 text-[15px] font-bold font-mono"
              />
            </div>
            <button
              type="button"
              onClick={handleSaveDefaultBudget}
              disabled={isSavingDefault}
              className="px-4 h-11 rounded-[13px] bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm text-[12.5px] font-extrabold hover:opacity-95 cursor-pointer disabled:opacity-60 shrink-0"
            >
              {isSavingDefault ? 'Saving...' : 'Save'}
            </button>
          </div>
        </section>

        {/* 3. Income Tracking Toggle */}
        <section className="ax-card rounded-[22px] p-4 flex items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
              <TrendingUp size={17} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                Income Tracking
              </h2>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                Track pocket money, tuition, scholarships &amp; net cash flow
              </p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preferences.enableIncomeTracking}
            onClick={() => togglePref('enableIncomeTracking', !preferences.enableIncomeTracking)}
            className={`w-12 h-7 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
              preferences.enableIncomeTracking
                ? 'bg-emerald-600'
                : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`block w-6 h-6 rounded-full bg-white shadow transition-transform ${
                preferences.enableIncomeTracking ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </section>

        {/* 4. In-App Budget Threshold Alerts */}
        <section className="ax-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Bell size={16} className="text-[#1A64F0] dark:text-[#60A5FA]" />
            <div>
              <h2 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                In-App Budget Alerts
              </h2>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                Shown once per month inside the app when crossed
              </p>
            </div>
          </div>

          {(
            [
              {
                key: 'alertAt75' as const,
                label: '75% Warning Alert',
                desc: 'Notify when spending reaches 75% of budget',
                checked: preferences.alertAt75,
              },
              {
                key: 'alertAt90' as const,
                label: '90% Danger Alert',
                desc: 'Notify when spending reaches 90% of budget',
                checked: preferences.alertAt90,
              },
              {
                key: 'alertAt100' as const,
                label: '100% Exceeded Alert',
                desc: 'Notify immediately when budget is exceeded',
                checked: preferences.alertAt100,
              },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="flex items-center justify-between gap-3 pt-2 border-t border-[#E6EEF9] dark:border-[#1E2E52]"
            >
              <div className="min-w-0">
                <p className="text-[12.5px] font-bold text-[#0F172A] dark:text-white">
                  {item.label}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400">{item.desc}</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={item.checked}
                onClick={() => togglePref(item.key, !item.checked)}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                  item.checked ? 'bg-[#1A64F0]' : 'bg-slate-300 dark:bg-slate-700'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    item.checked ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          ))}
        </section>

        {/* 5. Sync Status & Report Shortcut */}
        <section className="ax-card rounded-[22px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {!isOnline ? (
                <CloudOff size={18} className="text-amber-500 shrink-0" />
              ) : hasPendingSync ? (
                <CloudUpload size={18} className="text-amber-500 shrink-0" />
              ) : (
                <CloudCheck size={18} className="text-emerald-500 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
                  {!isOnline
                    ? 'Offline Mode'
                    : hasPendingSync
                    ? 'Pending Cloud Sync'
                    : 'Private Cloud Sync Active'}
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                  {syncError
                    ? syncError
                    : !isOnline
                    ? 'Entries are saved locally and sync automatically when online'
                    : 'Only visible to your signed-in account'}
                </p>
              </div>
            </div>

            {syncError && (
              <button
                type="button"
                onClick={retrySync}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EBF3FF] dark:bg-[#172546] text-[#1A64F0] dark:text-[#60A5FA] text-[11.5px] font-bold shrink-0 cursor-pointer"
              >
                <RefreshCw size={12} />
                Retry
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenReport}
            className="w-full h-11 rounded-[14px] bg-[#F5F8FF] dark:bg-[#131E3A] hover:bg-[#EBF3FF] dark:hover:bg-[#172546] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#0F172A] dark:text-white text-[13px] font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileDown size={16} className="text-[#1A64F0] dark:text-[#60A5FA]" />
            Export {monthLabel} PDF Report
          </button>
        </section>
      </main>
    </div>
  );
}
