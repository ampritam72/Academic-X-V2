/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, Award, Sparkles, RefreshCw, ShieldCheck } from 'lucide-react';

interface GradingGuideProps {
  onBack: () => void;
}

const UGC_GRADE_SCALE = [
  { range: '80% – 100%', min: 80, grade: 'A+', point: '4.00', remark: 'Outstanding' },
  { range: '75% – 79%', min: 75, grade: 'A', point: '3.75', remark: 'Excellent' },
  { range: '70% – 74%', min: 70, grade: 'A-', point: '3.50', remark: 'Very Good' },
  { range: '65% – 69%', min: 65, grade: 'B+', point: '3.25', remark: 'Good' },
  { range: '60% – 64%', min: 60, grade: 'B', point: '3.00', remark: 'Satisfactory' },
  { range: '55% – 59%', min: 55, grade: 'B-', point: '2.75', remark: 'Above Average' },
  { range: '50% – 54%', min: 50, grade: 'C+', point: '2.50', remark: 'Average' },
  { range: '45% – 49%', min: 45, grade: 'C', point: '2.25', remark: 'Below Average' },
  { range: '40% – 44%', min: 40, grade: 'D', point: '2.00', remark: 'Pass' },
  { range: 'Below 40%', min: 0, grade: 'F', point: '0.00', remark: 'Fail / Retake' },
];

export function GradingGuide({ onBack }: GradingGuideProps) {
  const prefersReduced = useReducedMotion();
  const [marks, setMarks] = useState<number>(82);

  const matchedTier = useMemo(() => {
    return UGC_GRADE_SCALE.find((row) => marks >= row.min) || UGC_GRADE_SCALE[UGC_GRADE_SCALE.length - 1];
  }, [marks]);

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header clay-header flex items-center gap-3.5">
        <button
          onClick={onBack}
          className="w-10 h-10 bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well rounded-[14px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-transform shrink-0"
          aria-label="Go Back"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 clay-glass-blue rounded-[12px] flex items-center justify-center text-white shrink-0">
            <Award size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate">
              Grading Policy
            </h1>
            <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA] truncate">
              UGC 4.00 Uniform Scale &amp; Rules
            </p>
          </div>
        </div>
      </header>

      <div className="p-5 space-y-5">
        {/* Interactive Grade Estimator */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="clay-glass-blue rounded-[24px] p-5 text-white space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-white/80 flex items-center gap-1">
                <Sparkles size={12} /> Interactive Marks Simulator
              </p>
              <h2 className="text-2xl font-extrabold font-mono tabular-nums mt-1">
                {matchedTier.grade} · {matchedTier.point}
              </h2>
              <p className="text-xs text-white/85 font-semibold">{matchedTier.remark} Standing</p>
            </div>
            <div className="w-16 h-16 rounded-[18px] bg-white/20 backdrop-blur-md flex flex-col items-center justify-center shrink-0">
              <span className="text-lg font-extrabold font-mono tabular-nums">{marks}%</span>
              <span className="text-[9px] font-bold uppercase opacity-80">Marks</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={100}
              value={marks}
              onChange={(e) => setMarks(Number(e.target.value))}
              className="w-full accent-white cursor-pointer"
              aria-label="Simulate Percentage Marks"
            />
            <div className="flex justify-between text-[10px] font-bold text-white/75 font-mono tabular-nums">
              <span>0% (F)</span>
              <span>40% (Pass)</span>
              <span>60% (B)</span>
              <span>80%+ (A+)</span>
            </div>
          </div>
        </motion.div>

        {/* UGC Uniform Grading Scale */}
        <section className="space-y-2.5">
          <h3 className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider px-1">
            Official 4.00 Uniform Grading Scale
          </h3>
          <div className="clay-glass rounded-[22px] p-3 space-y-1.5">
            {UGC_GRADE_SCALE.map((row) => {
              const isMatched = matchedTier.grade === row.grade;
              return (
                <div
                  key={row.grade}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-[14px] transition-all ${
                    isMatched
                      ? 'bg-[#1A64F0]/12 dark:bg-[#1A64F0]/25 border border-[#1A64F0]/35'
                      : 'hover:bg-[#F5F8FF] dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`w-9 h-8 rounded-[10px] flex items-center justify-center text-xs font-extrabold font-mono ${
                        row.grade === 'F'
                          ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600'
                          : isMatched
                          ? 'bg-[#1A64F0] text-white'
                          : 'bg-[#EBF3FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA]'
                      }`}
                    >
                      {row.grade}
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums">
                        {row.range}
                      </p>
                      <p className="text-[10px] font-semibold text-[#64748B]">{row.remark}</p>
                    </div>
                  </div>
                  <span className="text-sm font-extrabold font-mono tabular-nums text-[#0F172A] dark:text-white">
                    {row.point}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Academic Policies */}
        <section className="space-y-3">
          <h3 className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider px-1">
            Assessment &amp; Retake Guidelines
          </h3>
          <div className="clay-glass clay-hover rounded-[20px] p-4 flex items-start gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#EBF3FF] dark:bg-slate-800 clay-icon-well flex items-center justify-center text-[#1A64F0] shrink-0">
              <RefreshCw size={18} />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                Improvement &amp; Retake Rule
              </h4>
              <p className="text-[11px] text-[#475569] dark:text-slate-300 mt-1 leading-relaxed">
                Courses graded <span className="font-bold">B- (2.75) or lower</span> are typically eligible for grade improvement. Previous credits are replaced cleanly without double-counting inside Academic X CGPA Calculator.
              </p>
            </div>
          </div>

          <div className="clay-glass clay-hover rounded-[20px] p-4 flex items-start gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-emerald-50 dark:bg-emerald-950/30 clay-icon-well flex items-center justify-center text-emerald-600 shrink-0">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                Evaluation Split &amp; Honors
              </h4>
              <p className="text-[11px] text-[#475569] dark:text-slate-300 mt-1 leading-relaxed">
                Standard theory split: 30% Mid-Term, 40% Final, 30% Class Tests, Assignments &amp; Attendance (minimum 75% required). Maintaining CGPA <span className="font-bold">3.75+</span> qualifies for Dean&apos;s List consideration.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
