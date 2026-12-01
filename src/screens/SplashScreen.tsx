/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
}

export function SplashScreen({ onComplete }: SplashScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const timer = setTimeout(onComplete, 3000);
    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      onClick={onComplete}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onComplete();
      }}
      className="fixed inset-0 bg-[#F5F8FF] dark:bg-[#070D1F] flex flex-col items-center justify-between text-[#0F172A] dark:text-white overflow-hidden pt-[max(2.25rem,env(safe-area-inset-top,0px))] pb-[max(2.25rem,env(safe-area-inset-bottom,0px))] pl-[max(1.5rem,env(safe-area-inset-left,0px))] pr-[max(1.5rem,env(safe-area-inset-right,0px))] cursor-pointer select-none"
    >
      {/* Top & Bottom Soft Blue Decorative Waves */}
      <svg
        className="absolute top-0 left-0 w-full h-72 pointer-events-none opacity-90 dark:opacity-25"
        viewBox="0 0 440 280"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M0 0H440V180C360 120 280 230 160 190C75 162 30 215 0 240V0Z"
          fill="url(#splashWaveTop1)"
        />
        <path
          d="M0 0H440V130C340 190 220 95 110 155C50 188 18 175 0 195V0Z"
          fill="url(#splashWaveTop2)"
        />
        <defs>
          <linearGradient id="splashWaveTop1" x1="220" y1="0" x2="220" y2="240" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DBECFF" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#EBF3FF" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="splashWaveTop2" x1="0" y1="0" x2="440" y2="195" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CBE4FF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.2" />
          </linearGradient>
        </defs>
      </svg>

      <svg
        className="absolute bottom-0 left-0 w-full h-80 pointer-events-none opacity-90 dark:opacity-25"
        viewBox="0 0 440 300"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M0 110C95 55 205 155 315 95C375 62 415 80 440 100V300H0V110Z"
          fill="url(#splashWaveBottom1)"
        />
        <path
          d="M0 165C120 220 245 120 355 170C398 190 422 182 440 168V300H0V165Z"
          fill="url(#splashWaveBottom2)"
        />
        <defs>
          <linearGradient id="splashWaveBottom1" x1="220" y1="60" x2="220" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EBF3FF" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#D6E9FF" stopOpacity="0.85" />
          </linearGradient>
          <linearGradient id="splashWaveBottom2" x1="0" y1="140" x2="440" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CBE4FF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.35" />
          </linearGradient>
        </defs>
      </svg>

      {/* Top Spacer */}
      <div className="h-2" />

      {/* Center Brand Identity */}
      <motion.div
        initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 flex flex-col items-center text-center max-w-[340px] w-full"
      >
        {/* Academic X Emblem */}
        <div className="relative w-28 h-28 mb-3 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-[#1A64F0]/14 blur-2xl" />
          {!imgFailed ? (
            <img
              src="/assets/images/logo.png"
              alt="Academic X Logo"
              referrerPolicy="no-referrer"
              className="w-24 h-24 object-contain relative z-10 drop-shadow-[0_8px_18px_rgba(26,100,240,0.22)]"
              onError={(e) => {
                const target = e.currentTarget;
                if (!target.src.includes('raw.githubusercontent.com')) {
                  target.src =
                    'https://raw.githubusercontent.com/abirmahmudpritam001/Academic-X/main/assets/logo.png';
                } else {
                  setImgFailed(true);
                }
              }}
            />
          ) : (
            <div className="w-24 h-24 rounded-3xl clay-glass-blue flex items-center justify-center text-white font-extrabold text-4xl tracking-tighter relative z-10">
              AX
            </div>
          )}
        </div>

        {/* Title + v2.0 Badge */}
        <div className="relative inline-flex flex-col items-center mb-4">
          <h1 className="text-[34px] leading-tight font-extrabold tracking-tight text-[#0F172A] dark:text-white">
            Academic <span className="text-[#1A64F0]">X</span>
          </h1>
          <div className="self-end -mt-1 mr-1 px-2.5 py-0.5 rounded-full clay-glass-blue text-white text-[11px] font-bold">
            v2.0
          </div>
        </div>

        {/* VU CSE Companion Badge */}
        <div className="px-5 py-2 rounded-full clay-glass text-[#0F172A] dark:text-blue-100 text-[13px] font-semibold mb-5">
          VU CSE Companion
        </div>

        {/* Academic Tagline */}
        <p className="text-[15px] font-semibold text-[#1E293B] dark:text-slate-200 leading-relaxed max-w-[270px] mb-8">
          Your Smart AI Academic, Routine, Study &amp; Campus Club Companion
        </p>

        {/* Inspirational Quote */}
        <div className="px-4 py-3 rounded-2xl clay-glass">
          <p className="text-[14px] font-semibold text-[#0F172A] dark:text-slate-100 leading-snug">
            <span className="text-[#1A64F0] text-lg font-extrabold mr-1">“</span>
            Discipline Today,
            <br />a Better CSE Tomorrow.
            <span className="text-[#1A64F0] text-lg font-extrabold ml-1">”</span>
          </p>
        </div>
      </motion.div>

      {/* Bottom Loading Bar */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.25 }}
        className="relative z-10 w-full max-w-[260px] flex flex-col items-center gap-2.5 pb-1"
      >
        <div className="w-full h-2.5 bg-[#DCE8FA] dark:bg-slate-800 rounded-full overflow-hidden p-0.5 shadow-inner">
          <motion.div
            className="h-full rounded-full bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0]"
            initial={{ width: '15%' }}
            animate={{ width: '100%' }}
            transition={{ duration: 2.7, ease: 'easeInOut' }}
          />
        </div>
        <p className="text-[12px] font-medium text-[#475569] dark:text-slate-400">
          Loading Academic X...
        </p>
      </motion.div>
    </div>
  );
}
