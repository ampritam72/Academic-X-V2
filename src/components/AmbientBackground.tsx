/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, useReducedMotion } from 'motion/react';
import {
  Atom,
  BookOpen,
  Code2,
  Compass,
  Cpu,
  GraduationCap,
  Sparkles,
  Terminal,
} from 'lucide-react';

/**
 * Ambient Academic X canvas featuring very light, softly blurred brand-blue
 * accents, neutral-slate geometric shapes, and blurred floating academic/CS icons
 * over a crisp White Mode / Deep Midnight Dark Mode backdrop.
 * Purely compositor-animated and pointer-events-none.
 */
export function AmbientBackground() {
  const prefersReduced = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none select-none [contain:strict]"
    >
      {/* Top gradient horizon tint */}
      <div className="ax-top-horizon" />

      {/* ==================================================================== */}
      {/* 1. Whisper-Soft Radial Color Shades (Zero CSS blur, GPU-composited)  */}
      {/* ==================================================================== */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { x: [0, -14, 6, 0], y: [0, 16, -6, 0], scale: [1, 1.06, 0.97, 1] }
        }
        transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-24 -right-24 w-[360px] h-[360px] rounded-full will-change-transform transform-gpu bg-[radial-gradient(circle,rgba(26,100,240,0.14)_0%,rgba(56,189,248,0.06)_42%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(26,100,240,0.15)_0%,rgba(34,211,238,0.07)_44%,transparent_72%)]"
      />

      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { x: [0, 16, -8, 0], y: [0, -14, 8, 0], scale: [1, 1.06, 0.97, 1] }
        }
        transition={{ duration: 21, repeat: Infinity, ease: 'easeInOut', delay: 1.5 }}
        className="absolute top-[20%] -left-28 w-[350px] h-[350px] rounded-full will-change-transform transform-gpu bg-[radial-gradient(circle,rgba(100,116,139,0.12)_0%,rgba(26,100,240,0.07)_44%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(26,100,240,0.12)_0%,rgba(56,189,248,0.06)_46%,transparent_72%)]"
      />

      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { x: [0, -12, 10, 0], y: [0, -12, 10, 0], scale: [1, 1.05, 0.98, 1] }
        }
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut', delay: 3 }}
        className="absolute top-[52%] -right-24 w-[350px] h-[350px] rounded-full will-change-transform transform-gpu bg-[radial-gradient(circle,rgba(26,100,240,0.12)_0%,rgba(148,163,184,0.08)_44%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(43,123,255,0.12)_0%,rgba(6,182,212,0.06)_46%,transparent_72%)]"
      />

      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { x: [0, 12, -6, 0], y: [0, 12, -8, 0], scale: [1, 1.05, 1] }
        }
        transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
        className="absolute -bottom-28 -left-20 w-[350px] h-[350px] rounded-full will-change-transform transform-gpu bg-[radial-gradient(circle,rgba(100,116,139,0.12)_0%,rgba(26,100,240,0.07)_44%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(6,182,212,0.10)_0%,rgba(26,100,240,0.09)_46%,transparent_72%)]"
      />

      {/* ==================================================================== */}
      {/* 2. Soft Slate & Subtle Brand-Blue Geometric Shapes (GPU-composited)  */}
      {/* ==================================================================== */}
      {/* Soft dot matrix — upper left */}
      <svg
        className="absolute top-14 left-2 w-32 h-32 text-slate-400/24 dark:text-[#38BDF8]/14"
        viewBox="0 0 120 120"
        fill="currentColor"
      >
        {Array.from({ length: 25 }).map((_, idx) => {
          const row = Math.floor(idx / 5);
          const col = idx % 5;
          return <circle key={idx} cx={12 + col * 24} cy={12 + row * 24} r={2.5} />;
        })}
      </svg>

      {/* Top-right rotating orbital double ring */}
      <motion.div
        animate={prefersReduced ? undefined : { rotate: 360 }}
        transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
        className="absolute -top-10 -right-10 w-48 h-48 rounded-full border-2 border-dashed border-slate-400/24 dark:border-[#38BDF8]/15 flex items-center justify-center will-change-transform transform-gpu"
      >
        <div className="w-30 h-30 rounded-full border-2 border-[#1A64F0]/18 dark:border-[#22D3EE]/14" />
      </motion.div>

      {/* Upper-left tilted frosted diamond */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { rotate: [16, 26, 16], y: [0, -10, 0] }
        }
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-[17%] -left-6 w-24 h-24 rounded-[26px] will-change-transform transform-gpu bg-gradient-to-br from-slate-300/26 via-slate-200/20 to-[#1A64F0]/12 dark:from-[#22D3EE]/10 dark:to-[#1A64F0]/11 border border-slate-400/18 dark:border-[#38BDF8]/12"
      />

      {/* Mid-canvas flowing ribbon wave */}
      <svg
        className="absolute top-[37%] inset-x-0 w-full h-48 text-slate-400/22 dark:text-[#38BDF8]/12"
        viewBox="0 0 440 180"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M-20 96 C 75 24, 175 156, 285 82 C 355 34, 415 58, 460 92"
          stroke="#64748B"
          strokeOpacity="0.22"
          strokeWidth="2.5"
          strokeDasharray="8 6"
        />
        <path
          d="M-20 124 C 95 54, 210 170, 325 104 C 385 70, 425 84, 460 112"
          stroke="#1A64F0"
          strokeOpacity="0.16"
          strokeWidth="2"
        />
      </svg>

      {/* Mid-right rounded square */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { rotate: [-14, -24, -14], y: [0, 12, 0] }
        }
        transition={{ duration: 13, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-[45%] -right-7 w-28 h-28 rounded-[28px] will-change-transform transform-gpu bg-gradient-to-br from-[#1A64F0]/12 via-slate-300/22 to-slate-200/20 dark:from-[#2B7BFF]/11 dark:to-[#06B6D4]/09 border border-slate-400/16 dark:border-[#38BDF8]/12"
      />

      {/* Lower-right geometric arch ring */}
      <motion.div
        animate={prefersReduced ? undefined : { rotate: -360 }}
        transition={{ duration: 54, repeat: Infinity, ease: 'linear' }}
        className="absolute bottom-[11%] -right-12 w-44 h-44 rounded-full border-2 border-slate-400/22 dark:border-[#38BDF8]/14 flex items-center justify-center will-change-transform transform-gpu"
      >
        <div className="w-26 h-26 rounded-full border-2 border-dashed border-[#1A64F0]/18 dark:border-[#22D3EE]/14" />
      </motion.div>

      {/* Bottom-left dot cluster */}
      <svg
        className="absolute bottom-20 left-3 w-28 h-28 text-slate-400/24 dark:text-[#38BDF8]/14"
        viewBox="0 0 96 96"
        fill="currentColor"
      >
        {Array.from({ length: 16 }).map((_, idx) => {
          const row = Math.floor(idx / 4);
          const col = idx % 4;
          return <circle key={idx} cx={10 + col * 24} cy={10 + row * 24} r={2.5} />;
        })}
      </svg>

      {/* ==================================================================== */}
      {/* 3. Soft Floating Academic & CS Vector Icons (GPU-composited)         */}
      {/* ==================================================================== */}
      {/* Graduation Cap — top right */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { y: [0, -8, 0], rotate: [-10, -4, -10] }
        }
        transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute top-[9%] right-4 w-12 h-12 rounded-[16px] will-change-transform transform-gpu opacity-[0.42] dark:opacity-[0.40] bg-gradient-to-br from-slate-200/75 to-[#1A64F0]/22 dark:from-[#1A64F0]/26 dark:to-[#22D3EE]/20 border border-slate-300/70 dark:border-[#38BDF8]/26 flex items-center justify-center text-slate-600 dark:text-[#7DD3FC]"
      >
        <GraduationCap size={23} strokeWidth={2} />
      </motion.div>

      {/* Code2 — upper left */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { y: [0, 9, 0], rotate: [10, 16, 10] }
        }
        transition={{ duration: 8.5, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
        className="absolute top-[23%] left-3.5 w-11 h-11 rounded-[15px] will-change-transform transform-gpu opacity-[0.38] dark:opacity-[0.38] bg-gradient-to-br from-slate-200/75 to-[#1A64F0]/20 dark:from-[#06B6D4]/24 dark:to-[#1A64F0]/20 border border-slate-300/70 dark:border-[#22D3EE]/24 flex items-center justify-center text-[#1A64F0] dark:text-[#67E8F9]"
      >
        <Code2 size={21} strokeWidth={2} />
      </motion.div>

      {/* Atom — upper-mid right */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { y: [0, -7, 0], rotate: [0, 18, 0] }
        }
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut', delay: 1.4 }}
        className="absolute top-[37%] right-3 w-11 h-11 rounded-full will-change-transform transform-gpu opacity-[0.40] dark:opacity-[0.36] bg-gradient-to-br from-slate-200/75 to-slate-300/60 dark:from-[#2B7BFF]/24 dark:to-[#22D3EE]/18 border border-slate-300/70 dark:border-[#60A5FA]/22 flex items-center justify-center text-slate-600 dark:text-[#93C5FD]"
      >
        <Atom size={21} strokeWidth={2} />
      </motion.div>

      {/* BookOpen — mid left */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { y: [0, 8, 0], rotate: [-12, -5, -12] }
        }
        transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
        className="absolute top-[54%] left-3 w-11 h-11 rounded-[15px] will-change-transform transform-gpu opacity-[0.38] dark:opacity-[0.36] bg-gradient-to-br from-slate-200/75 to-[#1A64F0]/18 dark:from-[#1A64F0]/24 dark:to-[#38BDF8]/18 border border-slate-300/70 dark:border-[#60A5FA]/22 flex items-center justify-center text-slate-600 dark:text-[#93C5FD]"
      >
        <BookOpen size={21} strokeWidth={2} />
      </motion.div>

      {/* Cpu — lower-mid right */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { y: [0, -9, 0], rotate: [8, 15, 8] }
        }
        transition={{ duration: 9.5, repeat: Infinity, ease: 'easeInOut', delay: 2 }}
        className="absolute top-[69%] right-3.5 w-11 h-11 rounded-[15px] will-change-transform transform-gpu opacity-[0.38] dark:opacity-[0.36] bg-gradient-to-br from-slate-200/75 to-[#1A64F0]/20 dark:from-[#06B6D4]/24 dark:to-[#2B7BFF]/18 border border-slate-300/70 dark:border-[#38BDF8]/22 flex items-center justify-center text-[#1A64F0] dark:text-[#7DD3FC]"
      >
        <Cpu size={21} strokeWidth={2} />
      </motion.div>

      {/* Terminal — lower left */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { y: [0, 7, 0], rotate: [-8, -14, -8] }
        }
        transition={{ duration: 8.8, repeat: Infinity, ease: 'easeInOut', delay: 1.1 }}
        className="absolute top-[79%] left-4 w-10 h-10 rounded-[13px] will-change-transform transform-gpu opacity-[0.36] dark:opacity-[0.34] bg-gradient-to-br from-slate-200/75 to-slate-300/60 dark:from-[#1A64F0]/22 dark:to-[#0284C7]/18 border border-slate-300/70 dark:border-[#60A5FA]/22 flex items-center justify-center text-slate-600 dark:text-[#93C5FD]"
      >
        <Terminal size={19} strokeWidth={2} />
      </motion.div>

      {/* Sparkles — bottom right */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { y: [0, -6, 0], scale: [1, 1.08, 1] }
        }
        transition={{ duration: 6.8, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
        className="absolute bottom-[13%] right-5 w-10 h-10 rounded-full will-change-transform transform-gpu opacity-[0.40] dark:opacity-[0.38] bg-gradient-to-br from-slate-200/75 to-[#1A64F0]/20 dark:from-[#2B7BFF]/24 dark:to-[#22D3EE]/18 border border-slate-300/70 dark:border-[#38BDF8]/22 flex items-center justify-center text-[#1A64F0] dark:text-[#7DD3FC]"
      >
        <Sparkles size={19} strokeWidth={2} />
      </motion.div>

      {/* Compass — bottom-mid left */}
      <motion.div
        animate={
          prefersReduced
            ? undefined
            : { y: [0, 6, 0], rotate: [12, 22, 12] }
        }
        transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut', delay: 2.4 }}
        className="absolute bottom-[24%] left-[42%] w-10 h-10 rounded-full will-change-transform transform-gpu opacity-[0.34] dark:opacity-[0.32] bg-gradient-to-br from-slate-200/70 to-slate-300/55 dark:from-[#22D3EE]/20 dark:to-[#1A64F0]/18 border border-slate-300/65 dark:border-[#38BDF8]/20 flex items-center justify-center text-slate-600 dark:text-[#67E8F9]"
      >
        <Compass size={19} strokeWidth={1.95} />
      </motion.div>
    </div>
  );
}
