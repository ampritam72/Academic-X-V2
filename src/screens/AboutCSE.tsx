/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ChevronLeft, Info, Globe, LogIn, GraduationCap, ChevronRight } from 'lucide-react';

interface AboutCSEProps {
  onBack: () => void;
}

export function AboutCSE({ onBack }: AboutCSEProps) {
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
      <header className="px-5 safe-top-header clay-header flex items-center gap-3.5">
        <button
          onClick={onBack}
          className="w-10 h-10 bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well rounded-[14px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-transform"
        >
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">Dept. of CSE, VU</h1>
          <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA]">Varendra University Official Links</p>
        </div>
      </header>

      <div className="p-5">
        <p className="text-xs text-[#475569] dark:text-slate-400 font-medium leading-relaxed mb-5">
          Computer Science &amp; Engineering at Varendra University — programs, resources, and official student portals.
        </p>

        <div className="space-y-3">
          {links.map((link, index) => (
            <a
              key={index}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="block clay-glass clay-hover p-4 rounded-[20px]"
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
                <ChevronRight className="text-slate-400" size={18} />
              </div>
            </a>
          ))}
        </div>

        <div className="mt-10 p-4 rounded-[16px] bg-[#EBF3FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52]">
          <p className="text-xs text-[#1A64F0] dark:text-[#60A5FA] font-semibold italic">
            — Abir Mahmud Pritam · Batch 32nd · Dept. of CSE, VU
          </p>
        </div>
      </div>
    </div>
  );
}
