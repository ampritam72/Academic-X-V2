/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, type ChangeEvent, type FormEvent } from 'react';
import { motion } from 'motion/react';
import { Camera, CheckCircle2, Hash, LogOut, Phone, ShieldCheck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { DefaultAvatar } from './DefaultAvatar';
import { showToast } from './Toast';

const BATCH_OPTIONS = ['31', '32', '33', '34', '35', '36', '37', '38', '39'];
const SEMESTER_OPTIONS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const SECTION_OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

export function CompleteProfileGate() {
  const { user, updateProfile, logout } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [studentId, setStudentId] = useState(user?.studentId || '');
  const [batch, setBatch] = useState(user?.batch || '');
  const [semester, setSemester] = useState(user?.semester || '');
  const [section, setSection] = useState(user?.section || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [imageError, setImageError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (!user) return null;

  const isIdLocked = Boolean(user.studentId && user.studentId.trim().length >= 3);

  const handlePhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImageError(null);
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setImageError('Please select a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Photo must be under 5MB.');
      return;
    }

    try {
      const { compressImage, IMAGE_COMPRESSION_PRESETS } = await import('../utils/imageCompressor');
      const result = await compressImage(file, IMAGE_COMPRESSION_PRESETS.avatar);
      setAvatarUrl(result.dataUrl);
    } catch {
      setImageError('Failed to process image. Please try another photo.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanName = fullName.trim();
    const cleanId = studentId.trim();
    if (cleanName.length < 2) {
      setFormError('Please enter your full name.');
      return;
    }
    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(cleanId)) {
      setFormError('Enter a valid Student ID (3–24 letters or numbers, e.g. 231311070).');
      return;
    }
    if (!batch || !semester || !section) {
      setFormError('Please select your Batch, Semester, and Section to continue.');
      return;
    }

    setIsSaving(true);
    try {
      await updateProfile({
        fullName: cleanName,
        ...(isIdLocked ? {} : { studentId: cleanId }),
        batch,
        semester,
        section,
        phone: phone.trim().slice(0, 24),
        avatarUrl,
      });
      showToast('Academic profile completed! Welcome to Academic X.', 'success');
    } catch (err: any) {
      setFormError(err?.message || 'Could not save your profile. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F5F8FF] dark:bg-[#050A18] flex flex-col">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-[13px] bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[19px] font-extrabold tracking-tight leading-tight truncate">
              Complete Academic Profile
            </h1>
            <p className="text-[11.5px] font-medium text-blue-100 leading-tight mt-0.5 truncate">
              Required before entering Academic X
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void logout()}
          aria-label="Sign out"
          title="Sign out"
          className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
        >
          <LogOut size={16} />
        </button>
      </header>

      <main className="flex-1 px-5 py-6 flex flex-col items-center">
        <motion.form
          onSubmit={handleSubmit}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-[400px] ax-card rounded-[24px] p-5 space-y-4"
        >
          <div className="text-center space-y-1">
            <p className="text-[12.5px] font-semibold text-[#475569] dark:text-slate-300 leading-relaxed">
              Your Student ID links your routine, attendance, chats, clubs, and profile photo across Academic X.
            </p>
          </div>

          {/* Photo Picker (Square Rounded Frame + Default Demo Avatar) */}
          <div className="flex flex-col items-center gap-2.5 pt-1">
            <div className="relative">
              <div className="w-24 h-24 rounded-[22px] overflow-hidden border-[3px] border-[#1A64F0] shadow-md bg-white dark:bg-[#0D162D]">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Profile preview" className="w-full h-full object-cover" />
                ) : (
                  <DefaultAvatar />
                )}
              </div>
              <label
                htmlFor="complete-profile-avatar"
                className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-[#1A64F0] text-white flex items-center justify-center shadow-md border-2 border-white dark:border-[#0B142E] cursor-pointer"
                title="Upload profile photo"
              >
                <Camera size={14} />
              </label>
            </div>
            <label
              htmlFor="complete-profile-avatar"
              className="text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] cursor-pointer"
            >
              {avatarUrl ? 'Change Profile Photo' : 'Upload Photo (Optional)'}
            </label>
            <input
              id="complete-profile-avatar"
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              onChange={handlePhotoChange}
              className="hidden"
            />
            {imageError && <p className="text-[11px] font-bold text-rose-500">{imageError}</p>}
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/40 text-xs font-bold text-rose-600 dark:text-rose-300 text-center">
              {formError}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                Full Name *
              </label>
              <div className="relative">
                <User size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full h-11 ax-input rounded-xl pl-10 pr-3.5 text-xs font-bold"
                />
              </div>
            </div>

            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                Student ID *
              </label>
              <div className="relative">
                <Hash size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  required
                  disabled={isIdLocked}
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. 231311070"
                  className="w-full h-11 ax-input rounded-xl pl-10 pr-3.5 text-xs font-mono font-bold disabled:opacity-65"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                  Batch *
                </label>
                <select
                  required
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  className="w-full h-11 ax-input rounded-xl px-2.5 text-xs font-bold"
                >
                  <option value="">Batch</option>
                  {BATCH_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                  Semester *
                </label>
                <select
                  required
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="w-full h-11 ax-input rounded-xl px-2.5 text-xs font-bold"
                >
                  <option value="">Sem</option>
                  {SEMESTER_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                  Section *
                </label>
                <select
                  required
                  value={section}
                  onChange={(e) => setSection(e.target.value)}
                  className="w-full h-11 ax-input rounded-xl px-2.5 text-xs font-bold"
                >
                  <option value="">Sec</option>
                  {SECTION_OPTIONS.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                Phone Number (for QR Contact Card)
              </label>
              <div className="relative">
                <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. 017XXXXXXXX"
                  className="w-full h-11 ax-input rounded-xl pl-10 pr-3.5 text-xs font-bold"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full h-12 rounded-2xl gradient-btn text-[13.5px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer mt-2"
          >
            <CheckCircle2 size={17} />
            {isSaving ? 'Saving Profile...' : 'Save & Enter Academic X'}
          </button>
        </motion.form>
      </main>
    </div>
  );
}
