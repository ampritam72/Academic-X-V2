/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, BookOpen, Search, Layers, Code, FlaskConical } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { normalizeSemester } from '../utils/academicUtils';
import {
  CSE_SEMESTER_COURSES as SEMESTER_SYLLABUS,
  SEMESTER_LIST as SEMESTERS,
  type CourseCategory,
  type SemesterId,
  type SyllabusCourse,
} from '../data/cseCourses';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';

interface SyllabusExplorerProps {
  onBack: () => void;
}

export function SyllabusExplorer({ onBack }: SyllabusExplorerProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const initialSem = normalizeSemester(user?.semester) || '7th';
  const [selectedSem, setSelectedSem] = useState<SemesterId>(
    (SEMESTERS as readonly string[]).includes(initialSem) ? (initialSem as SemesterId) : '7th'
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | CourseCategory>('All');

  const courses: SyllabusCourse[] = SEMESTER_SYLLABUS[selectedSem] || [];
  const totalSemCredits = useMemo(
    () => courses.reduce((sum: number, c: SyllabusCourse) => sum + c.credits, 0),
    [courses]
  );

  const filteredCourses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return courses.filter((c: SyllabusCourse) => {
      const catOk = categoryFilter === 'All' || c.category === categoryFilter;
      const searchOk =
        !q ||
        c.code.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.focus.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [courses, categoryFilter, searchTerm]);

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center gap-3">
        <button
          onClick={onBack}
          className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          aria-label="Go Back"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
            <BookOpen size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              CSE Syllabus
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              VU 8-Semester Credit Map
            </p>
          </div>
        </div>
      </header>

      <div className="p-5 space-y-4">
        <PageFeatureBanner banner={PAGE_BANNERS.syllabus} />
        {/* Credit Summary Hero Banner */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="clay-glass-blue rounded-[24px] p-5 text-white flex items-center justify-between gap-4"
        >
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/80">
              {selectedSem} Semester Load
            </p>
            <h2 className="text-2xl font-extrabold font-mono tabular-nums mt-0.5">
              {totalSemCredits.toFixed(1)} Credits
            </h2>
            <p className="text-xs text-white/85 mt-1">
              {courses.length} Courses · {courses.filter((c: SyllabusCourse) => c.category === 'Lab').length} Sessional Labs
            </p>
          </div>
          <div className="px-3.5 py-2.5 rounded-[16px] bg-white/18 backdrop-blur-md text-center shrink-0">
            <p className="text-[10px] font-bold uppercase text-white/80">B.Sc. Total</p>
            <p className="text-base font-extrabold font-mono tabular-nums">160+</p>
          </div>
        </motion.div>

        {/* Semester Picker */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {SEMESTERS.map((sem) => (
            <button
              key={sem}
              onClick={() => setSelectedSem(sem)}
              className={`px-4 py-2 rounded-[12px] text-xs font-extrabold whitespace-nowrap transition-all ${
                selectedSem === sem
                  ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                  : 'clay-glass text-[#475569] dark:text-slate-300'
              }`}
            >
              {sem} Sem
            </button>
          ))}
        </div>

        {/* Search & Category Filter */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" size={16} />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search ${selectedSem} semester courses or topics...`}
              className="w-full clay-glass rounded-[14px] py-3 pl-10 pr-4 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] placeholder-[#64748B]"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            {(['All', 'Core', 'Lab', 'Math & Sci', 'GED'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3.5 py-1.5 rounded-full text-[11px] font-extrabold whitespace-nowrap border transition-all cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] border-[#1A64F0] text-white shadow-[0_6px_14px_-4px_rgba(26,100,240,0.45)]'
                    : 'bg-white dark:bg-[#111B33] border-[#8BB8FE] dark:border-[#2563EB] text-[#1A64F0] dark:text-[#60A5FA]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Course Cards */}
        <div className="space-y-3">
          {filteredCourses.length === 0 ? (
            <div className="clay-glass rounded-[20px] p-8 text-center">
              <p className="text-xs font-bold text-[#64748B]">No matching courses found in {selectedSem} semester.</p>
            </div>
          ) : (
            filteredCourses.map((course: SyllabusCourse, idx: number) => (
              <motion.div
                key={course.code}
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03 }}
                className="clay-glass clay-hover rounded-[20px] p-4 flex items-start gap-3.5"
              >
                <div
                  className={`w-10 h-10 rounded-[13px] clay-icon-well flex items-center justify-center shrink-0 mt-0.5 ${
                    course.category === 'Lab'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-300'
                      : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#D4E4FC] dark:border-[#1A64F0]/30 text-[#1A64F0] dark:text-[#60A5FA]'
                  }`}
                >
                  {course.category === 'Lab' ? <FlaskConical size={18} /> : course.category === 'Core' ? <Code size={18} /> : <Layers size={18} />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-extrabold text-[#1A64F0] dark:text-[#60A5FA]">
                      {course.code}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[10px] font-extrabold font-mono tabular-nums text-[#0F172A] dark:text-slate-200">
                      {course.credits.toFixed(1)} Cr
                    </span>
                  </div>
                  <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white mt-0.5 leading-snug">
                    {course.title}
                  </h3>
                  <p className="text-[11px] font-medium text-[#475569] dark:text-slate-300 mt-1.5 leading-relaxed">
                    {course.focus}
                  </p>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
