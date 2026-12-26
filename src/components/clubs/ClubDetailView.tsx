/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  BadgeCheck,
  Users,
  Calendar,
  Megaphone,
  UserPlus,
  Check,
  Edit3,
  Share2,
  ExternalLink,
  Globe,
  Mail,
  MessageSquare,
  PlusCircle,
  Pin,
  Trash2,
  Star,
  User,
  History,
  Building2,
  Camera,
  Download,
  Search,
  X,
  Briefcase,
  CheckCircle2,
  XCircle,
  Clock,
  Maximize2,
  RefreshCw,
} from 'lucide-react';
import type {
  Club,
  ClubAnnouncement,
  ClubAnnouncementCategory,
  ClubApplication,
  ClubEvent,
  ClubFbSyncMeta,
  ClubFeedPost,
  ClubGalleryPhoto,
  ClubGalleryTag,
  ClubMember,
  ClubReactionKey,
  UserProfile,
} from '../../types';
import { buildMembersCsv, getClubMeta, sortClubEvents } from '../../utils/clubUtils';
import {
  addClubGalleryPhoto,
  createClubAnnouncement,
  deleteClubAnnouncement,
  deleteClubGalleryPhoto,
  FB_AUTO_SYNC_COOLDOWN_MS,
  fetchClubAnnouncements,
  fetchClubApplications,
  fetchClubFbPosts,
  fetchClubFbSyncMeta,
  fetchClubGallery,
  fetchClubMembers,
  fetchMyClubApplication,
  reviewClubApplication,
  submitClubApplication,
  syncClubsFacebookPostsViaApify,
  toggleAnnouncementReactionInFirestore,
  updateClubAnnouncement,
  withdrawClubApplication,
  type SaveClubEventInput,
} from '../../services/clubService';
import { ClubEventCard } from './ClubEventCard';
import { ClubEditorModal, type ClubEditorTab } from './ClubEditorModal';
import { ClubEventFormModal } from './ClubEventFormModal';
import { ClubAnnouncementModal } from './ClubAnnouncementModal';
import { ClubApplicationModal } from './ClubApplicationModal';
import { ClubGalleryModal } from './ClubGalleryModal';
import { ClubFeedCard, ClubFeedListSkeleton } from '../ClubFeedCard';
import {
  ClubCoverGraphic,
  ClubCrest,
  ImageLightboxModal,
  type LightboxImageItem,
} from './ClubVisuals';
import { showToast } from '../Toast';
import { copyTextToClipboard } from '../../utils/clipboard';

type DetailTab = 'overview' | 'updates' | 'events' | 'people';

interface ClubDetailViewProps {
  club: Club;
  events: ClubEvent[];
  user: UserProfile | null;
  isJoined: boolean;
  isAdmin: boolean;
  canManage: boolean;
  isInFirestore: boolean;
  initialTab?: DetailTab;
  initialUpdatesSource?: 'notices' | 'facebook';
  onBack: () => void;
  onToggleJoin: (club: Club) => Promise<void>;
  onSaveClub: (club: Club, draft: Partial<Club>) => Promise<void>;
  onCreateEvent: (club: Club, input: SaveClubEventInput) => Promise<void>;
  onSelectEvent: (event: ClubEvent) => void;
  onToggleEventInterested: (event: ClubEvent) => void;
}

const REACTION_OPTIONS: { key: ClubReactionKey; emoji: string; label: string }[] = [
  { key: 'thumbsUp', emoji: '👍', label: 'Like' },
  { key: 'fire', emoji: '🔥', label: 'Fire' },
  { key: 'celebrate', emoji: '🎉', label: 'Celebrate' },
];

