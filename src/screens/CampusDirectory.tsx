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
  Search,
  Mail,
  MapPin,
  Clock,
  Building2,
  Copy,
  GraduationCap,
  Monitor,
  Plus,
  Pencil,
  Trash2,
  X,
  Phone,
  UploadCloud,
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

interface CampusDirectoryProps {
  onBack: () => void;
}

export interface FacultyMember {
  id: string;
  name: string;
  designation: string;
  room: string;
  email: string;
  consultation: string;
  research: string;
  phone?: string;
  order?: number;
  isDefault?: boolean;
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

const DEFAULT_FACULTY_LIST: FacultyMember[] = [
  {
    id: 'default-fac-1',
    name: 'Prof. Dr. Md. Khademul Islam Molla',
    designation: 'Coordinator & Professor, Dept. of CSE',
    room: 'Admin Block - 402',
    email: 'head.cse@vu.edu.bd',
    consultation: 'Sun–Wed: 11:00 AM – 1:00 PM',
    research: 'Signal Processing, Machine Learning',
    order: 1,
    isDefault: true,
  },
  {
    id: 'default-fac-2',
    name: 'Dr. Md. Rashedul Islam',
    designation: 'Associate Professor, Dept. of CSE',
    room: 'Academic Block - 504',
    email: 'rashedul.cse@vu.edu.bd',
    consultation: 'Sun–Tue: 2:00 PM – 4:00 PM',
    research: 'Computer Networks, IoT Security',
    order: 2,
    isDefault: true,
  },
  {
    id: 'default-fac-3',
    name: 'Md. Repon Islam',
    designation: 'Assistant Professor, Dept. of CSE',
    room: 'CSE Faculty Room - 508',
    email: 'repon.cse@vu.edu.bd',
    consultation: 'Mon–Thu: 12:00 PM – 2:00 PM',
    research: 'Software Engineering, Cloud Computing',
    order: 3,
    isDefault: true,
  },
  {
    id: 'default-fac-4',
    name: 'Mst. Jannatul Ferdous',
    designation: 'Senior Lecturer, Dept. of CSE',
    room: 'CSE Faculty Room - 510',
    email: 'jannatul.cse@vu.edu.bd',
    consultation: 'Sun–Wed: 10:30 AM – 12:30 PM',
    research: 'Data Mining, NLP',
    order: 4,
    isDefault: true,
  },
  {
    id: 'default-fac-5',
    name: 'Md. Sabbir Hossain',
    designation: 'Lecturer, Dept. of CSE',
    room: 'CSE Faculty Room - 512',
    email: 'sabbir.cse@vu.edu.bd',
    consultation: 'Sun–Thu: 1:30 PM – 3:30 PM',
    research: 'Algorithms, Competitive Programming',
    order: 5,
    isDefault: true,
  },
];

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

const ROOM_TYPES = ['Computer Lab', 'Hardware Lab', 'Research Lab', 'Office', 'Library', 'Classroom', 'Auditorium'];

export function CampusDirectory({ onBack }: CampusDirectoryProps) {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.roles?.includes('Admin'));

  const [tab, setTab] = useState<'faculty' | 'labs'>('faculty');
  const [search, setSearch] = useState('');

  const [cloudFaculty, setCloudFaculty] = useState<FacultyMember[]>([]);
  const [cloudRooms, setCloudRooms] = useState<CampusRoom[]>([]);
  const [facultyLoaded, setFacultyLoaded] = useState(false);
  const [roomsLoaded, setRoomsLoaded] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Admin modal state
  const [modalMode, setModalMode] = useState<'faculty' | 'room' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [facultyForm, setFacultyForm] = useState({
    name: '',
    designation: '',
    room: '',
    email: '',
    consultation: '',
    research: '',
    phone: '',
    order: 10,
  });

  const [roomForm, setRoomForm] = useState({
    name: '',
    floor: '',
    room: '',
    type: 'Computer Lab',
    order: 10,
  });

