/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Upload,
  Plus,
  Trash2,
  Search,
  UserCheck,
  ShieldCheck,
  Link as LinkIcon,
  Image as ImageIcon,
  FileText,
  Users,
} from 'lucide-react';
import type { Club, ClubCommitteeMember } from '../../types';
import { CLUB_CATEGORIES, normalizeClubTags, sanitizeCommitteeMembers } from '../../utils/clubUtils';
import { fetchAssignableStudents, type AssignableStudentOption } from '../../services/clubService';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../../utils/imageCompressor';
import { ModalPortal } from '../ModalPortal';
import { showToast } from '../Toast';

export type ClubEditorTab = 'info' | 'branding' | 'links' | 'committee';

interface ClubEditorModalProps {
  open: boolean;
  club: Club;
  isAdmin: boolean;
  initialTab?: ClubEditorTab;
  onClose: () => void;
  onSave: (draft: Partial<Club>) => Promise<void>;
}

const EDITABLE_CATEGORIES = CLUB_CATEGORIES.filter((c) => c !== 'All');

export function ClubEditorModal({
  open,
  club,
  isAdmin,
  initialTab = 'info',
  onClose,
  onSave,
}: ClubEditorModalProps) {
  const [activeTab, setActiveTab] = useState<ClubEditorTab>(initialTab);
  const [saving, setSaving] = useState(false);

  // Info state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [about, setAbout] = useState('');
  const [category, setCategory] = useState('Campus Club');
  const [tagsText, setTagsText] = useState('');
  const [foundedYear, setFoundedYear] = useState('');

  // Branding state
  const [bannerUrl, setBannerUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');

  // Links & Recruitment state
  const [recruitmentOpen, setRecruitmentOpen] = useState(false);
  const [recruitmentUrl, setRecruitmentUrl] = useState('');
  const [fbPageUrl, setFbPageUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [communityLinkUrl, setCommunityLinkUrl] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  // Committee & Leadership state
  const [mentorName, setMentorName] = useState('');
  const [mentorDesignation, setMentorDesignation] = useState('');
  const [mentorImageUrl, setMentorImageUrl] = useState('');

  const [leaderName, setLeaderName] = useState('');
  const [leaderRole, setLeaderRole] = useState('');
  const [leaderImageUrl, setLeaderImageUrl] = useState('');
  const [leaderUid, setLeaderUid] = useState('');

  const [committee, setCommittee] = useState<ClubCommitteeMember[]>([]);

  // Admin student picker state
  const [students, setStudents] = useState<AssignableStudentOption[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentQuery, setStudentQuery] = useState('');
  const [showStudentPicker, setShowStudentPicker] = useState(false);

  useEffect(() => {
    if (!open) return;
    setActiveTab(initialTab);
    setName(club.name || '');
    setDescription(club.description || '');
    setAbout(club.about || '');
    setCategory(club.category || 'Campus Club');
    setTagsText(Array.isArray(club.tags) ? club.tags.join(', ') : '');
    setFoundedYear(club.foundedYear || '');

    setBannerUrl(club.bannerUrl || '');
    setLogoUrl(club.logoUrl || '');

    setRecruitmentOpen(Boolean(club.recruitmentOpen));
    setRecruitmentUrl(club.recruitmentUrl || '');
    setFbPageUrl(club.fbPageUrl || '');
    setWebsiteUrl(club.websiteUrl || '');
    setCommunityLinkUrl(club.communityLinkUrl || '');
    setContactEmail(club.contactEmail || '');

    setMentorName(club.mentor?.name || '');
    setMentorDesignation(club.mentor?.designation || 'Club Mentor');
    setMentorImageUrl(club.mentor?.imageUrl || '');

    setLeaderName(club.leader?.name || '');
    setLeaderRole(club.leader?.role || 'President');
    setLeaderImageUrl(club.leader?.imageUrl || '');
    setLeaderUid(club.leaderUid || club.leader?.leaderUid || '');

    setCommittee(Array.isArray(club.committee) ? club.committee.map((m) => ({ ...m })) : []);
    setShowStudentPicker(false);
    setStudentQuery('');
  }, [open, club, initialTab]);

  useEffect(() => {
    if (!open || !isAdmin || activeTab !== 'committee' || students.length > 0) return;
    let active = true;
    setLoadingStudents(true);
    fetchAssignableStudents()
      .then((list) => {
        if (active) setStudents(list);
      })
      .finally(() => {
        if (active) setLoadingStudents(false);
      });
    return () => {
      active = false;
    };
  }, [open, isAdmin, activeTab, students.length]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return students.slice(0, 25);
    return students
      .filter(
        (s) =>
          s.fullName.toLowerCase().includes(q) ||
          (s.studentId || '').toLowerCase().includes(q) ||
          (s.batch || '').toLowerCase().includes(q)
      )
      .slice(0, 25);
  }, [students, studentQuery]);

  const assignedStudent = useMemo(
    () => students.find((s) => s.uid === leaderUid) || null,
    [students, leaderUid]
  );

  const handleCompressAndSet = async (
    file: File,
    preset: keyof typeof IMAGE_COMPRESSION_PRESETS,
    setter: (val: string) => void,
    label: string
  ) => {
    try {
      const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS[preset]);
      setter(compressed.dataUrl);
      showToast(`${label} ready!`, 'success');
    } catch {
      showToast(`Could not process ${label.toLowerCase()}.`, 'error');
    }
  };

  const handleAddCommitteeRow = () => {
    if (committee.length >= 20) {
      showToast('Maximum 20 executive committee members allowed.', 'info');
      return;
    }
    setCommittee((prev) => [...prev, { name: '', role: '', batch: '', imageUrl: '' }]);
  };

  const handleUpdateCommitteeRow = (
    idx: number,
    field: keyof ClubCommitteeMember,
    value: string
  ) => {
    setCommittee((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const handleRemoveCommitteeRow = (idx: number) => {
    setCommittee((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      showToast('Club name is required.', 'error');
      setActiveTab('info');
      return;
    }

    setSaving(true);
    try {
      const draft: Partial<Club> = {
        name: name.trim(),
        description: description.trim() || club.description,
        about: about.trim(),
        category: category.trim() || 'Campus Club',
        tags: normalizeClubTags(tagsText),
        foundedYear: foundedYear.trim(),
        bannerUrl: bannerUrl.trim(),
        logoUrl: logoUrl.trim(),
        recruitmentOpen,
        recruitmentUrl: recruitmentUrl.trim(),
        fbPageUrl: fbPageUrl.trim(),
        websiteUrl: websiteUrl.trim(),
        communityLinkUrl: communityLinkUrl.trim(),
        contactEmail: contactEmail.trim(),
        mentor: {
          name: mentorName.trim(),
          designation: mentorDesignation.trim() || 'Club Mentor',
          imageUrl: mentorImageUrl.trim(),
        },
        committee: sanitizeCommitteeMembers(committee),
      };

      if (isAdmin) {
        draft.leaderUid = leaderUid.trim();
        draft.leader = {
          name: leaderName.trim(),
          role: leaderRole.trim() || 'President',
          imageUrl: leaderImageUrl.trim(),
          ...(leaderUid.trim() ? { leaderUid: leaderUid.trim() } : {}),
        };
      }

      await onSave(draft);
      onClose();
    } catch (e: any) {
      showToast(e?.message || 'Failed to update club.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const tabs: { id: ClubEditorTab; label: string; icon: typeof FileText }[] = [
    { id: 'info', label: 'Info', icon: FileText },
    { id: 'branding', label: 'Branding', icon: ImageIcon },
    { id: 'links', label: 'Links', icon: LinkIcon },
    { id: 'committee', label: 'Team', icon: Users },
  ];

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <div
            onClick={() => !saving && onClose()}
            className="fixed inset-0 z-[110] flex items-center justify-center px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-slate-950/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="ax-modal-card w-full max-w-lg rounded-[24px] overflow-hidden flex flex-col max-h-[90dvh]"
            >
              {/* Brand Cobalt Header */}
              <div className="ax-brand-header px-5 py-4 text-white shrink-0">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="min-w-0">
                    <h2 className="text-[15.5px] font-extrabold tracking-tight leading-tight">
                      Edit Club Profile
                    </h2>
                    <p className="text-[11px] text-blue-100 truncate mt-0.5">{club.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white cursor-pointer"
                    aria-label="Close editor"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* 4-Tab Bar */}
                <div className="grid grid-cols-4 gap-1 bg-white/15 border border-white/20 p-1 rounded-xl">
                  {tabs.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#1A64F0] shadow-sm'
                            : 'text-blue-100 hover:text-white'
                        }`}
                      >
                        <Icon size={12} />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tab Content */}
              <div className="p-5 overflow-y-auto no-scrollbar space-y-4 flex-1">
                {activeTab === 'info' && (
                  <>
                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Club Name *
                      </label>
                      <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                        placeholder="Club Name"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                          Category
                        </label>
                        <select
                          value={EDITABLE_CATEGORIES.includes(category as any) ? category : 'Campus Club'}
                          onChange={(e) => setCategory(e.target.value)}
                          className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                        >
                          <option value="Campus Club">Campus Club</option>
                          {EDITABLE_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                          Founded Year
                        </label>
                        <input
                          value={foundedYear}
                          onChange={(e) => setFoundedYear(e.target.value)}
                          placeholder="e.g. 2019"
                          maxLength={12}
                          className="w-full ax-input p-3 rounded-xl text-xs font-bold mt-1"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Short Tagline
                      </label>
                      <input
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="One-line summary shown on club cards"
                        className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                      />
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        About Club
                      </label>
                      <textarea
                        value={about}
                        onChange={(e) => setAbout(e.target.value)}
                        placeholder="Share the club mission, workshops, activities, and how students benefit..."
                        className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1 h-28"
                      />
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Topic Tags (comma separated)
                      </label>
                      <input
                        value={tagsText}
                        onChange={(e) => setTagsText(e.target.value)}
                        placeholder="Web Dev, Hackathons, Open Source"
                        className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                      />
                    </div>
                  </>
                )}

                {activeTab === 'branding' && (
                  <>
                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Cover Banner
                      </label>
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          value={bannerUrl}
                          onChange={(e) => setBannerUrl(e.target.value)}
                          placeholder="https://... or upload cover photo"
                          className="flex-1 ax-input p-3 rounded-xl text-xs font-medium"
                        />
                        <label className="shrink-0 w-11 h-11 bg-[#1A64F0] border border-[#C8DCFB] dark:border-[#1D3158] rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-95 clay-icon-well">
                          <Upload size={16} />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleCompressAndSet(f, 'clubBanner', setBannerUrl, 'Cover banner');
                            }}
                          />
                        </label>
                      </div>
                      <div className="mt-2.5 h-32 rounded-2xl overflow-hidden border border-[#D4E3FA] dark:border-[#1D3158] bg-gradient-to-br from-[#0D3A9C] via-[#1A64F0] to-[#2B7BFF] relative">
                        {bannerUrl ? (
                          <>
                            <img src={bannerUrl} alt="Banner preview" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setBannerUrl('')}
                              className="absolute top-2 right-2 w-7 h-7 rounded-full bg-slate-950/70 text-white flex items-center justify-center cursor-pointer"
                              aria-label="Clear banner"
                            >
                              <X size={13} />
                            </button>
                          </>
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-white/85 text-xs font-bold">
                            Default Brand Blue Cover Active
                          </div>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Club Crest / Logo
                      </label>
                      <div className="flex items-center gap-2 mt-1">
                        <input
                          value={logoUrl}
                          onChange={(e) => setLogoUrl(e.target.value)}
                          placeholder="https://... or upload square crest"
                          className="flex-1 ax-input p-3 rounded-xl text-xs font-medium"
                        />
                        <label className="shrink-0 w-11 h-11 bg-[#1A64F0] border border-[#C8DCFB] dark:border-[#1D3158] rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-95 clay-icon-well">
                          <Upload size={16} />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleCompressAndSet(f, 'clubLogo', setLogoUrl, 'Club logo');
                            }}
                          />
                        </label>
                      </div>
                      <div className="mt-2.5 flex items-center gap-3 p-3 rounded-2xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158]">
                        <div className="w-16 h-16 rounded-2xl bg-white dark:bg-[#142240] border border-[#D4E3FA] dark:border-[#1D3158] flex items-center justify-center overflow-hidden shrink-0">
                          {logoUrl ? (
                            <img src={logoUrl} alt="Logo preview" className="w-full h-full object-cover" />
                          ) : (
                            <Users size={24} className="text-[#1A64F0]" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">Club Crest Preview</p>
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                            Square PNG or JPG works best for cards and event headers.
                          </p>
                        </div>
                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => setLogoUrl('')}
                            className="text-[11px] font-bold text-rose-500 cursor-pointer shrink-0"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {activeTab === 'links' && (
                  <>
                    {/* Recruitment Box */}
                    <div className="p-3.5 rounded-2xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] space-y-3">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <div>
                          <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">
                            Member Recruitment Open
                          </p>
                          <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                            Shows a live Recruitment badge on club cards and profile.
                          </p>
                        </div>
                        <input
                          type="checkbox"
                          checked={recruitmentOpen}
                          onChange={(e) => setRecruitmentOpen(e.target.checked)}
                          className="w-4 h-4 accent-[#1A64F0] shrink-0"
                        />
                      </label>

                      <div>
                        <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                          Application Form Link (Optional)
                        </label>
                        <input
                          value={recruitmentUrl}
                          onChange={(e) => setRecruitmentUrl(e.target.value)}
                          placeholder="https://forms.gle/..."
                          className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Official Facebook Page
                      </label>
                      <input
                        value={fbPageUrl}
                        onChange={(e) => setFbPageUrl(e.target.value)}
                        placeholder="https://facebook.com/..."
                        className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                      />
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Website / Portal
                      </label>
                      <input
                        value={websiteUrl}
                        onChange={(e) => setWebsiteUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                      />
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Community Group (Discord / Telegram / Messenger)
                      </label>
                      <input
                        value={communityLinkUrl}
                        onChange={(e) => setCommunityLinkUrl(e.target.value)}
                        placeholder="https://discord.gg/... or https://t.me/..."
                        className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                      />
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                        Club Contact Email
                      </label>
                      <input
                        type="email"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="club@vu.edu.bd"
                        className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                      />
                    </div>
                  </>
                )}

                {activeTab === 'committee' && (
                  <>
                    {/* Faculty Mentor */}
                    <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158]">
                      <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                        Faculty Mentor
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          value={mentorName}
                          onChange={(e) => setMentorName(e.target.value)}
                          placeholder="Mentor Name"
                          className="w-full ax-input p-2.5 rounded-xl text-xs font-bold"
                        />
                        <input
                          value={mentorDesignation}
                          onChange={(e) => setMentorDesignation(e.target.value)}
                          placeholder="Club Mentor / Advisor"
                          className="w-full ax-input p-2.5 rounded-xl text-xs font-medium"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          value={mentorImageUrl}
                          onChange={(e) => setMentorImageUrl(e.target.value)}
                          placeholder="Mentor photo URL or upload"
                          className="flex-1 ax-input p-2.5 rounded-xl text-xs font-medium"
                        />
                        <label className="shrink-0 w-10 h-10 bg-white dark:bg-[#17264A] border border-[#C8DCFB] dark:border-[#1D3158] rounded-xl flex items-center justify-center text-[#1A64F0] cursor-pointer">
                          <Upload size={15} />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleCompressAndSet(f, 'clubLogo', setMentorImageUrl, 'Mentor photo');
                            }}
                          />
                        </label>
                      </div>
                    </div>

                    {/* Club Leader (Admin controls leaderUid assignment) */}
                    <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158]">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1.5">
                          <ShieldCheck size={14} /> Club Leader &amp; Manager Access
                        </h3>
                        {!isAdmin && (
                          <span className="text-[10px] font-bold text-[#64748B]">Admin only</span>
                        )}
                      </div>

                      {isAdmin ? (
                        <>
                          {/* Assignable Student Account Picker */}
                          <div className="p-2.5 rounded-xl bg-white dark:bg-[#111C38] border border-[#D4E3FA] dark:border-[#1D3158] space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
                                  Assigned Manager Account
                                </p>
                                <p className="text-xs font-extrabold text-[#0F172A] dark:text-white truncate">
                                  {assignedStudent
                                    ? `${assignedStudent.fullName}${assignedStudent.studentId ? ` (${assignedStudent.studentId})` : ''}`
                                    : leaderUid
                                    ? `UID: ${leaderUid.slice(0, 14)}…`
                                    : 'No student account linked yet'}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                {leaderUid && (
                                  <button
                                    type="button"
                                    onClick={() => setLeaderUid('')}
                                    className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 cursor-pointer"
                                  >
                                    Unlink
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setShowStudentPicker((v) => !v)}
                                  className="px-2.5 py-1 rounded-lg text-[10.5px] font-bold bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
                                >
                                  {showStudentPicker ? 'Close' : 'Pick Student'}
                                </button>
                              </div>
                            </div>

                            {showStudentPicker && (
                              <div className="pt-2 border-t border-[#EDF3FC] dark:border-[#1D3158] space-y-2">
                                <div className="relative">
                                  <Search
                                    size={13}
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                                  />
                                  <input
                                    value={studentQuery}
                                    onChange={(e) => setStudentQuery(e.target.value)}
                                    placeholder="Search by name, ID, or batch..."
                                    className="w-full ax-input pl-8 pr-3 py-2 rounded-lg text-xs font-medium"
                                  />
                                </div>
                                <div className="max-h-36 overflow-y-auto no-scrollbar space-y-1">
                                  {loadingStudents ? (
                                    <p className="text-[11px] text-[#64748B] text-center py-3">
                                      Loading students...
                                    </p>
                                  ) : filteredStudents.length === 0 ? (
                                    <p className="text-[11px] text-[#64748B] text-center py-3">
                                      No matching student accounts found.
                                    </p>
                                  ) : (
                                    filteredStudents.map((st) => {
                                      const selected = st.uid === leaderUid;
                                      return (
                                        <button
                                          key={st.uid}
                                          type="button"
                                          onClick={() => {
                                            setLeaderUid(st.uid);
                                            setLeaderName(st.fullName);
                                            if (st.avatarUrl) setLeaderImageUrl(st.avatarUrl);
                                            setShowStudentPicker(false);
                                            showToast(
                                              `Assigned ${st.fullName} as club manager. Remember to grant the Club Leader role in Role Manager.`,
                                              'info'
                                            );
                                          }}
                                          className={`w-full flex items-center justify-between gap-2 p-2 rounded-lg text-left transition-colors cursor-pointer ${
                                            selected
                                              ? 'bg-[#1A64F0] text-white'
                                              : 'hover:bg-[#EBF3FF] dark:hover:bg-[#17264A] text-[#0F172A] dark:text-slate-100'
                                          }`}
                                        >
                                          <div className="min-w-0">
                                            <p className="text-xs font-bold truncate">{st.fullName}</p>
                                            <p
                                              className={`text-[10px] truncate ${
                                                selected ? 'text-blue-100' : 'text-[#64748B]'
                                              }`}
                                            >
                                              {[st.studentId, st.batch ? `Batch ${st.batch}` : '']
                                                .filter(Boolean)
                                                .join(' · ') || st.uid.slice(0, 12)}
                                            </p>
                                          </div>
                                          <UserCheck size={14} className="shrink-0" />
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              value={leaderName}
                              onChange={(e) => setLeaderName(e.target.value)}
                              placeholder="Leader Name"
                              className="w-full ax-input p-2.5 rounded-xl text-xs font-bold"
                            />
                            <input
                              value={leaderRole}
                              onChange={(e) => setLeaderRole(e.target.value)}
                              placeholder="Role (President / CD / Lead)"
                              className="w-full ax-input p-2.5 rounded-xl text-xs font-medium"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              value={leaderImageUrl}
                              onChange={(e) => setLeaderImageUrl(e.target.value)}
                              placeholder="Leader photo URL or upload"
                              className="flex-1 ax-input p-2.5 rounded-xl text-xs font-medium"
                            />
                            <label className="shrink-0 w-10 h-10 bg-white dark:bg-[#17264A] border border-[#C8DCFB] dark:border-[#1D3158] rounded-xl flex items-center justify-center text-[#1A64F0] cursor-pointer">
                              <Upload size={15} />
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) void handleCompressAndSet(f, 'clubLogo', setLeaderImageUrl, 'Leader photo');
                                }}
                              />
                            </label>
                          </div>
                        </>
                      ) : (
                        <p className="text-xs text-[#475569] dark:text-slate-300 font-medium">
                          {leaderName || 'Club Leader'} ({leaderRole || 'President'}) — Contact an Admin to
                          reassign primary club leadership.
                        </p>
                      )}
                    </div>

                    {/* Executive Committee Builder */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                          Executive Committee ({committee.length})
                        </h3>
                        <button
                          type="button"
                          onClick={handleAddCommitteeRow}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold cursor-pointer"
                        >
                          <Plus size={13} /> Add Member
                        </button>
                      </div>

                      {committee.length === 0 ? (
                        <p className="text-[11.5px] text-[#64748B] dark:text-slate-400 text-center py-4 rounded-xl border border-dashed border-[#C8DCFB] dark:border-[#1D3158]">
                          Add Vice President, General Secretary, Treasurer, or Tech Leads.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {committee.map((member, idx) => (
                            <div
                              key={idx}
                              className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                                  Member #{idx + 1}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCommitteeRow(idx)}
                                  className="text-rose-500 hover:text-rose-600 cursor-pointer"
                                  aria-label="Remove member"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  value={member.name}
                                  onChange={(e) => handleUpdateCommitteeRow(idx, 'name', e.target.value)}
                                  placeholder="Full Name *"
                                  className="ax-input p-2 rounded-lg text-xs font-bold"
                                />
                                <input
                                  value={member.role}
                                  onChange={(e) => handleUpdateCommitteeRow(idx, 'role', e.target.value)}
                                  placeholder="Role (e.g. GS, VP) *"
                                  className="ax-input p-2 rounded-lg text-xs font-medium"
                                />
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <input
                                  value={member.batch || ''}
                                  onChange={(e) => handleUpdateCommitteeRow(idx, 'batch', e.target.value)}
                                  placeholder="Batch (e.g. 60th)"
                                  className="ax-input p-2 rounded-lg text-xs font-medium"
                                />
                                <input
                                  value={member.imageUrl || ''}
                                  onChange={(e) => handleUpdateCommitteeRow(idx, 'imageUrl', e.target.value)}
                                  placeholder="Photo URL (optional)"
                                  className="ax-input p-2 rounded-lg text-xs font-medium"
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Modal Footer */}
              <div className="px-5 py-3.5 border-t border-[#E6EEF9] dark:border-[#1D3158] flex gap-2.5 shrink-0 bg-white dark:bg-[#0F1B33]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSubmit}
                  className="flex-1 py-3 gradient-btn rounded-xl text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Club Profile'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
