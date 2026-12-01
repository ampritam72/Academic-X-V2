/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileImage,
  FileText,
  FolderOpen,
  Inbox,
  Loader2,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  Upload,
} from 'lucide-react';
import { getCoursesForSemester, type SemesterId, type SyllabusCourse } from '../../data/cseCourses';
import {
  EXAM_TYPES,
  type ExamType,
  type QuestionPaper,
  type QuestionRequest,
} from '../../types/questionBank';
import {
  buildMergedSessionOptions,
  filterQuestionPapers,
  formatSessionLabel,
  parseSessionKey,
} from '../../utils/questionBankUtils';
import type { QuestionPaperPrefill } from './AddQuestionPaperSheet';
import type { QuestionRequestPrefill } from './RequestQuestionSheet';
import { ResourceHubSkeleton } from '../SkeletonLoaders';

interface QuestionBankPanelProps {
  papers: QuestionPaper[];
  requests: QuestionRequest[];
  bookmarkIds: string[];
  isLoading: boolean;
  selectedSem: 'All' | SemesterId;
  searchQuery: string;
  canModerate: boolean;
  currentUserId: string;
  onOpenPaper: (paper: QuestionPaper) => void;
  onToggleBookmark: (paperId: string) => void;
  onOpenAddPaper: (prefill?: QuestionPaperPrefill) => void;
  onOpenRequest: (prefill?: QuestionRequestPrefill) => void;
  onToggleUpvote: (req: QuestionRequest) => void;
  onApprovePaper: (paper: QuestionPaper) => Promise<void>;
  onDeletePaper: (paperId: string) => Promise<void>;
  onDeleteRequest: (requestId: string) => Promise<void>;
}

type SubView = 'browse' | 'requests' | 'review';
type BrowseLayout = 'courses' | 'list';

interface CourseBucket {
  code: string;
  title: string;
  category: string;
  papers: QuestionPaper[];
  midtermCount: number;
  finalCount: number;
}

