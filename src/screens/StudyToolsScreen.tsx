/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Search,
  Award,
  Users,
  Calendar,
  BookOpen,
  FileText,
  ChevronRight,
  Edit3,
  PieChart,
  X,
  MessageSquareText,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DASHBOARD_CARDS } from '../constants';
import { TapRippleButton } from '../components/InteractivePrimitives';
import { ToolsSpendingCard } from '../components/spending/ToolsSpendingCard';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';

type ToolCategory = 'all' | 'academic' | 'ai' | 'utilities';

interface StudyToolsScreenProps {
  onNavigate: (path: string) => void;
  onOpenAI?: () => void;
}

const CARD_CATEGORY_MAP: Record<string, Exclude<ToolCategory, 'all'>> = {
  routine: 'academic',
  attendance: 'academic',
  'cgpa-calculator': 'academic',
  notices: 'academic',
  'slide-analyzer': 'ai',
  'code-explainer': 'ai',
  'smart-study': 'ai',
  'ask-ai': 'ai',
  'all-slides': 'utilities',
  'lr-cover': 'utilities',
  'resume-builder': 'utilities',
  'smart-navigation': 'utilities',
};

const TOOL_ICON_ACCENTS: Record<string, string> = {
  routine: 'bg-[#1A64F0]',
  attendance: 'bg-[#1555D4]',
  'cgpa-calculator': 'bg-[#1D4ED8]',
  notices: 'bg-[#0F47BE]',
  'slide-analyzer': 'bg-[#1A64F0]',
  'code-explainer': 'bg-[#134AC0]',
  'smart-study': 'bg-[#1A64F0]',
  'ask-ai': 'bg-[#0E3EA8]',
  'all-slides': 'bg-[#1D5AE0]',
  'lr-cover': 'bg-[#1555D4]',
  'resume-builder': 'bg-[#1A64F0]',
  'smart-navigation': 'bg-[#134AC0]',
};

const EXTRA_AI_CARDS = [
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
    id: 'ask-ai',
    title: 'Xyra AI',
    description: 'Instant Study Help',
    icon: MessageSquareText,
    color: 'bg-[#0E3EA8]',
    glow: 'shadow-[#1A64F0]/25',
    badgeBg: 'bg-[#EBF3FF] text-[#1A64F0] dark:text-[#60A5FA]',
    path: '__open_ai__',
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

const CATEGORIES: { id: ToolCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'academic', label: 'Academic' },
  { id: 'ai', label: 'AI & Study' },
  { id: 'utilities', label: 'Utilities' },
];

const GRID_CONTAINER = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.035,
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

