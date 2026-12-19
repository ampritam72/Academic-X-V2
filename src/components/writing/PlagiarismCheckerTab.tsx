/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import {
  BookMarked,
  Check,
  Database,
  Globe,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import type { WritingDocument } from '../../types/writing';
import { countWordsAndChars } from '../../utils/writingUtils';

interface PlagiarismCheckerTabProps {
  doc?: WritingDocument | null;
  onOpenParaphraser: () => void;
  onOpenGrammar: () => void;
}

const MATCH_WORD_STEPS = [5, 7, 10, 15];

const SOURCE_GROUPS = [
  { label: 'Web Sources', desc: 'Open web pages & public blogs', icon: Globe },
  { label: 'Academic Papers', desc: 'Preprints, journals & conference PDFs', icon: BookMarked },
  { label: 'Indexed Docs', desc: 'Cross-checked institutional archives', icon: Database },
];

/**
 * Honest Coming Soon interface for Xyra Plagiarism Checker (Turnitin-inspired).
 * Uses "Similarity Score" (not raw "Plagiarism %") with zero fake reports or scan animations.
 */
export function PlagiarismCheckerTab({
  doc,
  onOpenParaphraser,
  onOpenGrammar,
}: PlagiarismCheckerTabProps) {
  const [draftText, setDraftText] = useState(doc?.inputText || '');
  const [excludeBibliography, setExcludeBibliography] = useState(true);
  const [excludeQuotations, setExcludeQuotations] = useState(true);
  const [minMatchWords, setMinMatchWords] = useState(7);

  const stats = countWordsAndChars(draftText);

  return (
    <div className="space-y-4">
      {/* Brand Blue Hero Banner */}
      <section className="ax-hero-blue rounded-[24px] p-5 text-white space-y-3 shadow-[0_14px_30px_-10px_rgba(26,100,240,0.45)]">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-white/18 border border-white/25 text-[10px] font-extrabold uppercase tracking-wider">
              <Lock size={10} />
              Coming Soon
            </span>
            <h2 className="text-[19px] font-extrabold tracking-tight leading-snug">
              Xyra Plagiarism Checker
            </h2>
            <p className="text-[12px] text-blue-100/95 leading-relaxed">
              Measure text overlap as a transparent Similarity Score across web and academic sources once connected.
            </p>
          </div>
          <div className="w-11 h-11 rounded-[14px] bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
            <ShieldCheck size={22} className="text-white" />
          </div>
        </div>

        {/* Honest Empty Similarity Score Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2.5 text-center">
            <p className="text-[18px] font-extrabold tabular-nums leading-tight">--%</p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">Similarity Score</p>
          </div>
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2.5 text-center">
            <p className="text-[18px] font-extrabold tabular-nums leading-tight">0</p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">Matched Sources</p>
          </div>
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2.5 text-center">
            <p className="text-[18px] font-extrabold tabular-nums leading-tight">{minMatchWords}w</p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">Min Match</p>
          </div>
        </div>
      </section>

      {/* Text Input & Exclusion Settings */}
      <section className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-extrabold text-[#0B1228] dark:text-white">
            Draft to Check
          </h3>
          <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
            {stats.words} words · {stats.chars} chars
          </span>
        </div>

        <textarea
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          rows={6}
          placeholder="Paste your assignment, report, or thesis excerpt to configure similarity rules..."
          className="ax-input w-full px-3 py-2.5 rounded-[14px] text-[13px] leading-relaxed resize-y"
        />

        {/* Real Interactive Scan Filter Controls */}
        <div className="rounded-[14px] bg-[#F5F8FF] dark:bg-[#0E1B3B] border border-[#DCE8FA] dark:border-[#1E3466] p-3 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[11.5px] font-extrabold text-[#0B1228] dark:text-white">
            <SlidersHorizontal size={13} className="text-[#1A64F0] dark:text-[#60A5FA]" />
            Comparison Filters (Saved for Launch)
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setExcludeBibliography((v) => !v)}
              className={`h-8 px-2.5 rounded-[10px] border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                excludeBibliography
                  ? 'bg-[#1A64F0] border-[#1A64F0] text-white'
                  : 'bg-white dark:bg-[#111E3D] border-[#DCE8FA] dark:border-[#243E78] text-[#334155] dark:text-slate-300'
              }`}
            >
              {excludeBibliography && <Check size={12} />}
              Exclude Bibliography
            </button>
            <button
              type="button"
              onClick={() => setExcludeQuotations((v) => !v)}
              className={`h-8 px-2.5 rounded-[10px] border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                excludeQuotations
                  ? 'bg-[#1A64F0] border-[#1A64F0] text-white'
                  : 'bg-white dark:bg-[#111E3D] border-[#DCE8FA] dark:border-[#243E78] text-[#334155] dark:text-slate-300'
              }`}
            >
              {excludeQuotations && <Check size={12} />}
              Exclude Quotations
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-300">
              Minimum consecutive words
            </span>
            <div className="flex items-center gap-1">
              {MATCH_WORD_STEPS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setMinMatchWords(n)}
                  className={`h-7 w-9 rounded-[8px] text-[11px] font-extrabold tabular-nums cursor-pointer transition-colors ${
                    minMatchWords === n
                      ? 'bg-[#1A64F0] text-white'
                      : 'bg-white dark:bg-[#111E3D] border border-[#DCE8FA] dark:border-[#243E78] text-[#475569] dark:text-slate-300'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled
          className="w-full h-11 rounded-[14px] bg-[#E2EAF9] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#475569] dark:text-slate-300 text-[13px] font-extrabold inline-flex items-center justify-center gap-2 opacity-80 cursor-not-allowed"
        >
          <Lock size={15} />
          Check Similarity Score (Coming Soon)
        </button>
      </section>

      {/* Source Groups & Match Legend */}
      <section className="ax-card rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-extrabold text-[#0B1228] dark:text-white">
            Source Groups
          </h3>
          <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
            Exact · Semantic
          </span>
        </div>
        <div className="space-y-2">
          {SOURCE_GROUPS.map((group) => {
            const Icon = group.icon;
            return (
              <div
                key={group.label}
                className="px-3 py-2.5 rounded-[12px] bg-[#F5F8FF] dark:bg-[#0E1B3B] border border-[#DCE8FA] dark:border-[#1E3466] flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center shrink-0">
                    <Icon size={15} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[12px] font-extrabold text-[#0B1228] dark:text-white truncate">
                      {group.label}
                    </p>
                    <p className="text-[10.5px] text-[#64748B] dark:text-slate-400 truncate">
                      {group.desc}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 tabular-nums shrink-0">
                  --%
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Tools Shortcut */}
      <div className="ax-card border-[#CFE0FC] dark:border-[#1E3A70] rounded-[18px] p-3.5 flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-bold text-[#0B1228] dark:text-white truncate">
          Polish drafts while Similarity launches
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenParaphraser}
            className="h-8 px-2.5 rounded-[9px] bg-[#1A64F0] text-white text-[11px] font-bold cursor-pointer"
          >
            Paraphraser
          </button>
          <button
            type="button"
            onClick={onOpenGrammar}
            className="h-8 px-2.5 rounded-[9px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold cursor-pointer"
          >
            Grammar
          </button>
        </div>
      </div>
    </div>
  );
}
