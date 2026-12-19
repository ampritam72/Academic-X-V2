/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, Code, Github, Globe, Award } from 'lucide-react';
import { ImagePreviewModal, type PreviewItem } from '../components/ImagePreviewModal';

interface AboutDeveloperProps {
  onBack: () => void;
}

const DEVELOPERS = [
  {
    name: 'Abir Mahmud Pritam',
    role: 'Project Lead, UI/UX Design, Backend & Firebase, AI Integration',
    batch: '32nd',
    section: 'B',
    studentId: '231311070',
    imageUrl: '/assets/images/profile.png',
    website: 'https://portfolio-six-psi-d1i7n9gk5l.vercel.app/',
    github: 'https://github.com/ampritam72',
  },
  {
    name: 'Ahnaf Shakil',
    role: 'App Logic & Frontend Components',
    batch: '32nd',
    section: 'B',
    studentId: '231311060',
    imageUrl: '/assets/images/ahnaf.jpeg',
    website: '#',
    github: '#',
  },
  {
    name: 'Samiha Farjana',
    role: 'Documentation & Testing',
    batch: '32nd',
    section: 'A',
    studentId: '231311023',
    imageUrl: '/assets/images/samiha.jpeg',
    website: '#',
    github: '#',
  },
];

export function AboutDeveloper({ onBack }: AboutDeveloperProps) {
  const prefersReduced = useReducedMotion();
  const [previewItem, setPreviewItem] = useState<PreviewItem | null>(null);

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
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-[13px] overflow-hidden border border-white/30 bg-white/10 shadow-xs shrink-0">
            <img
              src="/assets/images/logo.png"
              alt="Academic X"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight">About Developers</h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5">Academic X Engineering Team</p>
          </div>
        </div>
      </header>

      <div className="p-5 space-y-5">
        {DEVELOPERS.map((dev, idx) => (
          <motion.div
            key={idx}
            initial={prefersReduced ? false : { opacity: 0, y: 16, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            whileHover={prefersReduced ? undefined : { y: -3, scale: 1.01 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28, delay: prefersReduced ? 0 : idx * 0.07 }}
            className="clay-glass clay-hover rounded-[24px] p-6 flex flex-col items-center relative overflow-hidden"
          >
            {/* Solid Rich Brand Top Band */}
            <div className="absolute top-0 left-0 w-full h-28 bg-gradient-to-br from-[#0B2264] via-[#1A64F0] to-[#2563EB]" />

            <div className="relative mb-4 mt-4">
              <button
                type="button"
                onClick={() =>
                  setPreviewItem({
                    url: dev.imageUrl,
                    title: dev.name,
                    type: 'image',
                    fileName: `${dev.studentId}.png`,
                  })
                }
                aria-label={`Preview photo of ${dev.name}`}
                className="w-32 h-32 rounded-[22px] border-4 border-white dark:border-[#1E2E52] shadow-lg overflow-hidden relative z-10 cursor-zoom-in block bg-[#EBF3FF] dark:bg-[#101E42]"
              >
                <img
                  src={dev.imageUrl}
                  alt={dev.name}
                  className="w-full h-full object-cover object-top"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://api.dicebear.com/7.x/avataaars/svg?seed=' + encodeURIComponent(dev.name);
                  }}
                />
              </button>
              <div className="absolute -bottom-1.5 -right-1.5 w-9 h-9 bg-gradient-to-br from-[#0B2264] to-[#1A64F0] rounded-[12px] flex items-center justify-center text-white shadow-md border-2 border-white dark:border-slate-900 z-20 pointer-events-none">
                <Code size={15} />
              </div>
            </div>

            <h2 className="text-lg font-extrabold text-[#0F172A] dark:text-slate-100 mb-1 text-center">{dev.name}</h2>
            <p className="text-xs font-bold text-[#1A64F0] dark:text-[#60A5FA] mb-5 text-center px-2 leading-relaxed">
              {dev.role}
            </p>

            <div className="grid grid-cols-2 gap-3 w-full mb-4">
              <div className="bg-[#EBF3FF]/70 dark:bg-slate-800/60 border border-[#D4E4FC]/70 dark:border-slate-700 p-3 rounded-[14px] text-center">
                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-0.5">Batch</p>
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-slate-200">{dev.batch}</p>
              </div>
              <div className="bg-[#EBF3FF]/70 dark:bg-slate-800/60 border border-[#D4E4FC]/70 dark:border-slate-700 p-3 rounded-[14px] text-center">
                <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-0.5">Section</p>
                <p className="text-sm font-extrabold text-[#0F172A] dark:text-slate-200">{dev.section}</p>
              </div>
            </div>

            <div className="space-y-3 w-full">
              <div className="bg-[#EBF3FF]/70 dark:bg-slate-800/60 p-3.5 rounded-[14px] border border-[#D4E4FC]/70 dark:border-slate-700 flex items-center gap-3">
                <div className="w-10 h-10 bg-[#1A64F0] clay-icon-well rounded-[12px] flex items-center justify-center text-white">
                  <Award size={19} />
                </div>
                <div>
                  <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">Student ID</p>
                  <p className="text-sm font-mono font-extrabold text-[#0F172A] dark:text-slate-200">{dev.studentId}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {dev.website !== '#' ? (
                  <motion.a
                    href={dev.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    whileHover={prefersReduced ? undefined : { y: -2, scale: 1.02 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                    className="gradient-btn p-3 rounded-[14px] flex items-center justify-center gap-2 text-white shadow-xs"
                  >
                    <Globe size={17} />
                    <span className="text-xs font-extrabold">Website</span>
                  </motion.a>
                ) : (
                  <div className="bg-[#EDF3FC]/70 dark:bg-slate-800/50 p-3 rounded-[14px] border border-[#DCE8FA]/60 dark:border-[#1E2E52] flex items-center justify-center gap-2 text-[#64748B] opacity-75">
                    <Globe size={16} />
                    <span className="text-[11px] font-bold">Website Soon</span>
                  </div>
                )}
                {dev.github !== '#' ? (
                  <motion.a
                    href={dev.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    whileHover={prefersReduced ? undefined : { y: -2, scale: 1.02 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                    className="bg-gradient-to-br from-[#0B2264] via-[#1A64F0] to-[#2563EB] p-3 rounded-[14px] flex items-center justify-center gap-2 text-white shadow-xs"
                  >
                    <Github size={17} />
                    <span className="text-xs font-extrabold">GitHub</span>
                  </motion.a>
                ) : (
                  <div className="bg-[#EDF3FC]/70 dark:bg-slate-800/50 p-3 rounded-[14px] border border-[#DCE8FA]/60 dark:border-[#1E2E52] flex items-center justify-center gap-2 text-[#64748B] opacity-75">
                    <Github size={16} />
                    <span className="text-[11px] font-bold">GitHub Soon</span>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        ))}

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: prefersReduced ? 0 : 0.24 }}
          className="clay-glass rounded-[20px] p-5 border border-[#D4E4FC] dark:border-[#1E2E52]"
        >
          <p className="text-xs text-[#1A64F0] dark:text-[#60A5FA] font-bold leading-relaxed italic text-center">
            &quot;Coding dreams into reality to empower the students of Varendra University.&quot;
          </p>
        </motion.div>
      </div>

      <ImagePreviewModal item={previewItem} onClose={() => setPreviewItem(null)} />
    </div>
  );
}
