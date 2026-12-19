/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Award,
  Users,
  Calendar,
  BookOpen,
  FileText,
  ChevronRight,
  Edit3,
  PieChart,
  Wallet,
  FileEdit,
  ListTodo,
  FlaskConical,
  PenTool,
  FolderKanban,
  FileCheck2,
  Sparkles,
  Layers,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DASHBOARD_CARDS } from '../constants';
import { TapRippleButton, TiltCard } from '../components/InteractivePrimitives';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';

interface StudyToolsScreenProps {
  onNavigate: (path: string) => void;
}

/**
 * Daily need-wise tool order (12 tools -> crisp 3x4 grid, zero gaps):
 * 1. Daily Class & Essentials: Class Routine, Attendance, Notices & CT
 * 2. Active Study & Notes:     Resource Hub, Smart Study, Personal Notepad
 * 3. Tasks, Labs & Grades:     Task Planner, LR Cover PDF, CGPA Calc
 * 4. Campus, Career & Budget:  Faculty & Labs, CV Builder, Spending Tracker
 */
const NEED_WISE_ORDER = [
  'routine',
  'attendance',
  'notices',
  'all-slides',
  'smart-study',
  'notepad',
  'task-planner',
  'lr-cover',
  'cgpa-calculator',
  'smart-navigation',
  'resume-builder',
  'spending-tracker',
] as const;

const EXTRA_TOOL_CARDS = [
  {
    id: 'smart-study',
    title: 'Smart Study',
    description: 'Notes, Quiz & Viva',
    icon: BookOpen,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/smart-study',
  },
  {
    id: 'notepad',
    title: 'Personal Notepad',
    description: 'Notes & Checklists',
    icon: FileEdit,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/notepad',
  },
  {
    id: 'task-planner',
    title: 'Task Planner',
    description: 'Tasks & Deadlines',
    icon: ListTodo,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/task-planner',
  },
  {
    id: 'spending-tracker',
    title: 'Spending Tracker',
    description: 'Expense & Budget',
    icon: Wallet,
    color: 'bg-[#1A64F0]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '/spending-tracker',
  },
];

const ACADEMIC_GUIDES = [
  {
    title: 'Academic Calendar',
    subtitle: 'Exam & Holiday Dates',
    route: '/academic-calendar',
    icon: Calendar,
  },
  {
    title: 'CSE Syllabus',
    subtitle: '8-Sem Credit Map',
    route: '/syllabus',
    icon: BookOpen,
  },
  {
    title: 'Grading Policy',
    subtitle: 'UGC 4.00 & Retakes',
    route: '/grading-guide',
    icon: Award,
  },
  {
    title: 'Help & Guide',
    subtitle: 'App FAQ & Support',
    route: '/help-support',
    icon: FileText,
  },
];

const GRID_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.03,
      delayChildren: 0.02,
    },
  },
};

const GRID_CARD = {
  hidden: { opacity: 0, y: 12, scale: 0.975 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 360,
      damping: 26,
    },
  },
};

