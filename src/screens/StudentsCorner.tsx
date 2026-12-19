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
  ThumbsUp,
  MessageCircle,
  Share2,
  Pin,
  CheckCircle2,
  Image as ImageIcon,
  Send,
  MoreHorizontal,
  Trash2,
  Pencil,
  Flag,
  Award,
  Copy,
  RefreshCw,
  Loader2,
  Users,
  PhoneCall,
} from 'lucide-react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';
import { ModalPortal } from '../components/ModalPortal';
import { TapRippleButton } from '../components/InteractivePrimitives';
import { SkeletonBone } from '../components/SkeletonLoaders';
import { showToast } from '../components/Toast';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { copyTextToClipboard } from '../utils/clipboard';
import { isSafeImageUrl } from '../utils/academicUtils';
import {
  STUDENT_POST_CATEGORIES,
  formatRelativeTime,
  type StudentPost,
  type StudentPostCategory,
  type StudentPostComment,
} from '../types/community';
import {
  addStudentPostComment,
  createStudentPost,
  deleteStudentPost,
  deleteStudentPostComment,
  fetchStudentPostComments,
  fetchStudentPostsPage,
  setStudentPostBestAnswer,
  submitPostReport,
  toggleStudentPostLike,
  toggleStudentPostPin,
  updateStudentPost,
  updateStudentPostStatus,
} from '../services/communityService';

interface StudentsCornerProps {
  onBack: () => void;
}

type FeedSort = 'latest' | 'helpful' | 'open' | 'mine';

const CATEGORY_ACCENT: Record<StudentPostCategory, string> = {
  Help: 'text-[#1A64F0] dark:text-[#60A5FA]',
  Inquiry: 'text-[#134AC0] dark:text-[#60A5FA]',
  'Lost & Found': 'text-amber-600 dark:text-amber-400',
  Suggestions: 'text-emerald-600 dark:text-emerald-400',
  'Buy/Sell': 'text-[#0E3EA8] dark:text-[#93C5FD]',
  'Tuition/Team': 'text-sky-600 dark:text-sky-400',
};

const QUICK_POST_SHORTCUTS: { category: StudentPostCategory; label: string }[] = [
  { category: 'Help', label: 'Ask Help' },
  { category: 'Lost & Found', label: 'Lost / Found' },
  { category: 'Inquiry', label: 'Inquiry' },
  { category: 'Suggestions', label: 'Suggestion' },
];

