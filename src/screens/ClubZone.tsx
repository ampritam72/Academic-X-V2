/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  Users,
  ChevronRight,
  PlusCircle,
  Star,
  Calendar,
  Trash2,
  MoreVertical,
  X,
  Target,
  History,
  Search,
  GraduationCap,
  UserPlus,
  Check,
  Megaphone,
  ArrowUpDown,
  Pin,
  Briefcase,
} from 'lucide-react';
import { deleteDoc, doc } from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { recordAuditLog } from '../lib/roleService';
import { useAuth } from '../context/AuthContext';
import type { Club, ClubAnnouncement, ClubEvent, ClubFeedPost } from '../types';
import {
  CLUB_CATEGORIES,
  CLUB_EVENT_CATEGORIES,
  INITIAL_CLUBS,
  getClubMeta,
  getEventCountdownBadge,
  isClubLeaderForClub,
  normalizeClubTags,
  sortClubEvents,
  sortClubsList,
  type ClubSortOption,
} from '../utils/clubUtils';
import {
  createClubEventInFirestore,
  createNewClub,
  deleteClubEventInFirestore,
  fetchClubsAndEvents,
  fetchJoinedClubsRecentFbPosts,
  fetchJoinedClubsRecentUpdates,
  saveClubProfile,
  seedStarterClubsToFirestore,
  syncClubsFacebookPostsViaApify,
  toggleClubEventInterestInFirestore,
  toggleClubMembershipInFirestore,
  updateCachedClubs,
  updateCachedEventsMap,
  updateClubEventInFirestore,
  type SaveClubEventInput,
} from '../services/clubService';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';
import { showToast } from '../components/Toast';
import { ModalPortal } from '../components/ModalPortal';
import { ClubDetailView } from '../components/clubs/ClubDetailView';
import { ClubEventCard } from '../components/clubs/ClubEventCard';
import { ClubEventDetailView } from '../components/clubs/ClubEventDetailView';
import { ClubEventFormModal } from '../components/clubs/ClubEventFormModal';
import { ClubCoverGraphic, ClubCrest } from '../components/clubs/ClubVisuals';

interface ClubZoneProps {
  onBack: () => void;
}

const CREATE_CLUB_CATEGORIES = CLUB_CATEGORIES.filter((c) => c !== 'All');

const SORT_OPTIONS: { id: ClubSortOption; label: string }[] = [
  { id: 'popular', label: 'Popular' },
  { id: 'recruiting', label: 'Recruiting' },
  { id: 'active', label: 'Most Active' },
  { id: 'az', label: 'A–Z' },
];

const EVENT_FILTER_CATEGORIES = ['All', ...CLUB_EVENT_CATEGORIES] as const;