export function QuestionBankPanel({
  papers,
  requests,
  bookmarkIds,
  isLoading,
  selectedSem,
  searchQuery,
  canModerate,
  currentUserId,
  onOpenPaper,
  onToggleBookmark,
  onOpenAddPaper,
  onOpenRequest,
  onToggleUpvote,
  onApprovePaper,
  onDeletePaper,
  onDeleteRequest,
}: QuestionBankPanelProps) {
  const prefersReduced = useReducedMotion();

  const [subView, setSubView] = useState<SubView>('browse');
  const [selectedSession, setSelectedSession] = useState<'All' | string>('All');
  const [examFilter, setExamFilter] = useState<'All' | ExamType>('All');
  const [browseLayout, setBrowseLayout] = useState<BrowseLayout>('courses');
  const [expandedCourses, setExpandedCourses] = useState<Record<string, boolean>>({});
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [confirmRejectPaperId, setConfirmRejectPaperId] = useState<string | null>(null);
  const [deletingPaperId, setDeletingPaperId] = useState<string | null>(null);
  const [confirmDeleteReqId, setConfirmDeleteReqId] = useState<string | null>(null);

  // If user is not a moderator and somehow on review tab, reset to browse
  useEffect(() => {
    if (!canModerate && subView === 'review') {
      setSubView('browse');
    }
  }, [canModerate, subView]);

  const sessionOptions = useMemo(() => buildMergedSessionOptions(papers), [papers]);

  const pendingPapers = useMemo(
    () => papers.filter((p) => p.status === 'pending'),
    [papers]
  );

  // Visible papers in main archive: approved papers + current user's own pending submissions
  const archivePapers = useMemo(
    () => papers.filter((p) => p.status === 'approved' || p.uploadedBy === currentUserId),
    [papers, currentUserId]
  );

  const filteredPapers = useMemo(
    () =>
      filterQuestionPapers(archivePapers, {
        semester: selectedSem,
        sessionKey: selectedSession,
        examType: examFilter,
        courseCode: 'All',
        search: searchQuery,
      }),
    [archivePapers, selectedSem, selectedSession, examFilter, searchQuery]
  );

  const midtermTotal = useMemo(
    () => filteredPapers.filter((p) => p.examType === 'Midterm').length,
    [filteredPapers]
  );
  const finalTotal = useMemo(
    () => filteredPapers.filter((p) => p.examType === 'Final').length,
    [filteredPapers]
  );

  const activeSessionParsed = useMemo(
    () => (selectedSession !== 'All' ? parseSessionKey(selectedSession) : null),
    [selectedSession]
  );

  const buildActivePrefill = (
    course?: { code: string; title: string }
  ): QuestionPaperPrefill => ({
    semester: selectedSem !== 'All' ? selectedSem : undefined,
    courseCode: course?.code,
    courseTitle: course?.title,
    sessionTerm: activeSessionParsed?.term,
    sessionYear: activeSessionParsed?.year,
    examType: examFilter !== 'All' ? examFilter : undefined,
  });

  // Course-grouped buckets when a specific semester (1st–8th) is active
  const courseBuckets = useMemo<CourseBucket[]>(() => {
    if (selectedSem === 'All') return [];
    const official: SyllabusCourse[] = getCoursesForSemester(selectedSem);
    const byCode = new Map<string, CourseBucket>();

    official.forEach((c) => {
      byCode.set(c.code.toUpperCase(), {
        code: c.code,
        title: c.title,
        category: c.category,
        papers: [],
        midtermCount: 0,
        finalCount: 0,
      });
    });

    filteredPapers.forEach((paper) => {
      const key = paper.courseCode.toUpperCase();
      let bucket = byCode.get(key);
      if (!bucket) {
        bucket = {
          code: paper.courseCode,
          title: paper.courseTitle || paper.courseCode,
          category: 'Elective',
          papers: [],
          midtermCount: 0,
          finalCount: 0,
        };
        byCode.set(key, bucket);
      }
      bucket.papers.push(paper);
      if (paper.examType === 'Midterm') bucket.midtermCount += 1;
      else bucket.finalCount += 1;
    });

    const q = searchQuery.trim().toLowerCase();
    const list = Array.from(byCode.values());
    if (!q) return list;
    return list.filter(
      (b) =>
        b.code.toLowerCase().includes(q) ||
        b.title.toLowerCase().includes(q) ||
        b.papers.length > 0
    );
  }, [selectedSem, filteredPapers, searchQuery]);

  // Filtered missing-paper requests
  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      if (selectedSem !== 'All' && req.semester !== selectedSem) return false;
      if (selectedSession !== 'All' && req.sessionKey !== selectedSession) return false;
      if (examFilter !== 'All' && req.examType !== examFilter) return false;
      if (q) {
        const hay = `${req.courseCode} ${req.courseTitle} ${req.sessionTerm} ${req.sessionYear} ${req.examType} ${req.details}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, selectedSem, selectedSession, examFilter, searchQuery]);

  const openRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'open').length,
    [requests]
  );

  const toggleCourseExpand = (code: string, defaultExpanded: boolean) => {
    setExpandedCourses((prev) => ({
      ...prev,
      [code]: !(prev[code] ?? defaultExpanded),
    }));
  };

  const handleApprove = async (paper: QuestionPaper) => {
    setApprovingId(paper.id);
    try {
      await onApprovePaper(paper);
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (paperId: string) => {
    if (confirmRejectPaperId !== paperId) {
      setConfirmRejectPaperId(paperId);
      return;
    }
    setDeletingPaperId(paperId);
    try {
      await onDeletePaper(paperId);
      setConfirmRejectPaperId(null);
    } finally {
      setDeletingPaperId(null);
    }
  };

  const handleDeleteReq = async (reqId: string) => {
    if (confirmDeleteReqId !== reqId) {
      setConfirmDeleteReqId(reqId);
      return;
    }
    await onDeleteRequest(reqId);
    setConfirmDeleteReqId(null);
  };

  const renderPaperRow = (paper: QuestionPaper, compact = false) => {
    const isBookmarked = bookmarkIds.includes(paper.id);
    const isFinal = paper.examType === 'Final';
    const Icon =
      paper.fileType === 'image'
        ? FileImage
        : paper.fileType === 'link'
        ? ExternalLink
        : FileText;

    const metaParts = [
      !compact ? paper.courseCode : '',
      !compact && selectedSem === 'All' ? `${paper.semester} Sem` : '',
      formatSessionLabel(paper.sessionTerm, paper.sessionYear),
      paper.examType,
      paper.paperLabel || '',
    ].filter(Boolean);

    return (
      <div
        key={paper.id}
        role="button"
        tabIndex={0}
        onClick={() => onOpenPaper(paper)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onOpenPaper(paper);
          }
        }}
        className={`w-full text-left flex items-center gap-3 transition-colors cursor-pointer group ${
          compact
            ? 'px-3.5 py-3 hover:bg-[#F5F8FF] dark:hover:bg-slate-800/60 border-t border-[#EDF3FC] dark:border-slate-800/80'
            : 'p-3.5 rounded-[18px] bg-white dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800 hover:border-[#1A64F0]/50 shadow-[0_2px_10px_rgba(15,23,42,0.03)]'
        }`}
      >
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isFinal
              ? 'bg-[#EEF4FF] dark:bg-blue-950/50 text-[#1A64F0] dark:text-[#60A5FA]'
              : 'bg-amber-50 dark:bg-amber-950/35 text-amber-600 dark:text-amber-400'
          }`}
        >
          <Icon size={18} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#475569] dark:text-slate-400 flex-wrap">
            {metaParts.map((part, i) => (
              <span key={`${paper.id}-m-${i}`} className="inline-flex items-center gap-1.5">
                {i > 0 && <span className="text-[#CBD5E1] dark:text-slate-600">·</span>}
                <span
                  className={
                    part === 'Final'
                      ? 'text-[#1A64F0] dark:text-[#60A5FA] font-bold'
                      : part === 'Midterm'
                      ? 'text-amber-600 dark:text-amber-400 font-bold'
                      : part === paper.courseCode
                      ? 'text-[#0F172A] dark:text-white font-bold font-mono'
                      : ''
                  }
                >
                  {part}
                </span>
              </span>
            ))}
          </div>

          <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-white truncate mt-0.5 group-hover:text-[#1A64F0] dark:group-hover:text-[#60A5FA] transition-colors">
            {paper.title}
          </h4>

          <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5 truncate">
            {paper.status === 'pending' ? (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                <Clock size={11} />
                Pending CR approval
              </span>
            ) : (
              <span className="truncate">
                {paper.teacherName ? `${paper.teacherName} · ` : ''}
                Added by {paper.uploaderName}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleBookmark(paper.id);
            }}
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
              isBookmarked
                ? 'text-[#1A64F0] dark:text-[#60A5FA] bg-[#EBF3FF] dark:bg-blue-950/40'
                : 'text-[#64748B] dark:text-slate-400 hover:bg-[#F1F5F9] dark:hover:bg-slate-800'
            }`}
            aria-label={isBookmarked ? 'Remove bookmark' : 'Bookmark question paper'}
          >
            <Bookmark size={17} fill={isBookmarked ? 'currentColor' : 'none'} />
          </button>
          <ChevronRight
            size={16}
            className="text-[#94A3B8] dark:text-slate-500 ml-0.5 hidden sm:block"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation bar: Archive | Requests | Review Queue (CR/Admin) */}
      <div className="flex items-center justify-between gap-2 border-b border-[#DCE8FA] dark:border-slate-800">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSubView('browse')}
            className={`relative px-3.5 min-h-[44px] text-[13px] font-bold transition-colors shrink-0 ${
              subView === 'browse'
                ? 'text-[#1A64F0] dark:text-[#60A5FA]'
                : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            Archive
            {subView === 'browse' && (
              <motion.span
                layoutId="qbankSubTabUnderline"
                className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full bg-[#1A64F0] dark:bg-[#60A5FA]"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSubView('requests')}
            className={`relative px-3.5 min-h-[44px] text-[13px] font-bold transition-colors shrink-0 inline-flex items-center gap-1.5 ${
              subView === 'requests'
                ? 'text-[#1A64F0] dark:text-[#60A5FA]'
                : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            <span>Requests</span>
            {openRequestsCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                ({openRequestsCount})
              </span>
            )}
            {subView === 'requests' && (
              <motion.span
                layoutId="qbankSubTabUnderline"
                className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full bg-[#1A64F0] dark:bg-[#60A5FA]"
              />
            )}
          </button>

          {canModerate && (
            <button
              type="button"
              onClick={() => setSubView('review')}
              className={`relative px-3.5 min-h-[44px] text-[13px] font-bold transition-colors shrink-0 inline-flex items-center gap-1.5 ${
                subView === 'review'
                  ? 'text-[#1A64F0] dark:text-[#60A5FA]'
                  : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              <span>Review</span>
              {pendingPapers.length > 0 && (
                <span className="font-mono tabular-nums text-[11px] font-bold text-amber-600 dark:text-amber-400">
                  ({pendingPapers.length})
                </span>
              )}
              {subView === 'review' && (
                <motion.span
                  layoutId="qbankSubTabUnderline"
                  className="absolute bottom-0 left-2 right-2 h-[2.5px] rounded-full bg-[#1A64F0] dark:bg-[#60A5FA]"
                />
              )}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => onOpenAddPaper(buildActivePrefill())}
          className="min-h-[38px] px-3 rounded-xl bg-[#1A64F0] hover:bg-[#1554CC] text-white text-[12px] font-bold inline-flex items-center gap-1.5 active:scale-[0.98] transition-all shrink-0 mb-1"
        >
          <Plus size={14} />
          <span>Add Paper</span>
        </button>
      </div>

      {/* Session (Spring / Summer) & Exam Type (Midterm / Final) Filter Bar */}
      {subView !== 'review' && (
        <div className="space-y-3">
          {/* Spring & Summer Session Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedSession('All')}
              className={`px-3 min-h-[36px] rounded-xl text-[12px] font-bold transition-all shrink-0 border ${
                selectedSession === 'All'
                  ? 'bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] border-transparent'
                  : 'bg-white dark:bg-[#0E172E] text-[#475569] dark:text-slate-300 border-[#DCE8FA] dark:border-slate-800 hover:border-[#1A64F0]/40'
              }`}
            >
              All Sessions
            </button>
            {sessionOptions.map((s) => {
              const active = selectedSession === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setSelectedSession(s.key)}
                  className={`px-3 min-h-[36px] rounded-xl text-[12px] font-bold transition-all shrink-0 border tabular-nums ${
                    active
                      ? 'bg-[#1A64F0] text-white border-[#1A64F0] shadow-xs'
                      : 'bg-white dark:bg-[#0E172E] text-[#475569] dark:text-slate-300 border-[#DCE8FA] dark:border-slate-800 hover:border-[#1A64F0]/40'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          {/* Exam Type Segmented Control + By Course / All Papers toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative p-1 rounded-2xl bg-[#EBF3FF] dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800 grid grid-cols-3 flex-1 min-w-[220px]">
              {(['All', ...EXAM_TYPES] as const).map((type) => {
                const active = examFilter === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setExamFilter(type)}
                    className={`relative z-10 min-h-[38px] rounded-xl text-[12px] font-bold transition-colors ${
                      active
                        ? 'text-white'
                        : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="qbankExamSegPill"
                        transition={
                          prefersReduced
                            ? { duration: 0.1 }
                            : { type: 'spring', stiffness: 460, damping: 34 }
                        }
                        className="absolute inset-0 rounded-xl bg-[#1A64F0] shadow-xs -z-10"
                      />
                    )}
                    {type === 'All' ? 'All Exams' : type}
                  </button>
                );
              })}
            </div>

            {subView === 'browse' && selectedSem !== 'All' && (
              <div className="p-1 rounded-2xl bg-[#EBF3FF] dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800 inline-flex shrink-0">
                <button
                  type="button"
                  onClick={() => setBrowseLayout('courses')}
                  className={`px-3 min-h-[38px] rounded-xl text-[11px] font-bold transition-colors ${
                    browseLayout === 'courses'
                      ? 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-white shadow-xs'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                >
                  By Course
                </button>
                <button
                  type="button"
                  onClick={() => setBrowseLayout('list')}
                  className={`px-3 min-h-[38px] rounded-xl text-[11px] font-bold transition-colors ${
                    browseLayout === 'list'
                      ? 'bg-white dark:bg-slate-800 text-[#0F172A] dark:text-white shadow-xs'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                >
                  All Papers
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-view content */}
      <AnimatePresence mode="wait">
        {subView === 'browse' && (
          <motion.div
            key="qbank-browse"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            {/* Clean summary line (zero pills) */}
            <div className="flex items-center justify-between gap-2 px-1 text-[12px] text-[#64748B] dark:text-slate-400">
              <p className="font-medium truncate">
                <span className="font-bold text-[#0F172A] dark:text-white font-mono tabular-nums">
                  {filteredPapers.length}
                </span>{' '}
                {filteredPapers.length === 1 ? 'paper' : 'papers'}
                {' · '}
                <span className="font-mono tabular-nums">{midtermTotal}</span> Midterm
                {' · '}
                <span className="font-mono tabular-nums">{finalTotal}</span> Final
              </p>
              <button
                type="button"
                onClick={() => onOpenRequest(buildActivePrefill())}
                className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline shrink-0 py-1"
              >
                Request Missing
              </button>
            </div>

            {isLoading ? (
              <ResourceHubSkeleton count={4} />
            ) : selectedSem !== 'All' && browseLayout === 'courses' ? (
              /* Course-by-course archive for the selected semester (1st–8th) */
              <div className="space-y-3">
                {courseBuckets.length > 0 ? (
                  courseBuckets.map((bucket) => {
                    const defaultExpanded = bucket.papers.length > 0;
                    const isExpanded = expandedCourses[bucket.code] ?? defaultExpanded;
                    return (
                      <div
                        key={bucket.code}
                        className="rounded-[20px] bg-white dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800 overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                      >
                        <div className="flex items-center gap-2 p-3.5">
                          <button
                            type="button"
                            onClick={() => toggleCourseExpand(bucket.code, defaultExpanded)}
                            className="flex-1 flex items-center gap-3 min-w-0 text-left min-h-[44px]"
                          >
                            <div
                              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-mono text-[11px] font-bold ${
                                bucket.papers.length > 0
                                  ? 'bg-[#EBF3FF] dark:bg-blue-950/50 text-[#1A64F0] dark:text-[#60A5FA]'
                                  : 'bg-[#F5F8FF] dark:bg-slate-800/80 text-[#64748B] dark:text-slate-400'
                              }`}
                            >
                              {bucket.code.split(' ')[1] || bucket.code.slice(0, 3)}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                                <span className="font-mono font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                                  {bucket.code}
                                </span>
                                <span>·</span>
                                <span>{bucket.category}</span>
                              </div>
                              <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white truncate">
                                {bucket.title}
                              </h3>
                              <p className="text-[11px] text-[#64748B] dark:text-slate-400 font-mono tabular-nums mt-0.5">
                                Midterm: {bucket.midtermCount} · Final: {bucket.finalCount}
                              </p>
                            </div>
                            <ChevronDown
                              size={17}
                              className={`text-[#64748B] dark:text-slate-400 shrink-0 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onOpenAddPaper(
                                buildActivePrefill({ code: bucket.code, title: bucket.title })
                              )
                            }
                            className="w-10 h-10 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#EBF3FF] dark:hover:bg-slate-700 flex items-center justify-center shrink-0 transition-colors"
                            title={`Upload paper for ${bucket.code}`}
                            aria-label={`Upload paper for ${bucket.code}`}
                          >
                            <Upload size={16} />
                          </button>
                        </div>

                        {isExpanded && (
                          <div>
                            {bucket.papers.length > 0 ? (
                              <div>{bucket.papers.map((p) => renderPaperRow(p, true))}</div>
                            ) : (
                              <div className="px-4 py-3.5 border-t border-[#EDF3FC] dark:border-slate-800/80 bg-[#F8FAFF] dark:bg-[#0B1326] flex flex-wrap items-center justify-between gap-2">
                                <p className="text-[12px] text-[#64748B] dark:text-slate-400">
                                  No papers uploaded yet
                                  {selectedSession !== 'All'
                                    ? ` for ${selectedSession.replace('-', ' ')}`
                                    : ''}
                                  {examFilter !== 'All' ? ` (${examFilter})` : ''}.
                                </p>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenAddPaper(
                                        buildActivePrefill({
                                          code: bucket.code,
                                          title: bucket.title,
                                        })
                                      )
                                    }
                                    className="px-3 min-h-[36px] rounded-xl bg-[#1A64F0] text-white text-[11px] font-bold inline-flex items-center gap-1"
                                  >
                                    <Plus size={13} />
                                    Upload
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onOpenRequest(
                                        buildActivePrefill({
                                          code: bucket.code,
                                          title: bucket.title,
                                        })
                                      )
                                    }
                                    className="px-3 min-h-[36px] rounded-xl bg-white dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#0F172A] dark:text-slate-200 text-[11px] font-bold"
                                  >
                                    Request
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center py-12 px-5 rounded-[20px] bg-white dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800">
                    <FolderOpen size={34} className="text-[#94A3B8] mx-auto mb-2.5" />
                    <p className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                      No matching courses found
                    </p>
                    <p className="text-[12px] text-[#64748B] dark:text-slate-400 mt-1">
                      Try clearing your search or upload a custom course paper directly.
                    </p>
                  </div>
                )}
              </div>
            ) : filteredPapers.length > 0 ? (
              /* Flat chronological paper list */
              <div className="space-y-2.5">
                {filteredPapers.map((paper) => renderPaperRow(paper, false))}
              </div>
            ) : (
              /* Clean empty state with instant upload & request actions */
              <div className="text-center py-12 px-5 rounded-[22px] bg-white dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800">
                <div className="w-12 h-12 rounded-2xl bg-[#EBF3FF] dark:bg-blue-950/50 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center mx-auto mb-3">
                  <FileText size={22} />
                </div>
                <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                  No question papers found
                </h3>
                <p className="text-[12px] text-[#64748B] dark:text-slate-400 mt-1 max-w-xs mx-auto">
                  {selectedSem !== 'All' ? `${selectedSem} Semester` : 'All Semesters'}
                  {selectedSession !== 'All'
                    ? ` · ${selectedSession.replace('-', ' ')}`
                    : ' · Spring & Summer'}
                  {examFilter !== 'All' ? ` · ${examFilter}` : ' · Midterm & Final'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 mt-5">
                  <button
                    type="button"
                    onClick={() => onOpenAddPaper(buildActivePrefill())}
                    className="min-h-[44px] px-4 rounded-xl bg-[#1A64F0] hover:bg-[#1554CC] text-white text-[13px] font-bold inline-flex items-center gap-1.5"
                  >
                    <Upload size={15} />
                    Upload Question Paper
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRequest(buildActivePrefill())}
                    className="min-h-[44px] px-4 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#0F172A] dark:text-white text-[13px] font-bold inline-flex items-center gap-1.5"
                  >
                    <MessageSquarePlus size={15} />
                    Request Paper
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {subView === 'requests' && (
          <motion.div
            key="qbank-requests"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400">
                Missing an exam paper? Post a request or upvote one so CRs can upload it.
              </p>
              <button
                type="button"
                onClick={() => onOpenRequest(buildActivePrefill())}
                className="min-h-[38px] px-3 rounded-xl bg-[#EBF3FF] dark:bg-blue-950/50 text-[#1A64F0] dark:text-[#60A5FA] text-[12px] font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <MessageSquarePlus size={14} />
                New Request
              </button>
            </div>

            {filteredRequests.length > 0 ? (
              <div className="space-y-2.5">
                {filteredRequests.map((req) => {
                  const hasUpvoted = req.upvoterIds.includes(currentUserId);
                  const canDeleteReq = canModerate || req.requestedBy === currentUserId;
                  const linkedPaper = req.fulfilledPaperId
                    ? papers.find((p) => p.id === req.fulfilledPaperId)
                    : undefined;

                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-[20px] bg-white dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#475569] dark:text-slate-400 flex-wrap">
                            <span className="font-mono font-bold text-[#0F172A] dark:text-white">
                              {req.courseCode}
                            </span>
                            <span>·</span>
                            <span>{req.semester} Sem</span>
                            <span>·</span>
                            <span>{formatSessionLabel(req.sessionTerm, req.sessionYear)}</span>
                            <span>·</span>
                            <span
                              className={
                                req.examType === 'Final'
                                  ? 'text-[#1A64F0] dark:text-[#60A5FA] font-bold'
                                  : 'text-amber-600 dark:text-amber-400 font-bold'
                              }
                            >
                              {req.examType}
                            </span>
                          </div>
                          <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-white mt-0.5">
                            {req.courseTitle}
                          </h4>
                          {req.details && (
                            <p className="text-[12px] text-[#475569] dark:text-slate-300 mt-1">
                              {req.details}
                            </p>
                          )}
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-1">
                            Requested by {req.requesterName}
                            {req.status === 'fulfilled' && (
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                {' '}
                                · Fulfilled
                              </span>
                            )}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => onToggleUpvote(req)}
                          disabled={req.status === 'fulfilled'}
                          className={`min-w-[54px] min-h-[44px] px-2.5 rounded-xl border flex flex-col items-center justify-center transition-colors shrink-0 disabled:opacity-50 ${
                            hasUpvoted
                              ? 'bg-[#EBF3FF] dark:bg-blue-950/50 border-[#1A64F0]/40 text-[#1A64F0] dark:text-[#60A5FA]'
                              : 'bg-[#F5F8FF] dark:bg-slate-800/80 border-[#DCE8FA] dark:border-slate-700 text-[#475569] dark:text-slate-300'
                          }`}
                          aria-label={hasUpvoted ? 'Remove upvote' : 'Upvote request'}
                        >
                          <ThumbsUp size={14} fill={hasUpvoted ? 'currentColor' : 'none'} />
                          <span className="text-[11px] font-bold font-mono tabular-nums leading-tight mt-0.5">
                            {req.upvoterIds.length}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EDF3FC] dark:border-slate-800/80">
                        <div className="flex items-center gap-2">
                          {req.status === 'open' && canModerate && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAddPaper({
                                  semester: req.semester,
                                  courseCode: req.courseCode,
                                  courseTitle: req.courseTitle,
                                  sessionTerm: req.sessionTerm,
                                  sessionYear: req.sessionYear,
                                  examType: req.examType,
                                  fulfillRequestId: req.id,
                                })
                              }
                              className="min-h-[38px] px-3 rounded-xl bg-[#1A64F0] hover:bg-[#1554CC] text-white text-[12px] font-bold inline-flex items-center gap-1.5"
                            >
                              <Upload size={13} />
                              Upload &amp; Fulfill
                            </button>
                          )}
                          {req.status === 'fulfilled' && linkedPaper && (
                            <button
                              type="button"
                              onClick={() => onOpenPaper(linkedPaper)}
                              className="min-h-[38px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[12px] font-bold inline-flex items-center gap-1.5"
                            >
                              <CheckCircle2 size={14} />
                              View Uploaded Paper
                            </button>
                          )}
                        </div>

                        {canDeleteReq && (
                          <button
                            type="button"
                            onClick={() => handleDeleteReq(req.id)}
                            className={`min-h-[38px] px-2.5 rounded-xl text-[12px] font-bold inline-flex items-center gap-1 transition-colors ${
                              confirmDeleteReqId === req.id
                                ? 'bg-rose-600 text-white'
                                : 'text-[#64748B] dark:text-slate-400 hover:text-rose-600'
                            }`}
                          >
                            <Trash2 size={14} />
                            <span>{confirmDeleteReqId === req.id ? 'Confirm Delete' : 'Delete'}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-12 px-5 rounded-[22px] bg-white dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800">
                <Inbox size={34} className="text-[#94A3B8] mx-auto mb-2.5" />
                <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                  No open requests
                </h3>
                <p className="text-[12px] text-[#64748B] dark:text-slate-400 mt-1">
                  Need a specific Spring or Summer Midterm/Final question? Request it here.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenRequest(buildActivePrefill())}
                  className="mt-4 min-h-[44px] px-4 rounded-xl bg-[#1A64F0] text-white text-[13px] font-bold inline-flex items-center gap-1.5"
                >
                  <MessageSquarePlus size={15} />
                  Request a Question Paper
                </button>
              </div>
            )}
          </motion.div>
        )}

        {subView === 'review' && canModerate && (
          <motion.div
            key="qbank-review"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            <div className="flex items-center gap-2 px-1 text-[12px] text-[#64748B] dark:text-slate-400">
              <ShieldCheck size={15} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
              <span>
                Student submissions stay private until a CR or Admin previews and approves them.
              </span>
            </div>

            {pendingPapers.length > 0 ? (
              <div className="space-y-3">
                {pendingPapers.map((paper) => (
                  <div
                    key={paper.id}
                    className="p-4 rounded-[20px] bg-white dark:bg-[#0E172E] border border-amber-300/70 dark:border-amber-800/60 space-y-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenPaper(paper)}
                      className="w-full text-left"
                    >
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#475569] dark:text-slate-400 flex-wrap">
                        <span className="font-mono font-bold text-[#0F172A] dark:text-white">
                          {paper.courseCode}
                        </span>
                        <span>·</span>
                        <span>{paper.semester} Sem</span>
                        <span>·</span>
                        <span>{formatSessionLabel(paper.sessionTerm, paper.sessionYear)}</span>
                        <span>·</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          {paper.examType}
                        </span>
                      </div>
                      <h4 className="text-[14px] font-bold text-[#0F172A] dark:text-white mt-0.5">
                        {paper.title}
                      </h4>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 mt-0.5">
                        Submitted by {paper.uploaderName} · Tap to preview file before approving
                      </p>
                    </button>

                    <div className="flex items-center gap-2 pt-2 border-t border-[#EDF3FC] dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => handleApprove(paper)}
                        disabled={approvingId === paper.id}
                        className="flex-1 min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                      >
                        {approvingId === paper.id ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <CheckCircle2 size={14} />
                        )}
                        Approve &amp; Publish
                      </button>

                      <button
                        type="button"
                        onClick={() => handleReject(paper.id)}
                        disabled={deletingPaperId === paper.id}
                        className={`min-h-[42px] px-3.5 rounded-xl text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 ${
                          confirmRejectPaperId === paper.id
                            ? 'bg-rose-600 text-white'
                            : 'bg-rose-50 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {deletingPaperId === paper.id ? (
                          <Loader2 size={14} className="animate-spin" />
                        ) : (
                          <Trash2 size={14} />
                        )}
                        {confirmRejectPaperId === paper.id ? 'Confirm Reject' : 'Reject'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 px-5 rounded-[22px] bg-white dark:bg-[#0E172E] border border-[#DCE8FA] dark:border-slate-800">
                <CheckCircle2 size={34} className="text-emerald-500 mx-auto mb-2.5" />
                <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white">
                  Review queue is clear
                </h3>
                <p className="text-[12px] text-[#64748B] dark:text-slate-400 mt-1">
                  All student question paper submissions have been reviewed.
                </p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
