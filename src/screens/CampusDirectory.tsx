/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { motion } from 'motion/react';
import { ChevronLeft, Search, Mail, MapPin, Clock, Building2, Copy, GraduationCap, Monitor } from 'lucide-react';
import { showToast } from '../components/Toast';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';

interface CampusDirectoryProps {
  onBack: () => void;
}

const FACULTY_LIST = [
  {
    name: 'Prof. Dr. Md. Khademul Islam Molla',
    designation: 'Coordinator & Professor, Dept. of CSE',
    room: 'Admin Block - 402',
    email: 'head.cse@vu.edu.bd',
    consultation: 'Sun–Wed: 11:00 AM – 1:00 PM',
    research: 'Signal Processing, Machine Learning',
  },
  {
    name: 'Dr. Md. Rashedul Islam',
    designation: 'Associate Professor, Dept. of CSE',
    room: 'Academic Block - 504',
    email: 'rashedul.cse@vu.edu.bd',
    consultation: 'Sun–Tue: 2:00 PM – 4:00 PM',
    research: 'Computer Networks, IoT Security',
  },
  {
    name: 'Md. Repon Islam',
    designation: 'Assistant Professor, Dept. of CSE',
    room: 'CSE Faculty Room - 508',
    email: 'repon.cse@vu.edu.bd',
    consultation: 'Mon–Thu: 12:00 PM – 2:00 PM',
    research: 'Software Engineering, Cloud Computing',
  },
  {
    name: 'Mst. Jannatul Ferdous',
    designation: 'Senior Lecturer, Dept. of CSE',
    room: 'CSE Faculty Room - 510',
    email: 'jannatul.cse@vu.edu.bd',
    consultation: 'Sun–Wed: 10:30 AM – 12:30 PM',
    research: 'Data Mining, NLP',
  },
  {
    name: 'Md.Sabbir Hossain',
    designation: 'Lecturer, Dept. of CSE',
    room: 'CSE Faculty Room - 512',
    email: 'sabbir.cse@vu.edu.bd',
    consultation: 'Sun–Thu: 1:30 PM – 3:30 PM',
    research: 'Algorithms, Competitive Programming',
  },
];

const CAMPUS_ROOMS = [
  { name: 'Software Engineering Lab (Lab 1)', floor: '5th Floor, West Wing', room: 'Room 501', type: 'Computer Lab' },
  { name: 'Networking & IoT Lab (Lab 2)', floor: '5th Floor, East Wing', room: 'Room 502', type: 'Hardware Lab' },
  { name: 'AI & Robotics Research Lab (Lab 3)', floor: '6th Floor, North Wing', room: 'Room 603', type: 'Research Lab' },
  { name: 'Programming & Database Lab (Lab 4)', floor: '6th Floor, South Wing', room: 'Room 605', type: 'Computer Lab' },
  { name: 'CSE Department Office', floor: '5th Floor, Central Lobby', room: 'Room 500', type: 'Office' },
  { name: 'Central Library & Study Hall', floor: '3rd Floor, Main Building', room: 'Room 301', type: 'Library' },
];

export function CampusDirectory({ onBack }: CampusDirectoryProps) {
  const [tab, setTab] = useState<'faculty' | 'labs'>('faculty');
  const [search, setSearch] = useState('');

  const filteredFaculty = FACULTY_LIST.filter(
    (f) =>
      f.name.toLowerCase().includes(search.toLowerCase()) ||
      f.research.toLowerCase().includes(search.toLowerCase()) ||
      f.designation.toLowerCase().includes(search.toLowerCase())
  );

  const filteredRooms = CAMPUS_ROOMS.filter(
    (r) =>
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.room.toLowerCase().includes(search.toLowerCase()) ||
      r.type.toLowerCase().includes(search.toLowerCase())
  );

  const copyEmail = (email: string) => {
    navigator.clipboard.writeText(email);
    showToast(`Copied ${email}`, 'success');
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header clay-header flex items-center gap-3.5">
        <button
          onClick={onBack}
          className="w-10 h-10 rounded-[14px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-transform"
        >
          <ChevronLeft size={20} />
        </button>
        <div>
          <h1 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">Campus & Faculty</h1>
          <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA]">VU CSE Directory & Lab Locator</p>
        </div>
      </header>

      <div className="p-5 space-y-4">
        {!search.trim() && <PageFeatureBanner banner={PAGE_BANNERS.directory} />}
        {/* Search Bar */}
        <div className="relative">
          <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#64748B]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              tab === 'faculty' ? 'Search faculty by name or research area...' : 'Search lab, room number, or floor...'
            }
            className="w-full bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] rounded-[14px] py-3.5 pl-11 pr-4 text-xs font-bold text-[#0F172A] dark:text-white outline-none shadow-[0_4px_16px_rgba(15,23,42,0.04)] focus:border-[#1A64F0]"
          />
        </div>

        {/* Tab Toggle */}
        <div className="bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[14px] grid grid-cols-2 gap-1 border border-[#DCE8FA] dark:border-[#1E2E52]">
          <button
            onClick={() => setTab('faculty')}
            className={`py-2.5 rounded-[10px] text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              tab === 'faculty'
                ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm'
                : 'text-[#475569] dark:text-slate-400'
            }`}
          >
            <GraduationCap size={15} /> Faculty ({filteredFaculty.length})
          </button>
          <button
            onClick={() => setTab('labs')}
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
            {filteredFaculty.map((f, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="clay-glass clay-hover p-4.5 rounded-[20px] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white">{f.name}</h3>
                    <p className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] mt-0.5">{f.designation}</p>
                  </div>
                  <button
                    onClick={() => copyEmail(f.email)}
                    className="p-2.5 rounded-[12px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-all shrink-0"
                    title="Copy Email"
                  >
                    <Copy size={14} />
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-1.5 text-[11px] text-[#475569] dark:text-slate-400 font-medium pt-2.5 border-t border-[#E2E8F0] dark:border-[#1E2E52]">
                  <span className="flex items-center gap-2">
                    <MapPin size={13} className="text-rose-500 shrink-0" /> {f.room}
                  </span>
                  <span className="flex items-center gap-2">
                    <Clock size={13} className="text-amber-500 shrink-0" /> {f.consultation}
                  </span>
                  <span className="flex items-center gap-2">
                    <Mail size={13} className="text-[#1A64F0] shrink-0" /> {f.email}
                  </span>
                </div>
              </motion.div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRooms.map((r, idx) => (
              <motion.div
                key={idx}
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
                    <p className="text-[11px] font-medium text-[#64748B] mt-0.5">{r.floor}</p>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-[10px] bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#0F172A] dark:text-white font-mono text-xs font-extrabold shrink-0">
                  {r.room}
                </span>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
