/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export interface ToastMessage {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

type ToastListener = (toast: ToastMessage) => void;
const listeners = new Set<ToastListener>();

export function showToast(message: string, type: 'success' | 'error' | 'info' = 'info') {
  const toast: ToastMessage = {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    message,
    type,
  };
  listeners.forEach((listener) => listener(toast));
}

export function ToastContainer() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const handler: ToastListener = (newToast) => {
      setToasts((prev) => [...prev.slice(-2), newToast]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
      }, 3500);
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, []);

  return (
    <div className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[200] w-full max-w-[420px] pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] pointer-events-none flex flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: -16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className={`pointer-events-auto backdrop-blur-2xl px-4 py-3 rounded-[18px] shadow-[0_12px_28px_-6px_rgba(26,100,240,0.18),inset_0_2px_4px_rgba(255,255,255,0.85)] dark:shadow-[0_14px_32px_rgba(0,0,0,0.65),inset_0_1px_2px_rgba(255,255,255,0.1)] border flex items-center gap-3 ${
              t.type === 'success'
                ? 'bg-emerald-50/92 dark:bg-emerald-950/92 border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-100'
                : t.type === 'error'
                ? 'bg-rose-50/92 dark:bg-rose-950/92 border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-100'
                : 'bg-white/90 dark:bg-[#111B33]/90 border-[#D4E4FC] dark:border-[#1A64F0]/40 text-[#0F172A] dark:text-slate-100'
            }`}
          >
            {t.type === 'success' && <CheckCircle2 size={17} className="text-emerald-600 dark:text-emerald-400 shrink-0" />}
            {t.type === 'error' && <AlertCircle size={17} className="text-rose-600 dark:text-rose-400 shrink-0" />}
            {t.type === 'info' && <Info size={17} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />}
            <p className="text-xs font-bold flex-1 leading-snug">{t.message}</p>
            <button
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="opacity-60 hover:opacity-100 p-1 rounded-full transition-opacity"
              aria-label="Dismiss notification"
            >
              <X size={14} />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
