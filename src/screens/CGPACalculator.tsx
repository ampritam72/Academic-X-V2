/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'motion/react';
import { saveJsPdfDoc } from '../utils/fileDownloader';
import {
  ChevronLeft,
  Plus,
  Trash2,
  Download,
  TrendingUp,
  Award,
  BookOpen,
  Save,
  Target,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { jsPDF } from 'jspdf';
import { showToast } from '../components/Toast';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import {
  AnimatedCounter,
  RadialGauge,
  TapRippleButton,
  TiltCard,
} from '../components/InteractivePrimitives';
import {
  calculateCreditWeightedCgpa,
  calculateTargetCgpaRequirement,
  CourseGradeEntry,
  FailedCoursePolicy,
  LegacyGpaSemesterRecord,
  PROVISIONAL_GRADING_SCALE,
  SemesterCourseRecord,
} from '../utils/academicCalc';
import { db } from '../lib/firebase';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';

interface CGPACalculatorProps {
  onBack: () => void;
}

function getOrdinal(n: number) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function createEmptyCourse(): CourseGradeEntry {
  return {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    code: '',
    title: '',
    credits: 3.0,
    grade: 'A',
  };
}

function createEmptySemester(index: number): SemesterCourseRecord {
  return {
    id: `sem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: `${getOrdinal(index)} Semester`,
    courses: [createEmptyCourse()],
  };
}

export function CGPACalculator({ onBack }: CGPACalculatorProps) {
  const { user, updateProfile } = useAuth();
  const uid = user?.id || 'guest';
  const v2StorageKey = `academicx_cgpa_v2_${uid}`;
  const legacyStorageKey = `academicx_semesters_${uid}`;

  const [semesters, setSemesters] = useState<SemesterCourseRecord[]>(() => {
    try {
      const saved = localStorage.getItem(v2StorageKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        const list = Array.isArray(parsed) ? parsed : parsed?.semesters;
        if (Array.isArray(list) && list.length > 0) return list;
      }
    } catch {
      // ignore corrupted storage
    }
    return [createEmptySemester(1)];
  });

  // Preserve legacy GPA-only records read-only so old user data is never lost or misrepresented
  const [legacyRecords] = useState<LegacyGpaSemesterRecord[]>(() => {
    try {
      const legacySaved = localStorage.getItem(legacyStorageKey);
      if (!legacySaved) return [];
      const parsed = JSON.parse(legacySaved);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item) => item && typeof item.name === 'string' && item.gpa !== undefined && item.gpa !== ''
      );
    } catch {
      return [];
    }
  });

  const [retakePolicy, setRetakePolicy] = useState<FailedCoursePolicy>('exclude_if_retaken');
  const [targetCgpa, setTargetCgpa] = useState('3.75');
  const [remainingCredits, setRemainingCredits] = useState('24');
  const [isSaving, setIsSaving] = useState(false);

  const hasUserMutatedRef = useRef(false);

  useEffect(() => {
    hasUserMutatedRef.current = false;
  }, [v2StorageKey]);

  // Sync v2 records locally with timestamp ONLY after explicit user mutations
  useEffect(() => {
    if (!hasUserMutatedRef.current) return;
    try {
      localStorage.setItem(
        v2StorageKey,
        JSON.stringify({ semesters, updatedAt: Date.now() })
      );
    } catch (e) {
      console.warn('Could not persist CGPA records locally', e);
    }
  }, [semesters, v2StorageKey]);

  // Attempt safe per-user cloud hydration when logged in
  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    (async () => {
      try {
        const ref = doc(db, 'users', user.id, 'academicRecords', 'cgpa');
        const snap = await getDoc(ref);
        if (!active || !snap.exists() || hasUserMutatedRef.current) return;
        const remote = snap.data();
        const remoteUpdated = Number(remote?.clientUpdatedAt || 0);
        let localUpdated = 0;
        try {
          const localRaw = localStorage.getItem(v2StorageKey);
          localUpdated = localRaw ? Number(JSON.parse(localRaw)?.updatedAt || 0) : 0;
        } catch {}
        if (
          Array.isArray(remote?.semesters) &&
          remote.semesters.length > 0 &&
          (remoteUpdated > localUpdated || localUpdated === 0)
        ) {
          setSemesters(remote.semesters);
          if (
            remote?.retakePolicy === 'exclude_if_retaken' ||
            remote?.retakePolicy === 'include_all'
          ) {
            setRetakePolicy(remote.retakePolicy);
          }
          try {
            localStorage.setItem(
              v2StorageKey,
              JSON.stringify({
                semesters: remote.semesters,
                updatedAt: remoteUpdated || Date.now(),
              })
            );
          } catch {}
        }
      } catch {
        // Cloud rule/offline errors fall back cleanly to localStorage
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id, v2StorageKey]);

  const summary = useMemo(
    () => calculateCreditWeightedCgpa(semesters, retakePolicy),
    [semesters, retakePolicy]
  );

  const cgpaNum = summary.cgpa;
  const cgpa = cgpaNum.toFixed(2);

  const targetSim = useMemo(() => {
    const tVal = parseFloat(targetCgpa);
    const remVal = parseFloat(remainingCredits);
    return calculateTargetCgpaRequirement({
      accumulatedCredits: summary.totalCredits,
      accumulatedQualityPoints: summary.totalQualityPoints,
      targetCgpa: Number.isFinite(tVal) ? tVal : 0,
      remainingCredits: Number.isFinite(remVal) ? remVal : 0,
    });
  }, [targetCgpa, remainingCredits, summary.totalCredits, summary.totalQualityPoints]);

  const addSemester = () => {
    hasUserMutatedRef.current = true;
    const nextNum = semesters.length + 1;
    setSemesters([...semesters, createEmptySemester(nextNum)]);
  };

  const removeSemester = (semId: string) => {
    if (semesters.length <= 1) return;
    hasUserMutatedRef.current = true;
    const filtered = semesters.filter((s) => s.id !== semId);
    const reindexed = filtered.map((s, idx) => ({
      ...s,
      name: `${getOrdinal(idx + 1)} Semester`,
    }));
    setSemesters(reindexed);
  };

  const addCourse = (semId: string) => {
    hasUserMutatedRef.current = true;
    setSemesters((prev) =>
      prev.map((sem) =>
        sem.id === semId ? { ...sem, courses: [...sem.courses, createEmptyCourse()] } : sem
      )
    );
  };

  const removeCourse = (semId: string, courseId: string) => {
    hasUserMutatedRef.current = true;
    setSemesters((prev) =>
      prev.map((sem) => {
        if (sem.id !== semId) return sem;
        if (sem.courses.length <= 1) return sem;
        return { ...sem, courses: sem.courses.filter((c) => c.id !== courseId) };
      })
    );
  };

  const updateCourse = (
    semId: string,
    courseId: string,
    patch: Partial<CourseGradeEntry>
  ) => {
    hasUserMutatedRef.current = true;
    setSemesters((prev) =>
      prev.map((sem) => {
        if (sem.id !== semId) return sem;
        return {
          ...sem,
          courses: sem.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c)),
        };
      })
    );
  };

  const handleSaveToProfile = async () => {
    if (summary.totalCredits <= 0) {
      showToast('Add at least one course with positive credits first.', 'error');
      return;
    }
    setIsSaving(true);
    try {
      await updateProfile({ cgpa: Number(cgpa) });
      if (user?.id) {
        try {
          await setDoc(
            doc(db, 'users', user.id, 'academicRecords', 'cgpa'),
            {
              semesters,
              retakePolicy,
              cgpa: Number(cgpa),
              totalCredits: summary.totalCredits,
              clientUpdatedAt: Date.now(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch {
          // Graceful fallback if cloud subcollection rules not yet deployed
        }
      }
      showToast(`CGPA (${cgpa}) synced to your academic profile!`, 'success');
    } catch (e) {
      console.error(e);
      showToast('Saved locally. Could not sync to cloud.', 'info');
    } finally {
      setIsSaving(false);
    }
  };

  const buildTranscriptPdfDoc = (): jsPDF | null => {
    if (summary.totalCredits <= 0) {
      showToast('Add courses with credits before exporting PDF.', 'error');
      return null;
    }
    try {
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageH = pdf.internal.pageSize.getHeight();
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(17);
      pdf.setTextColor(15, 23, 42);
      pdf.text('ACADEMIC X — CREDIT-WEIGHTED GRADE SUMMARY', 105, 22, { align: 'center' });

      pdf.setFontSize(10);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(71, 85, 105);
      pdf.text(
        `Student: ${user?.fullName || 'Student'}   |   ID: ${user?.studentId || 'N/A'}   |   Batch: ${
          user?.batch || 'N/A'
        }`,
        105,
        30,
        { align: 'center' }
      );

      pdf.setFillColor(8, 102, 245);
      pdf.roundedRect(20, 38, 170, 22, 3, 3, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(13);
      pdf.text(
        `CUMULATIVE GPA: ${cgpa} / 4.00   |   CREDITS: ${summary.totalCredits.toFixed(1)}`,
        105,
        51.5,
        { align: 'center' }
      );

      let y = 70;
      semesters.forEach((sem, sIdx) => {
        const semRes = summary.semesterResults[sIdx];
        if (y + 24 > pageH - 20) {
          pdf.addPage();
          y = 20;
        }
        pdf.setFillColor(239, 246, 255);
        pdf.rect(20, y, 170, 9, 'F');
        pdf.setTextColor(8, 102, 245);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10);
        pdf.text(sem.name, 24, y + 6);
        pdf.text(
          `SGPA: ${semRes ? semRes.gpa.toFixed(2) : '0.00'} (${semRes ? semRes.credits.toFixed(1) : '0.0'} cr)`,
          186,
          y + 6,
          { align: 'right' }
        );
        y += 9;

        sem.courses.forEach((course) => {
          if (y + 9 > pageH - 20) {
            pdf.addPage();
            y = 20;
          }
          pdf.setDrawColor(226, 232, 240);
          pdf.rect(20, y, 170, 8);
          pdf.setTextColor(15, 23, 42);
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(9);
          pdf.text((course.code || 'COURSE').slice(0, 14), 24, y + 5.5);
          pdf.text((course.title || '-').slice(0, 38), 55, y + 5.5);
          pdf.text(`${Number(course.credits || 0).toFixed(1)} cr`, 150, y + 5.5, { align: 'right' });
          pdf.setFont('helvetica', 'bold');
          pdf.text(course.grade || '-', 185, y + 5.5, { align: 'right' });
          y += 8;
        });
        y += 4;
      });

      pdf.setFont('helvetica', 'italic');
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        'Provisional self-calculated summary using 4.00 scale. Official transcripts are issued by Varendra University.',
        105,
        pageH - 12,
        { align: 'center' }
      );

      return pdf;
    } catch (err) {
      console.error(err);
      showToast('Failed to export PDF', 'error');
      return null;
    }
  };

  const handleDownloadTranscript = () => {
    const pdf = buildTranscriptPdfDoc();
    if (!pdf) return;
    void saveJsPdfDoc(pdf, `${(user?.fullName || 'Student').replace(/\s+/g, '_')}_CGPA_Report.pdf`)
      .then((outcome) => {
        if (outcome === 'downloaded') showToast('CGPA Grade Summary PDF downloaded!', 'success');
      })
      .catch(() => showToast('Could not save CGPA PDF.', 'error'));
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Header */}
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-2 sticky top-0 z-30">
        <button
          type="button"
          onClick={onBack}
          className="w-10 h-10 flex items-center justify-center bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] text-white active:scale-95 transition-all cursor-pointer shrink-0"
          aria-label="Go back"
        >
          <ChevronLeft size={20} />
        </button>
        <h1 className="text-[18px] font-extrabold text-white tracking-tight truncate">
          CGPA Calculator
        </h1>
        <div className="flex items-center gap-2 shrink-0">
          <SaveToDriveButton
            compact
            className="!w-10 !h-10 !rounded-[13px] !bg-white/15 hover:!bg-white/25 !border-white/25 !text-white !shadow-none"
            getPayload={() => {
              const pdf = buildTranscriptPdfDoc();
              if (!pdf) return null;
              return {
                subfolder: 'CGPA Reports',
                fileName: `${(user?.fullName || 'Student').replace(/\s+/g, '_')}_CGPA_Report.pdf`,
                mimeType: 'application/pdf',
                data: pdf.output('blob'),
              };
            }}
          />
          <button
            type="button"
            onClick={handleDownloadTranscript}
            className="w-10 h-10 flex items-center justify-center bg-white hover:bg-[#EBF3FF] text-[#1A64F0] rounded-[13px] shadow-sm active:scale-95 transition-all cursor-pointer"
            title="Download Grade Summary PDF"
          >
            <Download size={18} />
          </button>
        </div>
      </header>

      <div className="p-5 space-y-5">
        {/* Main Result Hero Card */}
        <TiltCard maxTilt={4}>
          <div className="aurora-hero rounded-[22px] p-6 border border-[#22D3EE]/30 shadow-[0_14px_30px_-8px_rgba(26,100,240,0.38)] text-white">
            <div className="relative z-10 flex items-center justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold text-[#A5F3FC] mb-1">
                  Credit-Weighted CGPA
                </p>
                <h2 className="text-[40px] font-extrabold text-white tracking-tight leading-none font-mono tabular-nums mb-3">
                  <AnimatedCounter value={cgpaNum} decimals={2} />
                </h2>
                <div className="inline-flex items-center gap-1.5 bg-white/15 border border-white/25 px-3 py-1 rounded-full">
                  <Award size={14} className="text-amber-300" />
                  <span className="text-[11px] font-bold text-white">
                    {summary.totalCredits === 0
                      ? 'Add Courses Below'
                      : cgpaNum >= 3.75
                      ? "Dean's List Standing"
                      : cgpaNum >= 3.5
                      ? 'First Class Honors'
                      : 'Good Standing'}
                  </span>
                </div>
              </div>

              <RadialGauge
                progress={(Math.min(cgpaNum, 4) / 4) * 100}
                size={90}
                strokeWidth={8}
                fromColor="#22D3EE"
                toColor="#60A5FA"
                trackClassName="text-white/20"
              >
                <TrendingUp className="text-[#A5F3FC]" size={22} />
              </RadialGauge>
            </div>

            <div className="relative z-10 mt-5 pt-4 border-t border-white/15 flex items-center justify-between">
              <div>
                <p className="text-blue-100/85 text-[11px] font-medium">
                  Counted Credits
                </p>
                <p className="text-[18px] font-extrabold text-white font-mono tabular-nums">
                  {summary.totalCredits.toFixed(1)}
                </p>
              </div>
              <TapRippleButton
                onClick={handleSaveToProfile}
                disabled={isSaving}
                className="min-h-[42px] px-4 py-2 rounded-full bg-white hover:bg-[#EBF3FF] text-[#1A64F0] font-extrabold shadow-sm text-[12px] flex items-center gap-1.5"
              >
                <Save size={14} />
                {isSaving ? 'Syncing...' : 'Sync to Profile'}
              </TapRippleButton>
            </div>
          </div>
        </TiltCard>

        {/* Provisional Retake / Scale Notice */}
        <div className="clay-glass px-4 py-3 rounded-[18px] flex items-center justify-between gap-3 text-[11px]">
          <div className="flex items-center gap-2 text-[#475569] dark:text-slate-300 font-medium">
            <Info size={14} className="text-[#1A64F0] shrink-0" />
            <span>Provisional UGC 4.00 scale. Repeat policy:</span>
          </div>
          <select
            value={retakePolicy}
            onChange={(e) => setRetakePolicy(e.target.value as FailedCoursePolicy)}
            className="bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] outline-none"
          >
            <option value="exclude_if_retaken">Keep Highest Retake</option>
            <option value="include_zero">Count All Attempts</option>
          </select>
        </div>

        {/* Target CGPA Simulator */}
        <div className="clay-glass clay-hover p-4 rounded-[20px] space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] clay-icon-well text-white flex items-center justify-center">
                <Target size={16} />
              </div>
              <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                Target CGPA Simulator
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium text-[#64748B]">Goal:</span>
              <input
                type="number"
                step="0.01"
                min="0"
                max="4.00"
                value={targetCgpa}
                onChange={(e) => setTargetCgpa(e.target.value)}
                className="w-16 bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-xl px-2 py-1.5 text-[12px] font-mono font-bold text-center text-[#1A64F0] dark:text-[#60A5FA] outline-none focus:border-[#1A64F0]"
              />
              <span className="text-[11px] font-medium text-[#64748B]">Rem Cr:</span>
              <input
                type="number"
                step="1"
                min="0"
                max="200"
                value={remainingCredits}
                onChange={(e) => setRemainingCredits(e.target.value)}
                className="w-16 bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-xl px-2 py-1.5 text-[12px] font-mono font-bold text-center text-[#1A64F0] dark:text-[#60A5FA] outline-none focus:border-[#1A64F0]"
              />
            </div>
          </div>
          <p
            className={`text-[13px] font-medium leading-relaxed ${
              targetSim.status === 'achieved'
                ? 'text-[#10B981]'
                : targetSim.status === 'impossible' || targetSim.status === 'invalid_target'
                ? 'text-[#EF4444]'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            {targetSim.message}
          </p>
        </div>

        {/* Semester & Course Breakdown */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-bold text-[#0F172A] dark:text-white text-[15px]">
              Semesters & Courses
            </h3>
            <button
              type="button"
              onClick={addSemester}
              className="px-3.5 py-2 rounded-full gradient-btn text-[12px] font-bold flex items-center gap-1 active:scale-95 transition-transform cursor-pointer"
            >
              <Plus size={14} /> Add Semester
            </button>
          </div>

          <div className="space-y-4">
            {semesters.map((sem, semIdx) => {
              const semRes = summary.semesterResults[semIdx];
              return (
                <motion.div
                  key={sem.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="clay-glass clay-hover p-4 rounded-[20px] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] clay-icon-well rounded-xl flex items-center justify-center text-white shrink-0">
                        <BookOpen size={16} />
                      </div>
                      <div>
                        <span className="font-bold text-[#0F172A] dark:text-slate-100 text-[14px] block">
                          {sem.name}
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-[#1A64F0] dark:text-[#60A5FA]">
                          SGPA: {semRes ? semRes.gpa.toFixed(2) : '0.00'} •{' '}
                          {semRes ? semRes.credits.toFixed(1) : '0.0'} cr
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => addCourse(sem.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#EBF3FF] dark:bg-[#101E42] border border-[#8BB8FE] dark:border-[#2563EB] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                      >
                        <Plus size={12} /> Course
                      </button>
                      {semesters.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSemester(sem.id)}
                          className="w-8 h-8 rounded-lg text-[#94A3B8] hover:text-[#EF4444] flex items-center justify-center transition-colors"
                          aria-label="Remove semester"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {sem.courses.map((course) => (
                      <div
                        key={course.id}
                        className="grid grid-cols-12 gap-2 items-center bg-[#F5F8FF] dark:bg-slate-800/60 p-2 rounded-xl border border-[#E2E8F0] dark:border-slate-700"
                      >
                        <input
                          type="text"
                          value={course.code}
                          onChange={(e) =>
                            updateCourse(sem.id, course.id, {
                              code: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="CSE 311"
                          className="col-span-4 h-[36px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-2 text-[11px] font-mono font-bold text-[#0F172A] dark:text-white outline-none"
                        />
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="10"
                          value={course.credits}
                          onChange={(e) =>
                            updateCourse(sem.id, course.id, {
                              credits: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          placeholder="Cr"
                          aria-label="Course credits"
                          className="col-span-3 h-[36px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-1.5 text-[11px] font-mono font-bold text-center text-[#0F172A] dark:text-white outline-none"
                        />
                        <select
                          value={course.grade}
                          onChange={(e) =>
                            updateCourse(sem.id, course.id, { grade: e.target.value })
                          }
                          aria-label="Course grade"
                          className="col-span-4 h-[36px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-1.5 text-[11px] font-mono font-bold text-[#1A64F0] dark:text-[#60A5FA] outline-none"
                        >
                          {PROVISIONAL_GRADING_SCALE.map((g) => (
                            <option key={g.letter} value={g.letter}>
                              {g.letter} ({g.point.toFixed(2)})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => removeCourse(sem.id, course.id)}
                          disabled={sem.courses.length <= 1}
                          className="col-span-1 h-[36px] flex items-center justify-center text-[#94A3B8] hover:text-[#EF4444] disabled:opacity-30"
                          aria-label="Remove course"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* Preserved Legacy Unweighted GPA Records (if any) */}
        {legacyRecords.length > 0 && (
          <div className="clay-glass p-4 rounded-[20px] space-y-2">
            <h4 className="text-[12px] font-bold text-[#0F172A] dark:text-white">
              Legacy Unweighted Semester Records (Preserved)
            </h4>
            <p className="text-[11px] text-[#64748B] dark:text-slate-400">
              Historical GPA-only entries saved without course credit weights are kept here separately so your past records remain intact.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              {legacyRecords.map((item, idx) => (
                <div
                  key={`${item.id}_${idx}`}
                  className="px-3 py-2 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 flex items-center justify-between text-[11px]"
                >
                  <span className="font-semibold text-[#334155] dark:text-slate-200 truncate">
                    {item.name}
                  </span>
                  <span className="font-mono font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                    {item.gpa}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
