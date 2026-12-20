/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  FileCheck2,
  FileText,
  Megaphone,
  Plus,
  Trash2,
  CheckCircle2,
  ExternalLink,
  CloudUpload,
  X,
  RefreshCw,
  Pencil,
  Briefcase,
  Flag,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { showToast } from '../components/Toast';
import { approveQuestionPaper, deleteQuestionPaper } from '../services/questionBankService';
import type { QuestionPaper } from '../types/questionBank';
import {
  approveJobPost,
  deleteJobPost,
  deleteStudentPost,
  fetchOpenPostReports,
  resolvePostReport,
} from '../services/communityService';
import type { JobPost, PostReport } from '../types/community';
import { uploadFileToDrive } from '../lib/googleDriveService';
import { compressImageFile, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { isValidSafeExternalUrl } from '../utils/academicUtils';
import { recordAuditLog } from '../lib/roleService';
import { SEMESTER_LIST } from '../data/cseCourses';
import { ModalPortal } from '../components/ModalPortal';

interface AdminContentManagerProps {
  onBack: () => void;
  initialTab?: 'approvals' | 'slides' | 'notices';
}

interface SlideItem {
  id: string;
  title: string;
  course?: string;
  semester?: string;
  size?: string;
  date?: string;
  fileUrl?: string;
  uploadedBy?: string;
}

interface NoticeItem {
  id: string;
  title: string;
  content: string;
  type?: string;
  batch?: string;
  createdAt?: any;
}

export function AdminContentManager({
  onBack,
  initialTab = 'approvals',
}: AdminContentManagerProps) {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes('Admin'));

  const [tab, setTab] = useState<'approvals' | 'slides' | 'notices'>(initialTab);
  const [loading, setLoading] = useState(true);
  const [pendingPapers, setPendingPapers] = useState<QuestionPaper[]>([]);
  const [pendingJobs, setPendingJobs] = useState<JobPost[]>([]);
  const [openReports, setOpenReports] = useState<PostReport[]>([]);
  const [slides, setSlides] = useState<SlideItem[]>([]);
  const [notices, setNotices] = useState<NoticeItem[]>([]);

  // Quick publish slide modal
  const [slideModalOpen, setSlideModalOpen] = useState(false);
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [slideForm, setSlideForm] = useState({
    title: '',
    course: '',
    semester: '7th',
    size: '1.5 MB',
    fileUrl: '',
  });
  const [slideFile, setSlideFile] = useState<File | null>(null);
  const [uploadingDrive, setUploadingDrive] = useState(false);
  const [saving, setSaving] = useState(false);

  // Quick publish notice modal
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    content: '',
    type: 'Dept' as 'Uni' | 'Batch' | 'Dept',
    batch: '',
  });

  const loadAllContent = async () => {
    setLoading(true);
    try {
      const [pendingSnap, pendingJobsSnap, reportsList, slidesSnap, noticesSnap] =
        await Promise.all([
          getDocs(
            query(
              collection(db, 'question_papers'),
              where('status', '==', 'pending'),
              limit(60)
            )
          ),
          getDocs(
            query(collection(db, 'job_posts'), where('status', '==', 'pending'), limit(50))
          ),
          fetchOpenPostReports(),
          getDocs(query(collection(db, 'slides'), orderBy('createdAt', 'desc'), limit(80))),
          getDocs(query(collection(db, 'notices'), orderBy('createdAt', 'desc'), limit(60))),
        ]);

      setPendingPapers(
        pendingSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionPaper, 'id'>) }))
      );
      setPendingJobs(
        pendingJobsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<JobPost, 'id'>) }))
      );
      setOpenReports(reportsList);
      setSlides(
        slidesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SlideItem, 'id'>) }))
      );
      setNotices(
        noticesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NoticeItem, 'id'>) }))
      );
    } catch (err) {
      console.error('AdminContentManager load error:', err);
      showToast('Failed to load content lists.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    loadAllContent();
  }, [isAdmin]);

  if (!isAdmin) {
    return (
      <div className="min-h-[100dvh] bg-transparent flex items-center justify-center p-6 text-center">
        <div className="clay-glass rounded-[24px] p-6 max-w-xs space-y-3">
          <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white">Admin Only</h2>
          <p className="text-xs text-[#64748B]">Content moderation is restricted to administrators.</p>
          <button type="button" onClick={onBack} className="w-full py-2.5 rounded-xl gradient-btn text-xs font-bold">
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const handleApprovePaper = async (paper: QuestionPaper) => {
    if (!user?.id) return;
    try {
      await approveQuestionPaper(paper);
      setPendingPapers((prev) => prev.filter((p) => p.id !== paper.id));
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'approve_question_paper',
        targetType: 'question_papers',
        targetId: paper.id,
        details: `Approved ${paper.courseCode} ${paper.examType} (${paper.sessionKey})`,
      });
      showToast('Question paper approved and live!', 'success');
    } catch {
      showToast('Failed to approve question paper.', 'error');
    }
  };

  const handleRejectPaper = async (paper: QuestionPaper) => {
    if (!user?.id) return;
    try {
      await deleteQuestionPaper(paper.id);
      setPendingPapers((prev) => prev.filter((p) => p.id !== paper.id));
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'reject_question_paper',
        targetType: 'question_papers',
        targetId: paper.id,
        details: `Removed pending paper: ${paper.title}`,
      });
      showToast('Pending submission removed.', 'info');
    } catch {
      showToast('Failed to remove paper.', 'error');
    }
  };

  const handleApproveJob = async (job: JobPost) => {
    if (!user?.id) return;
    try {
      await approveJobPost(job.id);
      setPendingJobs((prev) => prev.filter((j) => j.id !== job.id));
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'approve_job_post',
        targetType: 'job_posts',
        targetId: job.id,
        details: `Approved job listing: ${job.role} @ ${job.company}`,
      });
      showToast('Job listing verified and published!', 'success');
    } catch {
      showToast('Failed to approve job listing.', 'error');
    }
  };

  const handleRejectJob = async (job: JobPost) => {
    if (!user?.id) return;
    try {
      await deleteJobPost(job.id);
      setPendingJobs((prev) => prev.filter((j) => j.id !== job.id));
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'reject_job_post',
        targetType: 'job_posts',
        targetId: job.id,
        details: `Removed pending job listing: ${job.role} @ ${job.company}`,
      });
      showToast('Pending job listing removed.', 'info');
    } catch {
      showToast('Failed to remove job listing.', 'error');
    }
  };

  const handleDismissReport = async (report: PostReport) => {
    if (!user?.id) return;
    try {
      await resolvePostReport(report.id);
      setOpenReports((prev) => prev.filter((r) => r.id !== report.id));
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'dismiss_post_report',
        targetType: 'post_reports',
        targetId: report.id,
        details: `Dismissed report on ${report.targetType}: ${report.targetTitle}`,
      });
      showToast('Report marked resolved.', 'info');
    } catch {
      showToast('Failed to resolve report.', 'error');
    }
  };

  const handleRemoveReportedTarget = async (report: PostReport) => {
    if (!user?.id) return;
    try {
      if (report.targetType === 'job_post') {
        await deleteJobPost(report.targetId);
      } else {
        await deleteStudentPost(report.targetId);
      }
      await resolvePostReport(report.id);
      setOpenReports((prev) => prev.filter((r) => r.id !== report.id));
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'remove_reported_post',
        targetType: report.targetType,
        targetId: report.targetId,
        details: `Deleted reported item (${report.targetTitle}) and resolved report`,
      });
      showToast('Reported post removed and report closed.', 'success');
    } catch {
      showToast('Could not remove post (it may already be deleted).', 'error');
    }
  };

  const handleUploadSlideToDrive = async (): Promise<string | null> => {
    if (!slideFile) return null;
    if (slideFile.size > 25 * 1024 * 1024) {
      showToast('File must be under 25 MB.', 'error');
      return null;
    }
    setUploadingDrive(true);
    try {
      const prepared = await compressImageFile(slideFile, IMAGE_COMPRESSION_PRESETS.documentScan);
      const uploaded = await uploadFileToDrive({
        subfolder: 'Class Slides',
        fileName: prepared.file.name,
        mimeType: prepared.file.type || 'application/octet-stream',
        data: prepared.file,
        makePublicReadable: true,
      });
      const link = uploaded.webViewLink || uploaded.webContentLink || '';
      if (!link) throw new Error('Drive did not return a link.');
      const mbSize = `${Math.max(0.1, prepared.file.size / (1024 * 1024)).toFixed(1)} MB`;
      setSlideForm((prev) => ({
        ...prev,
        fileUrl: link,
        size: mbSize,
        title: prev.title || slideFile.name.replace(/\.[^/.]+$/, ''),
      }));
      setSlideFile(null);
      showToast('Uploaded to Google Drive!', 'success');
      return link;
    } catch (err: any) {
      showToast(err?.message || 'Google Drive upload failed.', 'error');
      return null;
    } finally {
      setUploadingDrive(false);
    }
  };

  const openNewSlideModal = () => {
    setEditingSlideId(null);
    setSlideFile(null);
    setSlideForm({ title: '', course: '', semester: '7th', size: '1.5 MB', fileUrl: '' });
    setSlideModalOpen(true);
  };

  const openEditSlideModal = (s: SlideItem) => {
    setEditingSlideId(s.id);
    setSlideFile(null);
    setSlideForm({
      title: s.title || '',
      course: s.course || '',
      semester: s.semester || '7th',
      size: s.size || '1.5 MB',
      fileUrl: s.fileUrl || '',
    });
    setSlideModalOpen(true);
  };

  const handleSaveSlide = async () => {
    if (!user?.id || saving) return;
    let url = slideForm.fileUrl.trim();
    if (slideFile && !url) {
      const uploaded = await handleUploadSlideToDrive();
      if (!uploaded) return;
      url = uploaded;
    }
    const title = slideForm.title.trim().slice(0, 250);
    const course = slideForm.course.trim().slice(0, 80);
    if (!title || !course || !url) {
      showToast('Title, Course, and Drive/PDF link are required.', 'error');
      return;
    }
    if (!isValidSafeExternalUrl(url)) {
      showToast('Link must start with https:// or http://', 'error');
      return;
    }

    setSaving(true);
    try {
      const cleanUrl = url.slice(0, 1000);
      if (editingSlideId) {
        await updateDoc(doc(db, 'slides', editingSlideId), {
          title,
          course,
          semester: slideForm.semester,
          size: slideForm.size.slice(0, 30),
          fileUrl: cleanUrl,
          driveUrl: cleanUrl,
        });
        showToast('Slide updated!', 'success');
      } else {
        const created = await addDoc(collection(db, 'slides'), {
          title,
          course,
          semester: slideForm.semester,
          size: slideForm.size.slice(0, 30),
          fileUrl: cleanUrl,
          driveUrl: cleanUrl,
          date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          uploadedBy: (user.fullName || 'Admin').slice(0, 120),
          authorId: user.id,
          createdAt: serverTimestamp(),
        });
        await recordAuditLog({
          actorUid: user.id,
          actorName: user.fullName,
          action: 'publish_slide',
          targetType: 'slides',
          targetId: created.id,
          details: `Published ${course}: ${title}`,
        });
        showToast('Slide published to Resource Hub!', 'success');
      }
      setSlideModalOpen(false);
      await loadAllContent();
    } catch (err) {
      console.error('Save slide error:', err);
      showToast('Failed to save slide.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSlide = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'slides', id));
      setSlides((prev) => prev.filter((s) => s.id !== id));
      showToast('Slide deleted', 'info');
    } catch {
      showToast('Failed to delete slide.', 'error');
    }
  };

  const handlePublishNotice = async () => {
    if (!user?.id || saving) return;
    const title = noticeForm.title.trim().slice(0, 300);
    const content = noticeForm.content.trim().slice(0, 5000);
    if (!title || !content) {
      showToast('Notice title and content are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      const created = await addDoc(collection(db, 'notices'), {
        title,
        content,
        type: noticeForm.type,
        batch: noticeForm.batch.trim().slice(0, 20),
        authorId: user.id,
        createdAt: serverTimestamp(),
      });
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'publish_notice',
        targetType: 'notices',
        targetId: created.id,
        details: `Published [${noticeForm.type}] notice: ${title}`,
      });
      setNoticeModalOpen(false);
      setNoticeForm({ title: '', content: '', type: 'Dept', batch: '' });
      showToast('Official notice published!', 'success');
      await loadAllContent();
    } catch (err) {
      console.error('Publish notice error:', err);
      showToast('Failed to publish notice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNotice = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'notices', id));
      setNotices((prev) => prev.filter((n) => n.id !== id));
      showToast('Notice deleted', 'info');
    } catch {
      showToast('Failed to delete notice.', 'error');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go Back"
            className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Content &amp; Moderation
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              Publish Slides, Notices &amp; Approve Papers
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={loadAllContent}
          disabled={loading}
          aria-label="Refresh content"
          className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </header>

      <div className="p-5 space-y-4">
        {/* Tabs */}
        <div className="bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[14px] grid grid-cols-3 gap-1 border border-[#DCE8FA] dark:border-[#1E2E52]">
          <button
            type="button"
            onClick={() => setTab('approvals')}
            className={`py-2.5 rounded-[10px] text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
              tab === 'approvals'
                ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <FileCheck2 size={13} /> Pending ({pendingPapers.length + pendingJobs.length + openReports.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('slides')}
            className={`py-2.5 rounded-[10px] text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
              tab === 'slides'
                ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <FileText size={13} /> Slides ({slides.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('notices')}
            className={`py-2.5 rounded-[10px] text-[11px] font-bold flex items-center justify-center gap-1 transition-all ${
              tab === 'notices'
                ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <Megaphone size={13} /> Notices ({notices.length})
          </button>
        </div>

        {/* Pending Approvals & Community Moderation */}
        {tab === 'approvals' && (
          <div className="space-y-4">
            {loading ? (
              <div className="clay-glass p-8 rounded-[20px] text-center text-xs font-bold text-[#64748B]">
                Checking pending submissions &amp; reports...
              </div>
            ) : pendingPapers.length === 0 && pendingJobs.length === 0 && openReports.length === 0 ? (
              <div className="clay-glass p-8 rounded-[20px] text-center space-y-2">
                <CheckCircle2 size={32} className="mx-auto text-emerald-500" />
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">All caught up!</p>
                <p className="text-[11px] text-[#64748B]">
                  No pending papers, job listings, or community reports waiting for review.
                </p>
              </div>
            ) : (
              <>
                {pendingPapers.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-[11.5px] font-extrabold uppercase tracking-wide text-[#64748B] px-1">
                      Question Papers ({pendingPapers.length})
                    </h3>
                    {pendingPapers.map((p) => (
                      <div key={p.id} className="clay-glass p-4 rounded-[20px] space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-extrabold uppercase text-amber-600 dark:text-amber-400">
                              {p.courseCode} · {p.semester} Sem · {p.sessionTerm} {p.sessionYear} · {p.examType}
                            </span>
                            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white mt-0.5">{p.title}</h3>
                            <p className="text-[11px] text-[#64748B]">
                              Submitted by {p.uploaderName || 'Student'}
                            </p>
                          </div>
                          {isValidSafeExternalUrl(p.fileUrl) && (
                            <a
                              href={p.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-[10px] bg-[#EBF3FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] shrink-0"
                              title="Inspect Paper"
                            >
                              <ExternalLink size={15} />
                            </a>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleApprovePaper(p)}
                            className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <CheckCircle2 size={14} /> Approve &amp; Publish
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectPaper(p)}
                            className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-bold"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {pendingJobs.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-[11.5px] font-extrabold uppercase tracking-wide text-[#64748B] px-1 flex items-center gap-1.5">
                      <Briefcase size={13} /> Pending Job Corner Posts ({pendingJobs.length})
                    </h3>
                    {pendingJobs.map((job) => (
                      <div key={job.id} className="clay-glass p-4 rounded-[20px] space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-extrabold uppercase text-[#1A64F0] dark:text-[#60A5FA]">
                              {job.company} · {job.jobType} · {job.workMode}
                            </span>
                            <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white mt-0.5">
                              {job.role}
                            </h3>
                            <p className="text-[11px] text-[#64748B]">
                              By {job.authorName} · {job.salary || 'Negotiable'}
                              {job.deadline ? ` · Due ${job.deadline}` : ''}
                            </p>
                          </div>
                          {job.applyUrl && isValidSafeExternalUrl(job.applyUrl) && (
                            <a
                              href={job.applyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-2 rounded-[10px] bg-[#EBF3FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] shrink-0"
                              title="Inspect Apply Link"
                            >
                              <ExternalLink size={15} />
                            </a>
                          )}
                        </div>
                        <p className="text-[11.5px] text-[#475569] dark:text-slate-300 line-clamp-2">
                          {job.description}
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleApproveJob(job)}
                            className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <CheckCircle2 size={14} /> Approve &amp; Verify
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectJob(job)}
                            className="px-3.5 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-bold"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {openReports.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-[11.5px] font-extrabold uppercase tracking-wide text-rose-600 dark:text-rose-400 px-1 flex items-center gap-1.5">
                      <Flag size={13} /> Community Reports ({openReports.length})
                    </h3>
                    {openReports.map((rep) => (
                      <div key={rep.id} className="clay-glass p-4 rounded-[20px] space-y-2.5">
                        <div>
                          <span className="text-[10px] font-extrabold uppercase text-rose-600 dark:text-rose-400">
                            {rep.targetType === 'job_post' ? 'Job Corner' : 'Students Corner'} · Reported by {rep.reporterName}
                          </span>
                          <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-white mt-0.5">
                            {rep.targetTitle}
                          </h4>
                          <p className="text-[11.5px] text-[#475569] dark:text-slate-300 mt-1">
                            Reason: {rep.reason}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleDismissReport(rep)}
                            className="flex-1 py-2 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-xs font-bold"
                          >
                            Dismiss Report
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveReportedTarget(rep)}
                            className="flex-1 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-1"
                          >
                            <Trash2 size={13} /> Delete Post
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Slides Management */}
        {tab === 'slides' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={openNewSlideModal}
              className="w-full py-3 rounded-[14px] gradient-btn text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Plus size={15} /> Publish New Slide / PDF
            </button>

            {slides.length === 0 ? (
              <div className="clay-glass p-8 rounded-[20px] text-center text-xs font-bold text-[#64748B]">
                No slides published in Firestore yet.
              </div>
            ) : (
              slides.map((s) => (
                <div
                  key={s.id}
                  className="clay-glass p-4 rounded-[18px] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                      {s.course || 'Course'} · {s.semester || '-'} Sem
                    </p>
                    <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-white truncate">{s.title}</h4>
                    <p className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                      {s.size || ''} {s.uploadedBy ? `· by ${s.uploadedBy}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {s.fileUrl && isValidSafeExternalUrl(s.fileUrl) && (
                      <a
                        href={s.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-[10px] bg-[#EBF3FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA]"
                      >
                        <ExternalLink size={14} />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditSlideModal(s)}
                      className="p-2 rounded-[10px] bg-[#F5F8FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSlide(s.id)}
                      className="p-2 rounded-[10px] bg-rose-50 dark:bg-rose-500/10 text-rose-500"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Notices Management */}
        {tab === 'notices' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={() => setNoticeModalOpen(true)}
              className="w-full py-3 rounded-[14px] gradient-btn text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Plus size={15} /> Publish Official Notice
            </button>

            {notices.length === 0 ? (
              <div className="clay-glass p-8 rounded-[20px] text-center text-xs font-bold text-[#64748B]">
                No official notices posted yet.
              </div>
            ) : (
              notices.map((n) => (
                <div key={n.id} className="clay-glass p-4 rounded-[18px] space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase text-[#1A64F0] dark:text-[#60A5FA]">
                        {n.type || 'Dept'} {n.batch ? `· Batch ${n.batch}` : ''}
                      </span>
                      <h4 className="text-xs font-extrabold text-[#0F172A] dark:text-white">{n.title}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteNotice(n.id)}
                      className="p-2 rounded-[10px] bg-rose-50 dark:bg-rose-500/10 text-rose-500 shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-slate-400 line-clamp-3">{n.content}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Publish / Edit Slide Modal */}
      <ModalPortal>
        <AnimatePresence>
          {slideModalOpen && (
            <div
              onClick={() => !saving && !uploadingDrive && setSlideModalOpen(false)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-5 safe-top safe-bottom"
            >
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-sm rounded-[24px] overflow-hidden flex flex-col max-h-[88dvh]"
              >
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-[15.5px] font-extrabold text-white truncate">
                    {editingSlideId ? 'Edit Slide' : 'Publish Slide / PDF'}
                  </h2>
                  <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                    Resource &amp; Lecture Manager
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSlideModalOpen(false)}
                  aria-label="Close slide modal"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto no-scrollbar space-y-3">

              <input
                placeholder="Slide Title (e.g. Lec 05: Dynamic Programming)"
                value={slideForm.title}
                onChange={(e) => setSlideForm({ ...slideForm, title: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Course (e.g. CSE 221)"
                  value={slideForm.course}
                  onChange={(e) => setSlideForm({ ...slideForm, course: e.target.value })}
                  className="h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                />
                <select
                  value={slideForm.semester}
                  onChange={(e) => setSlideForm({ ...slideForm, semester: e.target.value })}
                  className="h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                >
                  {SEMESTER_LIST.map((s) => (
                    <option key={s} value={s}>
                      {s} Sem
                    </option>
                  ))}
                </select>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800/70 border border-dashed border-[#BFD6FA] dark:border-slate-700 space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1.5 truncate">
                    <CloudUpload size={15} className="shrink-0" />
                    {slideFile ? slideFile.name : 'Upload File to Google Drive'}
                  </span>
                  <span className="px-2 py-1 rounded bg-[#EBF3FF] dark:bg-slate-700 text-[10px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                    Choose
                  </span>
                  <input
                    type="file"
                    className="hidden"
                    accept=".pdf,.ppt,.pptx,.doc,.docx,image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setSlideFile(f);
                      if (f && !slideForm.title) {
                        setSlideForm((p) => ({ ...p, title: f.name.replace(/\.[^/.]+$/, '') }));
                      }
                    }}
                  />
                </label>
                {slideFile && (
                  <button
                    type="button"
                    onClick={handleUploadSlideToDrive}
                    disabled={uploadingDrive}
                    className="w-full py-2 rounded-lg bg-[#EBF3FF] dark:bg-slate-700 text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold"
                  >
                    {uploadingDrive ? 'Uploading...' : 'Upload to Drive Now'}
                  </button>
                )}
              </div>
              <input
                placeholder="Direct HTTPS / Google Drive Share Link"
                value={slideForm.fileUrl}
                onChange={(e) => setSlideForm({ ...slideForm, fileUrl: e.target.value })}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setSlideModalOpen(false)}
                  className="flex-1 py-3 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-xs font-bold text-[#475569] dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveSlide}
                  disabled={saving || uploadingDrive}
                  className="flex-1 py-3 rounded-xl gradient-btn text-xs font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingSlideId ? 'Update' : 'Publish'}
                </button>
              </div>
              </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Publish Notice Modal */}
      <ModalPortal>
        <AnimatePresence>
          {noticeModalOpen && (
            <div
              onClick={() => !saving && setNoticeModalOpen(false)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-5 safe-top safe-bottom"
            >
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-sm rounded-[24px] overflow-hidden flex flex-col max-h-[88dvh]"
              >
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-[15.5px] font-extrabold text-white truncate">
                    Publish Official Notice
                  </h2>
                  <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                    Department &amp; University Broadcast
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(false)}
                  aria-label="Close notice modal"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto no-scrollbar space-y-3">

              <input
                placeholder="Notice Title"
                value={noticeForm.title}
                onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
                maxLength={300}
                className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={noticeForm.type}
                  onChange={(e) => setNoticeForm({ ...noticeForm, type: e.target.value as 'Uni' | 'Batch' | 'Dept' })}
                  className="h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                >
                  <option value="Dept">Department</option>
                  <option value="Uni">University</option>
                  <option value="Batch">Batch Specific</option>
                </select>
                <input
                  placeholder="Batch (Optional)"
                  value={noticeForm.batch}
                  onChange={(e) => setNoticeForm({ ...noticeForm, batch: e.target.value })}
                  maxLength={20}
                  className="h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                />
              </div>
              <textarea
                rows={4}
                placeholder="Write notice announcement details..."
                value={noticeForm.content}
                onChange={(e) => setNoticeForm({ ...noticeForm, content: e.target.value })}
                maxLength={5000}
                className="w-full p-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] resize-none"
              />

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(false)}
                  className="flex-1 py-3 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-xs font-bold text-[#475569] dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handlePublishNotice}
                  disabled={saving}
                  className="flex-1 py-3 rounded-xl gradient-btn text-xs font-bold disabled:opacity-50"
                >
                  {saving ? 'Publishing...' : 'Publish Notice'}
                </button>
              </div>
              </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}
