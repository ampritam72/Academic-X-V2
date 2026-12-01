/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';

/* -------------------------------------------------------------------------- */
/* Base Shimmer Bone                                                          */
/* -------------------------------------------------------------------------- */
interface SkeletonBoneProps {
  className?: string;
}

export function SkeletonBone({ className = '' }: SkeletonBoneProps) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-bone rounded-lg ${className}`}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* 1. Dashboard: Today's Class Timeline Skeleton                              */
/* -------------------------------------------------------------------------- */
export function DashboardTimelineSkeleton() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label="Loading today's class timeline"
      className="space-y-4"
    >
      {/* NextClassCountdown Hero Skeleton */}
      <div className="clay-well p-3.5 rounded-[18px] flex items-center gap-3.5">
        <div className="w-[54px] h-[54px] rounded-full border-[4px] border-[#DCE8FA] dark:border-slate-700 flex items-center justify-center shrink-0">
          <SkeletonBone className="w-8 h-3 rounded-md" />
        </div>
        <div className="flex-1 min-w-0 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <SkeletonBone className="h-3.5 w-20 rounded-md" />
            <SkeletonBone className="h-4 w-16 rounded-full" />
          </div>
          <SkeletonBone className="h-4 w-3/4 rounded-md" />
          <SkeletonBone className="h-3 w-1/2 rounded-md" />
        </div>
      </div>

      {/* Vertical Timeline Slots */}
      <div className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[8px] before:top-3 before:bottom-3 before:w-[2px] before:bg-[#DCE8FA] dark:before:bg-slate-800">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="clay-well relative flex items-center justify-between gap-2.5 py-2 px-2.5 rounded-xl"
          >
            <span className="absolute -left-5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] rounded-full bg-[#EBF3FF] dark:bg-slate-800 border-2 border-[#D4E4FC] dark:border-slate-700" />
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center gap-2">
                <SkeletonBone className="h-3.5 w-16 rounded-md" />
                <SkeletonBone className="h-3.5 w-28 rounded-md" />
              </div>
              <SkeletonBone className="h-3 w-40 rounded-md" />
            </div>
            <SkeletonBone className="h-5 w-14 rounded-md shrink-0" />
          </div>
        ))}
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Dashboard: Recent AI Study Notes Skeleton                               */
/* -------------------------------------------------------------------------- */
export function DashboardNotesSkeleton({ count = 2 }: { count?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label="Loading recent AI study notes"
      className="space-y-2.5"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="hybrid-card rounded-[20px] p-3.5 flex items-center gap-3"
        >
          <SkeletonBone className="w-10 h-10 rounded-xl shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <SkeletonBone className="h-3.5 w-2/3 rounded-md" />
            <SkeletonBone className="h-3 w-1/3 rounded-md" />
          </div>
          <SkeletonBone className="w-5 h-5 rounded-full shrink-0" />
        </div>
      ))}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. RoutineScreen Skeleton                                                  */
/* -------------------------------------------------------------------------- */
export function RoutineSkeleton({ count = 4 }: { count?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label="Loading class routine"
      className="space-y-3.5"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="hybrid-card rounded-[20px] p-4 flex items-stretch gap-3"
        >
          {/* Left Vertical Bar */}
          <SkeletonBone className="w-1 rounded-full shrink-0" />
          <div className="flex-1 min-w-0 space-y-3">
            {/* Top Row: Slot Pill + Time */}
            <div className="flex items-center justify-between gap-2">
              <SkeletonBone className="h-5 w-14 rounded-full" />
              <SkeletonBone className="h-4 w-28 rounded-md" />
            </div>
            {/* Middle Row: Course Code + Title + Theory/Lab Badge */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <SkeletonBone className="h-4 w-16 rounded-md shrink-0" />
                <SkeletonBone className="h-4 w-32 rounded-md" />
              </div>
              <SkeletonBone className="h-5 w-16 rounded-full shrink-0" />
            </div>
            {/* Bottom Row: Room & Faculty Chips */}
            <div className="flex items-center gap-2 pt-0.5">
              <SkeletonBone className="h-6 w-20 rounded-full" />
              <SkeletonBone className="h-6 w-28 rounded-full" />
            </div>
          </div>
        </div>
      ))}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. ResourceHub Skeleton                                                    */
/* -------------------------------------------------------------------------- */
export function ResourceHubSkeleton({ count = 4 }: { count?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label="Loading course resources"
      className="space-y-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="hybrid-card p-4 rounded-[20px] flex items-center gap-3.5"
        >
          <SkeletonBone className="w-11 h-11 rounded-xl shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center gap-2">
              <SkeletonBone className="h-3 w-14 rounded-md" />
              <SkeletonBone className="h-3 w-12 rounded-md" />
            </div>
            <SkeletonBone className="h-4 w-4/5 rounded-md" />
            <SkeletonBone className="h-3 w-1/3 rounded-md" />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <SkeletonBone className="w-9 h-9 rounded-xl" />
            <SkeletonBone className="w-9 h-9 rounded-xl" />
          </div>
        </div>
      ))}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. SmartStudySuite AI Engine Skeleton                                      */
/* -------------------------------------------------------------------------- */
interface SmartStudySkeletonProps {
  variant: 'notes' | 'planner' | 'viva' | 'quiz';
  isHandwritten?: boolean;
}

export function SmartStudySkeleton({ variant, isHandwritten }: SmartStudySkeletonProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      aria-busy="true"
      aria-label={`Generating ${variant}`}
      className="space-y-4"
    >
      {variant === 'notes' && (
        <div
          className={`p-5 rounded-[20px] space-y-4 ${
            isHandwritten
              ? 'bg-[#fcfaf0] border border-[#e8e4d8] shadow-[0_10px_28px_rgba(15,23,42,0.06)]'
              : 'hybrid-card'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles size={15} className="text-[#1A64F0] animate-pulse" />
              <span className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider">
                Synthesizing Smart Notes...
              </span>
            </div>
            <SkeletonBone className="w-5 h-5 rounded-full" />
          </div>
          <SkeletonBone className="h-5 w-2/3 rounded-md" />
          <div className="space-y-2.5">
            <SkeletonBone className="h-3.5 w-full rounded-md" />
            <SkeletonBone className="h-3.5 w-11/12 rounded-md" />
            <SkeletonBone className="h-3.5 w-4/5 rounded-md" />
          </div>
          <SkeletonBone className="h-4 w-1/2 rounded-md pt-1" />
          <div className="space-y-2 pl-3 border-l-2 border-[#DCE8FA] dark:border-slate-700">
            <SkeletonBone className="h-3 w-5/6 rounded-md" />
            <SkeletonBone className="h-3 w-3/4 rounded-md" />
            <SkeletonBone className="h-3 w-4/5 rounded-md" />
          </div>
        </div>
      )}

      {variant === 'planner' && (
        <div className="hybrid-card p-5 rounded-[20px] space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles size={15} className="text-[#1A64F0] animate-pulse" />
            <span className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider">
              Building Study Protocol...
            </span>
          </div>
          {[0, 1, 2].map((block) => (
            <div
              key={block}
              className="clay-well p-3.5 rounded-[14px] space-y-2"
            >
              <div className="flex items-center justify-between">
                <SkeletonBone className="h-4 w-28 rounded-md" />
                <SkeletonBone className="h-4 w-16 rounded-full" />
              </div>
              <SkeletonBone className="h-3 w-full rounded-md" />
              <SkeletonBone className="h-3 w-2/3 rounded-md" />
            </div>
          ))}
        </div>
      )}

      {variant === 'viva' && (
        <div className="space-y-3.5">
          {[1, 2, 3].map((qNum) => (
            <div
              key={qNum}
              className="hybrid-card p-5 rounded-[20px] space-y-3.5"
            >
              <div className="flex items-start gap-3">
                <div className="clay-well w-7 h-7 rounded-[10px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] font-extrabold text-xs shrink-0">
                  Q{qNum}
                </div>
                <div className="flex-1 space-y-2 pt-0.5">
                  <SkeletonBone className="h-3.5 w-full rounded-md" />
                  <SkeletonBone className="h-3.5 w-3/4 rounded-md" />
                </div>
              </div>
              <div className="flex gap-2">
                <SkeletonBone className="flex-1 h-9 rounded-[12px]" />
                <SkeletonBone className="w-20 h-9 rounded-[12px]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {variant === 'quiz' && (
        <div className="space-y-4">
          {[1, 2].map((qNum) => (
            <div
              key={qNum}
              className="hybrid-card p-5 rounded-[20px] space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider">
                  Question {qNum}
                </span>
                <Sparkles size={13} className="text-[#1A64F0] animate-pulse" />
              </div>
              <SkeletonBone className="h-4 w-11/12 rounded-md" />
              <div className="space-y-2">
                {[0, 1, 2, 3].map((opt) => (
                  <div key={opt} aria-hidden="true" className="skeleton-bone h-10 w-full rounded-[12px]" />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. SlideAnalyzer AI Insight Skeleton                                       */
/* -------------------------------------------------------------------------- */
export function SlideAnalyzerSkeleton() {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label="Analyzing slides"
      className="space-y-3"
    >
      <div className="hybrid-card-blue p-5 rounded-[20px] text-left space-y-3.5">
        <div className="flex items-center gap-2">
          <Sparkles className="text-[#1A64F0] dark:text-[#60A5FA] animate-pulse" size={16} />
          <span className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider">
            Extracting Core Concepts...
          </span>
        </div>
        <SkeletonBone className="h-5 w-3/5 rounded-md" />
        <div className="space-y-2">
          <SkeletonBone className="h-3.5 w-full rounded-md" />
          <SkeletonBone className="h-3.5 w-11/12 rounded-md" />
          <SkeletonBone className="h-3.5 w-4/5 rounded-md" />
        </div>
        <SkeletonBone className="h-4 w-2/5 rounded-md pt-1" />
        <div className="space-y-2">
          <SkeletonBone className="h-3 w-5/6 rounded-md" />
          <SkeletonBone className="h-3 w-2/3 rounded-md" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <SkeletonBone className="h-12 w-full rounded-[14px]" />
        <SkeletonBone className="h-12 w-full rounded-[14px]" />
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 7. CodeExplainer Breakdown Skeleton                                        */
/* -------------------------------------------------------------------------- */
export function CodeExplainerSkeleton({ mode = 'Explanation' }: { mode?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label={`Generating ${mode}`}
      className="flex-1 flex flex-col p-2 space-y-4 min-h-[280px]"
    >
      <div className="flex items-center gap-2">
        <Sparkles className="text-[#1A64F0] dark:text-[#60A5FA] animate-pulse" size={16} />
        <span className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider">
          Generating {mode}...
        </span>
      </div>

      {/* Code Block Preview Skeleton */}
      <div className="p-4 rounded-[14px] bg-[#070D1F] border border-slate-800 space-y-2">
        <div className="h-3 w-1/3 rounded bg-slate-700/70 animate-pulse" />
        <div className="h-3 w-4/5 rounded bg-slate-800 animate-pulse" />
        <div className="h-3 w-2/3 rounded bg-slate-800 animate-pulse" />
      </div>

      {/* Explanation Bullets */}
      <div className="space-y-2.5">
        <SkeletonBone className="h-4 w-1/2 rounded-md" />
        <SkeletonBone className="h-3.5 w-full rounded-md" />
        <SkeletonBone className="h-3.5 w-11/12 rounded-md" />
        <SkeletonBone className="h-3.5 w-4/5 rounded-md" />
        <SkeletonBone className="h-3.5 w-3/4 rounded-md" />
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 9. NoticeBoard Skeleton (Tab-Aware)                                        */
/* -------------------------------------------------------------------------- */
export function NoticeBoardSkeleton({
  tab,
  count = 3,
}: {
  tab: 'section' | 'dept' | 'assignments';
  count?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label={`Loading ${tab} items`}
      className="space-y-3"
    >
      {Array.from({ length: count }).map((_, idx) => {
        if (tab === 'section') {
          return (
            <div
              key={idx}
              className="hybrid-card p-4 rounded-[20px] space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <SkeletonBone className="w-9 h-9 rounded-full shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <SkeletonBone className="h-3.5 w-36 rounded-md" />
                  <SkeletonBone className="h-3 w-16 rounded-md" />
                </div>
              </div>
              <div className="space-y-2">
                <SkeletonBone className="h-3.5 w-full rounded-md" />
                <SkeletonBone className="h-3.5 w-4/5 rounded-md" />
              </div>
            </div>
          );
        }

        if (tab === 'dept') {
          return (
            <div
              key={idx}
              className="hybrid-card p-4 rounded-[20px] space-y-3"
            >
              <div className="flex items-center justify-between">
                <SkeletonBone className="h-5 w-28 rounded-md" />
                <SkeletonBone className="h-3.5 w-20 rounded-md" />
              </div>
              <SkeletonBone className="h-4 w-5/6 rounded-md" />
              <SkeletonBone className="h-3.5 w-28 rounded-md" />
            </div>
          );
        }

        return (
          <div
            key={idx}
            className="hybrid-card p-4 rounded-[20px] space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <SkeletonBone className="h-5 w-16 rounded-md" />
                <SkeletonBone className="h-5 w-20 rounded-md" />
              </div>
              <SkeletonBone className="h-5 w-16 rounded-full" />
            </div>
            <SkeletonBone className="h-4 w-3/4 rounded-md" />
            <SkeletonBone className="h-3.5 w-32 rounded-md" />
            <div className="pt-2 border-t border-[#DCE8FA]/60 dark:border-[#1E2E52]">
              <SkeletonBone className="h-9 w-full rounded-xl" />
            </div>
          </div>
        );
      })}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 10. ChatScreen Conversation List Skeleton                                  */
/* -------------------------------------------------------------------------- */
export function ChatListSkeleton({ count = 5 }: { count?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label="Loading conversations"
      className="space-y-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="hybrid-card p-4 rounded-[20px] flex items-center gap-3.5"
        >
          <SkeletonBone className="w-12 h-12 rounded-full shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <SkeletonBone className="h-4 w-1/2 rounded-md" />
              <SkeletonBone className="h-3 w-12 rounded-md shrink-0" />
            </div>
            <SkeletonBone className="h-3.5 w-3/4 rounded-md" />
          </div>
        </div>
      ))}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 11. RecentActivities Skeleton                                              */
/* -------------------------------------------------------------------------- */
export function RecentActivitiesSkeleton({ count = 5 }: { count?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label="Loading recent activities"
      className="space-y-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="hybrid-card p-4 rounded-[20px] flex items-center gap-3.5"
        >
          <SkeletonBone className="w-11 h-11 rounded-[14px] shrink-0" />
          <div className="flex-1 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <SkeletonBone className="h-4 w-32 rounded-md" />
              <SkeletonBone className="h-3 w-12 rounded-md" />
            </div>
            <SkeletonBone className="h-3.5 w-3/4 rounded-md" />
          </div>
        </div>
      ))}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* 12. AdminDashboard Stats & Directory Skeleton                              */
/* -------------------------------------------------------------------------- */
export function AdminStatsSkeleton() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      aria-busy="true"
      aria-label="Loading admin stats"
      className="space-y-5"
    >
      <div className="grid grid-cols-2 gap-3.5">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="hybrid-card p-4 rounded-[20px] space-y-2.5"
          >
            <SkeletonBone className="w-10 h-10 rounded-[12px]" />
            <SkeletonBone className="h-3 w-20 rounded-md" />
            <SkeletonBone className="h-6 w-14 rounded-md" />
          </div>
        ))}
      </div>
      <div className="space-y-2.5">
        {[0, 1, 2].map((row) => (
          <div
            key={row}
            className="hybrid-card p-4 rounded-[20px] flex items-center gap-3"
          >
            <SkeletonBone className="w-10 h-10 rounded-full shrink-0" />
            <div className="flex-1 space-y-1.5">
              <SkeletonBone className="h-3.5 w-36 rounded-md" />
              <SkeletonBone className="h-3 w-24 rounded-md" />
            </div>
            <SkeletonBone className="h-6 w-16 rounded-full" />
          </div>
        ))}
      </div>
    </motion.div>
  );
}