export function ClubZone({ onBack: _onBack }: ClubZoneProps) {
  const { hasRole, user, updateProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'My Clubs' | 'All Clubs' | 'Events'>('My Clubs');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedEventCategory, setSelectedEventCategory] = useState<string>('All');
  const [sortBy, setSortBy] = useState<ClubSortOption>('popular');

  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const [selectedClubTargetTab, setSelectedClubTargetTab] = useState<'overview' | 'updates'>('overview');
  const [selectedClubTargetSource, setSelectedClubTargetSource] = useState<'notices' | 'facebook' | undefined>(undefined);
  const [selectedEventRef, setSelectedEventRef] = useState<{ clubId: string; eventId: string } | null>(null);
  const [editingEvent, setEditingEvent] = useState<ClubEvent | null>(null);

  const [myClubIds, setMyClubIds] = useState<string[]>([]);
  const [clubs, setClubs] = useState<Club[]>(INITIAL_CLUBS);
  const [firestoreClubIds, setFirestoreClubIds] = useState<Set<string>>(new Set());
  const [eventsMap, setEventsMap] = useState<Record<string, ClubEvent[]>>({});
  const [joinedUpdates, setJoinedUpdates] = useState<ClubAnnouncement[]>([]);
  const [joinedFbPosts, setJoinedFbPosts] = useState<ClubFeedPost[]>([]);
  const [joiningClubId, setJoiningClubId] = useState<string | null>(null);

  // Admin menu & modals
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);
  const [showAddClubModal, setShowAddClubModal] = useState(false);
  const [showDeleteClubModal, setShowDeleteClubModal] = useState(false);
  const [creatingClub, setCreatingClub] = useState(false);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const autoSeededRef = React.useRef(false);
  const autoSyncedFbBatchRef = React.useRef(false);

  const [newClubForm, setNewClubForm] = useState({
    name: '',
    category: 'Technology',
    description: '',
    tags: '',
  });

  const isAdmin = hasRole('Admin');

  const syncClubsAndEvents = async (forceRefresh = false) => {
    try {
      const snap = await fetchClubsAndEvents(forceRefresh);
      setClubs(snap.clubs);
      setFirestoreClubIds(snap.firestoreIds);
      setEventsMap(snap.eventsMap);
      setCloudLoaded(true);
    } catch {
      // Error already logged by handleFirestoreError in service
    }
  };

  useEffect(() => {
    void syncClubsAndEvents(false);
  }, []);

  // Silently ensure all official starter clubs, CSE ACC rename & official FB URLs exist in Firestore when an Admin opens Club Zone
  useEffect(() => {
    if (!cloudLoaded || !isAdmin || !user?.id || autoSeededRef.current) return;
    const syncFlagKey = 'ax_clubs_official_sync_v4';
    const hasMissingStarter = INITIAL_CLUBS.some((c) => !firestoreClubIds.has(c.id));
    let alreadySyncedThisSession = false;
    try {
      alreadySyncedThisSession = sessionStorage.getItem(syncFlagKey) === '1';
    } catch {}
    if (!hasMissingStarter && alreadySyncedThisSession) return;
    autoSeededRef.current = true;
    void seedStarterClubsToFirestore(user.id, user.fullName || 'Admin')
      .then((updated) => {
        try {
          sessionStorage.setItem(syncFlagKey, '1');
        } catch {}
        if (updated > 0) void syncClubsAndEvents(true);
      })
      .catch(() => {
        // Non-fatal silent background sync
      });
  }, [cloudLoaded, isAdmin, user?.id, user?.fullName, firestoreClubIds]);

  useEffect(() => {
    setMyClubIds(Array.isArray(user?.myClubs) ? user.myClubs : []);
  }, [user?.id, user?.myClubs]);

  // Load recent announcements & cached Facebook posts from joined Firestore clubs for "Latest From Your Clubs"
  useEffect(() => {
    const joinedCloudIds = myClubIds.filter((id) => firestoreClubIds.has(id));
    if (joinedCloudIds.length === 0) {
      setJoinedUpdates([]);
      setJoinedFbPosts([]);
      return;
    }
    let active = true;
    void Promise.all([
      fetchJoinedClubsRecentUpdates(joinedCloudIds),
      fetchJoinedClubsRecentFbPosts(joinedCloudIds, 2),
    ]).then(([notices, fbPosts]) => {
      if (!active) return;
      setJoinedUpdates(notices);
      setJoinedFbPosts(fbPosts);
    });
    return () => {
      active = false;
    };
  }, [myClubIds, firestoreClubIds]);

  // Silent 12-hour batched Apify Facebook sync when an Admin opens Club Zone
  useEffect(() => {
    if (!cloudLoaded || !isAdmin || !user?.id || autoSyncedFbBatchRef.current) return;
    const clubsWithFb = clubs.filter((c) => firestoreClubIds.has(c.id) && Boolean(c.fbPageUrl));
    if (clubsWithFb.length === 0) return;
    autoSyncedFbBatchRef.current = true;
    void syncClubsFacebookPostsViaApify({
      clubs: clubsWithFb,
      mode: 'auto',
      uid: user.id,
    }).then((result) => {
      if (result.savedPosts > 0) {
        const joinedCloudIds = myClubIds.filter((id) => firestoreClubIds.has(id));
        if (joinedCloudIds.length > 0) {
          void fetchJoinedClubsRecentFbPosts(joinedCloudIds, 2).then(setJoinedFbPosts);
        }
      }
    });
  }, [cloudLoaded, isAdmin, user?.id, clubs, firestoreClubIds, myClubIds]);

  const mixedLatestFeed = useMemo(() => {
    type FeedItem =
      | { kind: 'notice'; id: string; clubId: string; clubName: string; label: string; title: string; pinned: boolean; ts: number }
      | { kind: 'fb'; id: string; clubId: string; clubName: string; label: string; title: string; pinned: boolean; ts: number };

    const items: FeedItem[] = [];
    for (const post of joinedUpdates) {
      const ts = typeof post.createdAt?.toMillis === 'function' ? post.createdAt.toMillis() : 0;
      items.push({
        kind: 'notice',
        id: `notice-${post.clubId}-${post.id}`,
        clubId: post.clubId,
        clubName: post.clubName || 'Club Update',
        label: post.category,
        title: post.title,
        pinned: Boolean(post.pinned),
        ts,
      });
    }
    for (const fb of joinedFbPosts) {
      if (!fb.clubId) continue;
      const snippet = (fb.text || '').trim().replace(/\s+/g, ' ');
      items.push({
        kind: 'fb',
        id: `fb-${fb.clubId}-${fb.id}`,
        clubId: fb.clubId,
        clubName: fb.clubName || 'Club Facebook',
        label: 'Facebook',
        title: snippet ? snippet.slice(0, 96) : 'Shared a new photo or update on Facebook',
        pinned: false,
        ts: fb.publishedAtMs || 0,
      });
    }
    return items
      .sort((a, b) => {
        const pinDiff = Number(b.pinned) - Number(a.pinned);
        if (pinDiff !== 0) return pinDiff;
        return b.ts - a.ts;
      })
      .slice(0, 5);
  }, [joinedUpdates, joinedFbPosts]);

  const allEvents = useMemo(() => {
    const merged = new Map<string, ClubEvent>();
    (Object.values(eventsMap) as ClubEvent[][]).forEach((clubEvents) => {
      clubEvents.forEach((ev) => {
        merged.set(`${ev.clubId}_${ev.id}`, ev);
      });
    });
    return Array.from(merged.values());
  }, [eventsMap]);

  const upcomingCountByClub = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const [clubId, list] of Object.entries(eventsMap) as [string, ClubEvent[]][]) {
      const { upcoming } = sortClubEvents(list);
      counts[clubId] = upcoming.length;
    }
    return counts;
  }, [eventsMap]);

  const allUpcomingSorted = useMemo(() => sortClubEvents(allEvents).upcoming, [allEvents]);
  const recruitingClubs = useMemo(() => clubs.filter((c) => c.recruitmentOpen), [clubs]);
  const joinedUpcomingEvents = useMemo(
    () => allUpcomingSorted.filter((ev) => myClubIds.includes(ev.clubId)).slice(0, 3),
    [allUpcomingSorted, myClubIds]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesClubFilters = (club: Club) => {
    const meta = getClubMeta(club);
    if (selectedCategory !== 'All' && meta.category !== selectedCategory) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      club.name.toLowerCase().includes(normalizedQuery) ||
      club.description.toLowerCase().includes(normalizedQuery) ||
      meta.category.toLowerCase().includes(normalizedQuery) ||
      meta.tags.some((t) => t.toLowerCase().includes(normalizedQuery)) ||
      (club.leader?.name || '').toLowerCase().includes(normalizedQuery)
    );
  };

  const matchesEventFilters = (ev: ClubEvent) => {
    if (selectedEventCategory !== 'All' && (ev.category || 'General') !== selectedEventCategory) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      ev.title.toLowerCase().includes(normalizedQuery) ||
      ev.description.toLowerCase().includes(normalizedQuery) ||
      (ev.clubName || '').toLowerCase().includes(normalizedQuery) ||
      (ev.location || '').toLowerCase().includes(normalizedQuery) ||
      (ev.category || '').toLowerCase().includes(normalizedQuery)
    );
  };

  const myClubs = useMemo(
    () => clubs.filter((c) => myClubIds.includes(c.id) && matchesClubFilters(c)),
    [clubs, myClubIds, normalizedQuery, selectedCategory]
  );

  const filteredAllClubs = useMemo(() => {
    const matched = clubs.filter(matchesClubFilters);
    return sortClubsList(matched, sortBy, upcomingCountByClub);
  }, [clubs, normalizedQuery, selectedCategory, sortBy, upcomingCountByClub]);

  const { upcoming: upcomingEvents, previous: previousEvents } = useMemo(() => {
    const filtered = allEvents.filter(matchesEventFilters);
    return sortClubEvents(filtered);
  }, [allEvents, normalizedQuery, selectedEventCategory]);

  // Live selected club & event references
  const selectedClub = useMemo(
    () => (selectedClubId ? clubs.find((c) => c.id === selectedClubId) || null : null),
    [clubs, selectedClubId]
  );

  const selectedEvent = useMemo(() => {
    if (!selectedEventRef) return null;
    const clubList = eventsMap[selectedEventRef.clubId] || [];
    return clubList.find((e) => e.id === selectedEventRef.eventId) || null;
  }, [eventsMap, selectedEventRef]);

  // Handlers
  const handleToggleJoinClub = async (club: Club) => {
    if (!user || joiningClubId) return;
    setJoiningClubId(club.id);
    const joining = !myClubIds.includes(club.id);
    const prevClubIds = [...myClubIds];
    const nextClubIds = joining
      ? Array.from(new Set([...myClubIds, club.id]))
      : myClubIds.filter((cid) => cid !== club.id);

    setMyClubIds(nextClubIds);

    try {
      await updateProfile({ myClubs: nextClubIds });
      const syncResult = await toggleClubMembershipInFirestore({
        clubId: club.id,
        user,
        joining,
        isInFirestore: firestoreClubIds.has(club.id),
      });

      if (syncResult.delta !== 0) {
        setClubs((prev) => {
          const next = prev.map((c) =>
            c.id === club.id
              ? { ...c, memberCount: Math.max(0, (c.memberCount || 0) + syncResult.delta) }
              : c
          );
          void updateCachedClubs(next);
          return next;
        });
      }

      showToast(joining ? `Joined ${club.name}!` : `Left ${club.name}.`, 'success');
    } catch (e) {
      console.error(e);
      setMyClubIds(prevClubIds);
      showToast('Failed to update club membership.', 'error');
    } finally {
      setJoiningClubId(null);
    }
  };

  const handleToggleEventInterested = async (event: ClubEvent) => {
    if (!user?.id) return;
    const prevMap = eventsMap;
    const prevUids = event.interestedUids || [];
    const alreadyInterested = prevUids.includes(user.id);
    const nextUids = alreadyInterested
      ? prevUids.filter((id) => id !== user.id)
      : Array.from(new Set([...prevUids, user.id]));

    const nextMap: Record<string, ClubEvent[]> = {
      ...eventsMap,
      [event.clubId]: (eventsMap[event.clubId] || []).map((ev) =>
        ev.id === event.id ? { ...ev, interestedUids: nextUids } : ev
      ),
    };
    setEventsMap(nextMap);
    void updateCachedEventsMap(nextMap);

    try {
      await toggleClubEventInterestInFirestore(event, user.id);
    } catch {
      setEventsMap(prevMap);
      void updateCachedEventsMap(prevMap);
      showToast('Could not update event interest.', 'error');
    }
  };

  const handleSaveClubProfile = async (club: Club, draft: Partial<Club>) => {
    const updated = await saveClubProfile(club, draft, isAdmin, firestoreClubIds.has(club.id));
    setClubs((prev) => {
      const next = prev.map((c) => (c.id === club.id ? updated : c));
      void updateCachedClubs(next);
      return next;
    });
    setFirestoreClubIds((prev) => {
      const next = new Set(prev);
      next.add(club.id);
      return next;
    });
    showToast('Club profile updated!', 'success');
    void syncClubsAndEvents(true);
  };

  const handleAddClub = async () => {
    if (!isAdmin || !user?.id || creatingClub) return;
    if (!newClubForm.name.trim()) {
      showToast('Please enter a club name.', 'error');
      return;
    }
    setCreatingClub(true);
    try {
      await createNewClub({
        name: newClubForm.name,
        category: newClubForm.category,
        description: newClubForm.description,
        tags: normalizeClubTags(newClubForm.tags),
        actorUid: user.id,
        actorName: user.fullName || 'Admin',
      });
      await syncClubsAndEvents(true);
      setNewClubForm({ name: '', category: 'Technology', description: '', tags: '' });
      setShowAddClubModal(false);
      setIsAdminMenuOpen(false);
      showToast('New club created!', 'success');
    } catch {
      showToast('Could not create club.', 'error');
    } finally {
      setCreatingClub(false);
    }
  };

  const handleDeleteClub = async (id: string) => {
    if (!isAdmin || !user?.id) return;
    try {
      await deleteDoc(doc(db, 'clubs', id));
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName || 'Admin',
        action: 'club_deleted',
        targetType: 'club',
        targetId: id,
      });
      await syncClubsAndEvents(true);
      setIsAdminMenuOpen(false);
      showToast('Club deleted.', 'success');
    } catch (error) {
      handleFirestoreError(error, 'delete', `clubs/${id}`);
      showToast('Could not delete club.', 'error');
    }
  };

  const handleCreateClubEvent = async (club: Club, input: SaveClubEventInput) => {
    if (!user?.id) return;
    const created = await createClubEventInFirestore({
      club,
      isAdmin,
      authorUid: user.id,
      input,
    });
    setEventsMap((prev) => {
      const next = {
        ...prev,
        [club.id]: [created, ...(prev[club.id] || [])],
      };
      void updateCachedEventsMap(next);
      return next;
    });
    setFirestoreClubIds((prev) => {
      const next = new Set(prev);
      next.add(club.id);
      return next;
    });
    showToast('Club event published!', 'success');
  };

  const handleUpdateClubEvent = async (existing: ClubEvent, input: SaveClubEventInput) => {
    const updated = await updateClubEventInFirestore({ existing, input });
    setEventsMap((prev) => {
      const next = {
        ...prev,
        [existing.clubId]: (prev[existing.clubId] || []).map((ev) =>
          ev.id === existing.id ? updated : ev
        ),
      };
      void updateCachedEventsMap(next);
      return next;
    });
    showToast('Event updated!', 'success');
  };

  const handleDeleteClubEvent = async (ev: ClubEvent) => {
    try {
      await deleteClubEventInFirestore(ev.clubId, ev.id);
      setEventsMap((prev) => {
        const next = {
          ...prev,
          [ev.clubId]: (prev[ev.clubId] || []).filter((item) => item.id !== ev.id),
        };
        void updateCachedEventsMap(next);
        return next;
      });
      setSelectedEventRef(null);
      showToast('Event deleted.', 'success');
    } catch {
      showToast('Could not delete event.', 'error');
    }
  };

  // Sub-view 1: Event Detail View
  if (selectedEvent) {
    const parentClub = clubs.find((c) => c.id === selectedEvent.clubId) || null;
    const canManageEvent =
      isAdmin || (isClubLeaderForClub(user, parentClub) && firestoreClubIds.has(selectedEvent.clubId));

    return (
      <>
        <ClubEventDetailView
          event={selectedEvent}
          club={parentClub}
          currentUid={user?.id}
          canManage={canManageEvent}
          onBack={() => setSelectedEventRef(null)}
          onOpenClub={(clubId) => {
            setSelectedClubId(clubId);
            setSelectedEventRef(null);
          }}
          onToggleInterested={handleToggleEventInterested}
          onEdit={(ev) => setEditingEvent(ev)}
          onDelete={handleDeleteClubEvent}
        />

        <ClubEventFormModal
          open={Boolean(editingEvent)}
          editingEvent={editingEvent}
          clubName={parentClub?.name || selectedEvent.clubName}
          onClose={() => setEditingEvent(null)}
          onSubmit={async (input) => {
            if (editingEvent) {
              await handleUpdateClubEvent(editingEvent, input);
            }
          }}
        />
      </>
    );
  }

  // Sub-view 2: Premium Club Detail View
  if (selectedClub) {
    const isInCloud = firestoreClubIds.has(selectedClub.id);
    const canManageClub = isAdmin || (isClubLeaderForClub(user, selectedClub) && isInCloud);
    const clubEvents = eventsMap[selectedClub.id] || [];

    return (
      <ClubDetailView
        club={selectedClub}
        events={clubEvents}
        user={user}
        isJoined={myClubIds.includes(selectedClub.id)}
        isAdmin={isAdmin}
        canManage={canManageClub}
        isInFirestore={isInCloud}
        initialTab={selectedClubTargetTab}
        initialUpdatesSource={selectedClubTargetSource}
        onBack={() => {
          setSelectedClubId(null);
          setSelectedClubTargetTab('overview');
          setSelectedClubTargetSource(undefined);
        }}
        onToggleJoin={handleToggleJoinClub}
        onSaveClub={handleSaveClubProfile}
        onCreateEvent={handleCreateClubEvent}
        onSelectEvent={(ev) => setSelectedEventRef({ clubId: ev.clubId, eventId: ev.id })}
        onToggleEventInterested={handleToggleEventInterested}
      />
    );
  }

  const showSpotlightStrip =
    !normalizedQuery &&
    selectedCategory === 'All' &&
    activeTab !== 'Events' &&
    (allUpcomingSorted.length > 0 || recruitingClubs.length > 0);

  // Main ClubZone Hub
  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors">
      {/* Academic X Brand Sticky Header */}
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 bg-white/15 border border-white/25 rounded-[14px] flex items-center justify-center text-white shrink-0">
              <GraduationCap size={21} strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <h1 className="text-[21px] font-extrabold text-white tracking-tight leading-tight truncate">
                Club Zone
              </h1>
              <p className="text-[12px] font-medium text-blue-100 leading-tight mt-0.5 truncate">
                Connect, collaborate and grow
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsAdminMenuOpen((v) => !v)}
              aria-label="Club admin menu"
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 shrink-0 cursor-pointer ${
                isAdminMenuOpen
                  ? 'bg-white text-[#1A64F0]'
                  : 'bg-white/15 border border-white/25 text-white hover:bg-white/25'
              }`}
            >
              <MoreVertical size={18} />
            </button>
          )}
        </div>
      </header>

      {/* Admin Quick Menu Popup */}
      <AnimatePresence>
        {isAdminMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.92 }}
            className="fixed top-[calc(4.75rem+env(safe-area-inset-top,0px))] right-5 z-50 ax-card p-2 rounded-[18px] flex flex-col min-w-[200px]"
          >
            <button
              type="button"
              onClick={() => {
                setShowAddClubModal(true);
                setIsAdminMenuOpen(false);
              }}
              className="flex items-center gap-2.5 p-3 text-xs font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-xl transition-colors text-left cursor-pointer"
            >
              <PlusCircle size={15} /> Create New Club
            </button>
            <button
              type="button"
              onClick={() => {
                setShowDeleteClubModal(true);
                setIsAdminMenuOpen(false);
              }}
              className="flex items-center gap-2.5 p-3 text-xs font-bold text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors text-left cursor-pointer"
            >
              <Trash2 size={15} /> Delete Club
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Club Modal (Admin) */}
      <ModalPortal>
        <AnimatePresence>
          {showAddClubModal && (
            <div
              onClick={() => !creatingClub && setShowAddClubModal(false)}
              className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm"
            >
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.92, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-sm rounded-[24px] overflow-hidden"
              >
                <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between">
                  <div>
                    <h2 className="text-[15.5px] font-extrabold text-white">Create New Club</h2>
                    <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                      Club Ecosystem Manager
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddClubModal(false)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white cursor-pointer"
                    aria-label="Close"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="p-5 space-y-3.5">
                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                      Club Name *
                    </label>
                    <input
                      autoFocus
                      placeholder="e.g. VU Cybersecurity Club"
                      value={newClubForm.name}
                      onChange={(e) => setNewClubForm((f) => ({ ...f, name: e.target.value }))}
                      className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                    />
                  </div>

                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                      Category
                    </label>
                    <select
                      value={newClubForm.category}
                      onChange={(e) => setNewClubForm((f) => ({ ...f, category: e.target.value }))}
                      className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                    >
                      <option value="Campus Club">Campus Club</option>
                      {CREATE_CLUB_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                      Short Description
                    </label>
                    <textarea
                      placeholder="What is this club all about?"
                      value={newClubForm.description}
                      onChange={(e) => setNewClubForm((f) => ({ ...f, description: e.target.value }))}
                      className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1 h-20"
                    />
                  </div>

                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                      Tags (comma separated)
                    </label>
                    <input
                      placeholder="CTF, Security, Workshops"
                      value={newClubForm.tags}
                      onChange={(e) => setNewClubForm((f) => ({ ...f, tags: e.target.value }))}
                      className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                    />
                  </div>

                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={creatingClub}
                      onClick={() => setShowAddClubModal(false)}
                      className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={creatingClub}
                      onClick={() => void handleAddClub()}
                      className="flex-1 py-3 gradient-btn rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {creatingClub ? 'Creating...' : 'Create Club'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Delete Club Modal (Admin) */}
      <ModalPortal>
        <AnimatePresence>
          {showDeleteClubModal && (
            <div
              onClick={() => setShowDeleteClubModal(false)}
              className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm"
            >
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.92, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="ax-modal-card w-full max-w-sm rounded-[24px] overflow-hidden max-h-[82dvh] flex flex-col"
              >
                <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between shrink-0">
                  <div>
                    <h2 className="text-[15.5px] font-extrabold text-white">Delete Club</h2>
                    <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                      Select a Firestore club to remove
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDeleteClubModal(false)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white cursor-pointer"
                    aria-label="Close"
                  >
                    <X size={15} />
                  </button>
                </div>
                <div className="p-5 flex-1 overflow-y-auto no-scrollbar space-y-4 flex flex-col">
                <div className="space-y-2 overflow-y-auto no-scrollbar flex-1">
                  {clubs.filter((club) => firestoreClubIds.has(club.id)).length === 0 ? (
                    <p className="text-xs text-[#64748B] font-semibold text-center py-6">
                      No Firestore clubs available to delete.
                    </p>
                  ) : (
                    clubs
                      .filter((club) => firestoreClubIds.has(club.id))
                      .map((club) => (
                        <button
                          type="button"
                          key={club.id}
                          onClick={() => {
                            void handleDeleteClub(club.id);
                            setShowDeleteClubModal(false);
                          }}
                          className="w-full flex items-center justify-between p-3.5 bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52] rounded-xl hover:bg-rose-50 hover:text-rose-500 transition-colors text-left cursor-pointer"
                        >
                          <span className="text-xs font-bold pr-2">{club.name}</span>
                          <Trash2 size={15} className="shrink-0" />
                        </button>
                      ))
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowDeleteClubModal(false)}
                  className="w-full py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Close
                </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </ModalPortal>

      {/* Main Content */}
      <main className="flex-1 px-5 pt-4 space-y-4 overflow-y-auto no-scrollbar safe-bottom-scroll">
        {/* 1. Banner */}
        {!searchQuery.trim() && selectedCategory === 'All' && (
          <PageFeatureBanner banner={PAGE_BANNERS.clubs} />
        )}

        {/* 2. 3-Tab Segmented Control: My Clubs, All Clubs, Events */}
        <div className="ax-segment p-1 rounded-2xl grid grid-cols-3 gap-1">
          {(['My Clubs', 'All Clubs', 'Events'] as const).map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`relative py-2 rounded-xl text-[12.5px] font-extrabold transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-[#475569] dark:text-slate-300 hover:text-[#1A64F0] dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="clubZoneTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-[#1A64F0] shadow-xs"
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            );
          })}
        </div>

        {/* 3. Quick 3-Column Overview Strip: Joined, Upcoming, Recruiting */}
        {!normalizedQuery && (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('My Clubs')}
              className={`ax-card rounded-[16px] p-3 text-left transition-all cursor-pointer ${
                activeTab === 'My Clubs' ? 'border-[#1A64F0]/60 bg-[#EBF3FF]/60 dark:bg-[#142240]' : ''
              }`}
            >
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Joined
              </p>
              <p className="text-[18px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] font-mono tabular-nums leading-tight mt-0.5">
                {myClubIds.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('Events')}
              className={`ax-card rounded-[16px] p-3 text-left transition-all cursor-pointer ${
                activeTab === 'Events' ? 'border-[#1A64F0]/60 bg-[#EBF3FF]/60 dark:bg-[#142240]' : ''
              }`}
            >
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Upcoming
              </p>
              <p className="text-[18px] font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums leading-tight mt-0.5">
                {allUpcomingSorted.length}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedCategory('All');
                setSortBy('recruiting');
                setActiveTab('All Clubs');
              }}
              className="ax-card rounded-[16px] p-3 text-left hover:border-[#1A64F0]/50 transition-all cursor-pointer"
            >
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Recruiting
              </p>
              <p className="text-[18px] font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums leading-tight mt-0.5">
                {recruitingClubs.length}
              </p>
            </button>
          </div>
        )}

        {/* Horizontal "Happening Soon & Recruiting" Spotlight Strip */}
        {showSpotlightStrip && (
          <section className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1.5">
                <Target size={13} /> Happening Soon &amp; Recruiting
              </h2>
            </div>

            <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
              {allUpcomingSorted.slice(0, 3).map((ev) => {
                const badge = getEventCountdownBadge(ev.date);
                return (
                  <button
                    key={`spot-ev-${ev.clubId}-${ev.id}`}
                    type="button"
                    onClick={() => setSelectedEventRef({ clubId: ev.clubId, eventId: ev.id })}
                    className="w-[238px] shrink-0 ax-card rounded-[18px] p-3 text-left border-l-4 border-l-[#1A64F0] hover:border-[#1A64F0]/60 transition-colors cursor-pointer flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] truncate">
                        {ev.category || 'Event'}
                      </span>
                      {badge && badge.tone !== 'past' && (
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-md text-[9.5px] font-extrabold font-mono ${
                            badge.tone === 'live'
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]'
                          }`}
                        >
                          {badge.label}
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white line-clamp-1">
                        {ev.title}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                        {ev.clubName} · {ev.location}
                      </p>
                    </div>
                  </button>
                );
              })}

              {recruitingClubs.slice(0, 4).map((club) => (
                <button
                  key={`spot-rec-${club.id}`}
                  type="button"
                  onClick={() => setSelectedClubId(club.id)}
                  className="w-[238px] shrink-0 ax-card rounded-[18px] p-3 text-left border-l-4 border-l-emerald-600 hover:border-emerald-500/60 transition-colors cursor-pointer flex items-center gap-3"
                >
                  <ClubCrest club={club} size="sm" />
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      <Briefcase size={10} /> Recruiting Open
                    </span>
                    <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white truncate mt-0.5">
                      {club.name}
                    </p>
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                      Tap to view &amp; apply in-app
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* 4. Search Bar */}
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search clubs, leaders, events..."
            className="w-full ax-input rounded-2xl py-2.5 pl-10 pr-9 text-[13px] font-medium"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* 5. Horizontal Category Filter Strip (My Clubs & All Clubs) */}
        {activeTab !== 'Events' && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 py-0.5">
            {CLUB_CATEGORIES.map((category) => {
              const active = selectedCategory === category;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSelectedCategory(category)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-xl text-[11.5px] font-extrabold transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#1A64F0] text-white border-[#1A64F0] shadow-sm'
                      : 'bg-white dark:bg-[#0F1B33] text-[#475569] dark:text-slate-300 border-[#DCE8FA] dark:border-[#1D3158] hover:border-[#1A64F0]/50'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>
        )}

        {/* Horizontal Event Category Filter Chips (Events Tab) */}
        {activeTab === 'Events' && (
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 py-0.5">
            {EVENT_FILTER_CATEGORIES.map((cat) => {
              const active = selectedEventCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedEventCategory(cat)}
                  className={`shrink-0 px-3.5 py-1.5 rounded-xl text-[11.5px] font-extrabold transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#1A64F0] text-white border-[#1A64F0] shadow-sm'
                      : 'bg-white dark:bg-[#0F1B33] text-[#475569] dark:text-slate-300 border-[#DCE8FA] dark:border-[#1D3158] hover:border-[#1A64F0]/50'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        <AnimatePresence mode="wait">
          {activeTab === 'My Clubs' && (
            <motion.div
              key="my-clubs-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              {/* Latest From Your Clubs Feed (Club Notices + Cached Facebook Posts) */}
              {!normalizedQuery &&
                selectedCategory === 'All' &&
                (mixedLatestFeed.length > 0 || joinedUpcomingEvents.length > 0) && (
                  <section className="ax-card rounded-[20px] p-4 space-y-3 border-l-4 border-l-[#1A64F0]">
                    <div className="flex items-center justify-between">
                      <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1.5">
                        <Megaphone size={13} /> Latest From Your Clubs
                      </h2>
                      <span className="text-[10.5px] font-bold text-[#64748B] dark:text-slate-400">
                        Live Feed
                      </span>
                    </div>

                    <div className="space-y-2">
                      {joinedUpcomingEvents.slice(0, 2).map((ev) => {
                        const badge = getEventCountdownBadge(ev.date);
                        return (
                          <button
                            key={`feed-ev-${ev.clubId}-${ev.id}`}
                            type="button"
                            onClick={() => setSelectedEventRef({ clubId: ev.clubId, eventId: ev.id })}
                            className="w-full p-2.5 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] hover:border-[#1A64F0]/50 transition-colors flex items-center justify-between gap-2.5 text-left cursor-pointer"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                                <Calendar size={10} />
                                <span className="truncate">{ev.clubName}</span>
                              </div>
                              <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white truncate mt-0.5">
                                {ev.title}
                              </p>
                            </div>
                            {badge && badge.tone !== 'past' && (
                              <span className="shrink-0 px-2 py-0.5 rounded-md bg-[#1A64F0] text-white text-[10px] font-extrabold font-mono">
                                {badge.label}
                              </span>
                            )}
                          </button>
                        );
                      })}

                      {mixedLatestFeed.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedClubTargetTab('updates');
                            setSelectedClubTargetSource(item.kind === 'fb' ? 'facebook' : 'notices');
                            setSelectedClubId(item.clubId);
                          }}
                          className="w-full p-2.5 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] hover:border-[#1A64F0]/50 transition-colors flex items-start justify-between gap-2.5 text-left cursor-pointer"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.pinned && <Pin size={10} className="text-[#1A64F0] shrink-0" />}
                              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] truncate">
                                {item.clubName}
                              </span>
                              <span className="text-[10px] font-bold text-[#64748B] dark:text-slate-400">
                                · {item.label}
                              </span>
                            </div>
                            <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white line-clamp-1 mt-0.5">
                              {item.title}
                            </p>
                          </div>
                          <ChevronRight size={15} className="text-[#94A3B8] shrink-0 mt-1" />
                        </button>
                      ))}
                    </div>
                  </section>
                )}

              {myClubs.length === 0 ? (
                <div className="ax-card rounded-[22px] flex flex-col items-center justify-center py-14 px-6 text-center space-y-4">
                  <div className="w-16 h-16 bg-[#EBF3FF] dark:bg-[#17264A] rounded-2xl flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA]">
                    <Star size={28} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
                      {normalizedQuery || selectedCategory !== 'All'
                        ? 'No matching joined clubs'
                        : 'No Clubs Joined Yet'}
                    </p>
                    <p className="text-[12.5px] text-[#64748B] dark:text-slate-400 font-medium">
                      {normalizedQuery || selectedCategory !== 'All'
                        ? 'Try clearing your filter or explore All Clubs.'
                        : 'Explore campus clubs and join your communities.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('All');
                      setActiveTab('All Clubs');
                    }}
                    className="px-6 py-2.5 gradient-btn rounded-xl text-xs font-bold active:scale-95 transition-transform cursor-pointer"
                  >
                    Explore All Clubs
                  </button>
                </div>
              ) : (
                myClubs.map((club) => (
                  <ClubCard
                    key={club.id}
                    club={club}
                    isJoined={true}
                    joinBusy={joiningClubId === club.id}
                    upcomingEventCount={upcomingCountByClub[club.id] || 0}
                    onClick={() => setSelectedClubId(club.id)}
                    onQuickToggleJoin={() => void handleToggleJoinClub(club)}
                  />
                ))
              )}
            </motion.div>
          )}

          {activeTab === 'All Clubs' && (
            <motion.div
              key="all-clubs-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              {/* Smart Sort Bar */}
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 inline-flex items-center gap-1 shrink-0">
                  <ArrowUpDown size={12} className="text-[#1A64F0]" /> Sort
                </span>
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {SORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSortBy(opt.id)}
                      className={`shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                        sortBy === opt.id
                          ? 'bg-[#1A64F0] text-white'
                          : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {filteredAllClubs.length === 0 ? (
                <div className="ax-card rounded-[22px] py-12 px-6 text-center space-y-2">
                  <p className="text-sm font-extrabold text-[#0F172A] dark:text-white">
                    No clubs match this filter
                  </p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400">
                    Try another keyword or reset the category filter.
                  </p>
                  {selectedCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('All')}
                      className="mt-2 px-4 py-2 rounded-xl bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-xs font-bold cursor-pointer"
                    >
                      Show All Categories
                    </button>
                  )}
                </div>
              ) : (
                filteredAllClubs.map((club) => (
                  <ClubCard
                    key={club.id}
                    club={club}
                    isJoined={myClubIds.includes(club.id)}
                    joinBusy={joiningClubId === club.id}
                    upcomingEventCount={upcomingCountByClub[club.id] || 0}
                    onClick={() => setSelectedClubId(club.id)}
                    onQuickToggleJoin={() => void handleToggleJoinClub(club)}
                  />
                ))
              )}
            </motion.div>
          )}

          {activeTab === 'Events' && (
            <motion.div
              key="events-tab"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-6"
            >
              <section>
                <div className="flex items-center justify-between mb-3 px-1">
                  <h3 className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider flex items-center gap-1.5">
                    <Target size={13} /> Upcoming Events ({upcomingEvents.length})
                  </h3>
                  {selectedEventCategory !== 'All' && (
                    <button
                      type="button"
                      onClick={() => setSelectedEventCategory('All')}
                      className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                    >
                      Reset Filter
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {upcomingEvents.length > 0 ? (
                    upcomingEvents.map((event) => (
                      <ClubEventCard
                        key={`${event.clubId}_${event.id}`}
                        event={event}
                        currentUid={user?.id}
                        onClick={() => setSelectedEventRef({ clubId: event.clubId, eventId: event.id })}
                        onToggleInterested={handleToggleEventInterested}
                      />
                    ))
                  ) : (
                    <div className="ax-card rounded-[18px] p-6 text-center space-y-1">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                        {selectedEventCategory !== 'All'
                          ? `No upcoming ${selectedEventCategory.toLowerCase()} events right now`
                          : 'No upcoming club events scheduled right now'}
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                        Open any club profile to see announcements or publish events if you are a Club Leader.
                      </p>
                    </div>
                  )}
                </div>
              </section>

              <section>
                <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider mb-3 flex items-center gap-1.5 px-1">
                  <History size={14} className="text-[#1A64F0]" /> Previous Events ({previousEvents.length})
                </h3>
                <div className="space-y-3">
                  {previousEvents.length > 0 ? (
                    previousEvents.map((event) => (
                      <ClubEventCard
                        key={`${event.clubId}_${event.id}`}
                        event={event}
                        currentUid={user?.id}
                        minimal
                        onClick={() => setSelectedEventRef({ clubId: event.clubId, eventId: event.id })}
                      />
                    ))
                  ) : (
                    <div className="ax-card rounded-[18px] p-5 text-center text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      No past events recorded yet.
                    </div>
                  )}
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

function ClubCard({
  club,
  isJoined,
  joinBusy,
  upcomingEventCount,
  onClick,
  onQuickToggleJoin,
}: {
  club: Club;
  isJoined: boolean;
  joinBusy: boolean;
  upcomingEventCount: number;
  onClick: () => void;
  onQuickToggleJoin: () => void;
  key?: React.Key;
}) {
  const prefersReduced = useReducedMotion();
  const meta = getClubMeta(club);
  const memberCount = Math.max(club.memberCount || 0, isJoined ? 1 : 0);

  return (
    <motion.div
      layout={!prefersReduced}
      whileHover={prefersReduced ? undefined : { y: -2 }}
      whileTap={prefersReduced ? undefined : { scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      onClick={onClick}
      className="ax-card clay-hover rounded-[22px] flex flex-col cursor-pointer overflow-hidden relative"
    >
      {/* Architectural Cover Banner */}
      <div className="h-[112px] w-full relative overflow-hidden">
        <ClubCoverGraphic club={club} className="w-full h-full" />

        {/* Left Status Indicators */}
        <div className="absolute top-3 left-3 flex items-center gap-1.5 z-10">
          {club.recruitmentOpen && (
            <span className="px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-wider shadow-sm">
              Recruiting
            </span>
          )}
          {upcomingEventCount > 0 && (
            <span className="px-2 py-0.5 rounded-lg bg-[#1A64F0] text-white text-[10px] font-extrabold shadow-sm inline-flex items-center gap-1">
              <Calendar size={10} /> {upcomingEventCount} Event{upcomingEventCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* Top-right Quick Join / Joined Button */}
        <button
          type="button"
          disabled={joinBusy}
          onClick={(e) => {
            e.stopPropagation();
            onQuickToggleJoin();
          }}
          className={`absolute top-3 right-3 z-10 px-2.5 py-1 rounded-lg text-[10.5px] font-extrabold shadow-sm inline-flex items-center gap-1 transition-all active:scale-95 cursor-pointer disabled:opacity-60 ${
            isJoined
              ? 'bg-white/95 dark:bg-[#0D162D]/95 text-[#1A64F0] dark:text-[#60A5FA]'
              : 'bg-[#1A64F0] text-white hover:bg-[#134AC0]'
          }`}
        >
          {isJoined ? (
            <>
              <Check size={11} strokeWidth={3} className="text-emerald-500" />
              <span>Joined</span>
            </>
          ) : (
            <>
              <UserPlus size={11} />
              <span>{joinBusy ? '...' : 'Join'}</span>
            </>
          )}
        </button>
      </div>

      {/* Card Body with Floating Crest */}
      <div className="px-4 pb-4 pt-3 relative">
        <div className="flex items-start gap-3">
          <ClubCrest
            club={club}
            size="md"
            className="-mt-9 shadow-[0_6px_18px_rgba(15,23,42,0.16)] relative z-10"
          />

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-extrabold text-[#0F172A] dark:text-white text-[15px] tracking-tight truncate">
                {club.name}
              </h4>
              <ChevronRight size={17} className="text-[#94A3B8] shrink-0" />
            </div>
            <p className="text-[#64748B] dark:text-slate-400 text-[11.5px] font-semibold mt-0.5 truncate">
              {meta.category}
              {club.leader?.name ? ` · ${club.leader.name}` : ''}
            </p>
          </div>
        </div>

        {/* 1-Line Club Description */}
        {club.description && (
          <p className="text-[12px] text-[#475569] dark:text-slate-300 font-medium line-clamp-1 mt-2.5">
            {club.description}
          </p>
        )}

        {/* Footer Meta + Tags */}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 pt-2.5 border-t border-[#EDF3FC] dark:border-[#1B2A4A]">
          <div className="flex flex-wrap items-center gap-1.5">
            {meta.tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[10.5px] font-bold"
              >
                {tag}
              </span>
            ))}
          </div>

          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#64748B] dark:text-slate-400 font-mono tabular-nums shrink-0">
            <Users size={12} className="text-[#1A64F0]" />
            {memberCount} {memberCount === 1 ? 'member' : 'members'}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
