/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion, type PanInfo } from 'motion/react';
import { X, ChevronRight } from 'lucide-react';
import {
  EVENT_CATEGORY_META,
  EVENT_CATEGORY_ORDER,
  type CalendarEventType,
} from '../../types/calendar';
import { EventCategoryIcon } from './EventCategoryIcon';
import { formatReadableDate } from '../../utils/calendarDateUtils';

interface AddEventTypeSheetProps {
  isOpen: boolean;
  targetDate: string;
  onClose: () => void;
  onSelectType: (type: CalendarEventType) => void;
}

export function AddEventTypeSheet({
  isOpen,
  targetDate,
  onClose,
  onSelectType,
}: AddEventTypeSheetProps) {
  const prefersReduced = useReducedMotion();
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  // Keyboard accessibility (Escape to dismiss + initial focus management)
  useEffect(() => {
    if (!isOpen) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
      prevFocused?.focus?.();
    };
  }, [isOpen, onClose]);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 90 || info.velocity.y > 420) {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-schedule-sheet-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] bg-slate-950/55 backdrop-blur-[3px] flex items-end justify-center"
        >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            transition={
              prefersReduced
                ? { duration: 0.12 }
                : { type: 'spring', stiffness: 350, damping: 32, mass: 0.9 }
            }
            drag={prefersReduced ? false : 'y'}
            dragConstraints={{ top: 0, bottom: 320 }}
            dragElastic={{ top: 0.04, bottom: 0.28 }}
            onDragEnd={handleDragEnd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] ax-modal-card rounded-t-[28px] overflow-hidden max-h-[88dvh] flex flex-col"
          >
            {/* Brand Header */}
            <div className="ax-brand-header px-5 pt-3 pb-4 text-white shrink-0">
              <div className="w-11 h-1.5 rounded-full bg-white/40 mx-auto mb-3.5 cursor-grab active:cursor-grabbing" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2
                    id="add-schedule-sheet-title"
                    className="text-[20px] font-extrabold text-white tracking-tight leading-tight"
                  >
                    Add Schedule
                  </h2>
                  <p className="text-[12px] font-medium text-blue-100/90 mt-0.5">
                    Select the event type ·{' '}
                    <span className="text-white font-bold">
                      {formatReadableDate(targetDate)}
                    </span>
                  </p>
                </div>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={onClose}
                  aria-label="Close Add Schedule sheet"
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center active:scale-90 transition-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer"
                >
                  <X size={18} strokeWidth={2.3} />
                </button>
              </div>
            </div>

            {/* 5 Semantic Event Category Rows */}
            <div className="px-5 pt-4 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] overflow-y-auto no-scrollbar space-y-2.5">
              {EVENT_CATEGORY_ORDER.map((type, idx) => {
                const meta = EVENT_CATEGORY_META[type];
                return (
                  <motion.button
                    key={type}
                    type="button"
                    initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      delay: prefersReduced ? 0 : idx * 0.035,
                      duration: 0.2,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                    onClick={() => onSelectType(type)}
                    className="w-full p-3.5 rounded-[18px] bg-[#F8FAFF] dark:bg-[#152240] hover:bg-[#EFF5FF] dark:hover:bg-[#1B2C52] border border-[#8BB8FE]/70 dark:border-[#2563EB]/60 flex items-center gap-3.5 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A64F0] cursor-pointer"
                  >
                    <div
                      className={`w-12 h-12 rounded-[15px] flex items-center justify-center shrink-0 ${meta.iconWellClass}`}
                    >
                      <EventCategoryIcon type={type} size={22} strokeWidth={2.2} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                        {meta.label}
                      </p>
                      <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                        {meta.description}
                      </p>
                    </div>
                    <ChevronRight
                      size={18}
                      className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0"
                    />
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