function formatAnnouncementDate(raw: any): string {
  if (!raw) return 'Just now';
  const d = typeof raw?.toDate === 'function' ? raw.toDate() : new Date(raw);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function ClubDetailView({
  club,
  events,
  user,
  isJoined,
  isAdmin,
  canManage,
  isInFirestore,
  initialTab = 'overview',
  initialUpdatesSource,
  onBack,
  onToggleJoin,
  onSaveClub,
  onCreateEvent,
  onSelectEvent,
  onToggleEventInterested,
}: ClubDetailViewProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [updatesSource, setUpdatesSource] = useState<'notices' | 'facebook'>(
    initialUpdatesSource || 'notices'
  );
  const [autoPickedSourceClubId, setAutoPickedSourceClubId] = useState<string | null>(
    initialUpdatesSource ? club.id : null
  );
  const [members, setMembers] = useState<ClubMember[]>([]);
  const [announcements, setAnnouncements] = useState<ClubAnnouncement[]>([]);
  const [fbPosts, setFbPosts] = useState<ClubFeedPost[]>([]);
  const [fbSyncMeta, setFbSyncMeta] = useState<ClubFbSyncMeta | null>(null);
  const [syncingFb, setSyncingFb] = useState(false);
  const [fbSyncNotice, setFbSyncNotice] = useState<string | null>(null);
  const [autoSyncedFbClubId, setAutoSyncedFbClubId] = useState<string | null>(null);
  const [gallery, setGallery] = useState<ClubGalleryPhoto[]>([]);
  const [myApplication, setMyApplication] = useState<ClubApplication | null>(null);
  const [applications, setApplications] = useState<ClubApplication[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(false);

  const [joinBusy, setJoinBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const [reviewingUid, setReviewingUid] = useState<string | null>(null);

  // Modals & Lightbox
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorInitialTab, setEditorInitialTab] = useState<ClubEditorTab>('info');
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [applicationModalOpen, setApplicationModalOpen] = useState(false);
  const [galleryModalOpen, setGalleryModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<ClubAnnouncement | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);
  const [confirmDeletePhotoId, setConfirmDeletePhotoId] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<LightboxImageItem | null>(null);

  const meta = useMemo(() => getClubMeta(club), [club]);
  const { upcoming: upcomingEvents, previous: previousEvents } = useMemo(
    () => sortClubEvents(events),
    [events]
  );

  useEffect(() => {
    setConfirmLeave(false);
    setActiveTab(initialTab || 'overview');
    setUpdatesSource(initialUpdatesSource || 'notices');
    setAutoPickedSourceClubId(initialUpdatesSource ? club.id : null);
    setAutoSyncedFbClubId(null);
    setFbSyncNotice(null);
    setMemberSearch('');
  }, [club.id, initialTab, initialUpdatesSource]);

  // If a club has no internal notices yet but has a public Facebook page, default to showing its live Facebook feed
  useEffect(() => {
    if (loadingFeed || autoPickedSourceClubId === club.id) return;
    if (!club.fbPageUrl) {
      setUpdatesSource('notices');
      setAutoPickedSourceClubId(club.id);
      return;
    }
    if (announcements.length === 0) {
      setUpdatesSource('facebook');
    }
    setAutoPickedSourceClubId(club.id);
  }, [loadingFeed, club.id, club.fbPageUrl, announcements.length, autoPickedSourceClubId]);

  useEffect(() => {
    if (!isInFirestore) {
      setMembers([]);
      setAnnouncements([]);
      setFbPosts([]);
      setFbSyncMeta(null);
      setGallery([]);
      setMyApplication(null);
      setApplications([]);
      return;
    }
    let active = true;
    setLoadingFeed(true);
    Promise.all([
      fetchClubMembers(club.id),
      fetchClubAnnouncements(club.id),
      fetchClubGallery(club.id),
      fetchClubFbPosts(club.id, 15),
      fetchClubFbSyncMeta(club.id),
      user?.id ? fetchMyClubApplication(club.id, user.id) : Promise.resolve(null),
      canManage ? fetchClubApplications(club.id) : Promise.resolve([]),
    ])
      .then(([mList, aList, gList, fbList, fbMeta, myApp, allApps]) => {
        if (!active) return;
        setMembers(mList);
        setAnnouncements(aList);
        setGallery(gList);
        setFbPosts(fbList);
        setFbSyncMeta(fbMeta);
        setMyApplication(myApp);
        setApplications(allApps);
      })
      .finally(() => {
        if (active) setLoadingFeed(false);
      });
    return () => {
      active = false;
    };
  }, [club.id, isInFirestore, user?.id, canManage]);

  const formatLastSyncedLabel = (ms?: number) => {
    if (!ms || ms <= 0) return 'Never synced';
    const diffMs = Date.now() - ms;
    const mins = Math.floor(diffMs / 60_000);
    if (mins < 1) return 'Synced just now';
    if (mins < 60) return `Synced ${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `Synced ${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `Synced ${days}d ago`;
  };

  const handleSyncFacebookNow = async (mode: 'auto' | 'manual') => {
    if (!isAdmin || !isInFirestore || !club.fbPageUrl || !user?.id || syncingFb) return;
    setSyncingFb(true);
    if (mode === 'manual') setFbSyncNotice(null);

    try {
      const result = await syncClubsFacebookPostsViaApify({
        clubs: [club],
        mode,
        uid: user.id,
      });

      if (result.errorCode === 'APIFY_NOT_CONFIGURED') {
        if (mode === 'manual') {
          setFbSyncNotice('Add APIFY_API_TOKEN in server environment settings to enable live Facebook syncing.');
          showToast('Apify API token is not configured yet.', 'info');
        }
        return;
      }

      if (result.errorCode && result.errorMessage) {
        if (mode === 'manual') {
          setFbSyncNotice(result.errorMessage);
          showToast(result.errorMessage, 'error');
        }
        return;
      }

      if (result.syncedClubs === 0 && result.skippedCooldown > 0) {
        if (mode === 'manual') {
          const waitMins = result.nextSyncAtMs
            ? Math.max(1, Math.ceil((result.nextSyncAtMs - Date.now()) / 60_000))
            : 30;
          const msg = `Cooldown active to protect Apify credits. Try again in ${waitMins} min.`;
          setFbSyncNotice(msg);
          showToast(msg, 'info');
        }
        return;
      }

      const [freshPosts, freshMeta] = await Promise.all([
        fetchClubFbPosts(club.id, 15),
        fetchClubFbSyncMeta(club.id),
      ]);
      setFbPosts(freshPosts);
      setFbSyncMeta(freshMeta);
      setFbSyncNotice(null);
      if (mode === 'manual') {
        showToast(
          result.savedPosts > 0
            ? `Synced ${result.savedPosts} Facebook post${result.savedPosts === 1 ? '' : 's'}!`
            : 'Checked Facebook — no new posts right now.',
          'success'
        );
      }
    } finally {
      setSyncingFb(false);
    }
  };

  // Silent 12-hour background auto-sync when an Admin views a club with a public Facebook page
  useEffect(() => {
    if (
      loadingFeed ||
      !isAdmin ||
      !isInFirestore ||
      !club.fbPageUrl ||
      !user?.id ||
      autoSyncedFbClubId === club.id ||
      activeTab !== 'updates'
    ) {
      return;
    }
    const lastMs = fbSyncMeta?.lastSyncedAtMs || 0;
    const isDue = lastMs === 0 || Date.now() - lastMs >= FB_AUTO_SYNC_COOLDOWN_MS;
    setAutoSyncedFbClubId(club.id);
    if (isDue) {
      void handleSyncFacebookNow('auto');
    }
  }, [loadingFeed, isAdmin, isInFirestore, club.id, club.fbPageUrl, user?.id, fbSyncMeta, activeTab, autoSyncedFbClubId]);

  const liveMemberCount = Math.max(club.memberCount || 0, members.length, isJoined ? 1 : 0);

  const pendingApplicationsCount = useMemo(
    () => applications.filter((a) => a.status === 'pending').length,
    [applications]
  );

  const sortedApplications = useMemo(() => {
    const rank: Record<string, number> = { pending: 0, approved: 1, rejected: 2 };
    return [...applications].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9));
  }, [applications]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return members;
    return members.filter(
      (m) =>
        (m.fullName || '').toLowerCase().includes(q) ||
        (m.studentId || '').toLowerCase().includes(q) ||
        (m.batch || '').toLowerCase().includes(q) ||
        (m.semester || '').toLowerCase().includes(q)
    );
  }, [members, memberSearch]);

  const handleJoinAction = async () => {
    if (joinBusy) return;
    if (isJoined && !confirmLeave) {
      setConfirmLeave(true);
      setTimeout(() => setConfirmLeave(false), 4500);
      return;
    }
    setJoinBusy(true);
    try {
      await onToggleJoin(club);
      setConfirmLeave(false);
      if (isInFirestore) {
        const refreshed = await fetchClubMembers(club.id);
        setMembers(refreshed);
      }
    } finally {
      setJoinBusy(false);
    }
  };

  const handleShareClub = async () => {
    const text = `${club.name} — Varendra University\n${club.description}${
      club.fbPageUrl ? `\nFacebook: ${club.fbPageUrl}` : ''
    }${club.websiteUrl ? `\nWebsite: ${club.websiteUrl}` : ''}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: club.name, text });
        return;
      } catch {
        // Fall through to clipboard
      }
    }
    const ok = await copyTextToClipboard(text);
    if (ok) showToast('Club info copied to clipboard!', 'success');
  };

  const handleSaveAnnouncement = async (input: {
    title: string;
    content: string;
    category: ClubAnnouncementCategory;
    imageUrl?: string;
    linkUrl?: string;
    pinned?: boolean;
  }) => {
    if (!user?.id) return;
    if (editingPost) {
      const updated = await updateClubAnnouncement({
        clubId: club.id,
        postId: editingPost.id,
        existing: editingPost,
        patch: input,
      });
      setAnnouncements((prev) =>
        prev
          .map((p) => (p.id === updated.id ? updated : p))
          .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      );
      showToast('Club update saved!', 'success');
    } else {
      const created = await createClubAnnouncement({
        club,
        isAdmin,
        title: input.title,
        content: input.content,
        category: input.category,
        imageUrl: input.imageUrl,
        linkUrl: input.linkUrl,
        pinned: input.pinned,
        authorUid: user.id,
        authorName: user.fullName || 'Club Leader',
        authorRole: isAdmin ? 'Admin' : club.leader?.role || 'Club Leader',
      });
      setAnnouncements((prev) =>
        [created, ...prev].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      );
      showToast('Club update published!', 'success');
    }
    setEditingPost(null);
  };

  const handleTogglePin = async (post: ClubAnnouncement) => {
    try {
      const updated = await updateClubAnnouncement({
        clubId: club.id,
        postId: post.id,
        existing: post,
        patch: { pinned: !post.pinned },
      });
      setAnnouncements((prev) =>
        prev
          .map((p) => (p.id === updated.id ? updated : p))
          .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      );
      showToast(updated.pinned ? 'Update pinned to top.' : 'Update unpinned.', 'success');
    } catch {
      showToast('Could not update pin state.', 'error');
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (confirmDeletePostId !== postId) {
      setConfirmDeletePostId(postId);
      setTimeout(() => setConfirmDeletePostId((curr) => (curr === postId ? null : curr)), 4000);
      return;
    }
    try {
      await deleteClubAnnouncement(club.id, postId);
      setAnnouncements((prev) => prev.filter((p) => p.id !== postId));
      setConfirmDeletePostId(null);
      showToast('Club update deleted.', 'success');
    } catch {
      showToast('Could not delete club update.', 'error');
    }
  };

  const handleToggleReaction = async (post: ClubAnnouncement, reactionKey: ClubReactionKey) => {
    if (!user?.id) return;
    const prevList = announcements;
    const prevReactions = {
      thumbsUp: [...(post.reactions?.thumbsUp || [])],
      fire: [...(post.reactions?.fire || [])],
      celebrate: [...(post.reactions?.celebrate || [])],
    };
    const bucket = prevReactions[reactionKey];
    const reacted = bucket.includes(user.id);
    const optimisticReactions = {
      ...prevReactions,
      [reactionKey]: reacted
        ? bucket.filter((id) => id !== user.id)
        : Array.from(new Set([...bucket, user.id])),
    };

    setAnnouncements((curr) =>
      curr.map((item) => (item.id === post.id ? { ...item, reactions: optimisticReactions } : item))
    );

    try {
      await toggleAnnouncementReactionInFirestore({
        clubId: club.id,
        postId: post.id,
        existingReactions: post.reactions,
        reactionKey,
        uid: user.id,
      });
    } catch {
      setAnnouncements(prevList);
      showToast('Could not save reaction.', 'error');
    }
  };

  const handleAddGalleryPhoto = async (input: {
    imageUrl: string;
    caption: string;
    tag: ClubGalleryTag;
  }) => {
    if (!user?.id) return;
    const created = await addClubGalleryPhoto({
      club,
      isAdmin,
      imageUrl: input.imageUrl,
      caption: input.caption,
      tag: input.tag,
      authorUid: user.id,
      authorName: user.fullName || 'Club Leader',
    });
    setGallery((prev) => [created, ...prev]);
    showToast('Photo added to Club Highlights!', 'success');
  };

  const handleDeleteGalleryPhoto = async (photoId: string) => {
    if (confirmDeletePhotoId !== photoId) {
      setConfirmDeletePhotoId(photoId);
      setTimeout(() => setConfirmDeletePhotoId((curr) => (curr === photoId ? null : curr)), 4000);
      return;
    }
    try {
      await deleteClubGalleryPhoto(club.id, photoId);
      setGallery((prev) => prev.filter((p) => p.id !== photoId));
      setConfirmDeletePhotoId(null);
      showToast('Highlight photo removed.', 'success');
    } catch {
      showToast('Could not remove photo.', 'error');
    }
  };

  const handleSubmitApplication = async (input: {
    preferredRole: string;
    skills: string;
    motivation: string;
    portfolioUrl: string;
  }) => {
    if (!user?.id) return;
    const isUpdate = Boolean(myApplication && myApplication.status === 'pending');
    const saved = await submitClubApplication({
      club,
      user,
      preferredRole: input.preferredRole,
      skills: input.skills,
      motivation: input.motivation,
      portfolioUrl: input.portfolioUrl,
      isUpdate,
    });
    setMyApplication(saved);
    if (canManage) {
      setApplications((prev) => [saved, ...prev.filter((a) => a.uid !== saved.uid)]);
    }
    showToast(isUpdate ? 'Application updated!' : 'Application submitted to club leaders!', 'success');
  };

  const handleWithdrawApplication = async () => {
    if (!user?.id) return;
    await withdrawClubApplication(club.id, user.id);
    setMyApplication(null);
    if (canManage) {
      setApplications((prev) => prev.filter((a) => a.uid !== user.id));
    }
    showToast('Application withdrawn.', 'success');
  };

  const handleReviewApplication = async (
    applicantUid: string,
    status: 'approved' | 'rejected'
  ) => {
    if (!user?.id || reviewingUid) return;
    setReviewingUid(applicantUid);
    try {
      await reviewClubApplication({
        clubId: club.id,
        applicantUid,
        status,
        reviewerName: user.fullName || 'Club Leader',
      });
      setApplications((prev) =>
        prev.map((app) =>
          app.uid === applicantUid
            ? { ...app, status, reviewedBy: user.fullName || 'Club Leader' }
            : app
        )
      );
      if (applicantUid === user.id) {
        setMyApplication((prev) => (prev ? { ...prev, status } : prev));
      }
      showToast(status === 'approved' ? 'Applicant approved!' : 'Application declined.', 'success');
    } catch {
      showToast('Could not update application status.', 'error');
    } finally {
      setReviewingUid(null);
    }
  };

  const handleExportMembersCsv = () => {
    const list = filteredMembers.length > 0 ? filteredMembers : members;
    if (list.length === 0) return;
    const csv = buildMembersCsv(club.name, list);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const safeFileName = club.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 48);
    a.href = url;
    a.download = `${safeFileName || 'club'}-members.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Exported ${list.length} member${list.length === 1 ? '' : 's'} to CSV.`, 'success');
  };

  const openEditor = (tab: ClubEditorTab = 'info') => {
    setEditorInitialTab(tab);
    setEditorOpen(true);
  };

  const primaryExternalUrl = club.fbPageUrl || club.websiteUrl || club.communityLinkUrl || '';
  const primaryExternalLabel = club.fbPageUrl
    ? 'Facebook'
    : club.websiteUrl
    ? 'Website'
    : 'Community';

  const hasOfficialLinks = Boolean(
    club.fbPageUrl || club.websiteUrl || club.communityLinkUrl || club.contactEmail
  );

  const subTabs: { id: DetailTab; label: string; count?: number; highlight?: boolean }[] = [
    { id: 'overview', label: 'Overview' },
    { id: 'updates', label: 'Updates', count: announcements.length || undefined },
    { id: 'events', label: 'Events', count: events.length || undefined },
    {
      id: 'people',
      label: 'People',
      count: canManage && pendingApplicationsCount > 0 ? pendingApplicationsCount : undefined,
      highlight: canManage && pendingApplicationsCount > 0,
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-[#F5F8FF] dark:bg-[#070D1F] flex flex-col transition-colors">
      {/* Architectural Cover Banner (Tap-to-Zoom when photo exists) */}
      <div className="relative h-44 sm:h-48 shrink-0">
        <ClubCoverGraphic
          club={club}
          className="w-full h-full"
          onZoom={(url) =>
            setLightboxImage({
              url,
              title: club.name,
              caption: club.description,
              tag: meta.category,
            })
          }
        />

        {/* Top Floating Controls */}
        <div className="absolute top-[calc(0.9rem+env(safe-area-inset-top,0px))] inset-x-5 flex items-center justify-between z-10 pointer-events-none">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Club Zone"
            className="pointer-events-auto w-10 h-10 rounded-full bg-slate-950/45 border border-white/25 text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>

          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={handleShareClub}
              aria-label="Share club"
              className="w-10 h-10 rounded-full bg-slate-950/45 border border-white/25 text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
            >
              <Share2 size={16} />
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => openEditor('info')}
                aria-label="Edit club profile"
                className="h-10 px-3.5 rounded-full bg-white text-[#1A64F0] font-extrabold text-xs flex items-center gap-1.5 shadow-md active:scale-95 transition-transform cursor-pointer"
              >
                <Edit3 size={14} />
                <span>Edit</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Profile Sheet */}
      <div className="flex-1 -mt-6 rounded-t-[26px] bg-[#F5F8FF] dark:bg-[#070D1F] relative z-10 px-5 pb-8 safe-bottom-scroll">
        {/* Club Profile Header Card */}
        <div className="ax-card rounded-[22px] px-4 pb-4 pt-3 -mt-2 mb-4">
          {/* Crest + Badges Row */}
          <div className="flex items-end justify-between gap-3 -mt-10 mb-3">
            <ClubCrest
              club={club}
              size="lg"
              className="shadow-[0_8px_22px_rgba(15,23,42,0.16)]"
            />

            <div className="flex flex-wrap items-center justify-end gap-1.5 pb-0.5">
              {club.recruitmentOpen && (
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[10.5px] font-extrabold uppercase tracking-wider">
                  Recruiting
                </span>
              )}
              <span className="px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[10.5px] font-extrabold">
                {meta.category}
              </span>
            </div>
          </div>

          {/* Club Title & Verified Line */}
          <div className="space-y-1">
            <h1 className="text-[19px] font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-snug">
              {club.name}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] font-semibold text-[#64748B] dark:text-slate-400">
              <span className="inline-flex items-center gap-1 text-[#1A64F0] dark:text-[#60A5FA] font-bold">
                <BadgeCheck size={14} /> Official VU Club
              </span>
              {club.foundedYear && (
                <>
                  <span>·</span>
                  <span>Est. {club.foundedYear}</span>
                </>
              )}
            </div>
            <p className="text-[12.5px] text-[#475569] dark:text-slate-300 leading-relaxed pt-1">
              {club.description}
            </p>
          </div>

          {/* 3-Column Live Stats Strip */}
          <div className="grid grid-cols-3 gap-2 mt-4 p-2.5 rounded-[16px] bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158]">
            <button
              type="button"
              onClick={() => setActiveTab('people')}
              className="flex flex-col items-center py-1 rounded-xl hover:bg-white/70 dark:hover:bg-[#142240] transition-colors cursor-pointer"
            >
              <span className="text-[16px] font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums">
                {liveMemberCount}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Members
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('events')}
              className="flex flex-col items-center py-1 rounded-xl border-x border-[#DCE8FA] dark:border-[#1D3158] hover:bg-white/70 dark:hover:bg-[#142240] transition-colors cursor-pointer"
            >
              <span className="text-[16px] font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums">
                {events.length}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Events
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('updates')}
              className="flex flex-col items-center py-1 rounded-xl hover:bg-white/70 dark:hover:bg-[#142240] transition-colors cursor-pointer"
            >
              <span className="text-[16px] font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums">
                {announcements.length}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Updates
              </span>
            </button>
          </div>

          {/* Clean Action Bar */}
          <div className="flex items-center gap-2 mt-3.5">
            <button
              type="button"
              disabled={joinBusy}
              onClick={handleJoinAction}
              className={`flex-1 h-11 rounded-[14px] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all active:scale-95 cursor-pointer ${
                confirmLeave
                  ? 'bg-rose-600 text-white shadow-sm'
                  : isJoined
                  ? 'bg-[#EBF3FF] dark:bg-[#17264A] border border-[#BFD7FC] dark:border-[#243963] text-[#1A64F0] dark:text-[#60A5FA]'
                  : 'gradient-btn'
              }`}
            >
              {confirmLeave ? (
                <span>Tap again to leave</span>
              ) : isJoined ? (
                <>
                  <Check size={15} strokeWidth={2.75} />
                  <span>Joined</span>
                </>
              ) : (
                <>
                  <UserPlus size={15} />
                  <span>{joinBusy ? 'Joining...' : 'Join Club'}</span>
                </>
              )}
            </button>

            {confirmLeave && (
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="h-11 px-3.5 rounded-[14px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            )}

            {!confirmLeave && primaryExternalUrl && (
              <a
                href={primaryExternalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 px-4 rounded-[14px] ax-card border-[#C8DCFB] dark:border-[#1D3158] text-[#1A64F0] dark:text-[#60A5FA] text-xs font-extrabold flex items-center gap-1.5 hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] transition-colors shrink-0"
              >
                <span>{primaryExternalLabel}</span>
                <ExternalLink size={13} />
              </a>
            )}
          </div>
        </div>

        {/* 4-Sub-Tab Bar */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-[16px] bg-white dark:bg-[#0F1B33] border border-[#DCE8FA] dark:border-[#1D3158] mb-4">
          {subTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 rounded-[12px] text-[11.5px] font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  active
                    ? 'bg-[#1A64F0] text-white shadow-sm'
                    : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span
                    className={`text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded-md ${
                      active
                        ? 'bg-white/20 text-white'
                        : tab.highlight
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Sub-Tab Panels */}
        <AnimatePresence mode="wait">
          {activeTab === 'overview' && (
            <motion.div
              key="tab-overview"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-4"
            >
              {/* In-App Recruitment & Application Status Card */}
              {(club.recruitmentOpen || myApplication) && (
                <section className="ax-card rounded-[20px] p-4 border-l-4 border-l-[#1A64F0] space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                          {club.recruitmentOpen ? 'Recruitment Open' : 'Club Application'}
                        </p>
                        {myApplication && (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                              myApplication.status === 'approved'
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : myApplication.status === 'rejected'
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {myApplication.status === 'approved' ? (
                              <>
                                <CheckCircle2 size={10} /> Approved
                              </>
                            ) : myApplication.status === 'rejected' ? (
                              <>
                                <XCircle size={10} /> Not Selected
                              </>
                            ) : (
                              <>
                                <Clock size={10} /> Pending Review
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white mt-1">
                        {myApplication
                          ? `Applied for ${myApplication.preferredRole}`
                          : 'Apply to join the club team'}
                      </h3>
                      <p className="text-[12px] text-[#64748B] dark:text-slate-400 mt-0.5">
                        {myApplication
                          ? myApplication.status === 'approved'
                            ? 'Congratulations! Club leaders approved your recruitment application.'
                            : myApplication.status === 'rejected'
                            ? 'Thank you for applying. Keep participating in upcoming club events.'
                            : 'Your application is with the club leadership. You can edit or withdraw while pending.'
                          : `Submit your preferred track, skills, and short intro directly inside Academic X.`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isInFirestore && user?.id && (!myApplication || myApplication.status === 'pending') && (
                      <button
                        type="button"
                        onClick={() => setApplicationModalOpen(true)}
                        className="px-4 py-2 gradient-btn rounded-xl text-[11.5px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Briefcase size={13} />
                        <span>{myApplication ? 'Edit Application' : 'Apply In-App'}</span>
                      </button>
                    )}

                    {club.recruitmentUrl && (
                      <a
                        href={club.recruitmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3.5 py-2 rounded-xl bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[11.5px] font-extrabold inline-flex items-center gap-1"
                      >
                        External Form <ExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </section>
              )}

              {/* About Club */}
              <section className="ax-card rounded-[20px] p-4 space-y-3">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  About Club
                </h2>
                <p className="text-[13.5px] text-[#334155] dark:text-slate-200 leading-relaxed whitespace-pre-line font-medium">
                  {club.about || club.description}
                </p>
                {meta.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {meta.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </section>

              {/* Next Upcoming Event Spotlight */}
              {upcomingEvents.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                      <Calendar size={13} className="text-[#1A64F0]" /> Next Upcoming Event
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('events')}
                      className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                    >
                      View all ({events.length}) →
                    </button>
                  </div>
                  <ClubEventCard
                    event={upcomingEvents[0]}
                    currentUid={user?.id}
                    onClick={() => onSelectEvent(upcomingEvents[0])}
                    onToggleInterested={onToggleEventInterested}
                  />
                </section>
              )}

              {/* Club Highlights / Photo Gallery */}
              {(gallery.length > 0 || canManage) && (
                <section className="ax-card rounded-[20px] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                      <Camera size={13} className="text-[#1A64F0]" /> Club Highlights
                      {gallery.length > 0 && (
                        <span className="font-mono text-[#1A64F0] dark:text-[#60A5FA]">
                          ({gallery.length})
                        </span>
                      )}
                    </h2>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setGalleryModalOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-extrabold cursor-pointer"
                      >
                        <PlusCircle size={12} /> Add Photo
                      </button>
                    )}
                  </div>

                  {gallery.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#C8DCFB] dark:border-[#1D3158] bg-[#F5F8FF] dark:bg-[#0D162D] p-5 text-center space-y-1">
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                        Showcase your club moments
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        Upload photos from workshops, contests, or team events to bring this profile to life.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      {gallery.map((photo) => (
                        <div
                          key={photo.id}
                          onClick={() =>
                            setLightboxImage({
                              url: photo.imageUrl,
                              title: club.name,
                              caption: photo.caption,
                              tag: photo.tag,
                            })
                          }
                          className="group relative aspect-[4/3] rounded-[16px] overflow-hidden border border-[#DCE8FA] dark:border-[#1D3158] bg-slate-100 dark:bg-[#0D162D] cursor-zoom-in"
                        >
                          <img
                            src={photo.imageUrl}
                            alt={photo.caption}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent p-2.5 pt-6">
                            <p className="text-[11px] font-bold text-white line-clamp-1 leading-snug">
                              {photo.caption}
                            </p>
                          </div>

                          {photo.tag && (
                            <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-slate-950/65 text-white text-[9.5px] font-extrabold uppercase tracking-wider">
                              {photo.tag}
                            </span>
                          )}

                          {canManage && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteGalleryPhoto(photo.id);
                              }}
                              aria-label="Delete highlight photo"
                              className={`absolute top-2 right-2 h-7 px-2 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                                confirmDeletePhotoId === photo.id
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-slate-950/65 text-white hover:bg-rose-600'
                              }`}
                            >
                              <Trash2 size={11} />
                              {confirmDeletePhotoId === photo.id && <span>Confirm</span>}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Official Links & Campus Info */}
              <section className="ax-card rounded-[20px] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                    Official Channels &amp; Info
                  </h2>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEditor('links')}
                      className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                    >
                      Manage links
                    </button>
                  )}
                </div>

                {hasOfficialLinks ? (
                  <div className="space-y-2">
                    {club.fbPageUrl && (
                      <a
                        href={club.fbPageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] hover:border-[#1A64F0]/50 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 text-xs font-bold text-[#0F172A] dark:text-white">
                          <Globe size={15} className="text-[#1A64F0]" /> Official Facebook Page
                        </span>
                        <ExternalLink size={14} className="text-[#64748B]" />
                      </a>
                    )}
                    {club.websiteUrl && (
                      <a
                        href={club.websiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] hover:border-[#1A64F0]/50 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 text-xs font-bold text-[#0F172A] dark:text-white">
                          <Globe size={15} className="text-[#1A64F0]" /> Club Website / Portal
                        </span>
                        <ExternalLink size={14} className="text-[#64748B]" />
                      </a>
                    )}
                    {club.communityLinkUrl && (
                      <a
                        href={club.communityLinkUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-between p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] hover:border-[#1A64F0]/50 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 text-xs font-bold text-[#0F172A] dark:text-white">
                          <MessageSquare size={15} className="text-[#1A64F0]" /> Student Community Group
                        </span>
                        <ExternalLink size={14} className="text-[#64748B]" />
                      </a>
                    )}
                    {club.contactEmail && (
                      <a
                        href={`mailto:${club.contactEmail}`}
                        className="flex items-center justify-between p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] hover:border-[#1A64F0]/50 transition-colors"
                      >
                        <span className="flex items-center gap-2.5 text-xs font-bold text-[#0F172A] dark:text-white truncate">
                          <Mail size={15} className="text-[#1A64F0] shrink-0" />
                          <span className="truncate">{club.contactEmail}</span>
                        </span>
                        <ExternalLink size={14} className="text-[#64748B] shrink-0" />
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158]">
                    <div className="w-9 h-9 rounded-lg bg-[#1A64F0] text-white flex items-center justify-center shrink-0 clay-icon-well">
                      <Building2 size={17} />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                        Varendra University · Campus Organization
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        {club.foundedYear ? `Active since ${club.foundedYear}` : 'Department of CSE Affiliated Club'}
                      </p>
                    </div>
                  </div>
                )}
              </section>
            </motion.div>
          )}

          {activeTab === 'updates' && (
            <motion.div
              key="tab-updates"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2 px-1 flex-wrap">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                  <Megaphone size={13} className="text-[#1A64F0]" /> Club Updates &amp; Notices
                </h2>
                <div className="flex items-center gap-2">
                  {canManage && !club.fbPageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditorInitialTab('links');
                        setEditorOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-extrabold cursor-pointer active:scale-95"
                    >
                      <Globe size={12} /> Link FB Page
                    </button>
                  )}
                  {canManage && updatesSource === 'notices' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPost(null);
                        setAnnouncementModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1A64F0] text-white text-[11px] font-extrabold cursor-pointer active:scale-95"
                    >
                      <PlusCircle size={13} /> Post Update
                    </button>
                  )}
                </div>
              </div>

              {club.fbPageUrl && (
                <div
                  role="tablist"
                  aria-label="Club updates source"
                  className="grid grid-cols-2 gap-1.5 p-1 rounded-[14px] bg-[#EBF3FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158]"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={updatesSource === 'notices'}
                    onClick={() => setUpdatesSource('notices')}
                    className={`py-2 px-3 rounded-[10px] text-[12px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      updatesSource === 'notices'
                        ? 'bg-[#1A64F0] text-white shadow-sm'
                        : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    <Megaphone size={13} />
                    <span>Club Notices</span>
                    {announcements.length > 0 && (
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          updatesSource === 'notices' ? 'text-white/90' : 'text-[#64748B] dark:text-slate-400'
                        }`}
                      >
                        {announcements.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={updatesSource === 'facebook'}
                    onClick={() => setUpdatesSource('facebook')}
                    className={`py-2 px-3 rounded-[10px] text-[12px] font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      updatesSource === 'facebook'
                        ? 'bg-[#1A64F0] text-white shadow-sm'
                        : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                    }`}
                  >
                    <Globe size={13} />
                    <span>Facebook Feed</span>
                    {fbPosts.length > 0 && (
                      <span
                        className={`text-[10px] font-mono tabular-nums ${
                          updatesSource === 'facebook' ? 'text-white/90' : 'text-[#64748B] dark:text-slate-400'
                        }`}
                      >
                        {fbPosts.length}
                      </span>
                    )}
                  </button>
                </div>
              )}

              {club.fbPageUrl && updatesSource === 'facebook' ? (
                <div className="space-y-3.5">
                  {/* Compact Facebook Feed Control Header */}
                  <div className="ax-card rounded-[16px] px-3.5 py-2.5 flex items-center justify-between gap-2 flex-wrap">
                    <div className="min-w-0">
                      <p className="text-[11.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                        {isAdmin ? 'Cached Official Page Posts' : 'Official Facebook Page Posts'}
                      </p>
                      <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                        {isAdmin
                          ? `${formatLastSyncedLabel(fbSyncMeta?.lastSyncedAtMs)} · Auto-checks every 12h`
                          : formatLastSyncedLabel(fbSyncMeta?.lastSyncedAtMs)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isAdmin && isInFirestore && (
                        <button
                          type="button"
                          disabled={syncingFb}
                          onClick={() => void handleSyncFacebookNow('manual')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EBF3FF] dark:bg-[#17264A] border border-[#DCE8FA] dark:border-[#233554] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-extrabold cursor-pointer active:scale-95 disabled:opacity-60"
                        >
                          <RefreshCw size={12} className={syncingFb ? 'animate-spin' : ''} />
                          <span>{syncingFb ? 'Syncing...' : 'Sync Now'}</span>
                        </button>
                      )}
                      <a
                        href={club.fbPageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1A64F0] hover:bg-[#1554D1] text-white text-[11px] font-extrabold whitespace-nowrap"
                      >
                        <span>Open Page</span>
                        <ExternalLink size={11} />
                      </a>
                    </div>
                  </div>

                  {fbSyncNotice && isAdmin && (
                    <div className="rounded-[14px] px-3.5 py-2.5 bg-[#EBF3FF] dark:bg-[#101E3A] border border-[#1A64F0]/25 text-[11.5px] font-semibold text-[#1E3A8A] dark:text-[#93C5FD]">
                      {fbSyncNotice}
                    </div>
                  )}

                  {loadingFeed || (syncingFb && fbPosts.length === 0) ? (
                    <ClubFeedListSkeleton count={2} />
                  ) : fbPosts.length === 0 ? (
                    <div className="ax-card rounded-[20px] p-7 text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-[#1A64F0] text-white flex items-center justify-center mx-auto clay-icon-well">
                        <Globe size={22} />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                          No Cached Facebook Posts Yet
                        </p>
                        <p className="text-xs text-[#64748B] dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                          {isAdmin
                            ? 'Tap Sync Now to fetch the latest 10 public posts via Apify and cache them in Academic X.'
                            : 'Public posts from this club page will appear here once updated by an admin.'}
                        </p>
                      </div>
                      <div className="flex items-center justify-center gap-2 flex-wrap">
                        {isAdmin && isInFirestore && (
                          <button
                            type="button"
                            disabled={syncingFb}
                            onClick={() => void handleSyncFacebookNow('manual')}
                            className="gradient-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold cursor-pointer disabled:opacity-60"
                          >
                            <RefreshCw size={13} className={syncingFb ? 'animate-spin' : ''} />
                            {syncingFb ? 'Syncing...' : 'Sync Posts Now'}
                          </button>
                        )}
                        <a
                          href={club.fbPageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-xs font-extrabold"
                        >
                          Open on Facebook <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {fbPosts.map((fbPost) => (
                        <ClubFeedCard
                          key={fbPost.id}
                          post={{
                            ...fbPost,
                            clubName: fbPost.clubName || club.name,
                            clubLogoUrl: fbPost.clubLogoUrl || club.logoUrl,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              ) : loadingFeed ? (
                <div className="ax-card rounded-[20px] p-6 text-center text-xs font-semibold text-[#64748B]">
                  Loading club updates...
                </div>
              ) : announcements.length === 0 ? (
                <div className="ax-card rounded-[20px] p-8 text-center space-y-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#1A64F0] text-white flex items-center justify-center mx-auto clay-icon-well">
                    <Megaphone size={22} />
                  </div>
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">No Club Updates Yet</p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 max-w-xs mx-auto">
                    Announcements, recruitment drives, and workshop recaps posted by club leaders will appear here.
                  </p>
                </div>
              ) : (
                announcements.map((post) => (
                  <article
                    key={post.id}
                    className={`ax-card rounded-[20px] p-4 space-y-2.5 ${
                      post.pinned ? 'border-[#1A64F0]/45' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        {post.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1A64F0] text-white text-[10px] font-extrabold uppercase tracking-wider">
                            <Pin size={10} /> Pinned
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[10px] font-extrabold uppercase tracking-wider">
                          {post.category}
                        </span>
                        <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
                          {formatAnnouncementDate(post.createdAt)}
                        </span>
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleTogglePin(post)}
                            title={post.pinned ? 'Unpin' : 'Pin to top'}
                            className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer ${
                              post.pinned
                                ? 'bg-[#1A64F0] text-white'
                                : 'bg-[#EDF3FC] dark:bg-[#17264A] text-[#64748B]'
                            }`}
                          >
                            <Pin size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPost(post);
                              setAnnouncementModalOpen(true);
                            }}
                            title="Edit update"
                            className="w-7 h-7 rounded-lg bg-[#EDF3FC] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center cursor-pointer"
                          >
                            <Edit3 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeletePost(post.id)}
                            title="Delete update"
                            className={`h-7 px-2 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                              confirmDeletePostId === post.id
                                ? 'bg-rose-600 text-white'
                                : 'bg-rose-50 dark:bg-rose-950/30 text-rose-500'
                            }`}
                          >
                            <Trash2 size={12} />
                            {confirmDeletePostId === post.id && <span>Confirm</span>}
                          </button>
                        </div>
                      )}
                    </div>

                    <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                      {post.title}
                    </h3>

                    <p className="text-[13px] text-[#334155] dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {post.content}
                    </p>

                    {post.imageUrl && (
                      <div
                        onClick={() =>
                          setLightboxImage({
                            url: post.imageUrl!,
                            title: post.title,
                            caption: `${club.name} · ${formatAnnouncementDate(post.createdAt)}`,
                            tag: post.category,
                          })
                        }
                        className="relative rounded-2xl overflow-hidden border border-[#DCE8FA] dark:border-[#1D3158] max-h-56 cursor-zoom-in group"
                      >
                        <img
                          src={post.imageUrl}
                          alt={post.title}
                          className="w-full h-full object-cover"
                          referrerPolicy="no-referrer"
                        />
                        <span className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-slate-950/60 text-white flex items-center justify-center opacity-80 group-hover:opacity-100">
                          <Maximize2 size={12} />
                        </span>
                      </div>
                    )}

                    {/* Quick Reactions Row */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EDF3FC] dark:border-[#1B2A4A] flex-wrap">
                      <div className="flex items-center gap-1.5">
                        {REACTION_OPTIONS.map((rx) => {
                          const list = post.reactions?.[rx.key] || [];
                          const active = Boolean(user?.id && list.includes(user.id));
                          return (
                            <button
                              key={rx.key}
                              type="button"
                              aria-label={`${rx.label} (${list.length})`}
                              onClick={() => void handleToggleReaction(post, rx.key)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all active:scale-95 cursor-pointer border ${
                                active
                                  ? 'bg-[#1A64F0] border-[#1A64F0] text-white shadow-sm'
                                  : 'bg-[#F5F8FF] dark:bg-[#0D162D] border-[#DCE8FA] dark:border-[#1D3158] text-[#475569] dark:text-slate-300 hover:border-[#1A64F0]/50'
                              }`}
                            >
                              <span>{rx.emoji}</span>
                              {list.length > 0 && (
                                <span className="font-mono tabular-nums">{list.length}</span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {post.linkUrl && (
                        <a
                          href={post.linkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA]"
                        >
                          Open Link <ExternalLink size={11} />
                        </a>
                      )}
                    </div>

                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                      Posted by <span className="font-bold text-[#0F172A] dark:text-slate-200">{post.authorName}</span>
                      {post.authorRole ? ` · ${post.authorRole}` : ''}
                    </p>
                  </article>
                ))
              )}
            </motion.div>
          )}

          {activeTab === 'events' && (
            <motion.div
              key="tab-events"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              <section className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                    <Calendar size={13} className="text-[#1A64F0]" /> Upcoming Events ({upcomingEvents.length})
                  </h2>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setEventModalOpen(true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#1A64F0] text-white text-[11px] font-extrabold cursor-pointer active:scale-95"
                    >
                      <PlusCircle size={13} /> Add Event
                    </button>
                  )}
                </div>

                {upcomingEvents.length > 0 ? (
                  upcomingEvents.map((ev) => (
                    <ClubEventCard
                      key={ev.id}
                      event={ev}
                      currentUid={user?.id}
                      onClick={() => onSelectEvent(ev)}
                      onToggleInterested={onToggleEventInterested}
                    />
                  ))
                ) : (
                  <div className="ax-card rounded-[20px] p-6 text-center space-y-1.5">
                    <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">No Upcoming Events</p>
                    <p className="text-xs text-[#64748B] dark:text-slate-400">
                      Check back soon for workshops, seminars, or contests from {club.name}.
                    </p>
                  </div>
                )}
              </section>

              {previousEvents.length > 0 && (
                <section className="space-y-3">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5 px-1">
                    <History size={13} className="text-[#1A64F0]" /> Past Events ({previousEvents.length})
                  </h2>
                  {previousEvents.map((ev) => (
                    <ClubEventCard
                      key={ev.id}
                      event={ev}
                      currentUid={user?.id}
                      minimal
                      onClick={() => onSelectEvent(ev)}
                    />
                  ))}
                </section>
              )}
            </motion.div>
          )}

          {activeTab === 'people' && (
            <motion.div
              key="tab-people"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              {/* Recruitment Applications Review Panel (Admin / Club Leader) */}
              {canManage && (applications.length > 0 || club.recruitmentOpen) && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1.5">
                      <Briefcase size={13} /> Recruitment Applications ({applications.length})
                    </h2>
                    {pendingApplicationsCount > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-extrabold font-mono">
                        {pendingApplicationsCount} pending
                      </span>
                    )}
                  </div>

                  {sortedApplications.length === 0 ? (
                    <div className="ax-card rounded-[18px] p-4 text-center text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      No in-app recruitment applications submitted yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {sortedApplications.map((app) => (
                        <div
                          key={app.uid}
                          className="ax-card rounded-[18px] p-3.5 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-10 h-10 rounded-xl bg-[#1A64F0] text-white font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0 clay-icon-well">
                                {app.avatarUrl ? (
                                  <img src={app.avatarUrl} alt={app.fullName} className="w-full h-full object-cover" />
                                ) : (
                                  (app.fullName || 'S').slice(0, 2).toUpperCase()
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate">
                                  {app.fullName}
                                </p>
                                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                                  {[
                                    app.studentId ? `ID ${app.studentId}` : '',
                                    app.batch ? `Batch ${app.batch}` : '',
                                    app.semester ? `Sem ${app.semester}` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || 'VU Student'}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`shrink-0 px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                                app.status === 'approved'
                                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : app.status === 'rejected'
                                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {app.status}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2.5 py-0.5 rounded-lg bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[10.5px] font-extrabold">
                              {app.preferredRole}
                            </span>
                            {app.skills && (
                              <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate max-w-full">
                                Skills: {app.skills}
                              </span>
                            )}
                          </div>

                          <p className="text-[12px] text-[#334155] dark:text-slate-200 leading-relaxed whitespace-pre-line bg-[#F5F8FF] dark:bg-[#0D162D] rounded-xl p-2.5 border border-[#E6EEF9] dark:border-[#1D3158]">
                            {app.motivation}
                          </p>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            {app.portfolioUrl ? (
                              <a
                                href={app.portfolioUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA]"
                              >
                                Portfolio <ExternalLink size={11} />
                              </a>
                            ) : (
                              <span className="text-[10.5px] text-[#64748B] dark:text-slate-400">
                                Applied {formatAnnouncementDate(app.createdAt)}
                              </span>
                            )}

                            <div className="flex items-center gap-1.5">
                              {app.status !== 'approved' && (
                                <button
                                  type="button"
                                  disabled={reviewingUid === app.uid}
                                  onClick={() => void handleReviewApplication(app.uid, 'approved')}
                                  className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer active:scale-95 disabled:opacity-60"
                                >
                                  <Check size={12} /> Approve
                                </button>
                              )}
                              {app.status !== 'rejected' && (
                                <button
                                  type="button"
                                  disabled={reviewingUid === app.uid}
                                  onClick={() => void handleReviewApplication(app.uid, 'rejected')}
                                  className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 text-[11px] font-extrabold cursor-pointer active:scale-95 disabled:opacity-60"
                                >
                                  Decline
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}

              {/* Faculty Mentor & Primary Leader */}
              <section className="space-y-2.5">
                <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 px-1">
                  Faculty Mentor &amp; Leadership
                </h2>

                <div className="ax-card p-3.5 rounded-[18px] flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-[14px] bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 text-amber-600 dark:text-amber-400 flex items-center justify-center overflow-hidden shrink-0">
                    {club.mentor?.imageUrl ? (
                      <img src={club.mentor.imageUrl} alt="Mentor" className="w-full h-full object-cover" />
                    ) : (
                      <User size={21} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                      {club.mentor?.designation || 'Club Mentor'}
                    </p>
                    <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white truncate">
                      {club.mentor?.name || 'Faculty Advisor'}
                    </h3>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                      Varendra University Faculty
                    </p>
                  </div>
                </div>

                <div className="ax-card p-3.5 rounded-[18px] flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-[14px] bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] text-white flex items-center justify-center overflow-hidden shrink-0 clay-icon-well">
                    {club.leader?.imageUrl ? (
                      <img src={club.leader.imageUrl} alt="Club Leader" className="w-full h-full object-cover" />
                    ) : (
                      <Star size={21} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                      {club.leader?.role || 'President'}
                    </p>
                    <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white truncate">
                      {club.leader?.name || 'Club Lead'}
                    </h3>
                    <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                      {club.leaderUid || club.leader?.leaderUid ? 'Verified Student Manager · VU' : 'Student Lead · VU'}
                    </p>
                  </div>
                </div>
              </section>

              {/* Executive Committee */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                    Executive Committee ({club.committee?.length || 0})
                  </h2>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openEditor('committee')}
                      className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                    >
                      + Manage Team
                    </button>
                  )}
                </div>

                {Array.isArray(club.committee) && club.committee.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {club.committee.map((cm, idx) => (
                      <div key={`${cm.name}-${idx}`} className="ax-card p-3 rounded-[16px] flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#1A64F0] text-white font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0 clay-icon-well">
                          {cm.imageUrl ? (
                            <img src={cm.imageUrl} alt={cm.name} className="w-full h-full object-cover" />
                          ) : (
                            cm.name.slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] truncate">
                            {cm.role}
                          </p>
                          <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate">
                            {cm.name}
                          </p>
                          {cm.batch && (
                            <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400">
                              Batch {cm.batch}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="ax-card rounded-[18px] p-4 text-center text-xs font-semibold text-[#64748B] dark:text-slate-400">
                    Executive committee roster has not been added yet.
                  </div>
                )}
              </section>

              {/* Live Members Directory + Search + CSV Export */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                    <Users size={13} className="text-[#1A64F0]" /> Club Members ({liveMemberCount})
                  </h2>

                  {canManage && members.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportMembersCsv}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-extrabold cursor-pointer active:scale-95"
                    >
                      <Download size={12} /> Export CSV
                    </button>
                  )}
                </div>

                {members.length > 0 && (
                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                    />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search members by name, ID, batch, semester..."
                      className="w-full ax-input py-2.5 pl-9 pr-8 rounded-xl text-xs font-medium"
                    />
                    {memberSearch && (
                      <button
                        type="button"
                        onClick={() => setMemberSearch('')}
                        aria-label="Clear member search"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                )}

                {loadingFeed ? (
                  <div className="ax-card rounded-[18px] p-5 text-center text-xs font-semibold text-[#64748B]">
                    Loading members...
                  </div>
                ) : members.length === 0 ? (
                  <div className="ax-card rounded-[18px] p-5 text-center space-y-1">
                    <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                      {isJoined ? 'You are a member of this club!' : 'Be the first student to join!'}
                    </p>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                      Joined members appear here automatically in real time.
                    </p>
                  </div>
                ) : filteredMembers.length === 0 ? (
                  <div className="ax-card rounded-[18px] p-5 text-center text-xs font-semibold text-[#64748B] dark:text-slate-400">
                    No members match "{memberSearch}".
                  </div>
                ) : (
                  <div className="ax-card rounded-[20px] divide-y divide-[#EDF3FC] dark:divide-[#1B2A4A] overflow-hidden">
                    {filteredMembers.map((member) => (
                      <div key={member.uid} className="p-3.5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] font-extrabold text-xs flex items-center justify-center overflow-hidden shrink-0">
                          {member.avatarUrl ? (
                            <img src={member.avatarUrl} alt={member.fullName} className="w-full h-full object-cover" />
                          ) : (
                            (member.fullName || 'S').slice(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate">
                            {member.fullName}
                            {member.uid === user?.id && (
                              <span className="ml-1.5 text-[10px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">(You)</span>
                            )}
                          </p>
                          <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate">
                            {[
                              member.batch ? `Batch ${member.batch}` : '',
                              member.semester ? `Sem ${member.semester}` : '',
                              member.studentId || '',
                            ]
                              .filter(Boolean)
                              .join(' · ') || 'Varendra University Student'}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Modals */}
      <ClubEditorModal
        open={editorOpen}
        club={club}
        isAdmin={isAdmin}
        initialTab={editorInitialTab}
        onClose={() => setEditorOpen(false)}
        onSave={async (draft) => {
          await onSaveClub(club, draft);
        }}
      />

      <ClubEventFormModal
        open={eventModalOpen}
        clubName={club.name}
        onClose={() => setEventModalOpen(false)}
        onSubmit={async (input) => {
          await onCreateEvent(club, input);
        }}
      />

      <ClubAnnouncementModal
        open={announcementModalOpen}
        editingPost={editingPost}
        clubName={club.name}
        onClose={() => {
          setAnnouncementModalOpen(false);
          setEditingPost(null);
        }}
        onSubmit={handleSaveAnnouncement}
      />

      <ClubApplicationModal
        open={applicationModalOpen}
        club={club}
        user={user}
        existingApplication={myApplication}
        onClose={() => setApplicationModalOpen(false)}
        onSubmit={handleSubmitApplication}
        onWithdraw={handleWithdrawApplication}
      />

      <ClubGalleryModal
        open={galleryModalOpen}
        clubName={club.name}
        onClose={() => setGalleryModalOpen(false)}
        onSubmit={handleAddGalleryPhoto}
      />

      <ImageLightboxModal image={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
}