  useEffect(() => {
    if (!user?.id) return;

    const unsubFaculty = onSnapshot(
      query(collection(db, 'campus_faculty'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FacultyMember, 'id'>),
        }));
        list.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
        setCloudFaculty(list);
        setFacultyLoaded(true);
      },
      (err) => {
        console.warn('campus_faculty listener fallback:', err);
        setFacultyLoaded(true);
      }
    );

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

    return () => {
      unsubFaculty();
      unsubRooms();
    };
  }, [user?.id]);

  const usingDefaultFaculty = facultyLoaded && cloudFaculty.length === 0;
  const usingDefaultRooms = roomsLoaded && cloudRooms.length === 0;

  const activeFaculty = cloudFaculty.length > 0 ? cloudFaculty : DEFAULT_FACULTY_LIST;
  const activeRooms = cloudRooms.length > 0 ? cloudRooms : DEFAULT_CAMPUS_ROOMS;

  const filteredFaculty = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return activeFaculty;
    return activeFaculty.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.research.toLowerCase().includes(q) ||
        f.designation.toLowerCase().includes(q) ||
        f.room.toLowerCase().includes(q) ||
        f.email.toLowerCase().includes(q)
    );
  }, [activeFaculty, search]);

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

  const copyText = async (value: string, label: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      showToast(`Copied ${label}`, 'success');
    } else {
      showToast('Could not copy to clipboard.', 'error');
    }
  };

  const handlePublishDefaults = async () => {
    if (!isAdmin || !user?.id || isSeeding) return;
    setIsSeeding(true);
    try {
      const batch = writeBatch(db);
      if (tab === 'faculty' && cloudFaculty.length === 0) {
        DEFAULT_FACULTY_LIST.forEach((f, idx) => {
          batch.set(doc(db, 'campus_faculty', `vu_fac_${idx + 1}`), {
            name: f.name,
            designation: f.designation,
            room: f.room,
            email: f.email,
            consultation: f.consultation,
            research: f.research,
            phone: '',
            order: idx + 1,
            updatedBy: user.id,
            updatedAt: serverTimestamp(),
          });
        });
      } else if (tab === 'labs' && cloudRooms.length === 0) {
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
      }
      await batch.commit();
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: tab === 'faculty' ? 'seed_campus_faculty' : 'seed_campus_rooms',
        targetType: tab === 'faculty' ? 'campus_faculty' : 'campus_rooms',
        targetId: 'defaults',
        details: `Published default VU CSE ${tab} records to Firestore`,
      });
      showToast(
        tab === 'faculty'
          ? 'Default faculty directory published to cloud!'
          : 'Default labs & rooms published to cloud!',
        'success'
      );
    } catch (err) {
      console.error('Publish defaults error:', err);
      showToast('Failed to publish defaults. Check admin permissions.', 'error');
    } finally {
      setIsSeeding(false);
    }
  };

  const openAddModal = () => {
    setEditingId(null);
    if (tab === 'faculty') {
      setFacultyForm({
        name: '',
        designation: 'Lecturer, Dept. of CSE',
        room: '',
        email: '',
        consultation: 'Sun–Wed: 11:00 AM – 1:00 PM',
        research: '',
        phone: '',
        order: activeFaculty.length + 1,
      });
      setModalMode('faculty');
    } else {
      setRoomForm({
        name: '',
        floor: '',
        room: '',
        type: 'Computer Lab',
        order: activeRooms.length + 1,
      });
      setModalMode('room');
    }
  };

  const openEditFaculty = (f: FacultyMember) => {
    setEditingId(f.id);
    setFacultyForm({
      name: f.name,
      designation: f.designation,
      room: f.room,
      email: f.email,
      consultation: f.consultation,
      research: f.research,
      phone: f.phone || '',
      order: f.order ?? 10,
    });
    setModalMode('faculty');
  };

  const openEditRoom = (r: CampusRoom) => {
    setEditingId(r.id);
    setRoomForm({
      name: r.name,
      floor: r.floor,
      room: r.room,
      type: r.type,
      order: r.order ?? 10,
    });
    setModalMode('room');
  };

  const handleSaveFaculty = async () => {
    if (!isAdmin || !user?.id || saving) return;
    const name = facultyForm.name.trim().slice(0, 120);
    const designation = facultyForm.designation.trim().slice(0, 120);
    const room = facultyForm.room.trim().slice(0, 80);
    const email = facultyForm.email.trim().slice(0, 140);
    const consultation = facultyForm.consultation.trim().slice(0, 120);
    const research = facultyForm.research.trim().slice(0, 240);
    const phone = facultyForm.phone.trim().slice(0, 32);
    const order = Math.max(0, Math.min(999, Math.round(Number(facultyForm.order) || 10)));

    if (!name || !designation) {
      showToast('Faculty Name and Designation are required.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        designation,
        room,
        email,
        consultation,
        research,
        phone,
        order,
        updatedBy: user.id,
        updatedAt: serverTimestamp(),
      };
      if (usingDefaultFaculty) {
        const batch = writeBatch(db);
        DEFAULT_FACULTY_LIST.forEach((f, idx) => {
          const isTarget = editingId === f.id;
          batch.set(
            doc(db, 'campus_faculty', `vu_fac_${idx + 1}`),
            isTarget
              ? payload
              : {
                  name: f.name,
                  designation: f.designation,
                  room: f.room,
                  email: f.email,
                  consultation: f.consultation,
                  research: f.research,
                  phone: '',
                  order: idx + 1,
                  updatedBy: user.id,
                  updatedAt: serverTimestamp(),
                }
          );
        });
        if (!editingId) {
          batch.set(doc(collection(db, 'campus_faculty')), payload);
        }
        await batch.commit();
        showToast(editingId ? 'Faculty updated & synced to cloud!' : 'Faculty added & directory synced!', 'success');
      } else if (editingId) {
        await updateDoc(doc(db, 'campus_faculty', editingId), payload);
        showToast('Faculty entry updated!', 'success');
      } else {
        await addDoc(collection(db, 'campus_faculty'), payload);
        showToast('Faculty added to directory!', 'success');
      }
      setModalMode(null);
      setEditingId(null);
    } catch (err) {
      console.error('Save faculty error:', err);
      showToast('Failed to save faculty entry.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRoom = async () => {
    if (!isAdmin || !user?.id || saving) return;
    const name = roomForm.name.trim().slice(0, 120);
    const floor = roomForm.floor.trim().slice(0, 100);
    const room = roomForm.room.trim().slice(0, 40);
    const type = roomForm.type.trim().slice(0, 40) || 'Computer Lab';
    const order = Math.max(0, Math.min(999, Math.round(Number(roomForm.order) || 10)));

    if (!name || !room) {
      showToast('Lab/Room Name and Room Number are required.', 'error');
      return;
    }

    setSaving(true);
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
          const isTarget = editingId === r.id;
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
        if (!editingId) {
          batch.set(doc(collection(db, 'campus_rooms')), payload);
        }
        await batch.commit();
        showToast(editingId ? 'Lab/Room updated & synced to cloud!' : 'Lab/Room added & directory synced!', 'success');
      } else if (editingId) {
        await updateDoc(doc(db, 'campus_rooms', editingId), payload);
        showToast('Lab/Room updated!', 'success');
      } else {
        await addDoc(collection(db, 'campus_rooms'), payload);
        showToast('Lab/Room added to directory!', 'success');
      }
      setModalMode(null);
      setEditingId(null);
    } catch (err) {
      console.error('Save room error:', err);
      showToast('Failed to save room entry.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEntry = async (kind: 'faculty' | 'room', id: string) => {
    if (!isAdmin || !user?.id) return;
    try {
      await deleteDoc(doc(db, kind === 'faculty' ? 'campus_faculty' : 'campus_rooms', id));
      setConfirmDeleteId(null);
      showToast(kind === 'faculty' ? 'Faculty removed' : 'Lab/Room removed', 'info');
    } catch (err) {
      console.error('Delete directory entry error:', err);
      showToast('Failed to delete entry.', 'error');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header clay-header flex items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-[14px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-transform shrink-0"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight truncate">
              Campus & Faculty
            </h1>
            <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA]">
              VU CSE Live Directory & Lab Locator
            </p>
          </div>
        </div>
        {isAdmin && (
          <button
            type="button"
            onClick={openAddModal}
            className="px-3 py-2 rounded-[12px] clay-glass-blue text-white text-[11px] font-bold flex items-center gap-1.5 active:scale-95 transition-transform shrink-0"
          >
            <Plus size={14} /> {tab === 'faculty' ? 'Add Faculty' : 'Add Room'}
          </button>
        )}
      </header>

      <div className="p-5 space-y-4">
        {!search.trim() && <PageFeatureBanner banner={PAGE_BANNERS.directory} />}

        {/* Admin Cloud Seeding Prompt when showing default fallback */}
        {isAdmin && ((tab === 'faculty' && usingDefaultFaculty) || (tab === 'labs' && usingDefaultRooms)) && (
          <div className="clay-glass p-3.5 rounded-[18px] border border-[#BFD6FA] dark:border-blue-500/30 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[12px] font-extrabold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                <Building2 size={13} className="text-[#1A64F0]" /> Starter Directory Preview
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                Publish these default {tab === 'faculty' ? 'faculty profiles' : 'labs & rooms'} to cloud to edit/delete live.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePublishDefaults}
              disabled={isSeeding}
              className="px-3 py-2 rounded-[10px] gradient-btn text-[11px] font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
            >
              <UploadCloud size={13} /> {isSeeding ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        )}

        {/* Search Bar */}
        <div className="relative">
          <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === 'faculty' ? 'Search faculty by name, room or research...' : 'Search lab, room number, or floor...'
            }
            className="w-full bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] rounded-[14px] py-3.5 pl-11 pr-4 text-xs font-bold text-[#0F172A] dark:text-white outline-none shadow-[0_4px_16px_rgba(15,23,42,0.04)] focus:border-[#1A64F0]"
          />
        </div>

        {/* Tab Toggle */}
        <div className="bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[14px] grid grid-cols-2 gap-1 border border-[#DCE8FA] dark:border-[#1E2E52]">
          <button
            type="button"
            onClick={() => {
              setTab('faculty');
              setConfirmDeleteId(null);
            }}
            className={`py-2.5 rounded-[10px] text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              tab === 'faculty'
                ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <GraduationCap size={15} /> Faculty ({filteredFaculty.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('labs');
              setConfirmDeleteId(null);
            }}
            className={`py-2.5 rounded-[10px] text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              tab === 'labs'
                ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <Monitor size={15} /> Labs & Rooms ({filteredRooms.length})
          </button>
        </div>

        {tab === 'faculty' ? (
          <div className="space-y-3">
            {filteredFaculty.length === 0 ? (
              <div className="clay-glass p-8 rounded-[20px] text-center text-xs font-bold text-[#64748B]">
                No faculty members match "{search}".
              </div>
            ) : (
              filteredFaculty.map((f) => (
                <motion.div
                  key={f.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="clay-glass clay-hover p-4.5 rounded-[20px] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white">{f.name}</h3>
                      <p className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] mt-0.5">{f.designation}</p>
                      {f.research && (
                        <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 mt-1">
                          Focus: {f.research}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {f.email && (
                        <button
                          type="button"
                          onClick={() => copyText(f.email, f.email)}
                          className="p-2 rounded-[11px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-all"
                          title="Copy Email"
                        >
                          <Copy size={13} />
                        </button>
                      )}
                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditFaculty(f)}
                            className="p-2 rounded-[11px] bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#475569] dark:text-slate-300 hover:text-[#1A64F0]"
                            title="Edit Faculty"
                          >
                            <Pencil size={13} />
                          </button>
                          {!f.isDefault &&
                            (confirmDeleteId === f.id ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteEntry('faculty', f.id)}
                                className="px-2 py-1.5 rounded-[10px] bg-rose-500 text-white text-[10px] font-bold"
                              >
                                Delete?
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(f.id)}
                                className="p-2 rounded-[11px] bg-rose-50 dark:bg-rose-500/10 text-rose-500"
                                title="Delete Faculty"
                              >
                                <Trash2 size={13} />
                              </button>
                            ))}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 text-[11px] text-[#475569] dark:text-slate-400 font-medium pt-2.5 border-t border-[#E2E8F0] dark:border-[#1E2E52]">
                    {f.room && (
                      <span className="flex items-center gap-2">
                        <MapPin size={13} className="text-rose-500 shrink-0" /> {f.room}
                      </span>
                    )}
                    {f.consultation && (
                      <span className="flex items-center gap-2">
                        <Clock size={13} className="text-amber-500 shrink-0" /> {f.consultation}
                      </span>
                    )}
                    {f.email && (
                      <span className="flex items-center gap-2">
                        <Mail size={13} className="text-[#1A64F0] shrink-0" /> {f.email}
                      </span>
                    )}
                    {f.phone && (
                      <span className="flex items-center gap-2">
                        <Phone size={13} className="text-emerald-500 shrink-0" /> {f.phone}
                      </span>
                    )}
                  </div>
                </motion.div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRooms.length === 0 ? (
              <div className="clay-glass p-8 rounded-[20px] text-center text-xs font-bold text-[#64748B]">
                No labs or rooms match "{search}".
              </div>
            ) : (
              filteredRooms.map((r) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="clay-glass clay-hover p-4.5 rounded-[20px] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-[14px] bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] dark:border-[#1A64F0]/30 clay-icon-well text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                      <Building2 size={20} />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                        {r.type}
                      </span>
                      <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white truncate">{r.name}</h3>
                      {r.floor && <p className="text-[11px] font-medium text-[#64748B] mt-0.5">{r.floor}</p>}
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
                          className="p-2 rounded-[10px] bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#475569] dark:text-slate-300"
                          title="Edit Room"
                        >
                          <Pencil size={13} />
                        </button>
                        {!r.isDefault &&
                          (confirmDeleteId === r.id ? (
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry('room', r.id)}
                              className="px-2 py-1.5 rounded-[10px] bg-rose-500 text-white text-[10px] font-bold"
                            >
                              Delete?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(r.id)}
                              className="p-2 rounded-[10px] bg-rose-50 dark:bg-rose-500/10 text-rose-500"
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

      {/* Admin Create / Edit Modal */}
      <ModalPortal>
        <AnimatePresence>
          {modalMode && (
            <div
              onClick={() => setModalMode(null)}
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
                  {editingId
                    ? modalMode === 'faculty'
                      ? 'Edit Faculty Member'
                      : 'Edit Lab / Room'
                    : modalMode === 'faculty'
                    ? 'Add Faculty Member'
                    : 'Add Lab / Room'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="w-8 h-8 rounded-full bg-[#EBF3FF] dark:bg-slate-800 flex items-center justify-center text-[#64748B]"
                >
                  <X size={16} />
                </button>
              </div>

              {modalMode === 'faculty' ? (
                <div className="space-y-2.5">
                  <input
                    placeholder="Full Name (e.g. Dr. Md. Rashedul Islam)"
                    value={facultyForm.name}
                    onChange={(e) => setFacultyForm({ ...facultyForm, name: e.target.value })}
                    maxLength={120}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                  <input
                    placeholder="Designation (e.g. Assistant Professor, Dept. of CSE)"
                    value={facultyForm.designation}
                    onChange={(e) => setFacultyForm({ ...facultyForm, designation: e.target.value })}
                    maxLength={120}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder="Room (e.g. Room 508)"
                      value={facultyForm.room}
                      onChange={(e) => setFacultyForm({ ...facultyForm, room: e.target.value })}
                      maxLength={80}
                      className="h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                    <input
                      placeholder="Phone (Optional)"
                      value={facultyForm.phone}
                      onChange={(e) => setFacultyForm({ ...facultyForm, phone: e.target.value })}
                      maxLength={32}
                      className="h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>
                  <input
                    placeholder="Official Email (e.g. name.cse@vu.edu.bd)"
                    type="email"
                    value={facultyForm.email}
                    onChange={(e) => setFacultyForm({ ...facultyForm, email: e.target.value })}
                    maxLength={140}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                  <input
                    placeholder="Consultation Hours (e.g. Sun–Wed: 11 AM – 1 PM)"
                    value={facultyForm.consultation}
                    onChange={(e) => setFacultyForm({ ...facultyForm, consultation: e.target.value })}
                    maxLength={120}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                  <input
                    placeholder="Research Areas (e.g. AI, Cyber Security)"
                    value={facultyForm.research}
                    onChange={(e) => setFacultyForm({ ...facultyForm, research: e.target.value })}
                    maxLength={240}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#F5F8FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                  <div className="flex gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => setModalMode(null)}
                      className="flex-1 py-3 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-xs font-bold text-[#475569] dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveFaculty}
                      disabled={saving}
                      className="flex-1 py-3 rounded-xl gradient-btn text-xs font-bold disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : editingId ? 'Update' : 'Add Faculty'}
                    </button>
                  </div>
                </div>
              ) : (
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
                      onClick={() => setModalMode(null)}
                      className="flex-1 py-3 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-xs font-bold text-[#475569] dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveRoom}
                      disabled={saving}
                      className="flex-1 py-3 rounded-xl gradient-btn text-xs font-bold disabled:opacity-50"
                    >
                      {saving ? 'Saving...' : editingId ? 'Update' : 'Add Room'}
                    </button>
                  </div>
                </div>
              )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </ModalPortal>
    </div>
  );
}
