/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, Info, Globe, LogIn, GraduationCap, ChevronRight } from 'lucide-react';

interface AboutCSEProps {
  onBack: () => void;
}

export function AboutCSE({ onBack }: AboutCSEProps) {
  const prefersReduced = useReducedMotion();
  const links = [
    {
      title: 'Overview',
      subtitle: 'Program details & curriculum',
      icon: <Info size={20} />,
      iconBg: 'bg-[#EBF3FF] dark:bg-[#1A64F0]/15 text-[#1A64F0] dark:text-[#60A5FA] border-[#DCE8FA] dark:border-[#1A64F0]/30',
      url: 'https://vu.edu.bd/academics/programs/6/b-sc-in-cse',
    },
    {
      title: 'Visit Website',
      subtitle: 'Official VU & department pages',
      icon: <Globe size={20} />,
      iconBg: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30',
      url: 'https://vu.edu.bd/academics/departments/computer-science-and-engineering',
    },
    {
      title: 'Student Log In',
      subtitle: 'Portal for results, notices & more',
      icon: <LogIn size={20} />,
      iconBg: 'bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-200 dark:border-sky-500/30',
      url: 'http://160.187.25.3:8083/front/student/login',
    },
    {
      title: 'University Home',
      subtitle: 'Varendra University main site',
      icon: <GraduationCap size={20} />,
      iconBg: 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-500/30',
      url: 'https://vu.edu.bd/',
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center gap-3.5 sticky top-0 z-30">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go Back"
          className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
            <GraduationCap size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">Dept. of CSE, VU</h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">Varendra University Official Links</p>
          </div>
        </div>
      </header>

      <div className="p-5 space-y-5">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="clay-glass-blue rounded-[22px] p-5 text-white flex items-center justify-between gap-4"
        >
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/18 border border-white/25 text-[10px] font-extrabold uppercase tracking-wider text-blue-50">
              Varendra University
            </span>
            <h2 className="text-[16px] font-extrabold tracking-tight mt-1.5">
              B.Sc. in Computer Science &amp; Engineering
            </h2>
            <p className="text-[11.5px] text-blue-100/90 font-medium leading-relaxed mt-1">
              Official curriculum overview, department notices, academic portals, and campus links.
            </p>
          </div>
        </motion.div>

        <div className="space-y-3">
          {links.map((link, index) => (
            <motion.a
              key={index}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={prefersReduced ? undefined : { y: -3, scale: 1.012 }}
              whileTap={prefersReduced ? undefined : { scale: 0.982 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28, delay: prefersReduced ? 0 : index * 0.045 }}
              className="group block clay-glass clay-hover p-4 rounded-[20px]"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                  <div className={`w-12 h-12 rounded-[14px] border clay-icon-well flex items-center justify-center ${link.iconBg}`}>
                    {link.icon}
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-slate-100">{link.title}</h3>
                    <p className="text-[11px] text-[#64748B] font-medium">{link.subtitle}</p>
                  </div>
                </div>
                <ChevronRight className="text-slate-400 transition-transform duration-150 group-hover:translate-x-1 group-hover:text-[#1A64F0] dark:group-hover:text-[#38BDF8]" size={18} />
              </div>
            </motion.a>
          ))}
        </div>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: prefersReduced ? 0 : 0.22 }}
          className="mt-6 p-4 rounded-[18px] bg-[#EBF3FF] dark:bg-[#101E42] border-[1.5px] border-[#8BB8FE] dark:border-[#2563EB] shadow-[0_6px_16px_-4px_rgba(26,100,240,0.22)]"
        >
          <p className="text-xs text-[#1A64F0] dark:text-[#60A5FA] font-bold italic">
            — Abir Mahmud Pritam · Batch 32nd · Dept. of CSE, VU
          </p>
        </motion.div>
      </div>
    </div>
  );
}