export function StudentsCorner({ onBack }: StudentsCornerProps) {
  const { user, hasRole } = useAuth();
  const prefersReduced = useReducedMotion();
  const canModerate = hasRole('CR') || hasRole('Admin');

  const [posts, setPosts] = useState<StudentPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<'All' | StudentPostCategory>('All');
  const [sortBy, setSortBy] = useState<FeedSort>('latest');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [activeMenuPostId, setActiveMenuPostId] = useState<string | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);

  // Composer modal state
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<StudentPost | null>(null);
  const [formCategory, setFormCategory] = useState<StudentPostCategory>('Help');
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formContact, setFormContact] = useState('');
  const [formImage, setFormImage] = useState('');
  const [compressingImage, setCompressingImage] = useState(false);
  const [submittingPost, setSubmittingPost] = useState(false);

  // Comment bottom sheet state
  const [commentPost, setCommentPost] = useState<StudentPost | null>(null);
  const [comments, setComments] = useState<StudentPostComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  // Image lightbox & Report modal state
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<StudentPost | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadInitialFeed = async () => {
    setLoading(true);
    try {
      const page = await fetchStudentPostsPage(null);
      setPosts(page.posts);
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      console.error('StudentsCorner load error:', err);
      showToast('Could not load campus feed. Pull or tap refresh to retry.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user?.id) return;
    loadInitialFeed();
  }, [user?.id]);

  const handleLoadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchStudentPostsPage(cursor);
      setPosts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...page.posts.filter((p) => !seen.has(p.id))];
      });
      setCursor(page.lastDoc);
      setHasMore(page.hasMore);
    } catch {
      showToast('Failed to load older posts.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const openComposer = (category: StudentPostCategory = 'Help', postToEdit?: StudentPost) => {
    setActiveMenuPostId(null);
    if (postToEdit) {
      setEditingPost(postToEdit);
      setFormCategory(postToEdit.category);
      setFormTitle(postToEdit.title);
      setFormContent(postToEdit.content);
      setFormContact(postToEdit.contactInfo || '');
      setFormImage(postToEdit.imageUrl || '');
    } else {
      setEditingPost(null);
      setFormCategory(category);
      setFormTitle('');
      setFormContent('');
      setFormContact('');
      setFormImage('');
    }
    setComposerOpen(true);
  };

  const handlePickPhoto = async (file: File | null) => {
    if (!file) return;
    setCompressingImage(true);
    try {
      const result = await compressImage(file, IMAGE_COMPRESSION_PRESETS.chatPhoto);
      if (result.dataUrl.length > 195000) {
        const smaller = await compressImage(file, {
          maxWidth: 960,
          maxHeight: 960,
          maxSizeKB: 135,
          quality: 0.78,
        });
        setFormImage(smaller.dataUrl);
      } else {
        setFormImage(result.dataUrl);
      }
      showToast('Photo optimized for fast upload.', 'success');
    } catch {
      showToast('Could not process that photo. Try a PNG/JPG/WebP image.', 'error');
    } finally {
      setCompressingImage(false);
    }
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || submittingPost) return;
    setSubmittingPost(true);
    try {
      const payload = {
        category: formCategory,
        title: formTitle,
        content: formContent,
        contactInfo: formContact,
        imageUrl: formImage,
      };
      if (editingPost) {
        await updateStudentPost(editingPost.id, payload);
        setPosts((prev) =>
          prev.map((p) =>
            p.id === editingPost.id
              ? {
                  ...p,
                  category: formCategory,
                  title: formTitle.trim(),
                  content: formContent.trim(),
                  contactInfo: formContact.trim(),
                  imageUrl: formImage,
                }
              : p
          )
        );
        showToast('Post updated!', 'success');
      } else {
        await createStudentPost(payload, {
          id: user.id,
          fullName: user.fullName,
          avatarUrl: user.avatarUrl,
          batch: user.batch,
          roles: user.roles,
        });
        showToast('Posted to Students Corner!', 'success');
        await loadInitialFeed();
      }
      setComposerOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to publish post.', 'error');
    } finally {
      setSubmittingPost(false);
    }
  };

  const handleToggleLike = async (post: StudentPost) => {
    if (!user?.id) return;
    const alreadyLiked = post.likedBy.includes(user.id);
    // Optimistic update
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id !== post.id) return p;
        const nextLikedBy = alreadyLiked
          ? p.likedBy.filter((uid) => uid !== user.id)
          : [...p.likedBy, user.id];
        return {
          ...p,
          likedBy: nextLikedBy,
          likeCount: Math.max(0, p.likeCount + (alreadyLiked ? -1 : 1)),
        };
      })
    );
    try {
      await toggleStudentPostLike(post.id, user.id, alreadyLiked);
    } catch {
      // Roll back on failure
      setPosts((prev) => prev.map((p) => (p.id === post.id ? post : p)));
      showToast('Could not update reaction.', 'error');
    }
  };

  const handleToggleStatus = async (post: StudentPost) => {
    setActiveMenuPostId(null);
    const resolvedState = post.category === 'Lost & Found' ? 'found' : 'solved';
    const nextStatus = post.status === 'open' ? resolvedState : 'open';
    try {
      await updateStudentPostStatus(post.id, nextStatus);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, status: nextStatus } : p)));
      showToast(
        nextStatus === 'open'
          ? 'Post reopened.'
          : nextStatus === 'found'
          ? 'Marked as Found!'
          : 'Marked as Solved!',
        'success'
      );
    } catch {
      showToast('Failed to update post status.', 'error');
    }
  };

  const handleTogglePin = async (post: StudentPost) => {
    setActiveMenuPostId(null);
    const nextPinned = !post.isPinned;
    try {
      await toggleStudentPostPin(post.id, nextPinned);
      setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, isPinned: nextPinned } : p)));
      showToast(nextPinned ? 'Post pinned to top' : 'Post unpinned', 'info');
    } catch {
      showToast('Failed to update pin status.', 'error');
    }
  };

  const handleDeletePost = async (postId: string) => {
    setActiveMenuPostId(null);
    setConfirmDeletePostId(null);
    try {
      await deleteStudentPost(postId);
      setPosts((prev) => prev.filter((p) => p.id !== postId));
      if (commentPost?.id === postId) setCommentPost(null);
      showToast('Post deleted.', 'info');
    } catch {
      showToast('Failed to delete post.', 'error');
    }
  };

  const handleSharePost = async (post: StudentPost) => {
    const shareText = `[${post.category}] ${post.title}\n${post.content}${
      post.contactInfo ? `\nContact: ${post.contactInfo}` : ''
    }\n— Academic X Students Corner`;
    const ok = await copyTextToClipboard(shareText);
    showToast(ok ? 'Post copied to clipboard!' : 'Could not copy post.', ok ? 'success' : 'error');
  };

  const openCommentsSheet = async (post: StudentPost) => {
    setCommentPost(post);
    setCommentText('');
    setLoadingComments(true);
    try {
      const list = await fetchStudentPostComments(post.id);
      setComments(list);
    } catch {
      showToast('Failed to load comments.', 'error');
      setComments([]);
    } finally {
      setLoadingComments(false);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !commentPost || !commentText.trim() || sendingComment) return;
    setSendingComment(true);
    try {
      const created = await addStudentPostComment(commentPost.id, commentText, {
        id: user.id,
        fullName: user.fullName,
        avatarUrl: user.avatarUrl,
        batch: user.batch,
        roles: user.roles,
      });
      setComments((prev) => [...prev, created]);
      setCommentText('');
      setPosts((prev) =>
        prev.map((p) =>
          p.id === commentPost.id ? { ...p, commentCount: p.commentCount + 1 } : p
        )
      );
      setCommentPost((prev) => (prev ? { ...prev, commentCount: prev.commentCount + 1 } : null));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to post comment.', 'error');
    } finally {
      setSendingComment(false);
    }
  };

  const handleDeleteComment = async (comment: StudentPostComment) => {
    if (!commentPost) return;
    try {
      await deleteStudentPostComment(commentPost.id, comment.id);
      setComments((prev) => prev.filter((c) => c.id !== comment.id));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === commentPost.id
            ? {
                ...p,
                commentCount: Math.max(0, p.commentCount - 1),
                bestCommentId: p.bestCommentId === comment.id ? '' : p.bestCommentId,
              }
            : p
        )
      );
      setCommentPost((prev) =>
        prev
          ? {
              ...prev,
              commentCount: Math.max(0, prev.commentCount - 1),
              bestCommentId: prev.bestCommentId === comment.id ? '' : prev.bestCommentId,
            }
          : null
      );
    } catch {
      showToast('Failed to delete comment.', 'error');
    }
  };

  const handlePickBestAnswer = async (commentId: string) => {
    if (!commentPost) return;
    const nextBest = commentPost.bestCommentId === commentId ? '' : commentId;
    try {
      await setStudentPostBestAnswer(commentPost.id, nextBest);
      setCommentPost((prev) => (prev ? { ...prev, bestCommentId: nextBest } : null));
      setPosts((prev) =>
        prev.map((p) => (p.id === commentPost.id ? { ...p, bestCommentId: nextBest } : p))
      );
      showToast(nextBest ? 'Marked as Best Answer!' : 'Best Answer cleared.', 'success');
    } catch {
      showToast('Failed to update Best Answer.', 'error');
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id || !reportTarget || submittingReport) return;
    setSubmittingReport(true);
    try {
      await submitPostReport({
        targetType: 'student_post',
        targetId: reportTarget.id,
        targetTitle: reportTarget.title,
        reason: reportReason,
        userId: user.id,
        reporterName: user.fullName,
      });
      setReportTarget(null);
      setReportReason('');
      showToast('Report sent to Admin/CR moderation queue.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to submit report.', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = posts.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (sortBy === 'open' && p.status !== 'open') return false;
      if (sortBy === 'mine' && p.authorId !== user?.id) return false;
      if (q) {
        const hay = `${p.title} ${p.content} ${p.authorName} ${p.category} ${p.contactInfo}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortBy === 'helpful') {
        return b.likeCount - a.likeCount || b.commentCount - a.commentCount;
      }
      return 0;
    });
  }, [posts, selectedCategory, sortBy, searchQuery, user?.id]);

  const orderedComments = useMemo(() => {
    if (!commentPost?.bestCommentId) return comments;
    const best = comments.find((c) => c.id === commentPost.bestCommentId);
    if (!best) return comments;
    return [best, ...comments.filter((c) => c.id !== best.id)];
  }, [comments, commentPost?.bestCommentId]);

  const firstName = user?.fullName?.split(' ')[0] || 'Student';

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col safe-bottom-scroll">
      {/* Compact Sticky Top Header */}
      <header className="px-4 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
            className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Students Corner
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              Campus Help · Lost &amp; Found · Discussions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadInitialFeed}
            aria-label="Refresh feed"
            className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all cursor-pointer"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <TapRippleButton
            onClick={() => openComposer('Help')}
            className="h-10 px-3.5 rounded-[12px] bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-[12px] font-extrabold shadow-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus size={15} />
            <span>Post</span>
          </TapRippleButton>
        </div>
      </header>

      <main className="px-4 pt-3.5 space-y-3.5">
        {/* Editable Page Feature Banner */}
        {!searchQuery.trim() && <PageFeatureBanner banner={PAGE_BANNERS.studentsCorner} />}

        {/* Facebook-Style Quick Post Composer Card */}
        <section className="ax-card rounded-[22px] p-3.5 space-y-3">
          <div className="flex items-center gap-2.5">
            <img
              src={user?.avatarUrl || '/assets/images/profile.png'}
              alt={user?.fullName || 'Student'}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-[#DCE8FA] dark:border-[#243963] shrink-0"
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                  user?.fullName || 'S'
                )}&background=1A64F0&color=fff`;
              }}
            />
            <button
              type="button"
              onClick={() => openComposer('Help')}
              className="flex-1 min-h-[44px] px-4 rounded-full bg-[#F1F5FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1E2E52] text-left text-[12.5px] font-medium text-[#64748B] dark:text-slate-400 hover:border-[#1A64F0]/40 transition-colors cursor-pointer truncate"
            >
              What do you need help with, {firstName}?
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5 pt-1 border-t border-[#E6EEF9] dark:border-[#1E2E52]">
            {QUICK_POST_SHORTCUTS.map((item) => (
              <button
                key={item.category}
                type="button"
                onClick={() => openComposer(item.category)}
                className="min-h-[36px] px-1.5 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] text-[11px] font-bold text-[#334155] dark:text-slate-200 transition-colors whitespace-nowrap truncate cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </section>

        {/* Search & Interactive Category Filters */}
        <section className="space-y-2.5">
          <div className="relative">
            <Search
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search help, lost items, books, tuition..."
              className="w-full h-11 ax-input rounded-2xl pl-9 pr-9 text-[12.5px] font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Interactive Category Filter Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(['All', ...STUDENT_POST_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[36px] px-3.5 rounded-xl text-[12px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1A64F0] text-white shadow-sm'
                      : 'bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Sort Segmented Bar */}
          <div className="ax-segment p-1 rounded-2xl grid grid-cols-4 gap-1">
            {(
              [
                { id: 'latest', label: 'Latest' },
                { id: 'helpful', label: 'Helpful' },
                { id: 'open', label: 'Open' },
                { id: 'mine', label: 'My Posts' },
              ] as const
            ).map((opt) => {
              const active = sortBy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`min-h-[34px] rounded-xl text-[11.5px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] shadow-sm'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* Feed Stream */}
        <section className="space-y-3.5 pb-4">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="ax-card rounded-[22px] p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    <SkeletonBone className="w-10 h-10 rounded-full" />
                    <div className="space-y-1.5 flex-1">
                      <SkeletonBone className="h-3.5 w-32 rounded-md" />
                      <SkeletonBone className="h-3 w-44 rounded-md" />
                    </div>
                  </div>
                  <SkeletonBone className="h-4 w-3/4 rounded-md" />
                  <SkeletonBone className="h-12 w-full rounded-xl" />
                </div>
              ))}
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className="ax-card rounded-[22px] py-12 px-6 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center">
                <Users size={26} />
              </div>
              <div className="space-y-1">
                <h3 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
                  {searchQuery.trim() || selectedCategory !== 'All'
                    ? 'No matching campus posts'
                    : 'Start the first conversation'}
                </h3>
                <p className="text-[12px] text-[#64748B] dark:text-slate-400 font-medium max-w-xs mx-auto">
                  Ask a question, report a lost item, share study suggestions, or look for project teammates.
                </p>
              </div>
              <TapRippleButton
                onClick={() => openComposer(selectedCategory === 'All' ? 'Help' : selectedCategory)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full gradient-btn text-white text-[12.5px] font-bold"
              >
                <Plus size={15} />
                <span>Create First Post</span>
              </TapRippleButton>
            </div>
          ) : (
            <>
              {filteredPosts.map((post, idx) => {
                const isOwner = post.authorId === user?.id;
                const isLiked = Boolean(user?.id && post.likedBy.includes(user.id));
                const isLong = post.content.length > 240;
                const isExpanded = Boolean(expandedPostIds[post.id]);
                const displayContent =
                  isLong && !isExpanded ? `${post.content.slice(0, 240)}...` : post.content;
                const safePhoto = post.imageUrl && isSafeImageUrl(post.imageUrl) ? post.imageUrl : '';
                const safeAvatar =
                  post.authorAvatar && isSafeImageUrl(post.authorAvatar)
                    ? post.authorAvatar
                    : '/assets/images/profile.png';

                return (
                  <motion.article
                    key={post.id}
                    initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={prefersReduced ? undefined : { y: -2.5 }}
                    transition={{ type: 'spring', stiffness: 330, damping: 28, delay: prefersReduced ? 0 : Math.min(idx * 0.035, 0.22) }}
                    className={`ax-card clay-hover rounded-[22px] p-4 space-y-3 relative ${activeMenuPostId === post.id ? 'z-30' : ''}`}
                  >
                    {/* Author Header Row */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={safeAvatar}
                          alt={post.authorName}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-[#DCE8FA] dark:border-[#243963] shrink-0"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                              post.authorName || 'S'
                            )}&background=1A64F0&color=fff`;
                          }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                              {post.authorName}
                            </span>
                            {post.isPinned && (
                              <Pin size={12} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                            )}
                          </div>
                          {/* Clean Unboxed Metadata Line */}
                          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400 flex-wrap">
                            <span className={`font-bold ${CATEGORY_ACCENT[post.category]}`}>
                              {post.category}
                            </span>
                            {post.authorBatch && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Batch {post.authorBatch}</span>
                              </>
                            )}
                            {post.authorRole !== 'Student' && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#1A64F0] dark:text-[#60A5FA] font-bold">
                                  {post.authorRole}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(post.createdAt)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Post Context Menu */}
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveMenuPostId(activeMenuPostId === post.id ? null : post.id)
                          }
                          aria-label="Post options"
                          className="w-9 h-9 rounded-full hover:bg-[#F1F5FF] dark:hover:bg-[#17264A] text-[#64748B] flex items-center justify-center cursor-pointer"
                        >
                          <MoreHorizontal size={18} />
                        </button>

                        {activeMenuPostId === post.id && (
                          <div className="absolute right-0 top-10 z-20 w-44 ax-card rounded-2xl p-1.5 shadow-xl space-y-0.5">
                            {(isOwner || canModerate) && (
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(post)}
                                className="w-full px-3 py-2.5 rounded-xl text-left text-[12px] font-bold text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 flex items-center gap-2 cursor-pointer"
                              >
                                <CheckCircle2 size={14} />
                                {post.status === 'open'
                                  ? post.category === 'Lost & Found'
                                    ? 'Mark as Found'
                                    : 'Mark as Solved'
                                  : 'Reopen Post'}
                              </button>
                            )}
                            {(isOwner || canModerate) && (
                              <button
                                type="button"
                                onClick={() => openComposer(post.category, post)}
                                className="w-full px-3 py-2.5 rounded-xl text-left text-[12px] font-bold text-[#334155] dark:text-slate-200 hover:bg-[#F1F5FF] dark:hover:bg-[#17264A] flex items-center gap-2 cursor-pointer"
                              >
                                <Pencil size={14} />
                                Edit Post
                              </button>
                            )}
                            {canModerate && (
                              <button
                                type="button"
                                onClick={() => handleTogglePin(post)}
                                className="w-full px-3 py-2.5 rounded-xl text-left text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] flex items-center gap-2 cursor-pointer"
                              >
                                <Pin size={14} />
                                {post.isPinned ? 'Unpin Post' : 'Pin to Top'}
                              </button>
                            )}
                            {!isOwner && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuPostId(null);
                                  setReportTarget(post);
                                  setReportReason('');
                                }}
                                className="w-full px-3 py-2.5 rounded-xl text-left text-[12px] font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 flex items-center gap-2 cursor-pointer"
                              >
                                <Flag size={14} />
                                Report Post
                              </button>
                            )}
                            {(isOwner || canModerate) && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveMenuPostId(null);
                                  setConfirmDeletePostId(post.id);
                                }}
                                className="w-full px-3 py-2.5 rounded-xl text-left text-[12px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center gap-2 cursor-pointer"
                              >
                                <Trash2 size={14} />
                                Delete Post
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Inline Delete Confirmation */}
                    {confirmDeletePostId === post.id && (
                      <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/25 flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold text-rose-700 dark:text-rose-300">
                          Delete this post permanently?
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePostId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#17264A] text-[11px] font-bold text-[#475569] dark:text-slate-200 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePost(post.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Post Title & Resolved Status Indicator */}
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                          {post.title}
                        </h2>
                        {post.status !== 'open' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
                            <CheckCircle2 size={13} />
                            {post.status === 'found' ? 'Found' : 'Solved'}
                          </span>
                        )}
                      </div>

                      <p className="text-[13px] font-medium text-[#334155] dark:text-slate-300 leading-relaxed whitespace-pre-line break-words">
                        {displayContent}
                      </p>

                      {isLong && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedPostIds((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                          }
                          className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                        >
                          {isExpanded ? 'Show less' : 'See more'}
                        </button>
                      )}
                    </div>

                    {/* Optional Contact Info Strip (Lost & Found / Buy-Sell / Tuition) */}
                    {post.contactInfo && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52]">
                        <div className="flex items-center gap-2 min-w-0 text-[12px] font-semibold text-[#334155] dark:text-slate-200">
                          <PhoneCall size={13} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                          <span className="truncate">{post.contactInfo}</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextToClipboard(post.contactInfo);
                            showToast(ok ? 'Contact copied!' : 'Copy failed', ok ? 'success' : 'error');
                          }}
                          className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Copy size={12} /> Copy
                        </button>
                      </div>
                    )}

                    {/* Optional Compressed Photo */}
                    {safePhoto && (
                      <button
                        type="button"
                        onClick={() => setLightboxImage(safePhoto)}
                        className="w-full rounded-2xl overflow-hidden border border-[#E6EEF9] dark:border-[#1E2E52] block cursor-pointer"
                      >
                        <img
                          src={safePhoto}
                          alt={post.title}
                          referrerPolicy="no-referrer"
                          className="w-full max-h-[260px] object-cover"
                        />
                      </button>
                    )}

                    {/* Facebook-Style Action Bar */}
                    <div className="pt-2 border-t border-[#E6EEF9] dark:border-[#1E2E52] grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post)}
                        className={`min-h-[40px] rounded-xl flex items-center justify-center gap-1.5 text-[12px] font-bold transition-colors cursor-pointer tabular-nums ${
                          isLiked
                            ? 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA]'
                            : 'text-[#475569] dark:text-slate-300 hover:bg-[#F5F8FF] dark:hover:bg-[#17264A]'
                        }`}
                      >
                        <ThumbsUp size={15} className={isLiked ? 'fill-current' : ''} />
                        <span>Helpful</span>
                        {post.likeCount > 0 && <span>({post.likeCount})</span>}
                      </button>

                      <button
                        type="button"
                        onClick={() => openCommentsSheet(post)}
                        className="min-h-[40px] rounded-xl flex items-center justify-center gap-1.5 text-[12px] font-bold text-[#475569] dark:text-slate-300 hover:bg-[#F5F8FF] dark:hover:bg-[#17264A] transition-colors cursor-pointer tabular-nums"
                      >
                        <MessageCircle size={15} />
                        <span>Comment</span>
                        {post.commentCount > 0 && <span>({post.commentCount})</span>}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSharePost(post)}
                        className="min-h-[40px] rounded-xl flex items-center justify-center gap-1.5 text-[12px] font-bold text-[#475569] dark:text-slate-300 hover:bg-[#F5F8FF] dark:hover:bg-[#17264A] transition-colors cursor-pointer"
                      >
                        <Share2 size={15} />
                        <span>Share</span>
                      </button>
                    </div>
                  </motion.article>
                );
              })}

              {hasMore && (
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={loadingMore}
                  className="w-full h-11 rounded-2xl ax-card text-[12.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {loadingMore && <Loader2 size={15} className="animate-spin" />}
                  <span>{loadingMore ? 'Loading older posts...' : 'Load More Posts'}</span>
                </button>
              )}
            </>
          )}
        </section>
      </main>

      {/* Create / Edit Post Modal */}
      <ModalPortal>
        <AnimatePresence>
          {composerOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !submittingPost && setComposerOpen(false)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
            >
              <motion.div
                initial={prefersReduced ? { opacity: 0 } : { y: '100%' }}
                animate={{ y: 0, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
                transition={
                  prefersReduced
                    ? { duration: 0.14 }
                    : { type: 'spring', stiffness: 330, damping: 32 }
                }
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={editingPost ? 'Edit campus post' : 'Create campus post'}
                className="ax-modal-card w-full max-w-[440px] max-h-[92dvh] flex flex-col rounded-t-[28px] md:rounded-[28px] overflow-hidden"
              >
                <div className="ax-brand-header px-5 pt-3 pb-3.5 text-white shrink-0">
                  <div className="w-11 h-1.5 bg-white/40 rounded-full mx-auto mb-3 md:hidden" />
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-[16px] font-extrabold text-white">
                        {editingPost ? 'Edit Campus Post' : 'Create Campus Post'}
                      </h2>
                      <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                        Students Corner Community
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => !submittingPost && setComposerOpen(false)}
                      aria-label="Close composer"
                      className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                <form
                  onSubmit={handleSavePost}
                  className="p-5 overflow-y-auto no-scrollbar space-y-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
                >
                  <div>
                    <label className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 block mb-1.5">
                      Category
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {STUDENT_POST_CATEGORIES.map((cat) => {
                        const active = formCategory === cat;
                        return (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setFormCategory(cat)}
                            className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#1A64F0] text-white'
                                : 'bg-[#F1F5FF] dark:bg-[#17264A] text-[#475569] dark:text-slate-300'
                            }`}
                          >
                            {cat}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 block mb-1">
                      Title
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={160}
                      value={formTitle}
                      onChange={(e) => setFormTitle(e.target.value)}
                      placeholder={
                        formCategory === 'Lost & Found'
                          ? 'e.g. Found ID Card near Lab 402'
                          : 'e.g. Need help with CSE-321 OS Scheduling Lab'
                      }
                      className="w-full h-11 ax-input rounded-xl px-3.5 text-[13px] font-bold"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 block mb-1">
                      Details
                    </label>
                    <textarea
                      required
                      rows={4}
                      maxLength={4000}
                      value={formContent}
                      onChange={(e) => setFormContent(e.target.value)}
                      placeholder="Write clearly so classmates can help or respond quickly..."
                      className="w-full ax-input rounded-xl p-3.5 text-[13px] font-medium resize-none"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-[#64748B] dark:text-slate-400 block mb-1">
                      Contact / Location Note (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={formContact}
                      onChange={(e) => setFormContact(e.target.value)}
                      placeholder="e.g. Room 304, Sec B or phone/email"
                      className="w-full h-11 ax-input rounded-xl px-3.5 text-[12.5px] font-medium"
                    />
                  </div>

                  {/* Auto-Compressed Photo Uploader */}
                  <div className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-dashed border-[#BFD6FA] dark:border-[#243963] space-y-2.5">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-[12px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1.5">
                        <ImageIcon size={15} />
                        {compressingImage ? 'Optimizing photo...' : 'Attach Photo (Auto-Compressed)'}
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#17264A] text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                        Choose
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          handlePickPhoto(e.target.files?.[0] || null);
                          e.target.value = '';
                        }}
                      />
                    </label>

                    {formImage && (
                      <div className="relative rounded-xl overflow-hidden border border-[#DCE8FA] dark:border-[#1E2E52]">
                        <img
                          src={formImage}
                          alt="Post attachment preview"
                          referrerPolicy="no-referrer"
                          className="w-full max-h-40 object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => setFormImage('')}
                          aria-label="Remove photo"
                          className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-950/75 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submittingPost || compressingImage}
                    className="w-full h-12 rounded-2xl gradient-btn text-white text-[13.5px] font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {submittingPost ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Publishing...</span>
                      </>
                    ) : (
                      <span>{editingPost ? 'Save Changes' : 'Publish to Students Corner'}</span>
                    )}
                  </button>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Facebook-Style Comments Bottom Sheet */}
      <ModalPortal>
        <AnimatePresence>
          {commentPost && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCommentPost(null)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4"
            >
              <motion.div
                initial={prefersReduced ? { opacity: 0 } : { y: '100%' }}
                animate={{ y: 0, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { y: '100%' }}
                transition={
                  prefersReduced
                    ? { duration: 0.14 }
                    : { type: 'spring', stiffness: 330, damping: 32 }
                }
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label="Post comments"
                className="ax-modal-card w-full max-w-[440px] h-[84dvh] md:h-[78dvh] flex flex-col rounded-t-[28px] md:rounded-[28px] overflow-hidden"
              >
                <div className="ax-brand-header px-5 pt-3 pb-3.5 text-white shrink-0">
                  <div className="w-11 h-1.5 bg-white/40 rounded-full mx-auto mb-2.5 md:hidden" />
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[15px] font-extrabold text-white truncate">
                        Comments ({commentPost.commentCount})
                      </h3>
                      <p className="text-[11px] font-medium text-blue-100 truncate">
                        {commentPost.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCommentPost(null)}
                      aria-label="Close comments"
                      className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>

                {/* Comment List */}
                <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-3">
                  {loadingComments ? (
                    <div className="space-y-3">
                      {[1, 2].map((i) => (
                        <div key={i} className="flex gap-2.5">
                          <SkeletonBone className="w-8 h-8 rounded-full shrink-0" />
                          <SkeletonBone className="h-16 flex-1 rounded-2xl" />
                        </div>
                      ))}
                    </div>
                  ) : orderedComments.length === 0 ? (
                    <div className="text-center py-12 space-y-1.5">
                      <MessageCircle size={26} className="mx-auto text-[#94A3B8]" />
                      <p className="text-[13px] font-bold text-[#334155] dark:text-slate-300">
                        No comments yet
                      </p>
                      <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
                        Be the first to answer or share a helpful reply.
                      </p>
                    </div>
                  ) : (
                    orderedComments.map((c) => {
                      const isBest = commentPost.bestCommentId === c.id;
                      const canMarkBest =
                        commentPost.authorId === user?.id || canModerate;
                      const canRemoveComment =
                        c.authorId === user?.id ||
                        commentPost.authorId === user?.id ||
                        canModerate;
                      const cAvatar =
                        c.authorAvatar && isSafeImageUrl(c.authorAvatar)
                          ? c.authorAvatar
                          : '/assets/images/profile.png';

                      return (
                        <div key={c.id} className="flex items-start gap-2.5">
                          <img
                            src={cAvatar}
                            alt={c.authorName}
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-[#DCE8FA] dark:border-[#243963] shrink-0 mt-0.5"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                                c.authorName || 'S'
                              )}&background=1A64F0&color=fff`;
                            }}
                          />
                          <div className="flex-1 min-w-0 space-y-1">
                            <div
                              className={`rounded-2xl px-3.5 py-2.5 border ${
                                isBest
                                  ? 'bg-emerald-50/80 dark:bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/35'
                                  : 'bg-[#F5F8FF] dark:bg-[#131E3A] border-[#E6EEF9] dark:border-[#1E2E52]'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-0.5">
                                <span className="text-[12px] font-extrabold text-[#0F172A] dark:text-white truncate">
                                  {c.authorName}
                                  {c.authorBatch ? ` · B${c.authorBatch}` : ''}
                                </span>
                                {isBest && (
                                  <span className="inline-flex items-center gap-1 text-[10.5px] font-extrabold text-emerald-700 dark:text-emerald-300 shrink-0">
                                    <Award size={12} /> Best Answer
                                  </span>
                                )}
                              </div>
                              <p className="text-[12.5px] font-medium text-[#334155] dark:text-slate-200 leading-relaxed whitespace-pre-line break-words">
                                {c.text}
                              </p>
                            </div>

                            <div className="flex items-center gap-3 px-1.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                              <span>{formatRelativeTime(c.createdAt)}</span>
                              {canMarkBest && (
                                <button
                                  type="button"
                                  onClick={() => handlePickBestAnswer(c.id)}
                                  className="font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {isBest ? 'Unmark Best' : 'Mark Best Answer'}
                                </button>
                              )}
                              {canRemoveComment && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteComment(c)}
                                  className="font-bold text-rose-500 hover:underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Sticky Comment Composer */}
                <form
                  onSubmit={handleSendComment}
                  className="p-3.5 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] border-t border-[#E6EEF9] dark:border-[#1E2E52] flex items-center gap-2 shrink-0 bg-white dark:bg-[#0E172E]"
                >
                  <input
                    type="text"
                    maxLength={1500}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Write a helpful comment..."
                    className="flex-1 h-11 ax-input rounded-full px-4 text-[12.5px] font-medium"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim() || sendingComment}
                    aria-label="Send comment"
                    className="w-11 h-11 rounded-full gradient-btn text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {sendingComment ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Send size={16} />
                    )}
                  </button>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Report Post Modal */}
      <ModalPortal>
        <AnimatePresence>
          {reportTarget && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !submittingReport && setReportTarget(null)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-5"
            >
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-sm rounded-[24px] overflow-hidden"
              >
                <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-[15px] font-extrabold text-white">
                      Report Post
                    </h3>
                    <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                      Moderation Review
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportTarget(null)}
                    aria-label="Close report dialog"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="p-5 space-y-3.5">
                <p className="text-[12px] text-[#64748B] dark:text-slate-400">
                  Flagging &ldquo;{reportTarget.title}&rdquo; for Admin/CR review.
                </p>
                <form onSubmit={handleSubmitReport} className="space-y-3">
                  <textarea
                    required
                    rows={3}
                    maxLength={300}
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Briefly explain why this post is spam, misleading, or inappropriate..."
                    className="w-full ax-input rounded-xl p-3 text-[12.5px] font-medium resize-none"
                  />
                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => setReportTarget(null)}
                      className="flex-1 h-10 rounded-xl bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 text-[12px] font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={submittingReport}
                      className="flex-1 h-10 rounded-xl bg-amber-600 text-white text-[12px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      {submittingReport ? 'Sending...' : 'Submit Report'}
                    </button>
                  </div>
                </form>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Fullscreen Photo Lightbox */}
      <ModalPortal>
        <AnimatePresence>
          {lightboxImage && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLightboxImage(null)}
              className="fixed inset-0 z-[110] bg-slate-950/90 backdrop-blur-md flex flex-col items-center justify-center p-4 gap-3"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="ax-brand-header w-full max-w-md rounded-[18px] px-4 py-2.5 flex items-center justify-between gap-3 text-white shadow-[0_12px_28px_-10px_rgba(26,100,240,0.65)]"
              >
                <span className="text-[13px] font-extrabold truncate">Photo Preview</span>
                <button
                  type="button"
                  onClick={() => setLightboxImage(null)}
                  aria-label="Close photo viewer"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <img
                src={lightboxImage}
                alt="Full view"
                referrerPolicy="no-referrer"
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[78dvh] rounded-2xl object-contain border-2 border-[#60A5FA]/75 shadow-[0_0_32px_rgba(26,100,240,0.45)]"
              />
            </motion.div>
          )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}
