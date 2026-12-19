/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ModalPortal } from '../components/ModalPortal';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Mail,
  Building2,
  Copy,
  GraduationCap,
  Monitor,
  Plus,
  Pencil,
  Trash2,
  X,
  UploadCloud,
  Clock,
  Users,
  ExternalLink,
  BookOpen,
  Cloud,
  Bookmark,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { showToast } from '../components/Toast';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';
import { recordAuditLog } from '../lib/roleService';
import { isValidSafeExternalUrl } from '../utils/academicUtils';
import { FacultyAvatar } from '../components/faculty/FacultyAvatar';
import { FreeTeachersFinder } from '../components/faculty/FreeTeachersFinder';
import {
  getAllFaculty,
  getAllOfficers,
  getResearchFilterChips,
  getShortlistedFacultyIds,
  getTeacherLiveStatus,
} from '../services/facultyService';
import { getCurrentRoutineData } from '../services/routineService';
import {
  getCommonDataSourceState,
  hydrateCommonAcademicData,
  publishCommonDataToFirestore,
} from '../services/commonAcademicSyncService';
import type { CommonDataSourceState, DepartmentOfficer, FacultyProfile } from '../types/faculty';

export type DirectoryTab = 'faculty' | 'free' | 'officers' | 'labs';

interface CampusDirectoryProps {
  onBack: () => void;
  initialTab?: DirectoryTab;
  onOpenTeacherProfile: (teacherId: string) => void;
}

export interface CampusRoom {
  id: string;
  name: string;
  floor: string;
  room: string;
  type: string;
  order?: number;
  isDefault?: boolean;
}

const DEFAULT_CAMPUS_ROOMS: CampusRoom[] = [
  {
    id: 'default-room-1',
    name: 'Software Engineering Lab (Lab 1)',
    floor: '5th Floor, West Wing',
    room: 'Room 501',
    type: 'Computer Lab',
    order: 1,
    isDefault: true,
  },
  {
    id: 'default-room-2',
    name: 'Networking & IoT Lab (Lab 2)',
    floor: '5th Floor, East Wing',
    room: 'Room 502',
    type: 'Hardware Lab',
    order: 2,
    isDefault: true,
  },
  {
    id: 'default-room-3',
    name: 'AI & Robotics Research Lab (Lab 3)',
    floor: '6th Floor, North Wing',
    room: 'Room 603',
    type: 'Research Lab',
    order: 3,
    isDefault: true,
  },
  {
    id: 'default-room-4',
    name: 'Programming & Database Lab (Lab 4)',
    floor: '6th Floor, South Wing',
    room: 'Room 605',
    type: 'Computer Lab',
    order: 4,
    isDefault: true,
  },
  {
    id: 'default-room-5',
    name: 'CSE Department Office',
    floor: '5th Floor, Central Lobby',
    room: 'Room 500',
    type: 'Office',
    order: 5,
    isDefault: true,
  },
  {
    id: 'default-room-6',
    name: 'Central Library & Study Hall',
    floor: '3rd Floor, Main Building',
    room: 'Room 301',
    type: 'Library',
    order: 6,
    isDefault: true,
  },
];

const ROOM_TYPES = [
  'Computer Lab',
  'Hardware Lab',
  'Research Lab',
  'Office',
  'Library',
  'Classroom',
  'Auditorium',
];

type FacultyCategoryFilter = 'all' | 'regular' | 'adjunct' | 'leave' | 'shortlist';

