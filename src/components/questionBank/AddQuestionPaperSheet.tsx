/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X, CloudUpload, Loader2, AlertCircle, ShieldCheck, Clock } from 'lucide-react';
import {
  getCoursesForSemester,
  SEMESTER_LIST,
  type SemesterId,
} from '../../data/cseCourses';
import {
  EXAM_TYPES,
  SESSION_TERMS,
  type ExamType,
  type QuestionPaper,
  type QuestionPaperInput,
  type SessionTerm,
} from '../../types/questionBank';
import { uploadFileToDrive } from '../../lib/googleDriveService';
import {
  detectQuestionFileType,
  formatSessionLabel,
  validateQuestionPaperInput,
} from '../../utils/questionBankUtils';
import { AnimatedCheckmark } from '../InteractivePrimitives';
import { showToast } from '../Toast';
import { compressImageFile, IMAGE_COMPRESSION_PRESETS } from '../../utils/imageCompressor';
import { ModalPortal } from '../ModalPortal';

export interface QuestionPaperPrefill {
  semester?: SemesterId;
  courseCode?: string;
  courseTitle?: string;
  sessionTerm?: SessionTerm;
  sessionYear?: number;
  examType?: ExamType;
  fulfillRequestId?: string;
}

interface AddQuestionPaperSheetProps {
  isOpen: boolean;
  editingPaper: QuestionPaper | null;
  prefill?: QuestionPaperPrefill | null;
  canPublishDirectly: boolean;
  onClose: () => void;
  onSubmit: (
    input: QuestionPaperInput,
    editingPaper: QuestionPaper | null,
    fulfillRequestId?: string
  ) => Promise<void>;
}

const SESSION_YEARS = [2027, 2026, 2025, 2024, 2023, 2022, 2021, 2020];
const PAPER_LABEL_PRESETS = ['', 'Set A', 'Set B', 'Retake', 'Makeup'] as const;

