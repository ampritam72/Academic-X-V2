/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  Search,
  X,
  Plus,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  MapPin,
  Clock,
  Banknote,
  ExternalLink,
  Mail,
  Copy,
  CheckCircle2,
  Pin,
  Share2,
  Flag,
  Pencil,
  Trash2,
  RefreshCw,
  FileText,
  Image as ImageIcon,
  Loader2,
  ShieldCheck,
  AlertCircle,
  EyeOff,
  Eye,
  Building2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';
import { ModalPortal } from '../components/ModalPortal';
import { TapRippleButton } from '../components/InteractivePrimitives';
import { SkeletonBone } from '../components/SkeletonLoaders';
import { showToast } from '../components/Toast';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  getDhakaNowParts,
  isSafeImageUrl,
  isValidSafeExternalUrl,
} from '../utils/academicUtils';
import {
  JOB_TYPES,
  WORK_MODES,
  formatRelativeTime,
  getDeadlineStatus,
  parseSkillsList,
  validateJobPostInput,
  type JobPost,
  type JobType,
  type WorkMode,
} from '../types/community';
import {
  approveJobPost,
  createJobPost,
  deleteJobPost,
  fetchJobPosts,
  fetchUserJobBookmarks,
  setUserJobBookmark,
  submitPostReport,
  toggleJobPostPin,
  updateJobPost,
} from '../services/communityService';

interface JobCornerProps {
  onBack: () => void;
  onNavigate?: (path: string) => void;
}

type JobFeedTab = 'all' | 'internships' | 'saved' | 'pending';

interface JobFormState {
  role: string;
  company: string;
  jobType: JobType;
  workMode: WorkMode;
  location: string;
  salary: string;
  deadline: string;
  skillsRaw: string;
  description: string;
  requirements: string;
  applyUrl: string;
  applyEmail: string;
  imageUrl: string;
}

const EMPTY_JOB_FORM: JobFormState = {
  role: '',
  company: '',
  jobType: 'Internship',
  workMode: 'On-site',
  location: 'Rajshahi / Dhaka',
  salary: '',
  deadline: '',
  skillsRaw: '',
  description: '',
  requirements: '',
  applyUrl: '',
  applyEmail: '',
  imageUrl: '',
};

const REPORT_REASONS = [
  'Fake or scam hiring listing',
  'Expired / invalid application link',
  'Misleading salary or requirements',
  'Duplicate or spam post',
  'Inappropriate content',
];

