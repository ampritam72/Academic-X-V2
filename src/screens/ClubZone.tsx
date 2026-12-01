/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence, useScroll, useTransform, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  Users,
  ChevronRight,
  PlusCircle,
  User,
  Star,
  Calendar,
  MapPin,
  Edit3,
  Trash2,
  MoreVertical,
  X,
  Target,
  Upload,
  History,
  Search,
  GraduationCap,
} from 'lucide-react';
import React, { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Club, ClubEvent } from '../types';
import { getDhakaNowParts, isSafeImageUrl } from '../utils/academicUtils';
import {
  collection,
  getDocs,
  query,
  limit,
  addDoc,
  doc,
  deleteDoc,
  setDoc,
  updateDoc,
  arrayUnion,
  arrayRemove,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { getCacheData, setCacheData } from '../lib/cacheDB';
import { recordAuditLog } from '../lib/roleService';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { showToast } from '../components/Toast';
import { AnimatedCheckmark } from '../components/InteractivePrimitives';

interface ClubMeta {
  category: string;
  tags: string[];
  bannerGradient: string;
}

const CLUB_METADATA: Record<string, ClubMeta> = {
  '1': {
    category: 'Technology',
    tags: ['Web Dev', 'Full-Stack', 'Projects'],
    bannerGradient: 'from-[#1D4ED8] via-[#2563EB] to-[#0EA5E9]',
  },
  '2': {
    category: 'Sports & Fitness',
    tags: ['Football', 'Cricket', 'Tournament'],
    bannerGradient: 'from-[#047857] via-[#10B981] to-[#0D9488]',
  },
  '3': {
    category: 'Robotics & AI',
    tags: ['Hardware', 'AI', 'Automation'],
    bannerGradient: 'from-[#B45309] via-[#D97706] to-[#F59E0B]',
  },
  '4': {
    category: 'Community',
    tags: ['Volunteering', 'Education', 'Social'],
    bannerGradient: 'from-[#BE123C] via-[#E11D48] to-[#FB7185]',
  },
  '5': {
    category: 'Competitive Coding',
    tags: ['Algorithms', 'ICPC', 'Workshops'],
    bannerGradient: 'from-[#1E3A8A] via-[#1A64F0] to-[#3B82F6]',
  },
  '6': {
    category: 'Research',
    tags: ['Papers', 'Thesis', 'Innovation'],
    bannerGradient: 'from-[#0F766E] via-[#0D9488] to-[#14B8A6]',
  },
  '7': {
    category: 'Science & Tech',
    tags: ['Science Fair', 'Projects', 'Talks'],
    bannerGradient: 'from-[#6D28D9] via-[#7C3AED] to-[#8B5CF6]',
  },
  '8': {
    category: 'Entrepreneurship',
    tags: ['Startups', 'Pitching', 'Impact'],
    bannerGradient: 'from-[#9D174D] via-[#DB2777] to-[#EC4899]',
  },
  '9': {
    category: 'Mobile Apps',
    tags: ['App Dev', 'Mentorship', 'Launch'],
    bannerGradient: 'from-[#C2410C] via-[#EA580C] to-[#F97316]',
  },
  '10': {
    category: 'IT & Industry',
    tags: ['Networking', 'Careers', 'Tech Talks'],
    bannerGradient: 'from-[#3730A3] via-[#4F46E5] to-[#6366F1]',
  },
};

function getClubMeta(club: Club): ClubMeta {
  return (
    CLUB_METADATA[club.id] || {
      category: 'Campus Club',
      tags: ['Community', 'Events'],
      bannerGradient: 'from-[#1E40AF] via-[#1A64F0] to-[#38BDF8]',
    }
  );
}

const INITIAL_CLUBS: Club[] = [
  {
    id: '1',
    name: 'Web Development Club (VUWDC)',
    description: 'Focusing on modern web technologies and full-stack development.',
    about: 'Join us to build amazing projects and compete in competitions. We focus on innovation and leadership in the web space.',
    iconColor: 'bg-blue-100 text-blue-500',
    bannerUrl: '',
    logoUrl: '',
    leader: { name: 'Sabbir Hossain Refat', role: 'CD', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Md. Nour Noby', designation: 'Club Mentor', imageUrl: '' },
  },
  {
    id: '2',
    name: 'CSE Sports Club',
    description: 'Promoting physical activities and organizing sports events.',
    about: 'The sports club is dedicated to improving student health and organizing annual tournaments.',
    iconColor: 'bg-emerald-100 text-emerald-500',
    bannerUrl: '/assets/images/banner.csesc.png',
    logoUrl: '/assets/images/logo.csesc.png',
    leader: { name: 'Abu Raihan Kawsar', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Md. Nour Noby', designation: 'Club Advisor', imageUrl: '' },
  },
  {
    id: '3',
    name: 'Robotics Society, Varendra University (RSVU)',
    description: 'Innovating the future through robotics and automation.',
    about: 'RSVU is the home for roboticists to explore hardware and AI.',
    iconColor: 'bg-amber-100 text-amber-500',
    bannerUrl: '/assets/images/banner.rsvu.png',
    logoUrl: '/assets/images/logo.rsvu.png',
    leader: { name: 'Mobashshir Shahriar Arnab', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Alamin Hossain Pappu', designation: 'Mentor', imageUrl: '' },
  },
  {
    id: '4',
    name: 'Chhotto Swapna',
    description: 'Empowering dreams and creating opportunities for all.',
    about: 'Working towards a better future for children and the community through volunteer work and education.',
    iconColor: 'bg-rose-100 text-rose-500',
    bannerUrl: '',
    logoUrl: '',
    leader: { name: 'Nur A Zannat Puli', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Umme Salma Nahida', designation: 'Mentor', imageUrl: '' },
  },
  {
    id: '5',
    name: 'Varendra University Programming Club (VUPC)',
    description: 'Coding the future, one algorithm at a time.',
    about: 'VUPC is dedicated to fostering programming and problem-solving skills among students through contests and workshops.',
    iconColor: 'bg-blue-100 text-blue-500',
    bannerUrl: '',
    logoUrl: '',
    leader: { name: 'Iskiak Ahmed', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Tanveer Ahmed Likhon', designation: 'Mentor', imageUrl: '' },
  },
  {
    id: '6',
    name: 'Varendra University Research Club (VURC)',
    description: 'Fostering a culture of academic and applied research.',
    about: 'A platform for students and faculty to collaborate on innovative research projects across various disciplines.',
    iconColor: 'bg-emerald-100 text-emerald-500',
    bannerUrl: '',
    logoUrl: '',
    leader: { name: 'Sadekatul Shihab', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Dr. A.H.M. Rahmatullah Imon', designation: 'Mentor', imageUrl: '' },
  },
  {
    id: '7',
    name: 'Varendra University Science Club (VUSC)',
    description: 'Exploring the wonders of science and its applications.',
    about: 'VUSC aims to spread scientific awareness and encourage participation in science fairs, projects, and discussions.',
    iconColor: 'bg-purple-100 text-purple-500',
    bannerUrl: '/assets/images/banner.vusc.png',
    logoUrl: '/assets/images/logo.vusc.png',
    leader: { name: 'Mobashshir Shahriar Arnab', role: 'President', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Umme Salma Nahida', designation: 'Mentor', imageUrl: '' },
  },
  {
    id: '8',
    name: 'Hult Prize at Varendra University',
    description: 'Leading a generation to change the world.',
    about: 'Organizing the annual Hult Prize on-campus event to challenge students to solve pressing social issues through entrepreneurship.',
    iconColor: 'bg-pink-100 text-pink-500',
    bannerUrl: '/assets/images/banner.hpvu.png',
    logoUrl: '/assets/images/logo.hpvu.png',
    leader: { name: 'Md. Sohel Parvez', role: 'Campus Director', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Zuairia Raisa Bintay Makin', designation: 'Mentor', imageUrl: '' },
  },
  {
    id: '9',
    name: 'BDapps Varendra University Chapter',
    description: 'Creating the next big mobile applications.',
    about: 'A community for developers to build, launch, and monetize applications using BDapps resources and mentorship.',
    iconColor: 'bg-orange-100 text-orange-500',
    bannerUrl: '/assets/images/banner.bdapps.png',
    logoUrl: '/assets/images/logo.bdapps.png',
    leader: { name: 'Farhan Ahmed', role: 'Campus Ambassador', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Mafikul Islam', designation: 'Mentor', imageUrl: '' },
  },
  {
    id: '10',
    name: 'BASIS Students’ Forum – Varendra University Chapter',
    description: 'Bridging the gap between academia and the IT industry.',
    about: 'Empowering students with industry knowledge, networking opportunities, and skills required for the IT sector.',
    iconColor: 'bg-indigo-100 text-indigo-500',
    bannerUrl: '/assets/images/banner.basis.png',
    logoUrl: '/assets/images/logo.basis.png',
    leader: { name: 'Md. Manowar Hossain Saykat', role: 'Lead', imageUrl: '/assets/images/profile.png' },
    mentor: { name: 'Md. Nour Noby', designation: 'Mentor', imageUrl: '' },
  },
];

interface ClubZoneProps {
  onBack: () => void;
}

export function ClubZone({ onBack: _onBack }: ClubZoneProps) {
  const { hasRole, user, updateProfile } = useAuth();
  const [activeTab, setActiveTab] = useState<'My Clubs' | 'All Clubs' | 'Events'>('My Clubs');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClub, setSelectedClub] = useState<Club | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<ClubEvent | null>(null);
  const [myClubIds, setMyClubIds] = useState<string[]>([]);
  const [clubs, setClubs] = useState<Club[]>(INITIAL_CLUBS);
  const [firestoreClubIds, setFirestoreClubIds] = useState<Set<string>>(new Set());
  const [eventsMap, setEventsMap] = useState<Record<string, ClubEvent[]>>({});
  const [isAdminMenuOpen, setIsAdminMenuOpen] = useState(false);
  const [showAddClubModal, setShowAddClubModal] = useState(false);
  const [showDeleteClubModal, setShowDeleteClubModal] = useState(false);
  const [showAddEventModal, setShowAddEventModal] = useState(false);
  const [newEventForm, setNewEventForm] = useState({
    title: '',
    description: '',
    date: '',
    location: '',
  });
  const [isEditingClub, setIsEditingClub] = useState(false);
  const [editFormData, setEditFormData] = useState<Partial<Club>>({});
  const [newClubName, setNewClubName] = useState('');

  const events = useMemo(() => {
    const merged = new Map<string, ClubEvent>();
    (Object.values(eventsMap) as ClubEvent[][]).forEach((clubEvents) => {
      clubEvents.forEach((ev) => {
        merged.set(`${ev.clubId}_${ev.id}`, ev);
      });
    });
    return Array.from(merged.values());
  }, [eventsMap]);

  function EventDetailView({ event, onBack: onEventBack }: { event: ClubEvent; onBack: () => void }) {
    const isInterested = event.interestedUids?.includes(user?.id || '');

    const handleToggleInterested = async () => {
      if (!user?.id) return;
      const prevEventsMap = eventsMap;
      const nextInterested = isInterested
        ? (event.interestedUids || []).filter((uid) => uid !== user.id)
        : Array.from(new Set([...(event.interestedUids || []), user.id]));

      setEventsMap((prev) => ({
        ...prev,
        [event.clubId]: (prev[event.clubId] || []).map((ev) =>
          ev.id === event.id ? { ...ev, interestedUids: nextInterested } : ev
        ),
      }));

      try {
        await updateDoc(doc(db, 'clubs', event.clubId, 'events', event.id), {
          interestedUids: isInterested ? arrayRemove(user.id) : arrayUnion(user.id),
        });
      } catch (err) {
        setEventsMap(prevEventsMap);
        console.error('Failed to toggle event interest:', err);
        showToast('Could not update event interest.', 'error');
      }
    };

    return (
      <div className="min-h-[100dvh] bg-transparent p-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] safe-bottom-scroll">
        <button
          type="button"
          onClick={onEventBack}
          className="mb-5 w-10 h-10 bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] rounded-full text-[#0F172A] dark:text-slate-200 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
          aria-label="Go back"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="ax-card rounded-[22px] p-5">
          <h1 className="text-[19px] font-extrabold text-[#0F172A] dark:text-white tracking-tight mb-4">
            {event.title}
          </h1>
          <img
            src={event.imageUrl || '/assets/images/banner.rsvu.png'}
            alt="Event Banner"
            className="w-full h-52 object-cover rounded-[16px] mb-4"
            referrerPolicy="no-referrer"
          />
          <p className="text-[13.5px] text-[#475569] dark:text-slate-300 mb-5 leading-relaxed">
            {event.description}
          </p>
          <div className="flex items-center gap-3 mb-5 flex-wrap">
            <button
              type="button"
              onClick={handleToggleInterested}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                isInterested
                  ? 'bg-[#1A64F0] text-white shadow-md'
                  : 'bg-[#EBF3FF] dark:bg-[#17264A] border border-[#DCE8FA] dark:border-[#243963] text-[#1A64F0] dark:text-[#60A5FA]'
              }`}
            >
              Interested ({event.interestedUids?.length || 0})
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 mb-5 p-3.5 rounded-2xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#E6EEF9] dark:border-[#1E2E52]">
            <div>
              <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">Time</p>
              <p className="text-xs font-extrabold text-[#0F172A] dark:text-slate-100 mt-0.5">
                {new Date(event.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider">Location</p>
              <p className="text-xs font-extrabold text-[#0F172A] dark:text-slate-100 mt-0.5">{event.location}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const club = clubs.find((c) => c.id === event.clubId);
              if (club) {
                setSelectedClub(club);
                setSelectedEvent(null);
              }
            }}
            className="text-xs font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            Organized by: {event.clubName} →
          </button>
        </div>
      </div>
    );
  }

  const CLUBS_CACHE_KEY = 'clubzone_clubs_v2';
  const CLUBS_IDS_CACHE_KEY = 'clubzone_firestore_ids_v1';
  const EVENTS_CACHE_KEY = 'clubzone_events_v1';

  const syncClubsAndEvents = async (forceRefresh = false) => {
    try {
      if (!forceRefresh) {
        const [cachedClubs, cachedIds, cachedEvents] = await Promise.all([
          getCacheData<Club[]>(CLUBS_CACHE_KEY, { maxAgeMs: 10 * 60 * 1000 }),
          getCacheData<string[]>(CLUBS_IDS_CACHE_KEY, { maxAgeMs: 10 * 60 * 1000 }),
          getCacheData<Record<string, ClubEvent[]>>(EVENTS_CACHE_KEY, { maxAgeMs: 10 * 60 * 1000 }),
        ]);
        if (cachedClubs && cachedClubs.length > 0 && cachedIds !== null) {
          setClubs(cachedClubs);
          setFirestoreClubIds(new Set(cachedIds));
          if (cachedEvents) setEventsMap(cachedEvents);
          return;
        }
      }

      const snapshot = await getDocs(query(collection(db, 'clubs'), limit(30)));
      const clubsData = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as Club));
      const nextIds = new Set(clubsData.map((c) => c.id));
      setFirestoreClubIds(nextIds);

      const mergedClubs = [...INITIAL_CLUBS];
      clubsData.forEach((newClub) => {
        const index = mergedClubs.findIndex((c) => c.id === newClub.id);
        if (index !== -1) {
          mergedClubs[index] = { ...mergedClubs[index], ...newClub };
        } else {
          mergedClubs.push(newClub);
        }
      });
      setClubs(mergedClubs);
      await Promise.all([
        setCacheData(CLUBS_CACHE_KEY, mergedClubs),
        setCacheData(CLUBS_IDS_CACHE_KEY, Array.from(nextIds)),
      ]);

      const clubIdsToWatch = Array.from(nextIds);
      if (clubIdsToWatch.length === 0) {
        setEventsMap({});
        return;
      }

      const nextEventsMap: Record<string, ClubEvent[]> = {};
      await Promise.allSettled(
        clubIdsToWatch.map(async (clubId) => {
          const evSnap = await getDocs(query(collection(db, 'clubs', clubId, 'events'), limit(25)));
          nextEventsMap[clubId] = evSnap.docs.map((d) => ({
            id: d.id,
            clubId,
            ...(d.data() as Omit<ClubEvent, 'id' | 'clubId'>),
          }));
        })
      );
      setEventsMap(nextEventsMap);
      await setCacheData(EVENTS_CACHE_KEY, nextEventsMap);
    } catch (error) {
      handleFirestoreError(error, 'list', 'clubs');
    }
  };

  useEffect(() => {
    syncClubsAndEvents(false);
  }, []);

  useEffect(() => {
    if (user?.myClubs) {
      setMyClubIds(user.myClubs);
    }
  }, [user?.myClubs]);

  const isAdmin = hasRole('Admin');
  const isClubLeader = hasRole('Club Leader');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesClubQuery = (club: Club) => {
    if (!normalizedQuery) return true;
    const meta = getClubMeta(club);
    return (
      club.name.toLowerCase().includes(normalizedQuery) ||
      club.description.toLowerCase().includes(normalizedQuery) ||
      meta.category.toLowerCase().includes(normalizedQuery) ||
      meta.tags.some((t) => t.toLowerCase().includes(normalizedQuery))
    );
  };

  const matchesEventQuery = (ev: ClubEvent) => {
    if (!normalizedQuery) return true;
    return (
      ev.title.toLowerCase().includes(normalizedQuery) ||
      ev.description.toLowerCase().includes(normalizedQuery) ||
      (ev.clubName || '').toLowerCase().includes(normalizedQuery) ||
      (ev.location || '').toLowerCase().includes(normalizedQuery)
    );
  };

  const myClubs = useMemo(
    () => clubs.filter((c) => myClubIds.includes(c.id) && matchesClubQuery(c)),
    [clubs, myClubIds, normalizedQuery]
  );

  const filteredAllClubs = useMemo(
    () => clubs.filter(matchesClubQuery),
    [clubs, normalizedQuery]
  );

  const upcomingEvents = useMemo(() => {
    return events
      .filter((e) => new Date(e.date) >= new Date() && matchesEventQuery(e))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [events, normalizedQuery]);

  const previousEvents = useMemo(() => {
    return events
      .filter((e) => new Date(e.date) < new Date() && matchesEventQuery(e))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [events, normalizedQuery]);

  const toggleMyClub = async (id: string) => {
    if (!user) return;
    const prevClubIds = [...myClubIds];
    const newMyClubs = myClubIds.includes(id) ? myClubIds.filter((cid) => cid !== id) : [...myClubIds, id];
    setMyClubIds(newMyClubs);
    try {
      await updateProfile({ myClubs: newMyClubs });
    } catch (e) {
      console.error(e);
      setMyClubIds(prevClubIds);
      showToast('Failed to update club membership.', 'error');
    }
  };

  const deleteClub = async (id: string) => {
    if (!hasRole('Admin') || !user?.id) return;
    try {
      await deleteDoc(doc(db, 'clubs', id));
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'club_deleted',
        targetType: 'club',
        targetId: id,
      });
      await syncClubsAndEvents(true);
      setIsAdminMenuOpen(false);
    } catch (error) {
      handleFirestoreError(error, 'delete', `clubs/${id}`);
    }
  };

  if (selectedEvent) {
    const liveEvent =
      events.find((e) => e.id === selectedEvent.id && e.clubId === selectedEvent.clubId) || selectedEvent;
    return <EventDetailView event={liveEvent} onBack={() => setSelectedEvent(null)} />;
  }

  const handleAddClub = async () => {
    if (!hasRole('Admin') || !user?.id) return;
    const trimmedName = newClubName.trim();
    if (!trimmedName) return;
    const newClub: Omit<Club, 'id'> = {
      name: trimmedName,
      description: 'New club added by admin.',
      iconColor: 'bg-blue-100 text-blue-500',
      about: 'No details yet.',
    };
    try {
      const created = await addDoc(collection(db, 'clubs'), newClub);
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'club_created',
        targetType: 'club',
        targetId: created.id,
        details: trimmedName,
      });
      await syncClubsAndEvents(true);
      setNewClubName('');
      setShowAddClubModal(false);
      setIsAdminMenuOpen(false);
    } catch (error) {
      handleFirestoreError(error, 'create', 'clubs');
    }
  };

  const handleUpdateClub = async () => {
    if (!selectedClub || !editFormData || !user?.id) return;
    try {
      const rawBannerUrl = String(editFormData.bannerUrl ?? selectedClub.bannerUrl ?? '').trim();
      const rawLogoUrl = String(editFormData.logoUrl ?? selectedClub.logoUrl ?? '').trim();
      if (rawBannerUrl && !isSafeImageUrl(rawBannerUrl)) {
        showToast('Banner URL must be a valid https:// image link or uploaded photo.', 'error');
        return;
      }
      if (rawLogoUrl && !isSafeImageUrl(rawLogoUrl)) {
        showToast('Logo URL must be a valid https:// image link or uploaded photo.', 'error');
        return;
      }

      const allowedPayload: Record<string, any> = {
        name: String(editFormData.name ?? selectedClub.name).trim().slice(0, 120),
        description: String(editFormData.description ?? selectedClub.description).trim().slice(0, 1000),
        about: String(editFormData.about ?? selectedClub.about ?? '').slice(0, 5000),
        bannerUrl: rawBannerUrl.slice(0, 200000),
        logoUrl: rawLogoUrl.slice(0, 200000),
        mentor: editFormData.mentor || selectedClub.mentor || { name: '', designation: '' },
        updatedAt: serverTimestamp(),
      };

      if (isAdmin) {
        if (editFormData.leader || selectedClub.leader) {
          allowedPayload.leader = editFormData.leader || selectedClub.leader;
        }
        if (editFormData.leader?.leaderUid) allowedPayload.leaderUid = editFormData.leader.leaderUid;
        allowedPayload.iconColor = editFormData.iconColor || selectedClub.iconColor || 'bg-blue-100 text-blue-500';
      }

      if (firestoreClubIds.has(selectedClub.id)) {
        await updateDoc(doc(db, 'clubs', selectedClub.id), allowedPayload);
      } else {
        await setDoc(doc(db, 'clubs', selectedClub.id), allowedPayload, { merge: true });
      }
      setSelectedClub({ ...selectedClub, ...allowedPayload });
      await syncClubsAndEvents(true);
      setIsEditingClub(false);
      showToast('Club details updated successfully!', 'success');
    } catch (error) {
      showToast('Failed to update club details.', 'error');
      handleFirestoreError(error, 'update', `clubs/${selectedClub.id}`);
    }
  };

  const handleCreateClubEvent = async () => {
    if (!selectedClub || !user?.id) return;
    const title = newEventForm.title.trim().slice(0, 200);
    const description = newEventForm.description.trim().slice(0, 4000);
    const location = newEventForm.location.trim().slice(0, 200);
    const date = newEventForm.date.trim().slice(0, 60);
    if (!title || !description || !location || !date) {
      showToast('Please fill all event details.', 'error');
      return;
    }

    const { dateStr: todayDhaka } = getDhakaNowParts();
    const isIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
    const eventType = isIsoDate
      ? date >= todayDhaka
        ? 'Upcoming'
        : 'Previous'
      : new Date(date) >= new Date()
      ? 'Upcoming'
      : 'Previous';

    try {
      await addDoc(collection(db, 'clubs', selectedClub.id, 'events'), {
        clubId: selectedClub.id,
        clubName: selectedClub.name,
        title,
        description,
        date,
        location,
        type: eventType,
        interestedUids: [],
        updatedAt: serverTimestamp(),
      });
      await syncClubsAndEvents(true);
      setNewEventForm({ title: '', description: '', date: '', location: '' });
      setShowAddEventModal(false);
      showToast('Club event published!', 'success');
    } catch (err) {
      console.error('Failed to create club event:', err);
      showToast('Failed to create event. Ensure the club is synced in Firestore.', 'error');
    }
  };

  if (selectedClub) {
    const isThisClubLeader = isClubLeader && selectedClub.leader?.leaderUid === user?.id;
    const canEdit = isAdmin || (isThisClubLeader && firestoreClubIds.has(selectedClub.id));
    const clubMeta = getClubMeta(selectedClub);

    return (
      <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors overflow-x-hidden">
        <ClubDetailParallaxBanner
          club={selectedClub}
          category={clubMeta.category}
          bannerGradient={clubMeta.bannerGradient}
          canEdit={canEdit}
          onBack={() => setSelectedClub(null)}
          onEdit={() => {
            setEditFormData(selectedClub);
            setIsEditingClub(true);
          }}
        />

        <div className="flex-1 bg-[#F5F8FF] dark:bg-[#070D1F] -mt-6 rounded-t-[26px] p-5 safe-bottom-scroll relative z-10 transition-colors">
          <button
            type="button"
            onClick={() => toggleMyClub(selectedClub.id)}
            className={`w-full py-3.5 rounded-2xl flex items-center justify-center gap-2 mb-6 font-bold text-xs uppercase tracking-wider transition-all shadow-md cursor-pointer ${
              myClubIds.includes(selectedClub.id)
                ? 'bg-rose-500 text-white shadow-rose-500/20'
                : 'gradient-btn'
            }`}
          >
            {myClubIds.includes(selectedClub.id) ? (
              <>
                <Trash2 size={16} />
                Leave Club
              </>
            ) : (
              <>
                <PlusCircle size={16} />
                Join Club
              </>
            )}
          </button>

          <AnimatePresence>
            {isEditingClub && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 16 }}
                className="ax-card rounded-[22px] p-5 mb-6 border-2 border-[#1A64F0]/50 shadow-xl"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider flex items-center gap-2">
                    <Edit3 size={14} /> Update Club Info
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingClub(false)}
                    className="text-slate-400 hover:text-rose-500 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="space-y-4 max-h-[60vh] overflow-y-auto no-scrollbar pr-1">
                  <div>
                    <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider ml-1">
                      About Club
                    </label>
                    <textarea
                      value={editFormData.about}
                      onChange={(e) => setEditFormData({ ...editFormData, about: e.target.value })}
                      className="w-full ax-input p-3.5 rounded-xl text-xs font-medium mt-1 h-24 no-scrollbar"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider ml-1">
                      Banner Image URL
                    </label>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        value={editFormData.bannerUrl || ''}
                        onChange={(e) => setEditFormData({ ...editFormData, bannerUrl: e.target.value })}
                        className="flex-1 w-full ax-input p-3.5 rounded-xl text-xs font-medium"
                        placeholder="https://... or /assets/images/..."
                      />
                      <label className="shrink-0 w-11 h-11 bg-[#EBF3FF] dark:bg-[#17264A] border border-[#DCE8FA] dark:border-[#243963] rounded-xl flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer active:scale-95 transition-transform">
                        <Upload size={17} />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.clubBanner);
                                setEditFormData((prev) => ({ ...prev, bannerUrl: compressed.dataUrl }));
                              } catch {
                                showToast('Could not process banner image', 'error');
                              }
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider ml-1">
                      Club Logo URL
                    </label>
                    <div className="flex items-center gap-2 mt-1">
                      <input
                        value={editFormData.logoUrl || ''}
                        onChange={(e) => setEditFormData({ ...editFormData, logoUrl: e.target.value })}
                        className="flex-1 w-full ax-input p-3.5 rounded-xl text-xs font-medium"
                        placeholder="https://... or /assets/images/..."
                      />
                      <label className="shrink-0 w-11 h-11 bg-[#EBF3FF] dark:bg-[#17264A] border border-[#DCE8FA] dark:border-[#243963] rounded-xl flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer active:scale-95 transition-transform">
                        <Upload size={17} />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.clubLogo);
                                setEditFormData((prev) => ({ ...prev, logoUrl: compressed.dataUrl }));
                              } catch {
                                showToast('Could not process logo image', 'error');
                              }
                            }
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E6EEF9] dark:border-[#1E2E52]">
                    <h4 className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider mb-3">
                      Mentor Details
                    </h4>
                    <div className="space-y-2.5">
                      <input
                        placeholder="Mentor Name"
                        value={editFormData.mentor?.name || ''}
                        onChange={(e) =>
                          setEditFormData({
                            ...editFormData,
                            mentor: { ...(editFormData.mentor || { name: '', designation: '' }), name: e.target.value },
                          })
                        }
                        className="w-full ax-input p-3.5 rounded-xl text-xs font-medium"
                      />
                      <input
                        placeholder="Mentor Image URL"
                        value={editFormData.mentor?.imageUrl || ''}
                        onChange={(e) =>
                          setEditFormData({
                            ...editFormData,
                            mentor: { ...(editFormData.mentor || { name: '', designation: '' }), imageUrl: e.target.value },
                          })
                        }
                        className="w-full ax-input p-3.5 rounded-xl text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E6EEF9] dark:border-[#1E2E52]">
                    <h4 className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider mb-3">
                      Leader Details
                    </h4>
                    <div className="space-y-2.5">
                      <input
                        placeholder="Leader Name"
                        value={editFormData.leader?.name || ''}
                        onChange={(e) =>
                          setEditFormData({
                            ...editFormData,
                            leader: { ...(editFormData.leader || { name: '', role: '' }), name: e.target.value },
                          })
                        }
                        className="w-full ax-input p-3.5 rounded-xl text-xs font-medium"
                      />
                      <input
                        placeholder="Role (CA/CD/President)"
                        value={editFormData.leader?.role || ''}
                        onChange={(e) =>
                          setEditFormData({
                            ...editFormData,
                            leader: { ...(editFormData.leader || { name: '', role: '' }), role: e.target.value },
                          })
                        }
                        className="w-full ax-input p-3.5 rounded-xl text-xs font-medium"
                      />
                      <input
                        placeholder="Leader Image URL"
                        value={editFormData.leader?.imageUrl || ''}
                        onChange={(e) =>
                          setEditFormData({
                            ...editFormData,
                            leader: { ...(editFormData.leader || { name: '', role: '' }), imageUrl: e.target.value },
                          })
                        }
                        className="w-full ax-input p-3.5 rounded-xl text-xs font-medium"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleUpdateClub}
                    className="w-full py-3.5 gradient-btn rounded-xl text-xs font-bold uppercase tracking-wider active:scale-95 transition-transform cursor-pointer"
                  >
                    Save All Changes
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-6">
            <section className="ax-card p-5 rounded-[20px]">
              <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider mb-2">About Club</h3>
              <p className="text-[#334155] dark:text-slate-300 text-[13px] leading-relaxed font-medium">
                {selectedClub.about || selectedClub.description}
              </p>
              <div className="flex flex-wrap gap-1.5 mt-3.5">
                {clubMeta.tags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2.5 py-0.5 rounded-full bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[10.5px] font-bold"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </section>

            <section>
              <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider mb-3 px-1">
                Leadership
              </h3>
              <div className="space-y-2.5">
                <div className="ax-card p-4 rounded-[18px] flex items-center gap-3.5">
                  <div className="w-12 h-12 bg-amber-50 dark:bg-amber-950/30 rounded-[14px] flex items-center justify-center text-amber-500 overflow-hidden border border-amber-200/80 dark:border-amber-900/40 shrink-0">
                    {selectedClub.mentor?.imageUrl ? (
                      <img src={selectedClub.mentor.imageUrl} alt="Mentor" className="w-full h-full object-cover" />
                    ) : (
                      <User size={22} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider mb-0.5">
                      Club Mentor
                    </p>
                    <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                      {selectedClub.mentor?.name || 'Faculty Mentor'}
                    </h4>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400 font-medium">Faculty Member</p>
                  </div>
                </div>

                <div className="ax-card p-4 rounded-[18px] flex items-center gap-3.5">
                  <div className="w-12 h-12 bg-[#EBF3FF] dark:bg-[#17264A] rounded-[14px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] overflow-hidden border border-[#DCE8FA] dark:border-[#243963] shrink-0">
                    {selectedClub.leader?.imageUrl ? (
                      <img src={selectedClub.leader.imageUrl} alt="Leader" className="w-full h-full object-cover" />
                    ) : (
                      <Star size={22} />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-[#1A64F0] dark:text-[#60A5FA] font-bold uppercase tracking-wider mb-0.5">
                      {selectedClub.leader?.role || 'President'}
                    </p>
                    <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                      {selectedClub.leader?.name || 'Club Lead'}
                    </h4>
                    <p className="text-[11px] text-[#64748B] dark:text-slate-400 font-medium">Student, VU</p>
                  </div>
                </div>
              </div>
            </section>

            <section>
              <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar size={14} className="text-[#1A64F0]" /> Upcoming Events
                </h3>
                {canEdit && firestoreClubIds.has(selectedClub.id) && (
                  <button
                    type="button"
                    onClick={() => setShowAddEventModal(true)}
                    className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1 cursor-pointer"
                  >
                    <PlusCircle size={13} /> Add Event
                  </button>
                )}
              </div>
              <div className="space-y-3">
                {events
                  .filter((e) => e.clubId === selectedClub.id && new Date(e.date) >= new Date())
                  .map((event) => (
                    <EventCard key={event.id} event={event} onClick={() => setSelectedEvent(event)} />
                  ))}
                {events.filter((e) => e.clubId === selectedClub.id && new Date(e.date) >= new Date()).length === 0 && (
                  <p className="text-xs text-[#64748B] font-semibold text-center py-5">No upcoming events</p>
                )}
              </div>
            </section>

            <section>
              <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider mb-3 px-1 flex items-center gap-1.5">
                <History size={14} className="text-[#1A64F0]" /> Previous Events
              </h3>
              <div className="space-y-3 opacity-90">
                {events
                  .filter((e) => e.clubId === selectedClub.id && new Date(e.date) < new Date())
                  .map((event) => (
                    <EventCard key={event.id} event={event} minimal onClick={() => setSelectedEvent(event)} />
                  ))}
                {events.filter((e) => e.clubId === selectedClub.id && new Date(e.date) < new Date()).length === 0 && (
                  <p className="text-xs text-[#64748B] font-semibold text-center py-4">No past events recorded</p>
                )}
              </div>
            </section>
          </div>
        </div>

        <AnimatePresence>
          {showAddEventModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm">
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.92, opacity: 0 }}
                className="ax-card w-full max-w-sm p-6 rounded-[24px] space-y-3 max-h-[88dvh] overflow-y-auto no-scrollbar"
              >
                <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white">Publish Club Event</h2>
                <input
                  placeholder="Event Title"
                  value={newEventForm.title}
                  onChange={(e) => setNewEventForm({ ...newEventForm, title: e.target.value })}
                  className="w-full ax-input p-3 rounded-xl text-xs font-bold"
                />
                <textarea
                  placeholder="Description"
                  value={newEventForm.description}
                  onChange={(e) => setNewEventForm({ ...newEventForm, description: e.target.value })}
                  className="w-full ax-input p-3 rounded-xl text-xs font-medium h-20"
                />
                <input
                  type="datetime-local"
                  value={newEventForm.date}
                  onChange={(e) => setNewEventForm({ ...newEventForm, date: e.target.value })}
                  className="w-full ax-input p-3 rounded-xl text-xs font-bold"
                />
                <input
                  placeholder="Location (e.g. Auditorium)"
                  value={newEventForm.location}
                  onChange={(e) => setNewEventForm({ ...newEventForm, location: e.target.value })}
                  className="w-full ax-input p-3 rounded-xl text-xs font-bold"
                />
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddEventModal(false)}
                    className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateClubEvent}
                    className="flex-1 py-3 gradient-btn rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Publish
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors">
      {/* Clean Sticky Header Matching Mockup */}
      <header className="px-5 safe-top-header clay-header space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 ax-hero-blue rounded-[14px] flex items-center justify-center text-white shrink-0">
              <GraduationCap size={21} strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <h1 className="text-[21px] font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-tight truncate">
                Club Zone
              </h1>
              <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 leading-tight mt-0.5 truncate">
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
                  ? 'bg-[#1A64F0] text-white'
                  : 'bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#1A64F0] dark:text-[#60A5FA]'
              }`}
            >
              <MoreVertical size={18} />
            </button>
          )}
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-slate-400 pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search clubs, events..."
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

        {/* 3-Tab Segmented Control with Sliding layoutId Spring Pill */}
        <div className="ax-segment p-1 rounded-2xl grid grid-cols-3 gap-1">
          {(['My Clubs', 'All Clubs', 'Events'] as const).map((tab) => {
            const isActive = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`relative py-2 rounded-xl text-[12.5px] font-bold transition-colors cursor-pointer ${
                  isActive
                    ? 'text-white'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="clubZoneTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-[#1A64F0] shadow-[0_4px_12px_rgba(26,100,240,0.3)]"
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Admin Quick Menu Popup */}
      <AnimatePresence>
        {isAdminMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.92 }}
            className="fixed top-[calc(4.75rem+env(safe-area-inset-top,0px))] right-5 z-50 ax-card p-2 rounded-[18px] flex flex-col min-w-[165px]"
          >
            <button
              type="button"
              onClick={() => {
                setShowAddClubModal(true);
                setIsAdminMenuOpen(false);
              }}
              className="flex items-center gap-2.5 p-3 text-xs font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] rounded-xl transition-colors text-left cursor-pointer"
            >
              <PlusCircle size={15} /> Add Club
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

      {/* Add Club Modal */}
      <AnimatePresence>
        {showAddClubModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="ax-card w-full max-w-sm p-6 rounded-[24px]"
            >
              <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white mb-4">Create New Club</h2>
              <div className="space-y-4">
                <input
                  autoFocus
                  placeholder="Club Name"
                  value={newClubName}
                  onChange={(e) => setNewClubName(e.target.value)}
                  className="w-full ax-input p-3.5 rounded-xl text-xs font-bold"
                />
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAddClubModal(false)}
                    className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAddClub}
                    className="flex-1 py-3 gradient-btn rounded-xl text-xs font-bold cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Club Modal */}
      <AnimatePresence>
        {showDeleteClubModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm">
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              className="ax-card w-full max-w-sm p-6 rounded-[24px] max-h-[82dvh] flex flex-col"
            >
              <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white mb-4">Delete Club</h2>
              <div className="space-y-2 overflow-y-auto no-scrollbar flex-1">
                {clubs.filter((club) => firestoreClubIds.has(club.id)).length === 0 ? (
                  <p className="text-xs text-[#64748B] font-semibold text-center py-6">
                    No custom Firestore clubs available to delete.
                  </p>
                ) : (
                  clubs
                    .filter((club) => firestoreClubIds.has(club.id))
                    .map((club) => (
                      <button
                        type="button"
                        key={club.id}
                        onClick={() => {
                          deleteClub(club.id);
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
                className="w-full py-3 mt-4 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 px-5 pt-4 space-y-4 overflow-y-auto no-scrollbar safe-bottom-scroll">
        {!searchQuery.trim() && (
          <PageFeatureBanner banner={PAGE_BANNERS.clubs} />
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
              {myClubs.length === 0 ? (
                <div className="ax-card rounded-[22px] flex flex-col items-center justify-center py-14 px-6 text-center space-y-4">
                  <div className="w-16 h-16 bg-[#EBF3FF] dark:bg-[#17264A] rounded-2xl flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA]">
                    <Star size={28} />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[15px] font-extrabold text-[#0F172A] dark:text-white">
                      {normalizedQuery ? 'No matching joined clubs' : 'No Clubs Joined Yet'}
                    </p>
                    <p className="text-[12.5px] text-[#64748B] dark:text-slate-400 font-medium">
                      {normalizedQuery
                        ? 'Try searching in All Clubs instead.'
                        : 'Explore campus clubs and join your communities.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('All Clubs')}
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
                    onClick={() => setSelectedClub(club)}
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
              {filteredAllClubs.length === 0 ? (
                <div className="ax-card rounded-[22px] py-12 px-6 text-center">
                  <p className="text-sm font-bold text-[#0F172A] dark:text-white">No clubs match "{searchQuery}"</p>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 mt-1">Try another keyword or tag.</p>
                </div>
              ) : (
                filteredAllClubs.map((club) => (
                  <ClubCard
                    key={club.id}
                    club={club}
                    isJoined={myClubIds.includes(club.id)}
                    onClick={() => setSelectedClub(club)}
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
                <h3 className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] uppercase tracking-wider mb-3 flex items-center gap-1.5 bg-[#EBF3FF] dark:bg-[#17264A] w-fit px-3.5 py-1.5 rounded-full">
                  <Target size={13} /> Upcoming Events
                </h3>
                <div className="space-y-3">
                  {upcomingEvents.length > 0 ? (
                    upcomingEvents.map((event) => (
                      <EventCard key={event.id} event={event} onClick={() => setSelectedEvent(event)} />
                    ))
                  ) : (
                    <div className="ax-card rounded-[18px] p-5 text-center text-xs font-semibold text-[#64748B] dark:text-slate-400">
                      No upcoming club events scheduled right now.
                    </div>
                  )}
                </div>
              </section>

              <section>
                <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider mb-3 flex items-center gap-1.5 px-1">
                  <History size={14} className="text-[#1A64F0]" /> Previous Events
                </h3>
                <div className="space-y-3">
                  {previousEvents.length > 0 ? (
                    previousEvents.map((event) => (
                      <EventCard key={event.id} event={event} minimal onClick={() => setSelectedEvent(event)} />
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

function ClubDetailParallaxBanner({
  club,
  category,
  bannerGradient,
  canEdit,
  onBack,
  onEdit,
}: {
  club: Club;
  category: string;
  bannerGradient: string;
  canEdit: boolean;
  onBack: () => void;
  onEdit: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const { scrollY } = useScroll();
  const bgY = useTransform(scrollY, [0, 220], [0, 56]);
  const bgScale = useTransform(scrollY, [0, 220], [1, 1.09]);
  const contentY = useTransform(scrollY, [0, 200], [0, 24]);
  const contentOpacity = useTransform(scrollY, [0, 180], [1, 0.45]);

  return (
    <div className="relative h-60 overflow-hidden">
      <motion.div
        style={prefersReduced ? undefined : { y: bgY, scale: bgScale }}
        className="absolute inset-0 will-change-transform"
      >
        <div className={`absolute inset-0 bg-gradient-to-br ${bannerGradient}`} />
        {club.bannerUrl && (
          <img
            src={club.bannerUrl}
            alt="Club Banner"
            className="absolute inset-0 w-full h-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}
      </motion.div>
      <div aria-hidden="true" className="ax-hero-grain" />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-900/35 to-slate-900/20" />

      <motion.div
        style={prefersReduced ? undefined : { y: contentY, opacity: contentOpacity }}
        className="absolute inset-0 flex flex-col items-center justify-center p-6 text-white text-center will-change-transform"
      >
        <motion.div
          initial={prefersReduced ? false : { scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 24 }}
          className="w-18 h-18 bg-white/95 rounded-[20px] flex items-center justify-center mb-3 shadow-xl border-2 border-white overflow-hidden"
        >
          {club.logoUrl ? (
            <img
              src={club.logoUrl}
              alt="Club Logo"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <Users size={32} className="text-[#1A64F0]" />
          )}
        </motion.div>
        <h1 className="text-lg font-extrabold tracking-tight drop-shadow-md px-4">{club.name}</h1>
        <p className="text-[11.5px] font-semibold text-blue-100/90 mt-1">{category}</p>
      </motion.div>

      <button
        type="button"
        onClick={onBack}
        className="absolute top-[calc(1rem+env(safe-area-inset-top,0px))] left-5 w-10 h-10 bg-white/20 backdrop-blur-md border border-white/30 rounded-full text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer z-10"
        aria-label="Back to clubs"
      >
        <ChevronLeft size={20} />
      </button>

      {canEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="absolute top-[calc(1rem+env(safe-area-inset-top,0px))] right-5 w-10 h-10 bg-white/20 backdrop-blur-md border border-white/30 rounded-full text-white flex items-center justify-center active:scale-90 transition-transform cursor-pointer z-10"
          aria-label="Edit club"
        >
          <Edit3 size={17} />
        </button>
      )}
    </div>
  );
}

function ClubCard({
  club,
  isJoined,
  onClick,
}: {
  club: Club;
  isJoined: boolean;
  onClick: () => void;
  key?: React.Key;
}) {
  const prefersReduced = useReducedMotion();
  const meta = getClubMeta(club);

  return (
    <motion.div
      layout={!prefersReduced}
      whileHover={prefersReduced ? undefined : { y: -2 }}
      whileTap={prefersReduced ? undefined : { scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 380, damping: 28 }}
      onClick={onClick}
      className="ax-card clay-hover rounded-[22px] flex flex-col cursor-pointer overflow-hidden relative"
    >
      {/* Rich Top Banner */}
      <div className="h-[118px] w-full relative overflow-hidden">
        <div className={`absolute inset-0 bg-gradient-to-br ${meta.bannerGradient}`} />
        <div
          aria-hidden="true"
          className="absolute -right-8 -top-8 w-36 h-36 rounded-full bg-white/12 blur-xl"
        />
        {club.bannerUrl && (
          <img
            src={club.bannerUrl}
            alt={club.name}
            className="absolute inset-0 w-full h-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/55 via-slate-950/15 to-transparent" />

        {isJoined && (
          <span className="absolute top-3 right-3 px-2.5 py-0.5 rounded-full bg-white/92 dark:bg-[#0D162D]/92 text-[#1A64F0] dark:text-[#60A5FA] text-[10px] font-extrabold backdrop-blur-sm shadow-sm inline-flex items-center gap-1">
            <AnimatedCheckmark size={11} className="text-emerald-500" strokeWidth={3} />
            <span>Joined</span>
          </span>
        )}
      </div>

      {/* Card Body with Floating Crest */}
      <div className="px-4 pb-4 pt-3 relative">
        <div className="flex items-start gap-3">
          {/* Floating Crest Emblem */}
          <div className="w-14 h-14 -mt-9 shrink-0 bg-white dark:bg-[#142240] rounded-[16px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] shadow-[0_6px_18px_rgba(15,23,42,0.16)] overflow-hidden border-[2.5px] border-white dark:border-[#1E2E52] relative z-10">
            {club.logoUrl ? (
              <img
                src={club.logoUrl}
                alt={`${club.name} logo`}
                className="w-full h-full object-cover bg-white"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
            ) : (
              <Users size={24} />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-extrabold text-[#0F172A] dark:text-white text-[15px] tracking-tight truncate">
                {club.name}
              </h4>
              <ChevronRight size={17} className="text-[#94A3B8] shrink-0" />
            </div>
            <p className="text-[#64748B] dark:text-slate-400 text-[12px] font-medium mt-0.5 truncate">
              {meta.category}
              {club.leader?.name ? ` · ${club.leader.name}` : ''}
            </p>
          </div>
        </div>

        {/* Topic Tags */}
        <div className="flex flex-wrap items-center gap-1.5 mt-3 pl-[68px]">
          {meta.tags.map((tag) => (
            <span
              key={tag}
              className="px-2.5 py-0.5 rounded-full bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[10.5px] font-bold"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  );
}

function EventCard({
  event,
  onClick,
  minimal = false,
}: {
  event: ClubEvent;
  onClick?: () => void;
  minimal?: boolean;
  key?: React.Key;
}) {
  const { user } = useAuth();

  const toggleInterested = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user?.id) return;

    const uids = event.interestedUids || [];
    const alreadyInterested = uids.includes(user.id);

    try {
      await updateDoc(doc(db, 'clubs', event.clubId, 'events', event.id), {
        interestedUids: alreadyInterested ? arrayRemove(user.id) : arrayUnion(user.id),
      });
    } catch (error) {
      showToast('Could not update interest.', 'error');
      handleFirestoreError(error, 'update', `clubs/${event.clubId}/events/${event.id}`);
    }
  };

  return (
    <motion.div
      whileHover={onClick ? { y: -2 } : undefined}
      whileTap={onClick ? { scale: 0.985 } : undefined}
      onClick={onClick}
      className={`ax-card clay-hover p-4 rounded-[20px] relative overflow-hidden ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      <div className="relative z-10 flex gap-3.5 items-center">
        {event.imageUrl && (
          <div className="w-14 h-14 shrink-0 rounded-xl overflow-hidden bg-slate-100 dark:bg-[#17264A] border border-[#E6EEF9] dark:border-[#1E2E52]">
            <img src={event.imageUrl} alt="Visual" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2 mb-1">
            <h4 className={`font-extrabold text-[#0F172A] dark:text-white tracking-tight ${minimal ? 'text-xs line-clamp-2' : 'text-[14px]'}`}>
              {event.title}
            </h4>
            {!minimal && (
              <button
                type="button"
                onClick={toggleInterested}
                className={`shrink-0 px-3 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                  event.interestedUids?.includes(user?.id || '')
                    ? 'bg-[#1A64F0] text-white shadow-sm'
                    : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]'
                }`}
              >
                Interested ({event.interestedUids?.length || 0})
              </button>
            )}
          </div>
          <p className="text-[#1A64F0] dark:text-[#60A5FA] font-bold text-[10.5px] uppercase tracking-wider mb-2">
            {event.clubName}
          </p>
          <div className="flex items-center gap-3.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400">
            <span className="flex items-center gap-1">
              <Calendar size={12} className="text-[#1A64F0]" /> {new Date(event.date).toLocaleDateString()}
            </span>
            {!minimal && (
              <span className="flex items-center gap-1 truncate">
                <MapPin size={12} className="text-rose-500 shrink-0" /> {event.location}
              </span>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