export function CampusDirectory({
  onBack,
  initialTab = 'faculty',
  onOpenTeacherProfile,
}: CampusDirectoryProps) {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes('Admin'));

  const [tab, setTab] = useState<DirectoryTab>(initialTab);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FacultyCategoryFilter>('all');
  const [selectedField, setSelectedField] = useState('');
  const [shortlistedIds, setShortlistedIds] = useState<string[]>(() => getShortlistedFacultyIds());

  // Synced VU CSE faculty & officers state (instant bundled fallback)
  const [facultyList, setFacultyList] = useState<FacultyProfile[]>(() => getAllFaculty());
  const [officersList, setOfficersList] = useState<DepartmentOfficer[]>(() => getAllOfficers());
  const [sourceState, setSourceState] = useState<CommonDataSourceState>(() =>
    getCommonDataSourceState()
  );
  const [isPublishingCommon, setIsPublishingCommon] = useState(false);

  // Labs & Rooms Firestore state (preserved from existing implementation)
  const [cloudRooms, setCloudRooms] = useState<CampusRoom[]>([]);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [isSeedingRooms, setIsSeedingRooms] = useState(false);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [savingRoom, setSavingRoom] = useState(false);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [roomForm, setRoomForm] = useState({
    name: '',
    floor: '',
    room: '',
    type: 'Computer Lab',
    order: 10,
  });

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Refresh shortlist when returning to directory
  useEffect(() => {
    setShortlistedIds(getShortlistedFacultyIds());
  }, [tab]);

  // One-time read-only cloud hydration for common faculty/officers/routine (10 min cache)
  useEffect(() => {
    let active = true;
    hydrateCommonAcademicData().then((state) => {
      if (!active) return;
      setSourceState(state);
      setFacultyList([...getAllFaculty()]);
      setOfficersList([...getAllOfficers()]);
    });
    return () => {
      active = false;
    };
  }, []);

  // Existing live listener for Labs & Rooms
  useEffect(() => {
    if (!user?.id) return;
    const unsubRooms = onSnapshot(
      query(collection(db, 'campus_rooms'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CampusRoom, 'id'>),
        }));
        list.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
        setCloudRooms(list);
        setRoomsLoaded(true);
      },
      (err) => {
        console.warn('campus_rooms listener fallback:', err);
        setRoomsLoaded(true);
      }
    );
    return () => unsubRooms();
  }, [user?.id]);

  const researchChips = useMemo(() => getResearchFilterChips(), [facultyList]);
  const routineData = useMemo(() => getCurrentRoutineData(), [sourceState]);

  const usingDefaultRooms = roomsLoaded && cloudRooms.length === 0;
  const activeRooms = cloudRooms.length > 0 ? cloudRooms : DEFAULT_CAMPUS_ROOMS;

  const filteredFaculty = useMemo(() => {
    const q = search.trim().toLowerCase();
    return facultyList.filter((f) => {
      if (categoryFilter === 'regular' && f.faculty_type !== 'Regular') return false;
      if (categoryFilter === 'adjunct' && f.faculty_type !== 'Adjunct') return false;
      if (categoryFilter === 'leave' && f.status !== 'On Study Leave') return false;
      if (categoryFilter === 'shortlist' && !shortlistedIds.includes(f.id)) return false;
      if (selectedField && !(f.research_fields || []).includes(selectedField)) return false;
      if (!q) return true;
      return `${f.name} ${f.designation} ${f.degree} ${f.email} ${(f.research_fields || []).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [facultyList, categoryFilter, selectedField, shortlistedIds, search]);

  const filteredOfficers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return officersList;
    return officersList.filter((o) =>
      `${o.name} ${o.designation} ${o.degree} ${o.email} ${(o.officer_roles || []).join(' ')}`
        .toLowerCase()
        .includes(q)
    );
  }, [officersList, search]);

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeRooms;
    return activeRooms.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.room.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q) ||
        r.floor.toLowerCase().includes(q)
    );
  }, [activeRooms, search]);

  const handlePublishCommonData = async () => {
    if (!isAdmin || !user?.id || isPublishingCommon) return;
    setIsPublishingCommon(true);
    try {
      const res = await publishCommonDataToFirestore(user.id, user.fullName);
      setSourceState(getCommonDataSourceState());
      showToast(
        `Synced ${res.facultyCount} faculty, ${res.officerCount} officers & ${res.semesterCount} semesters`,
        'success'
      );
    } catch (err) {
      console.error('Publish common academic data error:', err);
      showToast('Sync failed. Check Admin access.', 'error');
    } finally {
      setIsPublishingCommon(false);
    }
  };

  const handlePublishDefaultRooms = async () => {
    if (!isAdmin || !user?.id || isSeedingRooms || cloudRooms.length > 0) return;
    setIsSeedingRooms(true);
    try {
      const batch = writeBatch(db);
      DEFAULT_CAMPUS_ROOMS.forEach((r, idx) => {
        batch.set(doc(db, 'campus_rooms', `vu_room_${idx + 1}`), {
          name: r.name,
          floor: r.floor,
          room: r.room,
          type: r.type,
          order: idx + 1,
          updatedBy: user.id,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'seed_campus_rooms',
        targetType: 'campus_rooms',
        targetId: 'defaults',
        details: 'Published default VU CSE labs & rooms records to Firestore',
      });
      showToast('Default labs & rooms published to cloud!', 'success');
    } catch (err) {
      console.error('Publish rooms error:', err);
      showToast('Failed to publish labs & rooms.', 'error');
    } finally {
      setIsSeedingRooms(false);
    }
  };

  const openAddRoom = () => {
    setEditingRoomId(null);
    setRoomForm({
      name: '',
      floor: '',
      room: '',
      type: 'Computer Lab',
      order: activeRooms.length + 1,
    });
    setRoomModalOpen(true);
  };

  const openEditRoom = (r: CampusRoom) => {
    setEditingRoomId(r.id);
    setRoomForm({
      name: r.name,
      floor: r.floor,
      room: r.room,
      type: r.type,
      order: r.order ?? 10,
    });
    setRoomModalOpen(true);
  };

  const handleSaveRoom = async () => {
    if (!isAdmin || !user?.id || savingRoom) return;
    const name = roomForm.name.trim().slice(0, 120);
    const floor = roomForm.floor.trim().slice(0, 100);
    const room = roomForm.room.trim().slice(0, 40);
    const type = roomForm.type.trim().slice(0, 40) || 'Computer Lab';
    const order = Math.max(0, Math.min(999, Math.round(Number(roomForm.order) || 10)));

    if (!name || !room) {
      showToast('Lab/Room Name and Room Number are required.', 'error');
      return;
    }

    setSavingRoom(true);
    try {
      const payload = {
        name,
        floor,
        room,
        type,
        order,
        updatedBy: user.id,
        updatedAt: serverTimestamp(),
      };
      if (usingDefaultRooms) {
        const batch = writeBatch(db);
        DEFAULT_CAMPUS_ROOMS.forEach((r, idx) => {
          const isTarget = editingRoomId === r.id;
          batch.set(
            doc(db, 'campus_rooms', `vu_room_${idx + 1}`),
            isTarget
              ? payload
              : {
                  name: r.name,
                  floor: r.floor,
                  room: r.room,
                  type: r.type,
                  order: idx + 1,
                  updatedBy: user.id,
                  updatedAt: serverTimestamp(),
                }
          );
        });
        if (!editingRoomId) {
          batch.set(doc(collection(db, 'campus_rooms')), payload);
        }
        await batch.commit();
        showToast(editingRoomId ? 'Lab/Room updated & synced!' : 'Lab/Room added!', 'success');
      } else if (editingRoomId) {
        await updateDoc(doc(db, 'campus_rooms', editingRoomId), payload);
        showToast('Lab/Room updated!', 'success');
      } else {
        await addDoc(collection(db, 'campus_rooms'), payload);
        showToast('Lab/Room added to directory!', 'success');
      }
      setRoomModalOpen(false);
      setEditingRoomId(null);
    } catch (err) {
      console.error('Save room error:', err);
      showToast('Failed to save room entry.', 'error');
    } finally {
      setSavingRoom(false);
    }
  };

  const handleDeleteRoom = async (id: string) => {
    if (!isAdmin || !user?.id) return;
    try {
      await deleteDoc(doc(db, 'campus_rooms', id));
      setConfirmDeleteRoomId(null);
      showToast('Lab/Room removed', 'info');
    } catch (err) {
      console.error('Delete room error:', err);
      showToast('Failed to delete entry.', 'error');
    }
  };

  const copyText = async (value: string, label: string) => {
    const ok = await copyTextToClipboard(value);
    showToast(ok ? `Copied ${label}` : 'Could not copy to clipboard.', ok ? 'success' : 'error');
  };

  const regularCount = useMemo(
    () => facultyList.filter((f) => f.faculty_type === 'Regular').length,
    [facultyList]
  );
  const adjunctCount = useMemo(
    () => facultyList.filter((f) => f.faculty_type === 'Adjunct').length,
    [facultyList]
  );
  const leaveCount = useMemo(
    () => facultyList.filter((f) => f.status === 'On Study Leave').length,
    [facultyList]
  );

  const cloudAllSynced =
    sourceState.facultySource === 'cloud' &&
    sourceState.officersSource === 'cloud' &&
    sourceState.routineSource === 'cloud';

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go Back"
            className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Faculty &amp; Campus
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate tabular-nums">
              {facultyList.length} Faculty · {officersList.length} Officers
            </p>
          </div>
        </div>

        {isAdmin && tab === 'labs' && (
          <button
            type="button"
            onClick={openAddRoom}
            className="px-3 py-2 rounded-[12px] bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-[11.5px] font-extrabold flex items-center gap-1 shadow-sm active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <Plus size={14} strokeWidth={2.6} /> Add Room
          </button>
        )}
      </header>

      <div className="p-5 space-y-4">
        {!search.trim() && tab === 'faculty' && (
          <PageFeatureBanner banner={PAGE_BANNERS.directory} />
        )}

        {/* Admin Cloud Sync Bar */}
        {isAdmin && (tab === 'faculty' || tab === 'officers') && (
          <div className="bg-[#EBF3FF] dark:bg-[#132446] border border-[#C6DDFF] dark:border-[#243E73] rounded-[18px] p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-extrabold text-[#0B1E5B] dark:text-white flex items-center gap-1.5">
                <Cloud size={14} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                {cloudAllSynced ? 'Cloud Synced' : 'Publish to Cloud'}
              </p>
              <p className="text-[10.5px] font-medium text-[#334155] dark:text-slate-300 mt-0.5 tabular-nums">
                {facultyList.length} faculty · {officersList.length} officers · 8 semesters
              </p>
            </div>
            <button
              type="button"
              onClick={handlePublishCommonData}
              disabled={isPublishingCommon}
              className="px-3 py-2 rounded-[11px] bg-[#1A64F0] hover:bg-[#1554CC] text-white text-[11px] font-extrabold flex items-center gap-1.5 shrink-0 disabled:opacity-55 cursor-pointer"
            >
              <UploadCloud size={13} />
              {isPublishingCommon ? 'Syncing...' : cloudAllSynced ? 'Re-sync' : 'Publish'}
            </button>
          </div>
        )}

        {/* Primary 4-Tab Bar */}
        <div className="bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[15px] grid grid-cols-4 gap-1 border border-[#DCE8FA] dark:border-[#1E2E52]">
          {(
            [
              { id: 'faculty', label: 'Faculty', icon: GraduationCap },
              { id: 'free', label: 'Free Now', icon: Clock },
              { id: 'officers', label: 'Officers', icon: Users },
              { id: 'labs', label: 'Labs', icon: Monitor },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  setConfirmDeleteRoomId(null);
                }}
                className={`relative py-2 rounded-[11px] text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-[#475569] dark:text-slate-300'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="directoryPrimaryTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                    className="absolute inset-0 rounded-[11px] bg-[#1A64F0] shadow-sm"
                  />
                )}
                <Icon size={14} className="relative z-10" />
                <span className="relative z-10 leading-tight">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Shared Search Bar (except Free Now which has its own compact controls) */}
        {tab !== 'free' && (
          <div className="relative">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                tab === 'faculty'
                  ? 'Search faculty...'
                  : tab === 'officers'
                    ? 'Search officers...'
                    : 'Search labs & rooms...'
              }
              className="w-full bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] rounded-[14px] py-3 pl-11 pr-9 text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none shadow-[0_4px_16px_rgba(15,23,42,0.04)] focus:border-[#1A64F0]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#475569] cursor-pointer"
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>
        )}

        {/* TAB 1: FULL 71 FACULTY DIRECTORY */}
        {tab === 'faculty' && (
          <div className="space-y-3.5">
            {/* Category Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                [
                  { id: 'all', label: `All (${facultyList.length})` },
                  { id: 'regular', label: `Regular (${regularCount})` },
                  { id: 'adjunct', label: `Adjunct (${adjunctCount})` },
                  { id: 'leave', label: `Study Leave (${leaveCount})` },
                  { id: 'shortlist', label: `Saved (${shortlistedIds.length})` },
                ] as const
              ).map((opt) => {
                const active = categoryFilter === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCategoryFilter(opt.id)}
                    className={`px-3 py-1.5 rounded-[10px] text-[11px] font-bold whitespace-nowrap border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#1A64F0] text-white border-[#1A64F0] shadow-sm'
                        : 'bg-white dark:bg-[#111B33] border-[#DCE8FA] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {/* 11 Research Field Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedField('')}
                className={`px-2.5 py-1 rounded-[9px] text-[10.5px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                  selectedField === ''
                    ? 'bg-[#0B1E5B] text-white border-[#0B1E5B] dark:bg-[#2B7BFF] dark:border-[#2B7BFF]'
                    : 'bg-[#F5F8FF] dark:bg-[#0D162D] border-[#E2ECFA] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                }`}
              >
                All Fields
              </button>
              {researchChips.map((chip) => {
                const active = selectedField === chip.field;
                return (
                  <button
                    key={chip.field}
                    type="button"
                    onClick={() => setSelectedField(active ? '' : chip.field)}
                    className={`px-2.5 py-1 rounded-[9px] text-[10.5px] font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0B1E5B] text-white border-[#0B1E5B] dark:bg-[#2B7BFF] dark:border-[#2B7BFF]'
                        : 'bg-[#F5F8FF] dark:bg-[#0D162D] border-[#E2ECFA] dark:border-[#1E2E52] text-[#475569] dark:text-slate-300'
                    }`}
                  >
                    {chip.field} ({chip.faculty_count})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between px-0.5">
              <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
                {filteredFaculty.length} faculty
              </p>
              {(selectedField || categoryFilter !== 'all' || search.trim()) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedField('');
                    setCategoryFilter('all');
                    setSearch('');
                  }}
                  className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {filteredFaculty.length === 0 ? (
              <div className="bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] p-8 rounded-[20px] text-center text-[12.5px] font-semibold text-[#64748B] dark:text-slate-400">
                No matching faculty.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredFaculty.map((f) => {
                  const live = getTeacherLiveStatus(f.id, routineData, facultyList);
                  const isSaved = shortlistedIds.includes(f.id);
                  const statusTone =
                    live.state === 'free'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : live.state === 'in_class'
                        ? 'text-[#1A64F0] dark:text-[#60A5FA]'
                        : live.state === 'on_leave'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[#64748B] dark:text-slate-400';

                  return (
                    <motion.button
                      key={f.id}
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => onOpenTeacherProfile(f.id)}
                      className="w-full text-left bg-white dark:bg-[#111B33] border border-[#E2ECFA] dark:border-[#1E2E52] hover:border-[#1A64F0]/60 rounded-[20px] p-3.5 shadow-[0_6px_18px_-10px_rgba(15,23,42,0.14)] transition-all flex items-start gap-3.5 cursor-pointer"
                    >
                      <FacultyAvatar
                        name={f.name}
                        photoUrl={f.photo_url}
                        hasRealPhoto={f.has_real_photo}
                        size="lg"
                      />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white leading-snug truncate">
                            {f.name}
                          </h3>
                          {isSaved && (
                            <Bookmark
                              size={13}
                              className="text-[#1A64F0] dark:text-[#60A5FA] fill-[#1A64F0] shrink-0 mt-0.5"
                            />
                          )}
                        </div>

                        <p className="text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] mt-0.5 truncate">
                          {f.designation}
                          {f.faculty_type !== 'Regular' && (
                            <span className="text-[#94A3B8] font-medium"> · {f.faculty_type}</span>
                          )}
                        </p>

                        <p className={`text-[11px] font-semibold mt-1 truncate ${statusTone}`}>
                          {live.headline}
                          {live.detail ? (
                            <span className="opacity-75 font-medium"> · {live.detail}</span>
                          ) : null}
                        </p>

                        <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-[#EDF3FC] dark:border-[#1B2B4C] text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
                          <span className="truncate flex items-center gap-1">
                            {f.top_research_fields?.[0] ? (
                              <>
                                <BookOpen size={11} className="text-[#1A64F0] shrink-0" />
                                <span className="truncate">{f.top_research_fields[0]}</span>
                              </>
                            ) : (
                              <span className="truncate">{f.email || ''}</span>
                            )}
                          </span>
                          <span className="flex items-center gap-1 text-[#1A64F0] dark:text-[#60A5FA] font-bold shrink-0 tabular-nums">
                            {f.publication_count > 0 ? `${f.publication_count} papers` : ''}
                            <ChevronRight size={13} />
                          </span>
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FREE TEACHERS FINDER ("WHO'S FREE?") */}
        {tab === 'free' && (
          <FreeTeachersFinder
            onSelectTeacher={onOpenTeacherProfile}
            externalSearch={search}
          />
        )}

        {/* TAB 3: 9 DEPARTMENT OFFICERS */}
        {tab === 'officers' && (
          <div className="space-y-2.5">
            {filteredOfficers.length === 0 ? (
              <div className="bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] p-8 rounded-[20px] text-center text-[12.5px] font-semibold text-[#64748B]">
                No matching officers.
              </div>
            ) : (
              filteredOfficers.map((o) => (
                <article
                  key={o.id}
                  className="bg-white dark:bg-[#111B33] border border-[#E2ECFA] dark:border-[#1E2E52] rounded-[20px] p-4 space-y-3 shadow-[0_6px_18px_-10px_rgba(15,23,42,0.12)]"
                >
                  <div className="flex items-start gap-3.5">
                    <FacultyAvatar
                      name={o.name}
                      photoUrl={o.photo_url}
                      hasRealPhoto={o.has_real_photo}
                      size="lg"
                    />
                    <div className="flex-1 min-w-0">
                      <h3 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                        {o.name}
                      </h3>
                      <p className="text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] mt-0.5">
                        {o.designation}
                        {o.officer_roles?.length ? ` · ${o.officer_roles.join(', ')}` : ''}
                      </p>
                      {o.degree && (
                        <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 mt-1 line-clamp-2">
                          {o.degree}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#EDF3FC] dark:border-[#1B2B4C]">
                    {o.email ? (
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Mail size={13} className="text-[#1A64F0] shrink-0" />
                        <span className="text-[11.5px] font-semibold text-[#334155] dark:text-slate-300 truncate">
                          {o.email}
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(o.email, 'email')}
                          className="p-1 rounded-md bg-[#EBF3FF] dark:bg-[#192B52] text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                          title="Copy email"
                        >
                          <Copy size={11} />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-[#64748B]">No email</span>
                    )}

                    {isValidSafeExternalUrl(o.profile_url) && (
                      <a
                        href={o.profile_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]"
                      >
                        VU Profile <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* TAB 4: LABS & ROOMS (PRESERVED) */}
        {tab === 'labs' && (
          <div className="space-y-3">
            {isAdmin && usingDefaultRooms && (
              <div className="clay-glass p-3.5 rounded-[18px] border border-[#BFD6FA] dark:border-blue-500/30 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12px] font-extrabold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                    <Building2 size={13} className="text-[#1A64F0]" /> Starter Labs Preview
                  </p>
                  <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                    Publish default labs &amp; rooms to Firestore to manage live.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handlePublishDefaultRooms}
                  disabled={isSeedingRooms}
                  className="px-3 py-2 rounded-[10px] gradient-btn text-[11px] font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50 cursor-pointer"
                >
                  <UploadCloud size={13} /> {isSeedingRooms ? 'Publishing...' : 'Publish'}
                </button>
              </div>
            )}

            {filteredRooms.length === 0 ? (
              <div className="clay-glass p-8 rounded-[20px] text-center text-xs font-bold text-[#64748B]">
                No labs or rooms match &quot;{search}&quot;.
              </div>
            ) : (
              filteredRooms.map((r) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="clay-glass clay-hover p-4 rounded-[20px] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-[14px] bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] dark:border-[#1A64F0]/30 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                      <Building2 size={20} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                        {r.type}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white truncate">
                        {r.name}
                      </h3>
                      {r.floor && (
                        <p className="text-[11px] font-medium text-[#64748B] mt-0.5">{r.floor}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2.5 py-1.5 rounded-[10px] bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#0F172A] dark:text-white font-mono text-xs font-extrabold">
                      {r.room}
                    </span>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditRoom(r)}
                          className="p-2 rounded-[10px] bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#475569] dark:text-slate-300 cursor-pointer"
                          title="Edit Room"
                        >
                          <Pencil size={13} />
                        </button>
                        {!r.isDefault &&
                          (confirmDeleteRoomId === r.id ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteRoom(r.id)}
                              className="px-2 py-1.5 rounded-[10px] bg-rose-500 text-white text-[10px] font-bold cursor-pointer"
                            >
                              Delete?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteRoomId(r.id)}
                              className="p-2 rounded-[10px] bg-rose-50 dark:bg-rose-500/10 text-rose-500 cursor-pointer"
                              title="Delete Room"
                            >
                              <Trash2 size={13} />
                            </button>
                          ))}
                      </>
                    )}
                  </div>
                </motion.div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Admin Room Create / Edit Modal */}
      <ModalPortal>
        <AnimatePresence>
          {roomModalOpen && (
            <div
              onClick={() => setRoomModalOpen(false)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-5 safe-top safe-bottom"
            >
              <motion.div
                onClick={(e) => e.stopPropagation()}
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                className="clay-glass w-full max-w-sm rounded-[24px] p-5 shadow-2xl max-h-[88dvh] overflow-y-auto space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white">
                    {editingRoomId ? 'Edit Lab / Room' : 'Add Lab / Room'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setRoomModalOpen(false)}
                    className="w-8 h-8 rounded-full bg-[#EBF3FF] dark:bg-slate-800 flex items-center justify-center text-[#64748B] cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="space-y-2.5">
                  <input
                    placeholder="Lab / Room Name (e.g. AI & Robotics Lab)"
                    value={roomForm.name}
                    onChange={(e) => setRoomForm({ ...roomForm, name: e.target.value })}
                    maxLength={120}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Room No (e.g. Room 603)"
                      value={roomForm.room}
                      onChange={(e) => setRoomForm({ ...roomForm, room: e.target.value })}
                      maxLength={40}
                      className="h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                    <select
                      value={roomForm.type}
                      onChange={(e) => setRoomForm({ ...roomForm, type: e.target.value })}
                      className="h-11 px-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                    >
                      {ROOM_TYPES.map((rt) => (
                        <option key={rt} value={rt}>
                          {rt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    placeholder="Floor / Building (e.g. 6th Floor, North Wing)"
                    value={roomForm.floor}
                    onChange={(e) => setRoomForm({ ...roomForm, floor: e.target.value })}
                    maxLength={100}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setRoomModalOpen(false)}
                      className="flex-1 py-3 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-xs font-bold text-[#475569] dark:text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveRoom}
                      disabled={savingRoom}
                      className="flex-1 py-3 rounded-xl gradient-btn text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {savingRoom ? 'Saving...' : editingRoomId ? 'Update' : 'Add Room'}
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
