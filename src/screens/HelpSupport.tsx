/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ChevronLeft, HelpCircle, Search, ChevronDown, Copy, Check, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { showToast } from '../components/Toast';
import { copyTextToClipboard } from '../utils/clipboard';

interface HelpSupportProps {
  onBack: () => void;
}

type FaqCategory = 'All' | 'AI Tools' | 'Routine & CR' | 'Account';

interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: Exclude<FaqCategory, 'All'>;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'AI Tools',
    question: 'How do Smart Study Suite and Slide Analyzer work?',
    answer:
      'Upload your PDF, PPTX lecture slides, or images in Smart Study Suite or Slide Analyzer. Our server-side Gemini core extracts key concepts, exam-ready bullet points, practice MCQs, or flashcards, which you can save directly to your Study Notes vault.',
  },
  {
    id: 'faq-2',
    category: 'AI Tools',
    question: 'Where are my saved AI study notes stored?',
    answer:
      'Every note you generate is synced securely to your Firebase account under Recent AI Study Notes. Tap any note from the Dashboard or Recent Activities to open the full Markdown reader, copy text, or export a formatted PDF.',
  },
  {
    id: 'faq-3',
    category: 'Routine & CR',
    question: 'How does live Class Routine sync for my semester and section?',
    answer:
      'Class schedules sync automatically from the VU CSE Routine sheet matched to your profile Semester (e.g., 7th) and Section (e.g., B). Ensure both fields are set accurately inside Profile → Edit Academic Profile.',
  },
  {
    id: 'faq-4',
    category: 'Routine & CR',
    question: 'How do CRs and Club Leaders get posting privileges?',
    answer:
      'Verified Class Representatives (CR), Club Leaders, and Admins receive role permissions assigned through the Admin Terminal. Once assigned, the Command Center unlocks notice publishing, CT/Assignment scheduling, and club event tools.',
  },
  {
    id: 'faq-5',
    category: 'Account',
    question: 'How is my CGPA and Retake calculation handled?',
    answer:
      'CGPA Calculator follows the official UGC 4.00 scale. Marking a course as Retake/Improved ensures credit hours are only counted once while updating your weighted GPA accurately.',
  },
  {
    id: 'faq-6',
    category: 'Account',
    question: 'Can I export Lab Reports and Resumes offline?',
    answer:
      'Yes! LR Cover Maker generates print-ready A4 Cover Pages and Lab Indexes using jsPDF directly on your device, and Resume Builder exports clean academic CVs in one tap.',
  },
];

export function HelpSupport({ onBack }: HelpSupportProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<FaqCategory>('All');
  const [openId, setOpenId] = useState<string | null>('faq-1');
  const [copiedInfo, setCopiedInfo] = useState(false);

  const filteredFaqs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return FAQ_ITEMS.filter((item) => {
      const catOk = category === 'All' || item.category === category;
      const textOk =
        !q || item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [search, category]);

  const handleCopyDiagnostic = async () => {
    const info = `Academic X v2.0 | Student ID: ${user?.studentId || 'N/A'} | Sem: ${user?.semester || 'N/A'} Sec: ${user?.section || 'N/A'}`;
    const ok = await copyTextToClipboard(info);
    if (ok) {
      setCopiedInfo(true);
      showToast('Profile summary copied for CR/Admin support!', 'success');
      setTimeout(() => setCopiedInfo(false), 2000);
    } else {
      showToast('Could not access clipboard on this device.', 'error');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center gap-3.5 sticky top-0 z-30">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          aria-label="Go Back"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
            <HelpCircle size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Help &amp; Guide
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              Academic X User Manual &amp; FAQ
            </p>
          </div>
        </div>
      </header>

      <div className="p-5 space-y-5">
        {/* Hero Support Banner */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="clay-glass-blue rounded-[24px] p-5 text-white flex items-center justify-between gap-3"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/80 flex items-center gap-1">
              <HelpCircle size={12} /> Academic X Knowledge Base
            </p>
            <h2 className="text-lg font-extrabold tracking-tight mt-0.5">How can we help?</h2>
            <p className="text-xs text-white/85 mt-1 leading-relaxed">
              Browse step-by-step answers for VU CSE tools, AI notes, and live routine sync.
            </p>
          </div>
        </motion.div>

        {/* Search & Categories */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search questions (e.g. PDF, CGPA, CR, Routine)..."
              className="w-full clay-glass rounded-[14px] py-3 pl-10 pr-4 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] placeholder-[#64748B]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(['All', 'AI Tools', 'Routine & CR', 'Account'] as const).map((cat) => {
              const active = category === cat;
              return (
                <motion.button
                  key={cat}
                  type="button"
                  whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                  onClick={() => setCategory(cat)}
                  className={`relative px-3.5 py-2 rounded-[12px] text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active ? 'text-white' : 'clay-glass clay-hover text-[#475569] dark:text-slate-300'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="helpFaqCategoryPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-[12px] bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] shadow-sm"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* FAQ Accordion */}
        <div className="space-y-3">
          {filteredFaqs.length === 0 ? (
            <div className="clay-glass rounded-[20px] p-8 text-center">
              <p className="text-xs font-bold text-[#64748B] dark:text-slate-400">
                No FAQ entries matched &ldquo;{search}&rdquo;. Try another keyword.
              </p>
            </div>
          ) : (
            filteredFaqs.map((faq, idx) => {
            const isOpen = openId === faq.id;
            return (
              <motion.div
                key={faq.id}
                initial={prefersReduced ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={prefersReduced ? undefined : { y: -2 }}
                transition={{ type: 'spring', stiffness: 340, damping: 28, delay: prefersReduced ? 0 : Math.min(idx * 0.04, 0.2) }}
                className="clay-glass clay-hover rounded-[20px] overflow-hidden"
              >
                <button
                  onClick={() => setOpenId(isOpen ? null : faq.id)}
                  className="w-full p-4 text-left flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                      {faq.category}
                    </span>
                    <h3 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white mt-0.5 leading-snug">
                      {faq.question}
                    </h3>
                  </div>
                  <ChevronDown
                    size={17}
                    className={`text-[#64748B] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 text-[#1A64F0]' : ''
                    }`}
                  />
                </button>
                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="px-4 pb-4"
                    >
                      <div className="pt-2.5 border-t border-[#DCE8FA]/70 dark:border-[#1E2E52] text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                        {faq.answer}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })
          )}
        </div>

        {/* Student Account Quick Diagnostic Card */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={prefersReduced ? undefined : { y: -2 }}
          transition={{ type: 'spring', stiffness: 340, damping: 28, delay: prefersReduced ? 0 : 0.16 }}
          className="clay-glass clay-hover rounded-[20px] p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[12px] bg-[#EBF3FF] dark:bg-slate-800 clay-icon-well flex items-center justify-center text-[#1A64F0] shrink-0">
              <Shield size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#0F172A] dark:text-white truncate">
                Need Role or Section Help?
              </p>
              <p className="text-[10.5px] font-medium text-[#64748B] truncate">
                Copy your Student ID summary to share with your CR or Admin
              </p>
            </div>
          </div>
          <motion.button
            type="button"
            whileHover={prefersReduced ? undefined : { scale: 1.04 }}
            whileTap={prefersReduced ? undefined : { scale: 0.95 }}
            onClick={handleCopyDiagnostic}
            className="px-3 py-2 bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 rounded-[12px] text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1 shrink-0 cursor-pointer"
          >
            {copiedInfo ? <Check size={14} className="text-emerald-500" /> : <Copy size={14} />}
            {copiedInfo ? 'Copied' : 'Copy'}
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}