export function StudyToolsScreen({ onNavigate }: StudyToolsScreenProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();

  const orderedToolCards = useMemo(() => {
    const combined = [...DASHBOARD_CARDS, ...EXTRA_TOOL_CARDS].filter(
      (card) => card.id !== 'code-explainer' && card.id !== 'slide-analyzer'
    );
    const byId = new Map(combined.map((c) => [c.id, c]));
    return NEED_WISE_ORDER.map((id) => byId.get(id)).filter(
      (c): c is (typeof combined)[number] => Boolean(c)
    );
  }, []);

  const hasRoleTools = Boolean(
    user &&
      (user.roles.includes('CR') ||
        user.roles.includes('Admin') ||
        user.roles.includes('Club Leader'))
  );

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Brand Academic X Sticky Header — ends strictly below subtitle */}
      <header className="sticky top-0 z-30 px-5 pt-[calc(1.1rem+env(safe-area-inset-top,0px))] pb-4 ax-brand-header text-white">
        <h1 className="text-[21px] font-extrabold text-white tracking-tight leading-tight">
          Study Tools
        </h1>
        <p className="text-[12.5px] font-medium text-blue-100/90 mt-0.5">
          All-in-one academic utilities
        </p>
      </header>

      <main className="px-5 pt-4 space-y-5">
        {/* Banner immediately below header */}
        <PageFeatureBanner banner={PAGE_BANNERS.tools} />

        {/* Featured Suites — 1. Research Hub (top) & 2. Writing Studio (below), matching Next Class hero style */}
        <section aria-label="Research and Writing Studios">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-[16px] font-bold text-[#0F172A] dark:text-white tracking-tight">
                Research &amp; Writing Suite
              </h2>
              <p className="text-[12px] text-[#64748B] dark:text-slate-400">
                Dedicated flagship workspaces
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {/* 1. Research Hub Hero Card */}
            <TiltCard maxTilt={3.5}>
              <TapRippleButton
                onClick={() => onNavigate('/research-hub')}
                hoverY={-1}
                whileTapScale={0.985}
                className="w-full rounded-[20px] p-4.5 ax-hero-blue text-white text-left relative overflow-hidden"
              >
                <div className="relative z-10 flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5 text-white/90">
                    <FlaskConical size={14} strokeWidth={2.2} />
                    <span className="text-[12px] font-semibold tracking-tight">Research Suite</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/18 border border-white/20 text-[11px] font-bold text-white whitespace-nowrap backdrop-blur-xs">
                    Drive Sync
                  </span>
                </div>

                <div className="relative z-10 flex items-end justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[18px] font-extrabold text-white tracking-tight leading-snug line-clamp-1">
                      Research Hub
                    </h3>
                    <p className="text-[11.5px] font-semibold text-white/80 mt-0.5 truncate">
                      Thesis, Papers, Roadmap &amp; 9 Drive Folders
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-2.5 text-[12px] font-semibold text-white/90">
                      <span className="inline-flex items-center gap-1">
                        <FolderKanban size={13} className="text-white/80" />
                        9 Project Folders
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Layers size={13} className="text-white/80" />
                        Citations &amp; Gantt
                      </span>
                    </div>
                  </div>

                  {/* Isometric Research Dossier Illustration */}
                  <motion.div
                    animate={prefersReduced ? undefined : { y: [0, -4, 0] }}
                    transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
                    className="w-[68px] h-[54px] shrink-0 flex items-end justify-center pointer-events-none will-change-transform"
                  >
                    <svg viewBox="0 0 88 68" className="w-full h-full drop-shadow-[0_6px_12px_rgba(8,26,81,0.38)]" fill="none">
                      {/* Folder Back */}
                      <path d="M12 46L44 35L76 45L44 58L12 46Z" fill="#0F2C7A" />
                      <path d="M12 46V53L44 64V58L12 46Z" fill="#1E3A8A" />
                      <path d="M44 58V64L76 51V45L44 58Z" fill="#DBEAFE" />
                      {/* Mid Dossier Layer */}
                      <path d="M15 34L46 23L73 32L44 45L15 34Z" fill="#2563EB" />
                      <path d="M15 34V41L44 52V45L15 34Z" fill="#1D4ED8" />
                      <path d="M44 45V52L73 39V32L44 45Z" fill="#F8FAFC" />
                      {/* Top Research Paper Stack */}
                      <path d="M19 21L47 12L70 20L44 32L19 21Z" fill="#93C5FD" />
                      <path d="M19 21V28L44 38V32L19 21Z" fill="#3B82F6" />
                      <path d="M44 32V38L70 26V20L44 32Z" fill="#FFFFFF" />
                      {/* Accent Gold Index Tab */}
                      <path d="M55 29V39L58.5 36.5L62 39V26.5L55 29Z" fill="#FBBF24" />
                    </svg>
                  </motion.div>
                </div>
              </TapRippleButton>
            </TiltCard>

            {/* 2. Writing Studio Hero Card */}
            <TiltCard maxTilt={3.5}>
              <TapRippleButton
                onClick={() => onNavigate('/writing-studio')}
                hoverY={-1}
                whileTapScale={0.985}
                className="w-full rounded-[20px] p-4.5 ax-hero-blue text-white text-left relative overflow-hidden"
              >
                <div className="relative z-10 flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5 text-white/90">
                    <PenTool size={14} strokeWidth={2.2} />
                    <span className="text-[12px] font-semibold tracking-tight">Writing Suite</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-white/18 border border-white/20 text-[11px] font-bold text-white whitespace-nowrap backdrop-blur-xs">
                    Xyra AI Studio
                  </span>
                </div>

                <div className="relative z-10 flex items-end justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="text-[18px] font-extrabold text-white tracking-tight leading-snug line-clamp-1">
                      Writing Studio
                    </h3>
                    <p className="text-[11.5px] font-semibold text-white/80 mt-0.5 truncate">
                      Paraphrase, Grammar Check &amp; Academic Docs
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 mt-2.5 text-[12px] font-semibold text-white/90">
                      <span className="inline-flex items-center gap-1">
                        <Sparkles size={13} className="text-white/80" />
                        Humanizer &amp; Tone
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <FileCheck2 size={13} className="text-white/80" />
                        PDF &amp; DOCX Export
                      </span>
                    </div>
                  </div>

                  {/* Isometric Manuscript & Nib Illustration */}
                  <motion.div
                    animate={prefersReduced ? undefined : { y: [0, -4, 0] }}
                    transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
                    className="w-[68px] h-[54px] shrink-0 flex items-end justify-center pointer-events-none will-change-transform"
                  >
                    <svg viewBox="0 0 88 68" className="w-full h-full drop-shadow-[0_6px_12px_rgba(8,26,81,0.38)]" fill="none">
                      {/* Base Document Sheet */}
                      <path d="M12 45L45 34L75 43L43 56L12 45Z" fill="#0F2C7A" />
                      <path d="M12 45V51L43 62V56L12 45Z" fill="#1E3A8A" />
                      <path d="M43 56V62L75 49V43L43 56Z" fill="#DCEAFE" />
                      {/* Manuscript Sheet */}
                      <path d="M16 32L47 21L73 30L43 43L16 32Z" fill="#3B82F6" />
                      <path d="M16 32V38L43 49V43L16 32Z" fill="#1D4ED8" />
                      <path d="M43 43V49L73 36V30L43 43Z" fill="#FFFFFF" />
                      {/* Document Lines */}
                      <path d="M27 31L45 25" stroke="#DBEAFE" strokeWidth="2" strokeLinecap="round" />
                      <path d="M33 34L54 27" stroke="#DBEAFE" strokeWidth="2" strokeLinecap="round" />
                      {/* Fountain Pen Nib */}
                      <path d="M55 12L66 18L53 33L46 28L55 12Z" fill="#FBBF24" />
                      <path d="M46 28L53 33L44 37L46 28Z" fill="#F8FAFC" />
                    </svg>
                  </motion.div>
                </div>
              </TapRippleButton>
            </TiltCard>
          </div>
        </section>

        {/* Campus & Study Tools — 12 Modules Aligned by Daily Need */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-[16px] font-bold text-[#0F172A] dark:text-white tracking-tight">
                Campus &amp; Study Tools
              </h2>
              <p className="text-[12px] text-[#64748B] dark:text-slate-400">
                Organized by daily academic workflow
              </p>
            </div>
          </div>

          <motion.div
            variants={GRID_CONTAINER}
            initial={prefersReduced ? false : 'hidden'}
            animate="visible"
            className="grid grid-cols-3 gap-2.5"
          >
            {orderedToolCards.map((card) => {
              const Icon = card.icon;
              return (
                <motion.div key={card.id} variants={GRID_CARD}>
                  <TapRippleButton
                    whileTapScale={0.94}
                    onClick={() => onNavigate(card.path)}
                    className="w-full h-full clay-glass clay-hover rounded-[20px] p-3.5 flex flex-col items-start text-left group"
                  >
                    <div className="bg-[#1A64F0] clay-icon-well w-10 h-10 rounded-xl flex items-center justify-center mb-2.5 group-hover:scale-110 transition-transform duration-200">
                      <Icon className="text-white" size={18} strokeWidth={2.2} />
                    </div>
                    <span className="text-[11.5px] font-bold text-[#0F172A] dark:text-white leading-tight line-clamp-2 w-full">
                      {card.title}
                    </span>
                    <span className="text-[10px] font-medium text-[#64748B] dark:text-slate-400 truncate w-full mt-0.5">
                      {card.description}
                    </span>
                  </TapRippleButton>
                </motion.div>
              );
            })}
          </motion.div>
        </section>

        {/* Role-Based Command Center */}
        {hasRoleTools && user && (
          <section>
            <h2 className="text-[16px] font-bold text-[#0F172A] dark:text-white tracking-tight mb-3">
              Command Center
            </h2>
            <div className="grid grid-cols-1 gap-2.5">
              {user.roles.includes('CR') && (
                <TapRippleButton
                  whileTapScale={0.98}
                  onClick={() => onNavigate('/notices')}
                  className="clay-glass-blue clay-hover p-4 rounded-[20px] flex items-center justify-between text-white"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center backdrop-blur-md">
                      <Edit3 size={18} />
                    </div>
                    <div className="text-left">
                      <h4 className="font-bold text-[14px]">CR Notice &amp; CT Manager</h4>
                      <p className="text-[11px] opacity-85 font-medium">
                        Post Section Updates &amp; Deadlines
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={18} className="opacity-85" />
                </TapRippleButton>
              )}

              {user.roles.includes('Club Leader') && (
                <TapRippleButton
                  whileTapScale={0.98}
                  onClick={() => onNavigate('/clubs')}
                  className="clay-glass clay-hover p-4 rounded-[20px] flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#1A64F0] clay-icon-well text-white rounded-xl flex items-center justify-center">
                      <Users size={18} />
                    </div>
                    <div className="text-left">
                      <h4 className="font-bold text-[14px] text-[#0F172A] dark:text-white">
                        Club Leader Portal
                      </h4>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 font-medium">
                        Manage Club Events &amp; Banners
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-[#94A3B8]" />
                </TapRippleButton>
              )}

              {user.roles.includes('Admin') && (
                <TapRippleButton
                  whileTapScale={0.98}
                  onClick={() => onNavigate('/admin')}
                  className="clay-glass clay-hover p-4 rounded-[20px] flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#1A64F0] clay-icon-well text-white rounded-xl flex items-center justify-center">
                      <PieChart size={18} />
                    </div>
                    <div className="text-left">
                      <h4 className="font-bold text-[14px] text-[#0F172A] dark:text-white">
                        System Admin Terminal
                      </h4>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 font-medium">
                        Manage Users, Roles &amp; Clubs
                      </p>
                    </div>
                  </div>
                  <ChevronRight size={18} className="text-[#94A3B8]" />
                </TapRippleButton>
              )}
            </div>
          </section>
        )}

        {/* Academic Guides */}
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[16px] font-bold text-[#0F172A] dark:text-white tracking-tight">
              Academic Guides
            </h2>
            <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
              VU CSE Resources
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {ACADEMIC_GUIDES.map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.route}
                  initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    type: 'spring',
                    stiffness: 360,
                    damping: 27,
                    delay: prefersReduced ? 0 : Math.min(idx * 0.04, 0.2),
                  }}
                >
                  <TapRippleButton
                    whileTapScale={0.94}
                    onClick={() => onNavigate(item.route)}
                    className="w-full h-full clay-glass clay-hover rounded-[20px] p-3.5 text-left flex items-center gap-3 min-h-[72px] group"
                  >
                    <div className="w-10 h-10 rounded-[13px] bg-[#1A64F0] clay-icon-well text-white flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110">
                      <Icon size={18} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white leading-tight truncate">
                        {item.title}
                      </p>
                      <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    </div>
                  </TapRippleButton>
                </motion.div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