export function StudyToolsScreen({ onNavigate, onOpenAI }: StudyToolsScreenProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory>('all');

  const allToolCards = useMemo(() => [...DASHBOARD_CARDS, ...EXTRA_AI_CARDS], []);
  const query = searchQuery.trim().toLowerCase();

  const filteredTools = useMemo(() => {
    return allToolCards.filter((card) => {
      const cat = CARD_CATEGORY_MAP[card.id] || 'utilities';
      const catMatch = selectedCategory === 'all' || cat === selectedCategory;
      if (!catMatch) return false;
      if (!query) return true;
      return (
        card.title.toLowerCase().includes(query) ||
        card.description.toLowerCase().includes(query)
      );
    });
  }, [allToolCards, selectedCategory, query]);

  const filteredGuides = useMemo(() => {
    if (selectedCategory !== 'all' && selectedCategory !== 'utilities') return [];
    if (!query) return ACADEMIC_GUIDES;
    return ACADEMIC_GUIDES.filter(
      (g) =>
        g.title.toLowerCase().includes(query) ||
        g.subtitle.toLowerCase().includes(query)
    );
  }, [selectedCategory, query]);

  const showSpendingCard = useMemo(() => {
    if (selectedCategory !== 'all' && selectedCategory !== 'utilities') return false;
    if (!query) return true;
    const haystack = 'spending tracker budget expense income money finance daily monthly bdt wallet';
    return haystack.includes(query);
  }, [selectedCategory, query]);

  const hasRoleTools = Boolean(
    user &&
      (user.roles.includes('CR') ||
        user.roles.includes('Admin') ||
        user.roles.includes('Club Leader'))
  );

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Solid Brand Cobalt Sticky Header */}
      <header className="sticky top-0 z-30 px-5 pt-[calc(1.1rem+env(safe-area-inset-top,0px))] pb-3.5 bg-[#1A64F0] dark:bg-[#134AC0] text-white border-b border-[#1552D4] dark:border-[#1E3F8A] shadow-[0_4px_14px_-4px_rgba(26,100,240,0.42)]">
        <h1 className="text-[21px] font-extrabold text-white tracking-tight leading-tight">
          Study Tools
        </h1>
        <p className="text-[12.5px] font-medium text-blue-100/90 mt-0.5">
          All-in-one academic utilities
        </p>

        {/* Search Input */}
        <div className="relative mt-3.5">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search tools, notes, or features..."
            className="w-full h-[42px] rounded-[13px] pl-10 pr-10 text-[13px] font-medium bg-white dark:bg-[#0D1A38] text-[#0F172A] dark:text-white placeholder:text-[#64748B] border border-white/20 outline-none focus:ring-2 focus:ring-white/40"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-[#64748B] hover:text-[#0F172A] dark:hover:text-white"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 mt-3 overflow-x-auto no-scrollbar pb-0.5">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`relative px-3.5 py-1.5 rounded-full text-[12px] font-bold whitespace-nowrap shrink-0 transition-colors min-h-[34px] cursor-pointer ${
                  active
                    ? 'text-[#1A64F0]'
                    : 'bg-white/15 text-white border border-white/20 hover:bg-white/22'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="toolsCategoryPill"
                    transition={
                      prefersReduced
                        ? { duration: 0.1 }
                        : { type: 'spring', stiffness: 440, damping: 32 }
                    }
                    className="absolute inset-0 rounded-full bg-white shadow-xs"
                  />
                )}
                <span className="relative z-10">{cat.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      <main className="px-5 pt-4 space-y-5">
        {/* Study Tools Visual Feature Banner */}
        {!query && selectedCategory === 'all' && (
          <PageFeatureBanner banner={PAGE_BANNERS.tools} />
        )}

        {/* Live Student Spending Tracker Feature Card */}
        {showSpendingCard && (
          <section aria-label="Student Spending Tracker">
            <ToolsSpendingCard onOpen={() => onNavigate('/spending-tracker')} />
          </section>
        )}

        {/* Campus & Study Tools — Exact 3-Column Card Grid UI from Dashboard */}
        {filteredTools.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-[16px] font-bold text-[#0F172A] dark:text-white tracking-tight">
                  Campus &amp; Study Tools
                </h2>
                <p className="text-[12px] text-[#64748B] dark:text-slate-400">
                  Tap any module to open
                </p>
              </div>
            </div>

            <motion.div
              layout={!prefersReduced}
              variants={GRID_CONTAINER}
              initial={prefersReduced ? false : 'hidden'}
              animate="visible"
              className="grid grid-cols-3 gap-2.5"
            >
              <AnimatePresence mode="popLayout">
                {filteredTools.map((card) => {
                  const Icon = card.icon;
                  return (
                    <motion.div
                      key={card.id}
                      layout={!prefersReduced}
                      variants={GRID_CARD}
                      initial={prefersReduced ? false : { opacity: 0, scale: 0.92 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={prefersReduced ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                      transition={
                        prefersReduced
                          ? { duration: 0.1 }
                          : { type: 'spring', stiffness: 380, damping: 28 }
                      }
                    >
                      <TapRippleButton
                        whileTapScale={0.96}
                        onClick={() => {
                          if (card.path === '__open_ai__') {
                            onOpenAI?.();
                          } else {
                            onNavigate(card.path);
                          }
                        }}
                        className="w-full h-full clay-glass clay-hover rounded-[20px] p-3.5 flex flex-col items-start text-left group"
                      >
                        {card.id === 'ask-ai' ? (
                          <div className="w-10 h-10 rounded-xl overflow-hidden shadow-sm border border-indigo-400/35 mb-2.5 group-hover:scale-105 transition-transform">
                            <img
                              src="/assets/images/xyra-ai-logo.png"
                              alt="Xyra AI"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        ) : (
                          <div
                            className={`${TOOL_ICON_ACCENTS[card.id] || card.color} clay-icon-well w-10 h-10 rounded-xl flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform`}
                          >
                            <Icon className="text-white" size={18} strokeWidth={2.2} />
                          </div>
                        )}
                        <span className="text-[12px] font-bold text-[#0F172A] dark:text-white leading-tight truncate w-full">
                          {card.title}
                        </span>
                        <span className="text-[10px] font-medium text-[#64748B] dark:text-slate-400 truncate w-full mt-0.5">
                          {card.description}
                        </span>
                      </TapRippleButton>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </motion.div>
          </section>
        )}

        {/* Role-Based Command Center (Preserved for CR / Club Leader / Admin) */}
        {hasRoleTools && !query && selectedCategory === 'all' && user && (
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
                    <div className="w-10 h-10 bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border border-[#D4E4FC] dark:border-[#1A64F0]/30 clay-icon-well text-[#1A64F0] dark:text-[#60A5FA] rounded-xl flex items-center justify-center">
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
                    <div className="w-10 h-10 bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border border-[#D4E4FC] dark:border-[#1A64F0]/30 clay-icon-well text-[#1A64F0] dark:text-[#60A5FA] rounded-xl flex items-center justify-center">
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

        {/* Academic Guides — Same 2-Column Card Grid UI */}
        {filteredGuides.length > 0 && (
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
              {filteredGuides.map((item) => {
                const Icon = item.icon;
                return (
                  <TapRippleButton
                    key={item.route}
                    whileTapScale={0.97}
                    onClick={() => onNavigate(item.route)}
                    className="w-full clay-glass clay-hover rounded-[20px] p-3.5 text-left flex items-center gap-3 min-h-[72px]"
                  >
                    <div className="w-10 h-10 rounded-[13px] bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border border-[#D4E4FC] dark:border-[#1A64F0]/30 clay-icon-well text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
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
                );
              })}
            </div>
          </section>
        )}

        {/* Empty State */}
        {!showSpendingCard && filteredTools.length === 0 && filteredGuides.length === 0 && (
          <div className="ax-card rounded-[20px] p-8 text-center space-y-2">
            <p className="text-[14px] font-bold text-[#0F172A] dark:text-white">
              No tools matched &ldquo;{searchQuery}&rdquo;
            </p>
            <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400">
              Try searching for spending, budget, routine, CGPA, attendance, slides, or code.
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
