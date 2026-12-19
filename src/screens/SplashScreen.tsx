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
      className="fixed inset-0 bg-[#EEF4FF] dark:bg-[#04091D] flex flex-col items-center justify-between text-[#0B1228] dark:text-white overflow-hidden pt-[max(2.25rem,env(safe-area-inset-top,0px))] pb-[max(2.25rem,env(safe-area-inset-bottom,0px))] pl-[max(1.5rem,env(safe-area-inset-left,0px))] pr-[max(1.5rem,env(safe-area-inset-right,0px))] cursor-pointer select-none"
    >
      {/* Eye-Catching Layered Brand Mesh Background (GPU-friendly, zero blur filter lag) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 12% 14%, rgba(26, 100, 240, 0.34) 0%, transparent 46%), radial-gradient(circle at 88% 18%, rgba(6, 182, 212, 0.28) 0%, transparent 44%), radial-gradient(circle at 82% 86%, rgba(109, 40, 217, 0.24) 0%, transparent 46%), radial-gradient(circle at 16% 84%, rgba(37, 99, 235, 0.28) 0%, transparent 48%), linear-gradient(160deg, #E8F1FF 0%, #F7FAFF 45%, #E4EEFF 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden dark:block absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 14% 16%, rgba(26, 100, 240, 0.42) 0%, transparent 48%), radial-gradient(circle at 86% 20%, rgba(34, 211, 238, 0.24) 0%, transparent 45%), radial-gradient(circle at 80% 84%, rgba(109, 40, 217, 0.30) 0%, transparent 48%), radial-gradient(circle at 18% 82%, rgba(29, 78, 216, 0.30) 0%, transparent 50%), linear-gradient(160deg, #040B24 0%, #061030 50%, #091744 100%)',
        }}
      />
      {/* Crisp Architectural Grid Lines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.35] dark:opacity-[0.16]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(26, 100, 240, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(26, 100, 240, 0.14) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
          maskImage: 'radial-gradient(circle at 50% 48%, black 22%, transparent 78%)',
          WebkitMaskImage: 'radial-gradient(circle at 50% 48%, black 22%, transparent 78%)',
        }}
      />
      {/* Top & Bottom Rich Brand Decorative Waves */}
      <svg
        className="absolute top-0 left-0 w-full h-72 pointer-events-none opacity-95 dark:opacity-40"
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
            <stop offset="0%" stopColor="#1A64F0" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="splashWaveTop2" x1="0" y1="0" x2="440" y2="195" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#06B6D4" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1A64F0" stopOpacity="0.22" />
          </linearGradient>
        </defs>
      </svg>

      <svg
        className="absolute bottom-0 left-0 w-full h-80 pointer-events-none opacity-95 dark:opacity-40"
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
            <stop offset="0%" stopColor="#2563EB" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#1A64F0" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id="splashWaveBottom2" x1="0" y1="140" x2="440" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6D28D9" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#06B6D4" stopOpacity="0.26" />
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
        {/* Academic X Emblem with Crisp Orbital Rings */}
        <div className="relative w-32 h-32 mb-4 flex items-center justify-center">
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-[36px] border-2 border-[#1A64F0]/25 dark:border-[#60A5FA]/30 rotate-6"
          />
          <div
            aria-hidden="true"
            className="absolute -inset-2 rounded-[40px] border border-[#06B6D4]/25 -rotate-6"
          />
          {!imgFailed ? (
            <div className="w-28 h-28 rounded-[28px] overflow-hidden shadow-[0_16px_38px_rgba(26,100,240,0.42)] ring-4 ring-white/85 dark:ring-white/20 relative z-10">
              <img
                src="/assets/images/logo.png"
                alt="Academic X Logo"
                className="w-full h-full object-cover"
                onError={() => setImgFailed(true)}
              />
            </div>
          ) : (
            <div className="w-28 h-28 rounded-[28px] clay-glass-blue flex items-center justify-center text-white font-extrabold text-4xl tracking-tighter relative z-10">
              AX
            </div>
          )}
        </div>

        {/* Title (v2.0 badge removed) */}
        <div className="relative inline-flex flex-col items-center mb-4">
          <h1 className="text-[36px] leading-tight font-extrabold tracking-tight text-[#0B1228] dark:text-white">
            Academic <span className="bg-gradient-to-r from-[#06B6D4] via-[#1A64F0] to-[#6D28D9] bg-clip-text text-transparent">X</span>
          </h1>
        </div>

        {/* VU CSE Companion Badge */}
        <div className="px-5 py-2 rounded-full clay-glass text-[#0F172A] dark:text-blue-100 text-[13px] font-semibold mb-5">
          VU CSE Companion
        </div>

        {/* Academic Tagline */}
        <p className="text-[15px] font-semibold text-[#1E293B] dark:text-slate-200 leading-relaxed max-w-[270px] mb-8">
          Your Academic, Routine, Study &amp; Campus Club Companion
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
            className="h-full rounded-full bg-gradient-to-r from-[#06B6D4] via-[#1A64F0] to-[#6D28D9]"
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