export function AddQuestionPaperSheet({
  isOpen,
  editingPaper,
  prefill,
  canPublishDirectly,
  onClose,
  onSubmit,
}: AddQuestionPaperSheetProps) {
  const prefersReduced = useReducedMotion();

  const [semester, setSemester] = useState<SemesterId>('1st');
  const [courseMode, setCourseMode] = useState<'catalog' | 'custom'>('catalog');
  const [courseCode, setCourseCode] = useState('');
  const [courseTitle, setCourseTitle] = useState('');
  const [sessionTerm, setSessionTerm] = useState<SessionTerm>('Spring');
  const [sessionYear, setSessionYear] = useState<number>(2026);
  const [examType, setExamType] = useState<ExamType>('Midterm');
  const [paperLabel, setPaperLabel] = useState('');
  const [title, setTitle] = useState('');
  const [titleTouched, setTitleTouched] = useState(false);
  const [fileUrl, setFileUrl] = useState('');
  const [driveFileId, setDriveFileId] = useState('');
  const [teacherName, setTeacherName] = useState('');
  const [notes, setNotes] = useState('');

  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [isUploadingDrive, setIsUploadingDrive] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  const semesterCourses = useMemo(() => getCoursesForSemester(semester), [semester]);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setSubmitError(null);
    setPickedFile(null);
    setIsUploadingDrive(false);
    setIsSaving(false);
    setIsSaved(false);

    if (editingPaper) {
      const courses = getCoursesForSemester(editingPaper.semester);
      const inCatalog = courses.some(
        (c) => c.code.toLowerCase() === editingPaper.courseCode.toLowerCase()
      );
      setSemester(editingPaper.semester);
      setCourseMode(inCatalog ? 'catalog' : 'custom');
      setCourseCode(editingPaper.courseCode);
      setCourseTitle(editingPaper.courseTitle);
      setSessionTerm(editingPaper.sessionTerm);
      setSessionYear(editingPaper.sessionYear);
      setExamType(editingPaper.examType);
      setPaperLabel(editingPaper.paperLabel || '');
      setTitle(editingPaper.title);
      setTitleTouched(true);
      setFileUrl(editingPaper.fileUrl);
      setDriveFileId(editingPaper.driveFileId || '');
      setTeacherName(editingPaper.teacherName || '');
      setNotes(editingPaper.notes || '');
      return;
    }

    const initSem: SemesterId = prefill?.semester || '1st';
    const initCourses = getCoursesForSemester(initSem);
    const matchedCourse = prefill?.courseCode
      ? initCourses.find((c) => c.code.toLowerCase() === prefill.courseCode?.toLowerCase())
      : initCourses[0];

    setSemester(initSem);
    if (prefill?.courseCode && !matchedCourse) {
      setCourseMode('custom');
      setCourseCode(prefill.courseCode);
      setCourseTitle(prefill.courseTitle || prefill.courseCode);
    } else {
      setCourseMode('catalog');
      setCourseCode(matchedCourse?.code || '');
      setCourseTitle(matchedCourse?.title || '');
    }

    const initTerm: SessionTerm = prefill?.sessionTerm || 'Spring';
    const initYear = prefill?.sessionYear || 2026;
    const initExam: ExamType = prefill?.examType || 'Midterm';

    setSessionTerm(initTerm);
    setSessionYear(initYear);
    setExamType(initExam);
    setPaperLabel('');
    setTitleTouched(false);
    setFileUrl('');
    setDriveFileId('');
    setTeacherName('');
    setNotes('');
  }, [isOpen, editingPaper, prefill]);

  // Auto-generate clean paper title until manually edited
  useEffect(() => {
    if (!isOpen || titleTouched || editingPaper) return;
    if (!courseTitle && !courseCode) return;
    const labelPart = paperLabel ? ` (${paperLabel})` : '';
    setTitle(
      `${courseTitle || courseCode} ${examType}${labelPart} — ${formatSessionLabel(
        sessionTerm,
        sessionYear
      )}`
    );
  }, [
    isOpen,
    titleTouched,
    editingPaper,
    courseCode,
    courseTitle,
    examType,
    paperLabel,
    sessionTerm,
    sessionYear,
  ]);

  const handleSemesterChange = (nextSem: SemesterId) => {
    setSemester(nextSem);
    if (courseMode === 'catalog') {
      const first = getCoursesForSemester(nextSem)[0];
      if (first) {
        setCourseCode(first.code);
        setCourseTitle(first.title);
      }
    }
  };

  const handleDriveUpload = async (): Promise<{ url: string; fileId: string } | null> => {
    if (!pickedFile) return null;
    if (pickedFile.size > 25 * 1024 * 1024) {
      showToast('File size must be under 25 MB.', 'error');
      return null;
    }
    setIsUploadingDrive(true);
    try {
      const prepared = await compressImageFile(pickedFile, IMAGE_COMPRESSION_PRESETS.documentScan);
      const fileToUpload = prepared.file;
      const uploaded = await uploadFileToDrive({
        subfolder: 'Question Bank',
        fileName: `${courseCode || 'Paper'}_${sessionTerm}-${sessionYear}_${examType}_${fileToUpload.name}`,
        mimeType: fileToUpload.type || 'application/pdf',
        data: fileToUpload,
        makePublicReadable: true,
      });
      const url = uploaded.webViewLink || uploaded.webContentLink || '';
      if (!url) throw new Error('Google Drive did not return a shareable link.');
      setFileUrl(url);
      setDriveFileId(uploaded.id || '');
      setPickedFile(null);
      setErrors((prev) => ({ ...prev, fileUrl: '' }));
      const savedNote =
        prepared.compressed && prepared.savedPercent >= 5
          ? ` (${prepared.savedPercent}% smaller, crisp quality)`
          : '';
      showToast(`Uploaded to Google Drive${savedNote}!`, 'success');
      return { url, fileId: uploaded.id || '' };
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Google Drive upload failed. You can paste a URL instead.';
      showToast(msg, 'error');
      return null;
    } finally {
      setIsUploadingDrive(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving || isUploadingDrive) return;

    let resolvedUrl = fileUrl.trim();
    let resolvedDriveId = driveFileId.trim();

    if (pickedFile && !resolvedUrl) {
      const uploaded = await handleDriveUpload();
      if (!uploaded) return;
      resolvedUrl = uploaded.url;
      resolvedDriveId = uploaded.fileId;
    }

    const payload: QuestionPaperInput = {
      title: title.trim(),
      semester,
      courseCode: courseCode.trim().toUpperCase(),
      courseTitle: courseTitle.trim(),
      sessionTerm,
      sessionYear,
      examType,
      paperLabel: paperLabel.trim(),
      fileUrl: resolvedUrl,
      fileType: detectQuestionFileType(resolvedUrl, resolvedDriveId),
      driveFileId: resolvedDriveId,
      teacherName: teacherName.trim(),
      notes: notes.trim(),
    };

    const validation = validateQuestionPaperInput(payload);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSaving(true);
    try {
      await onSubmit(payload, editingPaper, prefill?.fulfillRequestId);
      setIsSaved(true);
      window.setTimeout(() => onClose(), 380);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Could not save question paper. Please try again.'
      );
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
            onClick={() => !isSaving && !isUploadingDrive && onClose()}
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
            aria-label={editingPaper ? 'Edit Question Paper' : 'Add Question Paper'}
            className="w-full max-w-[440px] max-h-[92dvh] flex flex-col bg-white dark:bg-[#0E172E] border-t md:border border-[#E6EEF9] dark:border-[#1E2E52] rounded-t-[28px] md:rounded-[28px] shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 pt-3 pb-3 border-b border-[#E6EEF9] dark:border-[#1E2E52] shrink-0">
              <div className="w-11 h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full mx-auto mb-3 md:hidden" />
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                    {editingPaper
                      ? 'Edit Question Paper'
                      : canPublishDirectly
                      ? 'Publish Question Paper'
                      : 'Submit Question Paper'}
                  </h2>
                  <p className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-400">
                    1st–8th Sem · Spring / Summer · Midterm / Final
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !isSaving && onClose()}
                  aria-label="Close"
                  className="w-10 h-10 rounded-full bg-[#F1F5FF] dark:bg-[#172546] text-[#475569] dark:text-slate-300 flex items-center justify-center cursor-pointer"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <form
              id="question-paper-form"
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-4"
            >
              {/* Role status info */}
              <div
                className={`px-3.5 py-2.5 rounded-[14px] border flex items-center gap-2 text-[11.5px] font-semibold ${
                  canPublishDirectly
                    ? 'bg-emerald-50/75 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                    : 'bg-blue-50/80 dark:bg-blue-500/10 border-blue-200 dark:border-blue-500/25 text-blue-700 dark:text-blue-200'
                }`}
              >
                {canPublishDirectly ? (
                  <>
                    <ShieldCheck size={15} className="shrink-0" />
                    <span>Publishes immediately as a verified departmental question paper.</span>
                  </>
                ) : (
                  <>
                    <Clock size={15} className="shrink-0" />
                    <span>
                      Your submission goes to the CR/Admin review queue before appearing for everyone.
                    </span>
                  </>
                )}
              </div>

              {/* Semester & Exam Type */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Semester
                  </label>
                  <select
                    value={semester}
                    onChange={(e) => handleSemesterChange(e.target.value as SemesterId)}
                    className="ax-input w-full h-11 rounded-[13px] px-3 text-[13px] font-bold"
                  >
                    {SEMESTER_LIST.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem} Semester
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Exam Type
                  </label>
                  <div className="ax-segment p-1 rounded-[13px] grid grid-cols-2 gap-1 h-11">
                    {EXAM_TYPES.map((type) => {
                      const active = examType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setExamType(type)}
                          className={`rounded-[9px] text-[12px] font-extrabold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1A64F0] text-white shadow-sm'
                              : 'text-[#64748B] dark:text-slate-400'
                          }`}
                        >
                          {type}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Session Term (Spring / Summer) & Year */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Session
                  </label>
                  <div className="ax-segment p-1 rounded-[13px] grid grid-cols-2 gap-1 h-11">
                    {SESSION_TERMS.map((term) => {
                      const active = sessionTerm === term;
                      return (
                        <button
                          key={term}
                          type="button"
                          onClick={() => setSessionTerm(term)}
                          className={`rounded-[9px] text-[12px] font-extrabold transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#1A64F0] text-white shadow-sm'
                              : 'text-[#64748B] dark:text-slate-400'
                          }`}
                        >
                          {term}
                        </button>
                      );
                    })}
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
                    {SESSION_YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Course Picker (Syllabus or Custom) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Course ({semester} Sem)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextMode = courseMode === 'catalog' ? 'custom' : 'catalog';
                      setCourseMode(nextMode);
                      if (nextMode === 'catalog' && semesterCourses[0]) {
                        setCourseCode(semesterCourses[0].code);
                        setCourseTitle(semesterCourses[0].title);
                      }
                    }}
                    className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                  >
                    {courseMode === 'catalog' ? 'Use custom course' : 'Pick from syllabus'}
                  </button>
                </div>

                {courseMode === 'catalog' ? (
                  <select
                    value={courseCode}
                    onChange={(e) => {
                      const picked = semesterCourses.find((c) => c.code === e.target.value);
                      if (picked) {
                        setCourseCode(picked.code);
                        setCourseTitle(picked.title);
                      }
                    }}
                    className="ax-input w-full h-11 rounded-[13px] px-3 text-[12.5px] font-bold"
                  >
                    {semesterCourses.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.title}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={courseCode}
                      onChange={(e) => setCourseCode(e.target.value)}
                      placeholder="CSE 499"
                      className="ax-input h-11 rounded-[13px] px-3 text-[12.5px] font-bold font-mono uppercase"
                    />
                    <input
                      type="text"
                      value={courseTitle}
                      onChange={(e) => setCourseTitle(e.target.value)}
                      placeholder="Course title"
                      className="ax-input col-span-2 h-11 rounded-[13px] px-3 text-[12.5px] font-medium"
                    />
                  </div>
                )}
                {(errors.courseCode || errors.courseTitle) && (
                  <p className="text-[11px] font-semibold text-rose-600">
                    {errors.courseCode || errors.courseTitle}
                  </p>
                )}
              </div>

              {/* Paper Title */}
              <div className="space-y-1">
                <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Paper Title
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={title}
                  onChange={(e) => {
                    setTitleTouched(true);
                    setTitle(e.target.value);
                  }}
                  placeholder="e.g. DBMS Final — Spring 2026"
                  className="ax-input w-full h-11 rounded-[13px] px-3.5 text-[13px] font-medium"
                />
                {errors.title && (
                  <p className="text-[11px] font-semibold text-rose-600">{errors.title}</p>
                )}
              </div>

              {/* File Upload (Google Drive) OR URL */}
              <div className="space-y-2">
                <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Question File (PDF / Photo via Drive or Link)
                </label>

                <div className="p-3 rounded-[14px] bg-[#F5F8FF] dark:bg-[#131E3A] border border-dashed border-[#C7DCFB] dark:border-[#1E3A8A] space-y-2">
                  <label className="flex items-center justify-between gap-2 cursor-pointer min-h-[36px]">
                    <span className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-2 truncate">
                      <CloudUpload size={16} className="shrink-0" />
                      <span className="truncate">
                        {pickedFile ? pickedFile.name : 'Upload PDF or Image to Google Drive'}
                      </span>
                    </span>
                    <span className="px-3 py-1.5 rounded-lg bg-[#EBF3FF] dark:bg-[#172546] text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
                      Browse
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        setPickedFile(f);
                      }}
                    />
                  </label>

                  {pickedFile && (
                    <button
                      type="button"
                      onClick={handleDriveUpload}
                      disabled={isUploadingDrive}
                      className="w-full h-9 rounded-xl bg-[#1A64F0] text-white text-[12px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isUploadingDrive ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Uploading to Drive...
                        </>
                      ) : (
                        'Upload to Drive & Attach Link'
                      )}
                    </button>
                  )}
                </div>

                <input
                  type="url"
                  value={fileUrl}
                  onChange={(e) => {
                    setFileUrl(e.target.value);
                    if (errors.fileUrl) setErrors((prev) => ({ ...prev, fileUrl: '' }));
                  }}
                  placeholder="https://drive.google.com/file/d/... or direct PDF/image URL"
                  className="ax-input w-full h-11 rounded-[13px] px-3.5 text-[12.5px] font-medium"
                />
                {errors.fileUrl && (
                  <p className="text-[11px] font-semibold text-rose-600">{errors.fileUrl}</p>
                )}
              </div>

              {/* Optional Metadata: Set/Variant, Teacher, Notes */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Paper Variant (Optional)
                  </label>
                  <select
                    value={paperLabel}
                    onChange={(e) => setPaperLabel(e.target.value)}
                    className="ax-input w-full h-10 rounded-[12px] px-2.5 text-[12px] font-semibold"
                  >
                    {PAPER_LABEL_PRESETS.map((lbl) => (
                      <option key={lbl || 'none'} value={lbl}>
                        {lbl || 'Standard'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                    Teacher (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={teacherName}
                    onChange={(e) => setTeacherName(e.target.value)}
                    placeholder="e.g. Dr. Rahman"
                    className="ax-input w-full h-10 rounded-[12px] px-3 text-[12px] font-medium"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11.5px] font-bold text-[#475569] dark:text-slate-300">
                  Short Note / Covered Chapters (Optional)
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Covers SQL Joins, Normalization, B+ Trees"
                  className="ax-input w-full h-10 rounded-[12px] px-3 text-[12.5px] font-medium"
                />
              </div>

              {submitError && (
                <div className="p-3 rounded-[13px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-center gap-2 text-rose-700 dark:text-rose-200 text-[12px] font-semibold">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}
            </form>

            {/* Sticky Submit Button */}
            <div className="px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[#E6EEF9] dark:border-[#1E2E52] bg-white dark:bg-[#0E172E] shrink-0">
              <button
                type="submit"
                form="question-paper-form"
                disabled={isSaving || isUploadingDrive}
                className="w-full h-12 rounded-[15px] bg-[#1A64F0] hover:bg-[#1557D6] text-white text-[14px] font-extrabold flex items-center justify-center gap-2 shadow-[0_10px_20px_-6px_rgba(26,100,240,0.5)] transition-all cursor-pointer disabled:opacity-65"
              >
                {isSaved ? (
                  <>
                    <AnimatedCheckmark size={18} className="text-white" />
                    <span>Saved</span>
                  </>
                ) : isSaving || isUploadingDrive ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    <span>{isUploadingDrive ? 'Uploading to Drive...' : 'Saving...'}</span>
                  </>
                ) : editingPaper ? (
                  'Save Changes'
                ) : canPublishDirectly ? (
                  'Publish Question Paper'
                ) : (
                  'Submit for Approval'
                )}
              </button>
            </div>
          </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
