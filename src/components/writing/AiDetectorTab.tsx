/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import {
  AlertTriangle,
  FileSearch,
  Lock,
  ScanSearch,
  ShieldCheck,
} from 'lucide-react';
import {
  AI_DETECTOR_DISCLAIMER,
  type WritingDocument,
} from '../../types/writing';
import { countWordsAndChars } from '../../utils/writingUtils';

interface AiDetectorTabProps {
  doc?: WritingDocument | null;
  onOpenParaphraser: () => void;
  onOpenGrammar: () => void;
}

const LIKELIHOOD_BANDS = [
  {
    label: 'Low AI Pattern',
    desc: 'Primarily natural phrasing and varied sentence cadence',
    barClass: 'bg-emerald-500',
    textClass: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    label: 'Moderate Signal',
    desc: 'Mixed patterns; review phrasing and original voice manually',
    barClass: 'bg-amber-500',
    textClass: 'text-amber-700 dark:text-amber-300',
  },
  {
    label: 'High AI Pattern',
    desc: 'Strongly uniform token predictability — never definitive proof',
    barClass: 'bg-rose-500',
    textClass: 'text-rose-700 dark:text-rose-300',
  },
];

/**
 * Honest Coming Soon interface for Xyra AI Detector (GPTZero-inspired layout).
 * Intentionally displays NO fake percentages, NO scan spinners, and NO fabricated highlights.
 */
export function AiDetectorTab({
  doc,
  onOpenParaphraser,
  onOpenGrammar,
}: AiDetectorTabProps) {
  const [draftText, setDraftText] = useState(doc?.inputText || '');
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
              Xyra AI Detector
            </h2>
            <p className="text-[12px] text-blue-100/95 leading-relaxed">
              Analyze sentence-level writing patterns with transparent probability ranges once the detection backend connects.
            </p>
          </div>
          <div className="w-11 h-11 rounded-[14px] bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
            <ScanSearch size={22} className="text-white" />
          </div>
        </div>

        {/* Honest Empty Score Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2.5 text-center">
            <p className="text-[18px] font-extrabold tabular-nums leading-tight">--%</p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">AI Likelihood</p>
          </div>
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2.5 text-center">
            <p className="text-[18px] font-extrabold tabular-nums leading-tight">—</p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">Confidence</p>
          </div>
          <div className="rounded-[14px] bg-white/14 border border-white/20 px-2.5 py-2.5 text-center">
            <p className="text-[18px] font-extrabold tabular-nums leading-tight">0</p>
            <p className="text-[10px] font-bold text-blue-100/90 mt-0.5">Flagged Lines</p>
          </div>
        </div>
      </section>

      {/* Text Input Preview Card */}
      <section className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-extrabold text-[#0B1228] dark:text-white">
            Document Text
          </h3>
          <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
            {stats.words} words · {stats.chars} chars
          </span>
        </div>

        <textarea
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          rows={6}
          placeholder="Paste or type your paragraph here to preview the upcoming AI pattern analyzer..."
          className="ax-input w-full px-3 py-2.5 rounded-[14px] text-[13px] leading-relaxed resize-y"
        />

        <button
          type="button"
          disabled
          className="w-full h-11 rounded-[14px] bg-[#E2EAF9] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#475569] dark:text-slate-300 text-[13px] font-extrabold inline-flex items-center justify-center gap-2 opacity-80 cursor-not-allowed"
        >
          <Lock size={15} />
          Analyze AI Patterns (Coming Soon)
        </button>
      </section>

      {/* Upcoming Sentence Breakdown Preview */}
      <section className="ax-card rounded-[20px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSearch size={16} className="text-[#1A64F0] dark:text-[#60A5FA]" />
            <h3 className="text-[13px] font-extrabold text-[#0B1228] dark:text-white">
              Sentence-Level Report Preview
            </h3>
          </div>
          <span className="text-[10.5px] font-bold text-[#64748B] dark:text-slate-400">
            Not analyzed
          </span>
        </div>

        <div className="space-y-2">
          {LIKELIHOOD_BANDS.map((band) => (
            <div
              key={band.label}
              className="px-3 py-2.5 rounded-[12px] bg-[#F5F8FF] dark:bg-[#0E1B3B] border border-[#DCE8FA] dark:border-[#1E3466] flex items-start gap-2.5"
            >
              <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${band.barClass}`} />
              <div className="min-w-0">
                <p className={`text-[11.5px] font-extrabold ${band.textClass}`}>{band.label}</p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-snug">
                  {band.desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Mandatory Probabilistic Disclaimer */}
      <div className="px-3.5 py-3 rounded-[16px] bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-500/30 flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
        <div className="space-y-0.5">
          <p className="text-[11.5px] font-extrabold">Important Reliability Notice</p>
          <p className="text-[11px] leading-relaxed opacity-95">{AI_DETECTOR_DISCLAIMER}</p>
        </div>
      </div>

      {/* Helpful Navigation Back to Active Tools */}
      <div className="ax-card border-[#CFE0FC] dark:border-[#1E3A70] rounded-[18px] p-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck size={16} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
          <span className="text-[11.5px] font-bold text-[#0B1228] dark:text-white truncate">
            Try active Writing Studio tools now
          </span>
        </div>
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
