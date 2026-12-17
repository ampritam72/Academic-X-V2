/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ChevronRight,
  ChevronDown,
  User,
  Users,
  Lock,
  Moon,
  Sun,
  Bell,
  Info,
  LogOut,
  Code,
  Smartphone,
  Calendar,
  BookOpen,
  HelpCircle,
  Award,
  Cloud,
  GraduationCap,
  CalendarCheck,
  MessageCircle,
  Megaphone,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useAuth } from '../context/AuthContext';
import { useState, ReactNode, useEffect, ChangeEvent, FormEvent, useMemo } from 'react';
import { auth, db } from '../lib/firebase';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { updatePassword, EmailAuthProvider, reauthenticateWithCredential } from 'firebase/auth';
import { useTheme } from '../context/ThemeContext';
import { AboutCSE } from './AboutCSE';
import { AboutDeveloper } from './AboutDeveloper';
import {
  getNotificationPermissionStatus,
  requestNotificationPermission,
  showNotification,
  registerWebPushIfConfigured,
} from '../services/notificationService';
import { saveEncryptedStudentLogin } from '../utils/studentLoginCrypto';
import { calculateCreditWeightedCgpa } from '../utils/academicCalc';
import { usePWAInstall } from '../components/PWAInstallBanner';
import { showToast } from '../components/Toast';
import { DigitalStudentID } from '../components/DigitalStudentID';
import { TapRippleButton } from '../components/InteractivePrimitives';
import { DriveBackupPanel } from '../components/DriveBackupPanel';
import { ModalPortal } from '../components/ModalPortal';

interface ProfileScreenProps {
  onNavigate?: (path: string) => void;
}

