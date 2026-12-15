/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X, Loader2, Send } from 'lucide-react';
import { getCoursesForSemester, SEMESTER_LIST, type SemesterId } from '../../data/cseCourses';
import {
  EXAM_TYPES,
  SESSION_TERMS,
  type ExamType,
  type QuestionRequestInput,
  type SessionTerm,
} from '../../types/questionBank';
import { ModalPortal } from '../ModalPortal';

export interface QuestionRequestPrefill {
  semester?: SemesterId;
  courseCode?: string;
  courseTitle?: string;
  sessionTerm?: SessionTerm;
  sessionYear?: number;
  examType?: ExamType;
}

interface RequestQuestionSheetProps {
  isOpen: boolean;
  prefill?: QuestionRequestPrefill | null;
  onClose: () => void;
  onSubmit: (input: QuestionRequestInput) => Promise<void>;
}

const REQUEST_YEARS = [2026, 2025, 2024, 2023, 2022];

export function RequestQuestionSheet({
  isOpen,
  prefill,
  onClose,
  onSubmit,
}: RequestQuestionSheetProps) {
  const prefersReduced = useReducedMotion();

  const [semester, setSemester] = useState<SemesterId>('1st');
  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [sessionTerm, setSessionTerm] = useState<SessionTerm>('Spring');
  const [sessionYear, setSessionYear] = useState<number>(2026);
  const [examType, setExamType] = useState<ExamType>('Midterm');
  const [details, setDetails] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const courses = useMemo(() => getCoursesForSemester(semester), [semester]);

  useEffect(() => {
    if (!isOpen) return;
    const initSem: SemesterId = prefill?.semester || '1st';
    const semCourses = getCoursesForSemester(initSem);
    const matched = prefill?.courseCode
      ? semCourses.find((c) => c.code.toLowerCase() === prefill.courseCode?.toLowerCase())
      : semCourses[0];

    setSemester(initSem);
    setCourseCode(matched?.code || prefill?.courseCode || 'CSE 111');
    setCourseTitle(matched?.title || prefill?.courseTitle || 'Course');
    setSessionTerm(prefill?.sessionTerm || 'Spring');
    setSessionYear(prefill?.sessionYear || 2026);
    setExamType(prefill?.examType || 'Midterm');
    setDetails('');
    setIsSaving(false);
  }, [isOpen, prefill]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || !courseCode.trim()) return;
    setIsSaving(true);
    try {
      await onSubmit({
        semester,
        courseCode: courseCode.trim().toUpperCase(),
        courseTitle: courseTitle.trim() || courseCode.trim(),
        sessionTerm,
        sessionYear,
        examType,
        details: details.trim(),
      });
      onClose();
    } catch {
      setIsSaving(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-[100] bg-slate-950/55 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
            onClick={() => !isSaving && onClose()}
          >
          <motion.div
            initial={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            animate={{ y: 0, opacity: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
            transition={
              prefersReduced ? { duration: 0.12 } : { type: 'spring', stiffness: 330, damping: 32 }
            }
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Request Missing Question Paper"
            className="w-full max-w-[440px] bg-white dark:bg-[#0E172E] border-t md:border border-[#E6EEF9] dark:border-[#1E2E52] rounded-t-[28px] md:rounded-[28px] p-5 pb-[calc(1.4rem+env(safe-area-inset-bottom,0px))] shadow-2xl space-y-4"
          >
            <div className="w-11 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto md:hidden" />

            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                  Request Missing Paper
                </h2>
                <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400">
                  Notify CRs and seniors which paper you need
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="w-10 h-10 rounded-full bg-[#F1F5FF] dark:bg-[#172546] text-[#475569] dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Semester
                  </label>
                  <select
                    value={semester}
                    onChange={(e) => {
                      const nextSem = e.target.value as SemesterId;
                      setSemester(nextSem);
                      const first = getCoursesForSemester(nextSem)[0];
                      if (first) {
                        setCourseCode(first.code);
                        setCourseTitle(first.title);
                      }
                    }}
                    className="ax-input w-full h-11 rounded-[13px] px-3 text-[13px] font-bold"
                  >
                    {SEMESTER_LIST.map((s) => (
                      <option key={s} value={s}>
                        {s} Semester
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Exam Type
                  </label>
                  <div className="ax-segment p-1 rounded-[13px] grid grid-cols-2 gap-1 h-11">
                    {EXAM_TYPES.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setExamType(t)}
                        className={`rounded-[9px] text-[12px] font-extrabold cursor-pointer ${
                          examType === t
                            ? 'bg-[#1A64F0] text-white'
                            : 'text-[#64748B] dark:text-slate-400'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Course
                </label>
                <select
                  value={courseCode}
                  onChange={(e) => {
                    const picked = courses.find((c) => c.code === e.target.value);
                    if (picked) {
                      setCourseCode(picked.code);
                      setCourseTitle(picked.title);
                    }
                  }}
                  className="ax-input w-full h-11 rounded-[13px] px-3 text-[12.5px] font-bold"
                >
                  {courses.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} — {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Session
                  </label>
                  <div className="ax-segment p-1 rounded-[13px] grid grid-cols-2 gap-1 h-11">
                    {SESSION_TERMS.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setSessionTerm(term)}
                        className={`rounded-[9px] text-[12px] font-extrabold cursor-pointer ${
                          sessionTerm === term
                            ? 'bg-[#1A64F0] text-white'
                            : 'text-[#64748B] dark:text-slate-400'
                        }`}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Year
                  </label>
                  <select
                    value={sessionYear}
                    onChange={(e) => setSessionYear(parseInt(e.target.value, 10))}
                    className="ax-input w-full h-11 rounded-[13px] px-3 text-[13px] font-bold font-mono"
                  >
                    {REQUEST_YEARS.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Details (Optional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="e.g. Set B or specific teacher's question"
                  className="ax-input w-full h-11 rounded-[13px] px-3.5 text-[12.5px] font-medium"
                />
              </div>

              <button
                type="submit"
                disabled={isSaving}
                className="w-full h-12 rounded-[15px] bg-[#1A64F0] hover:bg-[#1557D6] text-white text-[13.5px] font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_18px_-6px_rgba(26,100,240,0.5)] cursor-pointer disabled:opacity-60"
              >
                {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
                <span>Post Request</span>
              </button>
            </form>
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