function getCompanyInitials(company: string): string {
  const words = company.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'VU';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function JobCorner({ onBack, onNavigate }: JobCornerProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();

  const canModerate = Boolean(
    user?.roles?.some((r) => r === 'Admin' || r === 'CR' || r === 'Club Leader')
  );
  const todayStr = useMemo(() => getDhakaNowParts().dateStr, []);

  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [activeTab, setActiveTab] = useState<JobFeedTab>('all');
  const [selectedJobType, setSelectedJobType] = useState<'All' | JobType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [hideExpired, setHideExpired] = useState(false);

  // Detail bottom sheet & lightbox
  const [selectedJob, setSelectedJob] = useState<JobPost | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Post / Edit Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [form, setForm] = useState<JobFormState>(EMPTY_JOB_FORM);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Report Modal
  const [reportTarget, setReportTarget] = useState<JobPost | null>(null);
  const [reportReason, setReportReason] = useState(REPORT_REASONS[0]);
  const [reportExtra, setReportExtra] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadJobsAndBookmarks = async (isRefresh = false) => {
    if (!user?.id) return;
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [fetchedJobs, bookmarkIds] = await Promise.all([
        fetchJobPosts(user.id, canModerate),
        fetchUserJobBookmarks(user.id),
      ]);
      setJobs(fetchedJobs);
      setSavedIds(new Set(bookmarkIds));
      // Keep selectedJob synced if open
      setSelectedJob((prev) =>
        prev ? fetchedJobs.find((j) => j.id === prev.id) || null : null
      );
    } catch (err) {
      console.error('JobCorner load error:', err);
      showToast('Could not load job listings.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadJobsAndBookmarks(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, canModerate]);

  // Escape key closes lightbox cleanly
  useEffect(() => {
    if (!lightboxImage) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImage(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxImage]);

  const pendingCount = useMemo(
    () => jobs.filter((j) => j.status === 'pending').length,
    [jobs]
  );

  const savedCount = useMemo(
    () => jobs.filter((j) => savedIds.has(j.id) && (j.status === 'approved' || j.authorId === user?.id || canModerate)).length,
    [jobs, savedIds, user?.id, canModerate]
  );

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return jobs
      .filter((job) => {
        if (activeTab === 'pending') {
          return job.status === 'pending';
        }
        if (activeTab === 'saved') {
          if (!savedIds.has(job.id)) return false;
        }
        if (activeTab === 'internships') {
          if (job.jobType !== 'Internship') return false;
          if (job.status === 'pending' && job.authorId !== user?.id) return false;
        }
        if (activeTab === 'all') {
          // On main feed show approved posts + user's own pending submissions
          if (job.status === 'pending' && job.authorId !== user?.id) return false;
        }

        if (selectedJobType !== 'All' && job.jobType !== selectedJobType) {
          return false;
        }

        if (hideExpired) {
          const dl = getDeadlineStatus(job.deadline, todayStr);
          if (dl.expired) return false;
        }

        if (q) {
          const hay = [
            job.role,
            job.company,
            job.jobType,
            job.workMode,
            job.location,
            job.salary,
            job.description,
            job.requirements,
            ...job.skills,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        const aMs = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const bMs = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return bMs - aMs;
      });
  }, [jobs, activeTab, selectedJobType, hideExpired, searchQuery, savedIds, todayStr, user?.id]);

  const parsedPreviewSkills = useMemo(
    () => parseSkillsList(form.skillsRaw),
    [form.skillsRaw]
  );

  const handleToggleBookmark = async (job: JobPost, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!user?.id) return;
    const willSave = !savedIds.has(job.id);
    setSavedIds((prev) => {
      const next = new Set(prev);
      if (willSave) next.add(job.id);
      else next.delete(job.id);
      return next;
    });
    try {
      await setUserJobBookmark(user.id, job.id, willSave);
      showToast(willSave ? 'Saved to your job bookmarks.' : 'Removed from saved jobs.', 'info');
    } catch {
      // Revert on error
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (willSave) next.delete(job.id);
        else next.add(job.id);
        return next;
      });
      showToast('Failed to update bookmark.', 'error');
    }
  };

  const openCreateModal = () => {
    setEditingJobId(null);
    setForm(EMPTY_JOB_FORM);
    setComposerOpen(true);
  };

  const openEditModal = (job: JobPost) => {
    setEditingJobId(job.id);
    setForm({
      role: job.role,
      company: job.company,
      jobType: job.jobType,
      workMode: job.workMode,
      location: job.location,
      salary: job.salary,
      deadline: job.deadline,
      skillsRaw: job.skills.join(', '),
      description: job.description,
      requirements: job.requirements,
      applyUrl: job.applyUrl,
      applyEmail: job.applyEmail,
      imageUrl: job.imageUrl,
    });
    setSelectedJob(null);
    setComposerOpen(true);
  };

  const handlePosterFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file.', 'error');
      return;
    }
    setUploadingImage(true);
    try {
      const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.chatPhoto);
      setForm((prev) => ({ ...prev, imageUrl: compressed.dataUrl }));
      showToast('Circular poster attached & optimized!', 'success');
    } catch {
      showToast('Could not process the selected image.', 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmitJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || submitting) return;

    const payload = {
      role: form.role.trim(),
      company: form.company.trim(),
      jobType: form.jobType,
      workMode: form.workMode,
      location: form.location.trim() || (form.workMode === 'Remote' ? 'Remote' : 'Rajshahi'),
      salary: form.salary.trim() || 'Negotiable',
      deadline: form.deadline.trim(),
      skills: parseSkillsList(form.skillsRaw),
      description: form.description.trim(),
      requirements: form.requirements.trim(),
      applyUrl: form.applyUrl.trim(),
      applyEmail: form.applyEmail.trim(),
      imageUrl: form.imageUrl,
    };

    const err = validateJobPostInput(payload);
    if (err) {
      showToast(err, 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (editingJobId) {
        await updateJobPost(editingJobId, payload);
        showToast('Job listing updated!', 'success');
      } else {
        const res = await createJobPost(
          payload,
          {
            id: user.id,
            fullName: user.fullName || 'VU Member',
            avatarUrl: user.avatarUrl,
            batch: user.batch,
            roles: user.roles,
          },
          canModerate
        );
        if (res.status === 'approved') {
          showToast('Verified job posted live!', 'success');
        } else {
          showToast('Submitted for Admin/CR approval!', 'info');
        }
      }
      setComposerOpen(false);
      setEditingJobId(null);
      setForm(EMPTY_JOB_FORM);
      await loadJobsAndBookmarks(true);
    } catch (error: any) {
      console.error('Submit job error:', error);
      showToast(error?.message || 'Failed to save job listing.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveJob = async (job: JobPost, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!canModerate || actionBusyId) return;
    setActionBusyId(job.id);
    try {
      await approveJobPost(job.id);
      setJobs((prev) =>
        prev.map((j) => (j.id === job.id ? { ...j, status: 'approved', isVerified: true } : j))
      );
      setSelectedJob((prev) =>
        prev && prev.id === job.id ? { ...prev, status: 'approved', isVerified: true } : prev
      );
      showToast('Listing approved and verified!', 'success');
    } catch {
      showToast('Failed to approve listing.', 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleTogglePin = async (job: JobPost) => {
    if (!canModerate || actionBusyId) return;
    setActionBusyId(job.id);
    const nextPin = !job.isPinned;
    try {
      await toggleJobPostPin(job.id, nextPin);
      setJobs((prev) => prev.map((j) => (j.id === job.id ? { ...j, isPinned: nextPin } : j)));
      setSelectedJob((prev) => (prev && prev.id === job.id ? { ...prev, isPinned: nextPin } : prev));
      showToast(nextPin ? 'Pinned to top of Job Corner.' : 'Unpinned listing.', 'info');
    } catch {
      showToast('Could not update pin status.', 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteJob = async (job: JobPost) => {
    if (actionBusyId) return;
    setActionBusyId(job.id);
    try {
      await deleteJobPost(job.id);
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      if (selectedJob?.id === job.id) setSelectedJob(null);
      setConfirmDeleteId(null);
      showToast('Job listing deleted.', 'info');
    } catch {
      showToast('Failed to delete job listing.', 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleShareJob = async (job: JobPost, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const lines = [
      `${job.role} — ${job.company}`,
      `${job.jobType} · ${job.workMode}${job.location ? ` · ${job.location}` : ''}`,
      job.salary ? `Compensation: ${job.salary}` : '',
      job.deadline ? `Deadline: ${job.deadline}` : '',
      job.applyUrl ? `Apply: ${job.applyUrl}` : '',
      job.applyEmail ? `HR Email: ${job.applyEmail}` : '',
      'Shared via Academic X · Job Corner',
    ].filter(Boolean);
    const copied = await copyTextToClipboard(lines.join('\n'));
    if (copied) showToast('Job details copied to clipboard!', 'success');
    else showToast('Could not copy job details.', 'error');
  };

  const handleCopyEmail = async (email: string) => {
    const copied = await copyTextToClipboard(email);
    if (copied) showToast(`Copied ${email}`, 'success');
    else showToast('Could not copy email address.', 'error');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget || !user?.id || submittingReport) return;
    const combined = reportExtra.trim()
      ? `${reportReason}: ${reportExtra.trim()}`
      : reportReason;
    setSubmittingReport(true);
    try {
      await submitPostReport({
        targetType: 'job_post',
        targetId: reportTarget.id,
        targetTitle: `${reportTarget.role} @ ${reportTarget.company}`,
        reason: combined,
        userId: user.id,
        reporterName: user.fullName || 'VU Student',
      });
      setReportTarget(null);
      setReportExtra('');
      setReportReason(REPORT_REASONS[0]);
      showToast('Report sent to Admin/CR moderation queue.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Failed to send report.', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Sticky Header */}
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-2.5 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Dashboard"
            className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Job &amp; Hiring Corner
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              Internships, Campus Roles &amp; Tech Hiring
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadJobsAndBookmarks(true)}
            disabled={refreshing || loading}
            aria-label="Refresh job listings"
            className="w-9 h-9 rounded-[12px] bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center active:scale-90 transition-all cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          </button>
          <TapRippleButton
            onClick={openCreateModal}
            className="h-9 px-3 rounded-[12px] bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-[12px] font-extrabold shadow-sm inline-flex items-center gap-1"
          >
            <Plus size={14} strokeWidth={2.6} />
            <span>Post Job</span>
          </TapRippleButton>
        </div>
      </header>

      <div className="px-5 pt-4 pb-6 space-y-4">
        {/* Feature Banner (hidden while searching for instant feed focus) */}
        {!isSearching && <PageFeatureBanner banner={PAGE_BANNERS.jobCorner} />}

        {/* Quick CV Builder Strip */}
        {onNavigate && !isSearching && (
          <div className="ax-card rounded-[18px] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[11px] bg-[#1A64F0] text-white flex items-center justify-center shrink-0 clay-icon-well">
                <FileText size={16} />
              </div>
              <div className="min-w-0">
                <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                  Applying soon? Keep your CV updated
                </p>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                  Export a clean ATS-friendly resume in 1 minute
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/resume-builder')}
              className="px-3 py-1.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] text-[11.5px] font-extrabold shrink-0 active:scale-95 transition-transform"
            >
              My CV
            </button>
          </div>
        )}

        {/* Segmented Feed Tabs */}
        <div
          className={`bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[14px] grid gap-1 border border-[#DCE8FA] dark:border-[#1E2E52] ${
            canModerate ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {(
            [
              { id: 'all', label: 'All Jobs' },
              { id: 'internships', label: 'Internships' },
              { id: 'saved', label: `Saved (${savedCount})` },
              ...(canModerate
                ? [{ id: 'pending' as JobFeedTab, label: `Pending${pendingCount > 0 ? ` (${pendingCount})` : ''}` }]
                : []),
            ] as { id: JobFeedTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`py-2 px-1.5 rounded-[10px] text-[11.5px] font-bold transition-all truncate ${
                activeTab === t.id
                  ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Search + Hide Expired Toggle */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search role, company, React, Python..."
              className="w-full h-11 pl-10 pr-9 rounded-[14px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[13px] font-medium text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] outline-none focus:border-[#1A64F0]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-[#EBF3FF] dark:bg-slate-800 text-[#64748B] flex items-center justify-center"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setHideExpired((v) => !v)}
            aria-pressed={hideExpired}
            className={`h-11 px-3 rounded-[14px] border text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
              hideExpired
                ? 'bg-[#1A64F0] border-[#1A64F0] text-white'
                : 'bg-white dark:bg-[#111B33] border-[#DCE8FA] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
            }`}
          >
            {hideExpired ? <EyeOff size={14} /> : <Eye size={14} />}
            <span>Active</span>
          </button>
        </div>

        {/* Job Type Filter Row */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 -mx-1 px-1">
          {(['All', ...JOB_TYPES] as const).map((type) => {
            const active = selectedJobType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedJobType(type)}
                className={`px-3 py-1.5 rounded-[11px] text-[12px] font-bold whitespace-nowrap transition-all border shrink-0 ${
                  active
                    ? 'bg-[#1A64F0] border-[#1A64F0] text-white shadow-sm'
                    : 'bg-white/90 dark:bg-[#111B33] border-[#DCE8FA] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                }`}
              >
                {type}
              </button>
            );
          })}
        </div>

        {/* Job Listings Feed */}
        {loading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="ax-card rounded-[20px] p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <SkeletonBone className="w-10 h-10 rounded-[12px] shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <SkeletonBone className="h-4 w-44 rounded-md" />
                    <SkeletonBone className="h-3 w-32 rounded-md" />
                  </div>
                </div>
                <SkeletonBone className="h-3.5 w-full rounded-md" />
                <SkeletonBone className="h-3.5 w-3/4 rounded-md" />
              </div>
            ))}
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="ax-card rounded-[22px] p-8 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-[16px] bg-[#1A64F0] text-white flex items-center justify-center clay-icon-well">
              <Briefcase size={22} />
            </div>
            <div className="space-y-1">
              <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
                {activeTab === 'saved'
                  ? 'No saved jobs yet'
                  : activeTab === 'pending'
                  ? 'No pending approvals'
                  : 'No matching opportunities'}
              </h3>
              <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 max-w-[260px] mx-auto">
                {activeTab === 'saved'
                  ? 'Tap the bookmark icon on any role to keep it saved across your devices.'
                  : activeTab === 'pending'
                  ? 'All student-submitted hiring posts have been reviewed.'
                  : 'Try clearing a filter or share an internship, part-time, or campus hiring role.'}
              </p>
            </div>
            {activeTab !== 'pending' && (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-4 py-2.5 rounded-[12px] gradient-btn text-[12px] font-extrabold inline-flex items-center gap-1.5"
              >
                <Plus size={14} /> Post an Opportunity
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredJobs.map((job, idx) => {
              const deadline = getDeadlineStatus(job.deadline, todayStr);
              const isSaved = savedIds.has(job.id);
              const isPending = job.status === 'pending';

              return (
                <motion.article
                  key={job.id}
                  layout={!prefersReduced}
                  initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={prefersReduced ? undefined : { y: -3, scale: 1.008 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                  transition={{ type: 'spring', stiffness: 340, damping: 27, delay: prefersReduced ? 0 : Math.min(idx * 0.04, 0.24) }}
                  onClick={() => setSelectedJob(job)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedJob(job);
                    }
                  }}
                  className="ax-card clay-hover rounded-[22px] p-4 space-y-3 cursor-pointer relative overflow-hidden"
                >
                  {/* Top status line: Pinned / Pending */}
                  {(job.isPinned || isPending) && (
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6EEF9] dark:border-[#1E2E52]">
                      <div className="flex items-center gap-2 text-[11px] font-extrabold">
                        {job.isPinned && (
                          <span className="inline-flex items-center gap-1 text-[#1A64F0] dark:text-[#60A5FA]">
                            <Pin size={12} /> Pinned Opportunity
                          </span>
                        )}
                        {isPending && (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                            <AlertCircle size={12} /> Pending Admin/CR Review
                          </span>
                        )}
                      </div>
                      {isPending && canModerate && (
                        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={(e) => handleApproveJob(job, e)}
                            disabled={actionBusyId === job.id}
                            className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white text-[11px] font-bold"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteJob(job)}
                            disabled={actionBusyId === job.id}
                            className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11px] font-bold"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Company Header Row */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-[14px] bg-gradient-to-br from-[#1A64F0] to-[#0E3EA8] text-white font-extrabold text-[13px] flex items-center justify-center shrink-0 shadow-sm">
                        {getCompanyInitials(job.company)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[12.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] truncate">
                            {job.company}
                          </span>
                          {job.isVerified && (
                            <CheckCircle2
                              size={14}
                              className="text-emerald-500 shrink-0"
                              aria-label="Verified listing"
                            />
                          )}
                        </div>
                        <h3 className="text-[15.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug mt-0.5">
                          {job.role}
                        </h3>
                        <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 mt-0.5">
                          {job.jobType} · {job.workMode} · {formatRelativeTime(job.createdAt)}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleToggleBookmark(job, e)}
                      aria-label={isSaved ? 'Remove bookmark' : 'Save job'}
                      className={`w-9 h-9 rounded-[11px] flex items-center justify-center shrink-0 transition-colors ${
                        isSaved
                          ? 'bg-[#1A64F0] text-white'
                          : 'bg-[#F1F6FF] dark:bg-slate-800 text-[#64748B] dark:text-slate-300'
                      }`}
                    >
                      {isSaved ? <BookmarkCheck size={16} /> : <Bookmark size={16} />}
                    </button>
                  </div>

                  {/* Clean Metadata Row (Location, Salary, Deadline) */}
                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11.5px] font-semibold text-[#475569] dark:text-slate-300">
                    {job.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={13} className="text-[#64748B] shrink-0" />
                        {job.location}
                      </span>
                    )}
                    {job.salary && (
                      <span className="inline-flex items-center gap-1">
                        <Banknote size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                        {job.salary}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 font-bold ${
                        deadline.expired
                          ? 'text-rose-600 dark:text-rose-400'
                          : deadline.urgent
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#1A64F0] dark:text-[#60A5FA]'
                      }`}
                    >
                      <Clock size={13} className="shrink-0" />
                      {deadline.label}
                    </span>
                  </div>

                  {/* Short Description Preview */}
                  <p className="text-[12.5px] font-medium text-[#334155] dark:text-slate-300 leading-relaxed line-clamp-2">
                    {job.description}
                  </p>

                  {/* Skills (Subtle inline text list) */}
                  {job.skills.length > 0 && (
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                      Skills: {job.skills.slice(0, 4).join(' · ')}
                      {job.skills.length > 4 ? ` · +${job.skills.length - 4}` : ''}
                    </p>
                  )}

                  {/* Optional Circular Poster Preview */}
                  {job.imageUrl && isSafeImageUrl(job.imageUrl) && (
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setLightboxImage(job.imageUrl);
                      }}
                      className="rounded-[14px] overflow-hidden border border-[#DCE8FA] dark:border-[#1E2E52] bg-[#F5F8FF] dark:bg-slate-900 max-h-[190px] relative group"
                    >
                      <img
                        src={job.imageUrl}
                        alt={`${job.role} hiring circular`}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-[180px] object-cover group-hover:scale-[1.015] transition-transform duration-300"
                      />
                    </div>
                  )}

                  {/* Card Footer Actions */}
                  <div className="pt-2.5 border-t border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                      Posted by {job.authorName} · {job.authorRole}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => handleShareJob(job, e)}
                        className="px-2.5 py-1.5 rounded-[10px] bg-[#F1F6FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[11.5px] font-bold inline-flex items-center gap-1"
                      >
                        <Share2 size={13} /> Share
                      </button>
                      <span className="px-3 py-1.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] text-[11.5px] font-extrabold">
                        Details →
                      </span>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}
      </div>

      {/* Job Details Bottom Sheet */}
      <ModalPortal>
        <AnimatePresence>
          {selectedJob && (
            <div
              onClick={() => {
                setSelectedJob(null);
                setConfirmDeleteId(null);
              }}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 safe-top"
            >
              <motion.div
                initial={prefersReduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
                transition={{ duration: 0.22 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-[440px] max-h-[88dvh] rounded-t-[26px] sm:rounded-[26px] flex flex-col overflow-hidden"
              >
                {/* Sheet Header */}
                <div className="ax-brand-header px-5 pt-4 pb-3.5 text-white flex items-start justify-between gap-3 shrink-0">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-[14px] bg-white/15 border border-white/25 text-white font-extrabold text-[13px] flex items-center justify-center shrink-0">
                      {getCompanyInitials(selectedJob.company)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[12.5px] font-bold text-blue-100 truncate">
                          {selectedJob.company}
                        </span>
                        {selectedJob.isVerified && (
                          <CheckCircle2 size={14} className="text-emerald-200 shrink-0" />
                        )}
                      </div>
                      <h2 className="text-[16.5px] font-extrabold text-white leading-snug">
                        {selectedJob.role}
                      </h2>
                      <p className="text-[11px] font-semibold text-blue-100/90 mt-0.5">
                        {selectedJob.jobType} · {selectedJob.workMode} ·{' '}
                        {formatRelativeTime(selectedJob.createdAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedJob(null);
                      setConfirmDeleteId(null);
                    }}
                    aria-label="Close job details"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                  {/* Pending Notice */}
                  {selectedJob.status === 'pending' && (
                    <div className="p-3 rounded-[14px] bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-center justify-between gap-2">
                      <p className="text-[11.5px] font-bold text-amber-800 dark:text-amber-300">
                        Pending Admin / CR verification before public listing.
                      </p>
                      {canModerate && (
                        <button
                          type="button"
                          onClick={() => handleApproveJob(selectedJob)}
                          disabled={actionBusyId === selectedJob.id}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500 text-white text-[11px] font-extrabold shrink-0"
                        >
                          Approve
                        </button>
                      )}
                    </div>
                  )}

                  {/* Quick Key Facts Grid */}
                  {(() => {
                    const dl = getDeadlineStatus(selectedJob.deadline, todayStr);
                    return (
                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="p-3 rounded-[14px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52]">
                          <p className="text-[10px] font-bold uppercase text-[#64748B]">Location</p>
                          <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white mt-0.5 truncate">
                            {selectedJob.location || selectedJob.workMode}
                          </p>
                        </div>
                        <div className="p-3 rounded-[14px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52]">
                          <p className="text-[10px] font-bold uppercase text-[#64748B]">Compensation</p>
                          <p className="text-[12.5px] font-extrabold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                            {selectedJob.salary || 'Negotiable'}
                          </p>
                        </div>
                        <div className="p-3 rounded-[14px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52]">
                          <p className="text-[10px] font-bold uppercase text-[#64748B]">Deadline</p>
                          <p
                            className={`text-[12.5px] font-extrabold mt-0.5 ${
                              dl.expired
                                ? 'text-rose-600 dark:text-rose-400'
                                : dl.urgent
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-[#1A64F0] dark:text-[#60A5FA]'
                            }`}
                          >
                            {dl.label}
                          </p>
                        </div>
                        <div className="p-3 rounded-[14px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52]">
                          <p className="text-[10px] font-bold uppercase text-[#64748B]">Posted By</p>
                          <p className="text-[12px] font-extrabold text-[#0F172A] dark:text-white mt-0.5 truncate">
                            {selectedJob.authorName} ({selectedJob.authorRole})
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Skills */}
                  {selectedJob.skills.length > 0 && (
                    <div className="space-y-1.5">
                      <h4 className="text-[11.5px] font-extrabold uppercase tracking-wide text-[#64748B]">
                        Key Skills
                      </h4>
                      <p className="text-[12.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] leading-relaxed">
                        {selectedJob.skills.join('  ·  ')}
                      </p>
                    </div>
                  )}

                  {/* Description */}
                  <div className="space-y-1.5">
                    <h4 className="text-[11.5px] font-extrabold uppercase tracking-wide text-[#64748B]">
                      Role Overview
                    </h4>
                    <p className="text-[13px] font-medium text-[#1E293B] dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {selectedJob.description}
                    </p>
                  </div>

                  {/* Requirements */}
                  <div className="space-y-1.5">
                    <h4 className="text-[11.5px] font-extrabold uppercase tracking-wide text-[#64748B]">
                      Requirements &amp; Eligibility
                    </h4>
                    <p className="text-[13px] font-medium text-[#1E293B] dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {selectedJob.requirements}
                    </p>
                  </div>

                  {/* Optional Circular Poster */}
                  {selectedJob.imageUrl && isSafeImageUrl(selectedJob.imageUrl) && (
                    <div className="space-y-1.5">
                      <h4 className="text-[11.5px] font-extrabold uppercase tracking-wide text-[#64748B]">
                        Official Circular
                      </h4>
                      <button
                        type="button"
                        onClick={() => setLightboxImage(selectedJob.imageUrl)}
                        className="w-full rounded-[16px] overflow-hidden border border-[#DCE8FA] dark:border-[#1E2E52] block"
                      >
                        <img
                          src={selectedJob.imageUrl}
                          alt={`${selectedJob.role} circular`}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-[260px] object-cover"
                        />
                      </button>
                    </div>
                  )}

                  {/* HR Application Email Box */}
                  {selectedJob.applyEmail && (
                    <div className="p-3 rounded-[14px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold text-[#64748B]">HR / Application Email</p>
                        <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                          {selectedJob.applyEmail}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyEmail(selectedJob.applyEmail)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#EBF3FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Copy size={12} /> Copy
                        </button>
                        <a
                          href={`mailto:${encodeURIComponent(selectedJob.applyEmail)}?subject=${encodeURIComponent(`Application for ${selectedJob.role}`)}`}
                          className="px-2.5 py-1.5 rounded-lg bg-[#1A64F0] text-white text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Mail size={12} /> Mail
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Secondary Utility Actions (Update CV, Share, Report, Moderate) */}
                  <div className="pt-2 border-t border-[#E6EEF9] dark:border-[#1E2E52] flex flex-wrap items-center gap-2">
                    {onNavigate && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJob(null);
                          onNavigate('/resume-builder');
                        }}
                        className="px-3 py-2 rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] text-[11.5px] font-extrabold inline-flex items-center gap-1.5"
                      >
                        <FileText size={13} /> Update My CV
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleShareJob(selectedJob)}
                      className="px-3 py-2 rounded-[11px] bg-[#F1F6FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[11.5px] font-bold inline-flex items-center gap-1.5"
                    >
                      <Share2 size={13} /> Share
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReportTarget(selectedJob);
                        setSelectedJob(null);
                      }}
                      className="px-3 py-2 rounded-[11px] bg-[#F1F6FF] dark:bg-slate-800 text-[#64748B] dark:text-slate-300 text-[11.5px] font-bold inline-flex items-center gap-1.5"
                    >
                      <Flag size={13} /> Report
                    </button>

                    {canModerate && (
                      <button
                        type="button"
                        onClick={() => handleTogglePin(selectedJob)}
                        disabled={actionBusyId === selectedJob.id}
                        className="px-3 py-2 rounded-[11px] bg-[#F1F6FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] text-[11.5px] font-bold inline-flex items-center gap-1.5"
                      >
                        <Pin size={13} /> {selectedJob.isPinned ? 'Unpin' : 'Pin'}
                      </button>
                    )}

                    {(selectedJob.authorId === user?.id || canModerate) && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(selectedJob)}
                          className="px-3 py-2 rounded-[11px] bg-[#F1F6FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[11.5px] font-bold inline-flex items-center gap-1.5"
                        >
                          <Pencil size={13} /> Edit
                        </button>
                        {confirmDeleteId === selectedJob.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteJob(selectedJob)}
                            disabled={actionBusyId === selectedJob.id}
                            className="px-3 py-2 rounded-[11px] bg-rose-600 text-white text-[11.5px] font-extrabold inline-flex items-center gap-1"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(selectedJob.id)}
                            className="px-3 py-2 rounded-[11px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-[11.5px] font-bold inline-flex items-center gap-1"
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Sticky Bottom Primary CTA Bar */}
                <div className="px-5 py-3.5 border-t border-[#E6EEF9] dark:border-[#1E2E52] bg-white dark:bg-[#0C1427] safe-bottom flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleToggleBookmark(selectedJob)}
                    className={`h-11 px-4 rounded-[13px] text-[12.5px] font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 ${
                      savedIds.has(selectedJob.id)
                        ? 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA]'
                        : 'bg-[#F1F6FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {savedIds.has(selectedJob.id) ? (
                      <>
                        <BookmarkCheck size={16} /> Saved
                      </>
                    ) : (
                      <>
                        <Bookmark size={16} /> Save
                      </>
                    )}
                  </button>

                  {selectedJob.applyUrl && isValidSafeExternalUrl(selectedJob.applyUrl) ? (
                    <a
                      href={selectedJob.applyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 h-11 rounded-[13px] gradient-btn text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <span>Apply Now</span>
                      <ExternalLink size={15} />
                    </a>
                  ) : selectedJob.applyEmail ? (
                    <a
                      href={`mailto:${encodeURIComponent(selectedJob.applyEmail)}?subject=${encodeURIComponent(`Application for ${selectedJob.role}`)}`}
                      className="flex-1 h-11 rounded-[13px] gradient-btn text-[13px] font-extrabold inline-flex items-center justify-center gap-1.5"
                    >
                      <Mail size={15} />
                      <span>Apply via Email</span>
                    </a>
                  ) : null}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Post / Edit Job Modal */}
      <ModalPortal>
        <AnimatePresence>
          {composerOpen && (
            <div
              onClick={() => !submitting && !uploadingImage && setComposerOpen(false)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 safe-top"
            >
              <motion.form
                onSubmit={handleSubmitJob}
                initial={prefersReduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { y: 40, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-[440px] max-h-[90dvh] rounded-t-[26px] sm:rounded-[26px] flex flex-col overflow-hidden"
              >
                <div className="ax-brand-header px-5 pt-4 pb-3.5 text-white flex items-center justify-between gap-3 shrink-0">
                  <div>
                    <h2 className="text-[16px] font-extrabold text-white">
                      {editingJobId ? 'Edit Job Listing' : 'Post a Job / Internship'}
                    </h2>
                    <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                      Share verified career opportunities with VU CSE
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setComposerOpen(false)}
                    aria-label="Close modal"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                  {/* Moderation notice */}
                  {!editingJobId && (
                    <div
                      className={`p-3 rounded-[13px] text-[11.5px] font-semibold flex items-start gap-2 ${
                        canModerate
                          ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/25'
                          : 'bg-[#EBF3FF] dark:bg-[#111B33] text-[#1E3A8A] dark:text-[#93C5FD] border border-[#D4E4FC] dark:border-[#1E2E52]'
                      }`}
                    >
                      <ShieldCheck size={15} className="shrink-0 mt-0.5" />
                      <span>
                        {canModerate
                          ? 'Your role publishes listings immediately with a Verified badge.'
                          : 'Student job posts go through quick Admin/CR verification to prevent fake circulars.'}
                      </span>
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                      Job Role / Title *
                    </label>
                    <input
                      required
                      maxLength={160}
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                      placeholder="e.g. Junior Frontend Intern (React)"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[13px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                      Company / Organization *
                    </label>
                    <div className="relative">
                      <Building2
                        size={14}
                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                      />
                      <input
                        required
                        maxLength={120}
                        value={form.company}
                        onChange={(e) => setForm({ ...form, company: e.target.value })}
                        placeholder="e.g. Brain Station 23 / VU Tech Lab"
                        className="w-full h-11 pl-9 pr-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[13px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                        Job Type *
                      </label>
                      <select
                        value={form.jobType}
                        onChange={(e) => setForm({ ...form, jobType: e.target.value as JobType })}
                        className="w-full h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-bold text-[#0F172A] dark:text-white outline-none"
                      >
                        {JOB_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                        Work Mode *
                      </label>
                      <select
                        value={form.workMode}
                        onChange={(e) => setForm({ ...form, workMode: e.target.value as WorkMode })}
                        className="w-full h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-bold text-[#0F172A] dark:text-white outline-none"
                      >
                        {WORK_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                        Location
                      </label>
                      <input
                        maxLength={120}
                        value={form.location}
                        onChange={(e) => setForm({ ...form, location: e.target.value })}
                        placeholder="Rajshahi / Dhaka / Remote"
                        className="w-full h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                        Salary / Stipend
                      </label>
                      <input
                        maxLength={80}
                        value={form.salary}
                        onChange={(e) => setForm({ ...form, salary: e.target.value })}
                        placeholder="e.g. 15k–25k BDT / Paid"
                        className="w-full h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                        Deadline
                      </label>
                      <input
                        type="date"
                        value={form.deadline}
                        onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                        className="w-full h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                        Skills (comma separated)
                      </label>
                      <input
                        value={form.skillsRaw}
                        onChange={(e) => setForm({ ...form, skillsRaw: e.target.value })}
                        placeholder="React, TypeScript, Git"
                        className="w-full h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                  </div>

                  {parsedPreviewSkills.length > 0 && (
                    <p className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                      Parsed: {parsedPreviewSkills.join(' · ')}
                    </p>
                  )}

                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                      Role Description *
                    </label>
                    <textarea
                      required
                      rows={3}
                      maxLength={4000}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="What will the candidate work on, team size, duration, perks..."
                      className="w-full p-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] resize-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                      Requirements &amp; Eligibility *
                    </label>
                    <textarea
                      required
                      rows={3}
                      maxLength={3000}
                      value={form.requirements}
                      onChange={(e) => setForm({ ...form, requirements: e.target.value })}
                      placeholder="e.g. 5th–8th semester CSE student, solid JS/React basics, GitHub portfolio..."
                      className="w-full p-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] resize-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                      Apply URL (HTTPS)
                    </label>
                    <input
                      type="url"
                      maxLength={1000}
                      value={form.applyUrl}
                      onChange={(e) => setForm({ ...form, applyUrl: e.target.value })}
                      placeholder="https://forms.gle/... or company careers URL"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-extrabold text-[#475569] dark:text-slate-300">
                      HR / Application Email (required if no URL)
                    </label>
                    <input
                      type="email"
                      maxLength={160}
                      value={form.applyEmail}
                      onChange={(e) => setForm({ ...form, applyEmail: e.target.value })}
                      placeholder="careers@company.com"
                      className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12.5px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>

                  {/* Optional Circular Poster Upload */}
                  <div className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800/70 border border-dashed border-[#BFD6FA] dark:border-slate-700 space-y-2">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] inline-flex items-center gap-1.5">
                        {uploadingImage ? (
                          <Loader2 size={15} className="animate-spin" />
                        ) : (
                          <ImageIcon size={15} />
                        )}
                        {uploadingImage
                          ? 'Optimizing circular image...'
                          : form.imageUrl
                          ? 'Replace Hiring Circular Image'
                          : 'Attach Hiring Circular Poster (Optional)'}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-slate-700 text-[10.5px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA]">
                        Upload
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingImage}
                        onChange={handlePosterFileChange}
                      />
                    </label>

                    {form.imageUrl && isSafeImageUrl(form.imageUrl) && (
                      <div className="relative rounded-xl overflow-hidden border border-[#DCE8FA] dark:border-slate-700">
                        <img
                          src={form.imageUrl}
                          alt="Circular preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-36 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setForm((prev) => ({ ...prev, imageUrl: '' }))}
                          aria-label="Remove circular image"
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-950/70 text-white flex items-center justify-center"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="px-5 py-3.5 border-t border-[#E6EEF9] dark:border-[#1E2E52] safe-bottom flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setComposerOpen(false)}
                    disabled={submitting}
                    className="flex-1 h-11 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-[12.5px] font-bold text-[#475569] dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || uploadingImage}
                    className="flex-1 h-11 rounded-xl gradient-btn text-[12.5px] font-extrabold disabled:opacity-50"
                  >
                    {submitting
                      ? 'Saving...'
                      : editingJobId
                      ? 'Update Listing'
                      : canModerate
                      ? 'Publish Verified'
                      : 'Submit for Review'}
                  </button>
                </div>
              </motion.form>
            </div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Report Modal */}
      <ModalPortal>
        <AnimatePresence>
          {reportTarget && (
            <div
              onClick={() => !submittingReport && setReportTarget(null)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-5 safe-top safe-bottom"
            >
              <motion.form
                onSubmit={handleSubmitReport}
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-sm rounded-[24px] overflow-hidden flex flex-col"
              >
                <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-extrabold text-white">
                      Report Job Listing
                    </h3>
                    <p className="text-[11px] font-semibold text-blue-100 truncate mt-0.5">
                      {reportTarget.role} — {reportTarget.company}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportTarget(null)}
                    aria-label="Close report modal"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="p-5 space-y-3">
                <div className="space-y-1.5">
                  {REPORT_REASONS.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setReportReason(r)}
                      className={`w-full text-left px-3 py-2 rounded-xl text-[12px] font-bold border transition-colors ${
                        reportReason === r
                          ? 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border-[#1A64F0] text-[#1A64F0] dark:text-[#60A5FA]'
                          : 'bg-[#F8FAFF] dark:bg-slate-800/60 border-[#DCE8FA] dark:border-slate-700 text-[#475569] dark:text-slate-300'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  maxLength={200}
                  value={reportExtra}
                  onChange={(e) => setReportExtra(e.target.value)}
                  placeholder="Optional details for Admin/CR..."
                  className="w-full p-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[12px] font-medium text-[#0F172A] dark:text-white outline-none resize-none"
                />

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setReportTarget(null)}
                    className="flex-1 py-2.5 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-xs font-bold text-[#475569] dark:text-slate-200"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submittingReport}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold disabled:opacity-50"
                  >
                    {submittingReport ? 'Sending...' : 'Send Report'}
                  </button>
                </div>
                </div>
              </motion.form>
            </div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Fullscreen Poster Lightbox */}
      <ModalPortal>
        <AnimatePresence>
          {lightboxImage && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightboxImage(null)}
              className="fixed inset-0 z-[110] bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-4 gap-3 safe-top safe-bottom"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="ax-brand-header w-full max-w-md rounded-[18px] px-4 py-2.5 flex items-center justify-between gap-3 text-white shadow-[0_12px_28px_-10px_rgba(26,100,240,0.65)]"
              >
                <span className="text-[13px] font-extrabold truncate">Hiring Circular Preview</span>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  aria-label="Close image preview"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <img
                src={lightboxImage}
                alt="Hiring circular full preview"
                referrerPolicy="no-referrer"
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[78dvh] rounded-[18px] object-contain border-2 border-[#60A5FA]/75 shadow-[0_0_32px_rgba(26,100,240,0.45)]"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}