export function ProfileScreen({ onNavigate }: ProfileScreenProps) {
  const { user, logout, updateProfile } = useAuth();
  const prefersReduced = useReducedMotion();
  const { theme, toggleTheme } = useTheme();
  const { promptInstall, isInstalled } = usePWAInstall();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showCSEAbout, setShowCSEAbout] = useState(false);
  const [showDevAbout, setShowDevAbout] = useState(false);
  const [showNotificationsDrawer, setShowNotificationsDrawer] = useState(false);
  const [showStorageDrawer, setShowStorageDrawer] = useState(false);

  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('userSettings');
      const parsed = saved ? JSON.parse(saved) : {};
      return {
        classReminders: parsed?.classReminders ?? true,
        deadlineReminders: parsed?.deadlineReminders ?? true,
        noticeAlerts: parsed?.noticeAlerts ?? true,
        chatAlerts: parsed?.chatAlerts ?? true,
      };
    } catch {
      return {
        classReminders: true,
        deadlineReminders: true,
        noticeAlerts: true,
        chatAlerts: true,
      };
    }
  });
  const [notifPerm, setNotifPerm] = useState<'granted' | 'denied' | 'default' | 'unsupported'>(() =>
    getNotificationPermissionStatus()
  );

  useEffect(() => {
    try {
      localStorage.setItem('userSettings', JSON.stringify(settings));
    } catch {
      // ignore storage quota/privacy errors
    }
  }, [settings]);

  const toggleSetting = async (key: 'classReminders' | 'deadlineReminders' | 'noticeAlerts' | 'chatAlerts') => {
    const nextVal = !settings[key];
    if (nextVal) {
      try {
        await requestNotificationPermission();
        setNotifPerm(getNotificationPermissionStatus());
        if (user?.id) void registerWebPushIfConfigured(user.id);
      } catch {}
    }
    setSettings((prev) => ({ ...prev, [key]: nextVal }));
  };

  const handleEnableOrTestPush = async () => {
    const granted = await requestNotificationPermission();
    const status = getNotificationPermissionStatus();
    setNotifPerm(status);
    if (granted) {
      if (user?.id) void registerWebPushIfConfigured(user.id);
      showNotification('Academic X Alerts Active', {
        body: 'Class reminders, new notices, and chat alerts are enabled on this device.',
        tag: 'ax-test-alert',
      });
      showToast('Push alerts enabled! Sent a test notification.', 'success');
    } else if (status === 'denied') {
      showToast('Notifications are blocked in browser settings. Enable them to receive alerts.', 'error');
    } else {
      showToast('Notification permission was not granted.', 'info');
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      showToast('Could not sign out cleanly. Please try again.', 'error');
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
    }
  };

  const attendancePct = useMemo(() => {
    if (!user?.id) return 0;
    try {
      const raw = localStorage.getItem(`academicx_attendance_${user.id}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const att = parsed.reduce((a: number, c: any) => a + Math.max(0, Number(c.attended) || 0), 0);
          const tot = parsed.reduce((a: number, c: any) => a + Math.max(0, Number(c.total) || 0), 0);
          if (tot > 0) return Math.round((Math.min(att, tot) / tot) * 100);
        }
      }
    } catch {}
    return 0;
  }, [user?.id]);

  const cgpaValue = useMemo(() => {
    if (user?.cgpa && Number(user.cgpa) > 0) return Number(user.cgpa);
    if (!user?.id) return 0;
    try {
      const saved = localStorage.getItem(`academicx_cgpa_v2_${user.id}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        const list = Array.isArray(parsed) ? parsed : parsed?.semesters;
        if (Array.isArray(list) && list.length > 0) {
          const summary = calculateCreditWeightedCgpa(list);
          if (summary.cgpa > 0) return summary.cgpa;
        }
      }
    } catch {}
    return 0;
  }, [user?.cgpa, user?.id]);

  const [liveNotesCount, setLiveNotesCount] = useState<number | null>(null);
  useEffect(() => {
    if (!user?.id) {
      setLiveNotesCount(null);
      return;
    }
    const notesQuery = query(collection(db, 'users', user.id, 'studyNotes'), limit(100));
    return onSnapshot(
      notesQuery,
      (snap) => setLiveNotesCount(snap.size),
      () => setLiveNotesCount(null)
    );
  }, [user?.id]);

  const aiNotesCount =
    liveNotesCount !== null ? liveNotesCount : Math.max(0, Number(user?.savedNotesCount || 0));

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [editData, setEditData] = useState({
    fullName: user?.fullName || '',
    studentId: user?.studentId || '',
    batch: user?.batch || '',
    section: user?.section || '',
    semester: user?.semester || '',
    avatarUrl: user?.avatarUrl || '',
  });

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as any });
    document.documentElement.scrollTo({ top: 0, behavior: 'instant' as any });
    document.body.scrollTo({ top: 0, behavior: 'instant' as any });
  }, [showCSEAbout, showDevAbout, isEditing]);

  useEffect(() => {
    if (user && isEditing) {
      setEditData({
        fullName: user?.fullName || '',
        studentId: user?.studentId || '',
        batch: user?.batch || '',
        section: user?.section || '',
        semester: user?.semester || '',
        avatarUrl: user?.avatarUrl || '',
      });
      setImageError(null);
    }
  }, [isEditing, user]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setImageError(null);
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/jpg', 'image/webp'].includes(file.type)) {
      setImageError('Please upload a standard PNG or JPEG/JPG photo.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setImageError('Image must be under 5MB.');
      return;
    }

    try {
      const { compressImage, IMAGE_COMPRESSION_PRESETS } = await import('../utils/imageCompressor');
      const result = await compressImage(file, IMAGE_COMPRESSION_PRESETS.avatar);
      setEditData((prev) => ({ ...prev, avatarUrl: result.dataUrl }));
    } catch {
      setImageError('Failed to process image file. Please try again.');
    }
  };

  const handleSaveProfile = async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      if (updateProfile) {
        await updateProfile(editData);
        showToast('Academic profile updated!', 'success');
      }
      setIsEditing(false);
    } catch (error) {
      console.error(error);
      showToast('Failed to update profile', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (!auth.currentUser) {
      setPasswordError('You must be logged in to change your password.');
      return;
    }
    if (!currentPassword) {
      setPasswordError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }

    setIsUpdatingPassword(true);
    try {
      const userEmail = auth.currentUser.email;
      if (!userEmail) throw new Error('User email not found.');
      const credential = EmailAuthProvider.credential(userEmail, currentPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await updatePassword(auth.currentUser, newPassword);
      if (user?.studentId) {
        await saveEncryptedStudentLogin(auth.currentUser.uid, user.studentId, userEmail, newPassword);
      }

      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setTimeout(() => {
        setIsChangingPassword(false);
        setPasswordSuccess(false);
      }, 1800);
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        setPasswordError('Incorrect current password.');
      } else {
        setPasswordError(err.message || 'Failed to update password. Please try again.');
      }
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  if (!user) return null;

  const hasPasswordProvider = Boolean(
    auth.currentUser?.providerData?.some((p) => p.providerId === 'password')
  );
  const profileViewKey = showCSEAbout ? 'about-cse' : showDevAbout ? 'about-dev' : 'profile-main';

  return (
    <AnimatePresence mode="wait">
      {showCSEAbout ? (
        <motion.div
          key="about-cse"
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <AboutCSE onBack={() => setShowCSEAbout(false)} />
        </motion.div>
      ) : showDevAbout ? (
        <motion.div
          key="about-dev"
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        >
          <AboutDeveloper onBack={() => setShowDevAbout(false)} />
        </motion.div>
      ) : (
        <motion.div
          key={profileViewKey}
          initial={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReduced ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors"
        >
          {/* Academic X Brand Top Header */}
          <header className="px-5 safe-top-header ax-brand-header text-white flex items-center gap-3 sticky top-0 z-30">
            <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
              <User size={19} strokeWidth={2.3} />
            </div>
            <div>
              <h1 className="text-[21px] font-extrabold text-white tracking-tight leading-tight">
                Profile
              </h1>
              <p className="text-[11.5px] font-medium text-blue-100 leading-tight mt-0.5">
                Student identity &amp; preferences
              </p>
            </div>
          </header>

          <div className="px-5 pt-4 space-y-5">
            {/* Compact Interactive 3D Digital Student ID Card */}
            <DigitalStudentID user={user} attendancePct={attendancePct} onEdit={() => setIsEditing(true)} />

            {/* Clickable Academic Overview Strip (CGPA, Attendance, AI Notes) */}
            <div className="grid grid-cols-3 gap-2.5">
              <TapRippleButton
                onClick={() => onNavigate?.('/cgpa-calculator')}
                className="ax-card clay-hover rounded-[18px] p-3.5 text-center border border-[#C7DBFD] dark:border-[#1E3A70] bg-gradient-to-b from-[#F7FAFF] to-white dark:from-[#122042] dark:to-[#0E1833] relative overflow-hidden group cursor-pointer"
                aria-label="Open CGPA Calculator"
              >
                <span className="absolute inset-x-4 top-0 h-[2.5px] rounded-b-full bg-[#1A64F0] dark:bg-[#60A5FA]" />
                <div className="w-9 h-9 mx-auto rounded-xl bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center mb-2 group-hover:bg-[#1A64F0] group-hover:text-white transition-colors">
                  <GraduationCap size={17} strokeWidth={2.2} />
                </div>
                <p className="text-[17px] font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums leading-none">
                  {cgpaValue.toFixed(2)}
                </p>
                <p className="mt-1.5 inline-flex items-center justify-center gap-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                  <span>CGPA</span>
                  <ChevronRight size={11} className="group-hover:translate-x-0.5 transition-transform" />
                </p>
              </TapRippleButton>

              <TapRippleButton
                onClick={() => onNavigate?.('/attendance')}
                className="ax-card clay-hover rounded-[18px] p-3.5 text-center border border-[#C7DBFD] dark:border-[#1E3A70] bg-gradient-to-b from-[#F7FAFF] to-white dark:from-[#122042] dark:to-[#0E1833] relative overflow-hidden group cursor-pointer"
                aria-label="Open Attendance Tracker"
              >
                <span className="absolute inset-x-4 top-0 h-[2.5px] rounded-b-full bg-[#1A64F0] dark:bg-[#60A5FA]" />
                <div className="w-9 h-9 mx-auto rounded-xl bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center mb-2 group-hover:bg-[#1A64F0] group-hover:text-white transition-colors">
                  <CalendarCheck size={17} strokeWidth={2.2} />
                </div>
                <p className="text-[17px] font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums leading-none">
                  {attendancePct}%
                </p>
                <p className="mt-1.5 inline-flex items-center justify-center gap-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                  <span>Attendance</span>
                  <ChevronRight size={11} className="group-hover:translate-x-0.5 transition-transform" />
                </p>
              </TapRippleButton>

              <TapRippleButton
                onClick={() => onNavigate?.('/recent-activities')}
                className="ax-card clay-hover rounded-[18px] p-3.5 text-center border border-[#C7DBFD] dark:border-[#1E3A70] bg-gradient-to-b from-[#F7FAFF] to-white dark:from-[#122042] dark:to-[#0E1833] relative overflow-hidden group cursor-pointer"
                aria-label="Open Saved AI Notes"
              >
                <span className="absolute inset-x-4 top-0 h-[2.5px] rounded-b-full bg-[#1A64F0] dark:bg-[#60A5FA]" />
                <div className="w-9 h-9 mx-auto rounded-xl bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center mb-2 group-hover:bg-[#1A64F0] group-hover:text-white transition-colors">
                  <BookOpen size={17} strokeWidth={2.2} />
                </div>
                <p className="text-[17px] font-extrabold text-[#0F172A] dark:text-white font-mono tabular-nums leading-none">
                  {aiNotesCount}
                </p>
                <p className="mt-1.5 inline-flex items-center justify-center gap-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                  <span>AI Notes</span>
                  <ChevronRight size={11} className="group-hover:translate-x-0.5 transition-transform" />
                </p>
              </TapRippleButton>
            </div>

            {/* Account & Settings */}
            <section>
              <div className="flex items-center justify-between px-0.5 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-4 rounded-full bg-[#1A64F0] dark:bg-[#60A5FA]" />
                  <h2 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                    Account &amp; Settings
                  </h2>
                </div>
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                  Preferences
                </span>
              </div>
              <div className="ax-card rounded-[22px] border border-[#CFE0FC] dark:border-[#1E3566] divide-y divide-[#E6EFFD] dark:divide-[#1A2D54] overflow-hidden shadow-[0_8px_22px_-12px_rgba(26,100,240,0.2)]">
                <SettingsRow
                  onClick={() => setIsEditing(true)}
                  icon={<Users size={18} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                  iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                  title="Academic Profile"
                  subtitle="Edit details, photo and identity"
                />

                {/* Notifications Expandable Row */}
                <div>
                  <SettingsRow
                    onClick={() => setShowNotificationsDrawer((v) => !v)}
                    icon={<Bell size={18} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                    iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                    title="Notifications"
                    subtitle="Class, CT & assignment alerts"
                    trailing={
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                          showNotificationsDrawer
                            ? 'bg-[#1A64F0] text-white'
                            : 'bg-[#F0F6FF] dark:bg-[#152447] text-[#1A64F0] dark:text-[#60A5FA]'
                        }`}
                      >
                        <ChevronDown
                          size={15}
                          className={`transition-transform duration-200 ${
                            showNotificationsDrawer ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    }
                  />
                  <AnimatePresence initial={false}>
                    {showNotificationsDrawer && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden bg-[#F5F9FF] dark:bg-[#0D162D] border-t border-[#E6EFFD] dark:border-[#1A2D54]"
                      >
                        <div className="px-4 py-2 divide-y divide-[#E6EFFD] dark:divide-[#1A2D54]">
                          <InlineToggleRow
                            icon={<Bell size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                            label="Live Class Reminders"
                            subtext="Alerts 15 mins before each lecture"
                            active={settings.classReminders}
                            onToggle={() => toggleSetting('classReminders')}
                          />
                          <InlineToggleRow
                            icon={<Calendar size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                            label="CT & Assignment Alerts"
                            subtext="Reminds 1 day before deadline"
                            active={settings.deadlineReminders}
                            onToggle={() => toggleSetting('deadlineReminders')}
                          />
                          <InlineToggleRow
                            icon={<Megaphone size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                            label="Notice Board Alerts"
                            subtext="Push alert on new dept & section notices"
                            active={settings.noticeAlerts}
                            onToggle={() => toggleSetting('noticeAlerts')}
                          />
                          <InlineToggleRow
                            icon={<MessageCircle size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                            label="Chat Message Alerts"
                            subtext="Notify when new messages arrive"
                            active={settings.chatAlerts}
                            onToggle={() => toggleSetting('chatAlerts')}
                          />
                          <div className="py-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[12px] font-bold text-[#0F172A] dark:text-white">
                                Device Push Alerts
                              </p>
                              <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400">
                                {notifPerm === 'granted'
                                  ? 'Active via Service Worker'
                                  : notifPerm === 'denied'
                                  ? 'Blocked in browser settings'
                                  : 'Enable device notifications'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={handleEnableOrTestPush}
                              className="px-3.5 py-1.5 rounded-lg bg-[#1A64F0] hover:bg-[#1555D4] text-white text-[11px] font-extrabold shrink-0 cursor-pointer shadow-xs transition-colors"
                            >
                              {notifPerm === 'granted' ? 'Send Test' : 'Enable'}
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Appearance Direct Toggle Row */}
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282] flex items-center justify-center shrink-0">
                      {theme === 'dark' ? (
                        <Moon size={18} className="text-[#60A5FA]" />
                      ) : (
                        <Sun size={18} className="text-[#1A64F0]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[14px] font-bold text-[#0F172A] dark:text-white leading-snug truncate">
                        Appearance
                      </p>
                      <p className="text-[12px] font-medium text-[#1A64F0] dark:text-[#60A5FA] leading-snug truncate mt-0.5">
                        {theme === 'dark' ? 'Deep Navy Dark active' : 'Pearl Light active'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => toggleTheme(e)}
                    aria-label="Toggle dark mode"
                    className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                      theme === 'dark' ? 'bg-[#1A64F0] justify-end' : 'bg-[#CFE0FC] dark:bg-[#1E2E52] justify-start'
                    }`}
                  >
                    <motion.div
                      layout
                      transition={{ type: 'spring', stiffness: 520, damping: 28 }}
                      className="w-5 h-5 bg-white rounded-full shadow-sm"
                    />
                  </button>
                </div>

                {/* Storage & Backup Expandable Row */}
                <div>
                  <SettingsRow
                    onClick={() => setShowStorageDrawer((v) => !v)}
                    icon={<Cloud size={18} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                    iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                    title="Storage & Backup"
                    subtitle="Google Drive sync"
                    trailing={
                      <span
                        className={`w-7 h-7 rounded-lg flex items-center justify-center transition-colors shrink-0 ${
                          showStorageDrawer
                            ? 'bg-[#1A64F0] text-white'
                            : 'bg-[#F0F6FF] dark:bg-[#152447] text-[#1A64F0] dark:text-[#60A5FA]'
                        }`}
                      >
                        <ChevronDown
                          size={15}
                          className={`transition-transform duration-200 ${
                            showStorageDrawer ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    }
                  />
                  <AnimatePresence initial={false}>
                    {showStorageDrawer && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden bg-[#F5F9FF] dark:bg-[#0D162D] border-t border-[#E6EFFD] dark:border-[#1A2D54]"
                      >
                        <div className="p-3.5">
                          <DriveBackupPanel />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {hasPasswordProvider && (
                  <SettingsRow
                    onClick={() => {
                      setIsChangingPassword(true);
                      setPasswordError(null);
                      setPasswordSuccess(false);
                      setCurrentPassword('');
                      setNewPassword('');
                      setConfirmNewPassword('');
                    }}
                    icon={<Lock size={18} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                    iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                    title="Account Security"
                    subtitle="Change your account password"
                  />
                )}

                {!isInstalled && (
                  <SettingsRow
                    onClick={promptInstall}
                    icon={<Smartphone size={18} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                    iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                    title="Install Academic X App"
                    subtitle="Add to your phone home screen"
                  />
                )}

                {onNavigate && (
                  <SettingsRow
                    onClick={() => onNavigate('/help-support')}
                    icon={<HelpCircle size={18} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                    iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                    title="Help & Support"
                    subtitle="FAQ, guides and contact"
                  />
                )}
              </div>
            </section>

            {/* Campus Guides & Info */}
            <section>
              <div className="flex items-center justify-between px-0.5 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-4 rounded-full bg-[#1A64F0] dark:bg-[#60A5FA]" />
                  <h2 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">
                    University &amp; Guides
                  </h2>
                </div>
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                  VU CSE
                </span>
              </div>
              <div className="ax-card rounded-[22px] border border-[#CFE0FC] dark:border-[#1E3566] divide-y divide-[#E6EFFD] dark:divide-[#1A2D54] overflow-hidden shadow-[0_8px_22px_-12px_rgba(26,100,240,0.2)]">
                {onNavigate && (
                  <>
                    <SettingsRow
                      onClick={() => onNavigate('/academic-calendar')}
                      icon={<Calendar size={17} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                      iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                      title="VU Academic Calendar"
                      subtitle="Semester dates, exams & holidays"
                    />
                    <SettingsRow
                      onClick={() => onNavigate('/syllabus')}
                      icon={<BookOpen size={17} className="text-[#1555D4] dark:text-[#60A5FA]" />}
                      iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                      title="CSE 8-Semester Syllabus"
                      subtitle="Complete course curriculum"
                    />
                    <SettingsRow
                      onClick={() => onNavigate('/grading-guide')}
                      icon={<Award size={17} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                      iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                      title="Grading & Retake Policy"
                      subtitle="GPA scale and improvement rules"
                    />
                  </>
                )}
                <SettingsRow
                  onClick={() => setShowCSEAbout(true)}
                  icon={<Info size={17} className="text-[#1555D4] dark:text-[#60A5FA]" />}
                  iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                  title="About Dept. of CSE, VU"
                  subtitle="Department overview & leadership"
                />
                <SettingsRow
                  onClick={() => setShowDevAbout(true)}
                  icon={<Code size={17} className="text-[#1A64F0] dark:text-[#60A5FA]" />}
                  iconBg="bg-[#EBF3FF] dark:bg-[#172B59] border border-[#D4E4FC] dark:border-[#244282]"
                  title="About Developers"
                  subtitle="Meet the Academic X team"
                />
              </div>
            </section>

            {/* Sign Out Button */}
            <TapRippleButton
              onClick={() => setShowLogoutConfirm(true)}
              className="w-full ax-card clay-hover border border-rose-200/90 dark:border-rose-900/45 py-3.5 rounded-[18px] text-rose-500 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut size={16} />
              Sign Out of Academic X
            </TapRippleButton>

            <div className="flex items-center justify-center gap-2 pb-2">
              <img
                src="/assets/images/logo.png"
                alt="Academic X"
                className="w-5 h-5 rounded-md object-cover shadow-xs ring-1 ring-[#1A64F0]/25"
              />
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                <span className="text-[#1A64F0] dark:text-[#60A5FA]">Academic X v2.0</span> • Varendra University
              </p>
            </div>
          </div>

          {/* Logout Confirmation Dialog */}
          <ModalPortal>
            <AnimatePresence>
              {showLogoutConfirm && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowLogoutConfirm(false)}
                className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ scale: 0.94, opacity: 0, y: 12 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="ax-card rounded-[24px] p-6 w-full max-w-sm max-h-[88dvh] overflow-y-auto no-scrollbar"
                >
                  <div className="w-14 h-14 bg-rose-50 dark:bg-rose-500/10 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-rose-200 dark:border-rose-500/20">
                    <LogOut className="text-rose-500" size={24} />
                  </div>
                  <h3 className="text-lg font-extrabold text-[#0F172A] dark:text-white text-center mb-1.5">
                    Sign Out?
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-slate-400 text-center mb-5 leading-relaxed">
                    Are you sure you want to sign out of your account?
                  </p>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setShowLogoutConfirm(false)}
                      className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      disabled={isLoggingOut}
                      className="flex-1 py-3 bg-rose-500 text-white rounded-xl font-bold text-xs shadow-md cursor-pointer"
                    >
                      {isLoggingOut ? 'Signing Out...' : 'Sign Out'}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
            </AnimatePresence>
          </ModalPortal>

          {/* Edit Profile Modal */}
          {isEditing && (
            <ModalPortal>
              <div
                onClick={() => !isSaving && setIsEditing(false)}
                className="fixed inset-0 z-[100] flex items-center justify-center px-5 bg-slate-950/60 backdrop-blur-sm overflow-y-auto pt-[max(2rem,env(safe-area-inset-top,0px))] pb-[max(2rem,env(safe-area-inset-bottom,0px))]"
              >
              <div
                onClick={(e) => e.stopPropagation()}
                className="ax-card rounded-[26px] p-6 w-full max-w-md relative my-auto max-h-[88dvh] overflow-y-auto no-scrollbar"
              >
                <h3 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white text-center mb-5">
                  Edit Academic Profile
                </h3>

                <div className="flex flex-col items-center mb-5">
                  <img
                    src={editData.avatarUrl || '/assets/images/profile.png'}
                    alt="Upload Preview"
                    className="w-22 h-22 rounded-full border-4 border-[#1A64F0] shadow-xl object-cover"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.onerror = null;
                      target.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(
                        editData.fullName || 'U'
                      )}&background=1A64F0&color=fff`;
                    }}
                  />
                  <label
                    htmlFor="photo-upload-input"
                    className="mt-3 inline-flex items-center gap-2 px-4 py-2 bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA] text-[11.5px] font-bold rounded-xl cursor-pointer"
                  >
                    Choose Photo
                  </label>
                  <input
                    type="file"
                    id="photo-upload-input"
                    accept="image/png, image/jpeg, image/jpg, image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  {imageError && <p className="text-[11px] text-rose-500 font-bold mt-1">{imageError}</p>}
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      className="w-full text-xs font-bold ax-input p-3.5 rounded-xl"
                      value={editData.fullName}
                      onChange={(e) => setEditData({ ...editData, fullName: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                      Student ID
                    </label>
                    <input
                      type="text"
                      required
                      className="w-full text-xs font-mono font-bold ax-input p-3.5 rounded-xl"
                      value={editData.studentId}
                      onChange={(e) => setEditData({ ...editData, studentId: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                        Batch
                      </label>
                      <select
                        className="w-full text-xs font-bold ax-input p-3 rounded-xl"
                        value={editData.batch}
                        onChange={(e) => setEditData({ ...editData, batch: e.target.value })}
                      >
                        <option value="">Batch</option>
                        {['31', '32', '33', '34', '35', '36', '37', '38', '39'].map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                        Semester
                      </label>
                      <select
                        className="w-full text-xs font-bold ax-input p-3 rounded-xl"
                        value={editData.semester}
                        onChange={(e) => setEditData({ ...editData, semester: e.target.value })}
                      >
                        <option value="">Sem</option>
                        {['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'].map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] block mb-1">
                        Section
                      </label>
                      <select
                        className="w-full text-xs font-bold ax-input p-3 rounded-xl"
                        value={editData.section}
                        onChange={(e) => setEditData({ ...editData, section: e.target.value })}
                      >
                        <option value="">Sec</option>
                        {['A', 'B', 'C', 'D', 'E', 'F'].map((sec) => (
                          <option key={sec} value={sec}>
                            {sec}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="flex gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
                    disabled={isSaving}
                    className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    disabled={isSaving}
                    className="flex-1 py-3 gradient-btn rounded-xl font-bold text-xs cursor-pointer"
                  >
                    {isSaving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </div>
              </div>
            </ModalPortal>
          )}

          {/* Change Password Modal */}
          <ModalPortal>
            <AnimatePresence>
              {isChangingPassword && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsChangingPassword(false)}
                className="fixed inset-0 z-[100] flex items-center justify-center px-5 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] bg-slate-950/60 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ scale: 0.94, opacity: 0, y: 12 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.94, opacity: 0, y: 12 }}
                  onClick={(e) => e.stopPropagation()}
                  className="ax-card rounded-[24px] p-6 w-full max-w-sm max-h-[88dvh] overflow-y-auto no-scrollbar"
                >
                  <h3 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white text-center mb-5">
                    Change Password
                  </h3>
                  <form onSubmit={handleChangePassword} className="space-y-3.5">
                    <input
                      type="password"
                      required
                      className="w-full text-xs font-bold ax-input p-3.5 rounded-xl"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Current password"
                    />
                    <input
                      type="password"
                      required
                      className="w-full text-xs font-bold ax-input p-3.5 rounded-xl"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (min 6 chars)"
                    />
                    <input
                      type="password"
                      required
                      className="w-full text-xs font-bold ax-input p-3.5 rounded-xl"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="Confirm new password"
                    />

                    {passwordError && (
                      <p className="text-xs text-rose-500 font-bold text-center">{passwordError}</p>
                    )}
                    {passwordSuccess && (
                      <p className="text-xs text-emerald-500 font-bold text-center">✓ Password updated!</p>
                    )}

                    <div className="flex gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsChangingPassword(false)}
                        className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-200 rounded-xl font-bold text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isUpdatingPassword}
                        className="flex-1 py-3 gradient-btn rounded-xl font-bold text-xs cursor-pointer"
                      >
                        {isUpdatingPassword ? 'Updating...' : 'Update'}
                      </button>
                    </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
            </AnimatePresence>
          </ModalPortal>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function SettingsRow({
  icon,
  iconBg,
  title,
  subtitle,
  onClick,
  trailing,
}: {
  icon: ReactNode;
  iconBg: string;
  title: string;
  subtitle: string;
  onClick?: () => void;
  trailing?: ReactNode;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={prefersReduced ? undefined : { x: 2 }}
      whileTap={prefersReduced ? undefined : { scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 460, damping: 28 }}
      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#EFF5FF] dark:hover:bg-[#152447] active:bg-[#E4EEFF] dark:active:bg-[#1A2D59] transition-colors cursor-pointer group"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className={`w-10 h-10 rounded-xl ${iconBg} clay-icon-well flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105`}>
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-bold text-[#0F172A] dark:text-white group-hover:text-[#1A64F0] dark:group-hover:text-[#60A5FA] transition-colors leading-snug truncate">
            {title}
          </p>
          <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 leading-snug truncate mt-0.5">
            {subtitle}
          </p>
        </div>
      </div>
      {trailing ?? (
        <span className="w-7 h-7 rounded-lg bg-[#F0F6FF] dark:bg-[#152447] text-[#1A64F0] dark:text-[#60A5FA] group-hover:bg-[#1A64F0] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
          <ChevronRight
            className="group-hover:translate-x-0.5 transition-transform"
            size={15}
          />
        </span>
      )}
    </motion.button>
  );
}

function InlineToggleRow({
  icon,
  label,
  subtext,
  active,
  onToggle,
}: {
  icon: ReactNode;
  label: string;
  subtext?: string;
  active: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-white dark:bg-[#13203E] border border-[#E6EEF9] dark:border-[#1E2E52] flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-[12.5px] font-bold text-[#0F172A] dark:text-slate-100 truncate">{label}</p>
          {subtext && (
            <p className="text-[11px] text-[#64748B] dark:text-slate-400 font-medium truncate">{subtext}</p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onToggle}
        aria-label={label}
        className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 cursor-pointer ${
          active ? 'bg-[#1A64F0] justify-end' : 'bg-[#DCE7F7] dark:bg-[#1E2E52] justify-start'
        }`}
      >
        <motion.div
          layout
          transition={{ type: 'spring', stiffness: 520, damping: 28 }}
          className="w-5 h-5 bg-white rounded-full shadow-sm"
        />
      </button>
    </div>
  );
}
