/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, FormEvent } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  Hash,
  Moon,
  Sun,
  ArrowRight,
  ChevronDown,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  sendPasswordResetEmail,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { showToast } from '../components/Toast';

const REMEMBERED_EMAIL_KEY = 'academicx_remembered_email';

export function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [showPassword, setShowPassword] = useState(false);
  const [lang, setLang] = useState<'EN' | 'BN'>('EN');
  const [logoFailed, setLogoFailed] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBERED_EMAIL_KEY));
    } catch {
      return true;
    }
  });
  const [formData, setFormData] = useState(() => {
    let rememberedEmail = '';
    try {
      rememberedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
    } catch {}
    return {
      identifier: rememberedEmail,
      password: '',
      fullName: '',
      studentId: '',
      batch: '',
      section: '',
      semester: '',
    };
  });

  const { loginWithGoogle, loginWithEmail, registerWithEmail } = useAuth();

  const [localLoading, setLocalLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);

  const handleForgotPassword = async () => {
    const email = formData.identifier.trim();
    if (!email || !email.includes('@')) {
      showToast(
        lang === 'EN'
          ? 'Please enter your registered Email Address in the box above first.'
          : 'পাসওয়ার্ড রিসেট করতে উপরে আপনার ইমেইল এড্রেসটি লিখুন।',
        'info'
      );
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      showToast(
        lang === 'EN'
          ? `Password reset link sent to ${email}! Check your inbox.`
          : `${email}-এ পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে!`,
        'success'
      );
    } catch (err: any) {
      showToast(err.message || 'Could not send reset email.', 'error');
    }
  };

  const handleAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthErrorCode(null);
    setLocalLoading(true);

    try {
      const identifierChecked = formData.identifier.trim();
      if (!identifierChecked) {
        throw new Error(
          mode === 'signin' ? 'Email Address or Student ID is required' : 'Email Address is required'
        );
      }

      try {
        await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      } catch {
        // Ignore persistence errors in restricted browser storage contexts
      }

      if (mode === 'signin') {
        await loginWithEmail(identifierChecked, formData.password);
      } else {
        const studentIdChecked = formData.studentId.trim();
        if (!studentIdChecked || studentIdChecked.length < 5) {
          throw new Error('Valid Student ID is required.');
        }

        if (!identifierChecked.includes('@')) {
          throw new Error('A valid Email is required for registration.');
        }

        await registerWithEmail(
          identifierChecked,
          formData.password,
          formData.fullName,
          studentIdChecked,
          formData.batch,
          formData.section,
          formData.semester
        );
      }

      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, identifierChecked);
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {}
    } catch (err: any) {
      console.error('Firebase auth error details:', err);
      setAuthErrorCode(err.code || null);
      if (err.code === 'auth/invalid-credential') {
        setAuthError(
          'Invalid credentials. Please make sure your Email Address and Password are correct.'
        );
      } else {
        setAuthError(err.message || 'An error occurred during authentication.');
      }
    } finally {
      setLocalLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col items-center justify-between pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] pl-[max(1.25rem,env(safe-area-inset-left,0px))] pr-[max(1.25rem,env(safe-area-inset-right,0px))] relative overflow-hidden transition-colors duration-300">
      {/* Subtle Top & Bottom Wave Accents */}
      <svg
        className="absolute bottom-0 left-0 w-full h-56 pointer-events-none opacity-80 dark:opacity-20"
        viewBox="0 0 440 220"
        fill="none"
        preserveAspectRatio="none"
      >
        <path
          d="M0 95C110 155 260 40 440 110V220H0V95Z"
          fill="url(#authBottomWave)"
        />
        <defs>
          <linearGradient id="authBottomWave" x1="220" y1="40" x2="220" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EBF3FF" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#DCE8FA" stopOpacity="0.85" />
          </linearGradient>
        </defs>
      </svg>

      <div className="w-full max-w-[400px] relative z-10 flex flex-col flex-1">
        {/* Top Bar: EN/BN Language Switcher & Light/Dark Theme Switcher */}
        <div className="flex items-center justify-between pt-1 mb-5">
          {/* EN | BN Segmented Pill with Sliding layoutId Pill */}
          <div className="inline-flex items-center clay-glass p-1 rounded-full">
            {(['EN', 'BN'] as const).map((code) => {
              const isSelected = lang === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`relative px-3.5 py-1 rounded-full text-xs font-bold transition-colors min-h-[30px] cursor-pointer ${
                    isSelected
                      ? 'text-white'
                      : 'text-[#475569] dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="authLangPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                      className="absolute inset-0 rounded-full clay-glass-blue"
                    />
                  )}
                  <span className="relative z-10">{code}</span>
                </button>
              );
            })}
          </div>

          {/* Sun | Moon Theme Segmented Pill */}
          <button
            type="button"
            onClick={(e) => toggleTheme(e)}
            aria-label="Toggle Light or Dark Theme"
            className="inline-flex items-center gap-1 clay-glass p-1 rounded-full cursor-pointer"
          >
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                theme === 'light'
                  ? 'clay-glass-blue text-white'
                  : 'text-slate-400'
              }`}
            >
              <Sun size={14} />
            </span>
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                theme === 'dark'
                  ? 'clay-glass-blue text-white'
                  : 'text-[#475569]'
              }`}
            >
              <Moon size={14} fill="currentColor" />
            </span>
          </button>
        </div>

        {/* Brand Identity Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="relative w-20 h-20 flex items-center justify-center mb-3">
            <div className="absolute inset-0 bg-[#1A64F0]/20 blur-xl rounded-full" />
            {!logoFailed ? (
              <div className="w-20 h-20 rounded-[22px] overflow-hidden relative z-10 shadow-[0_10px_26px_rgba(26,100,240,0.32)] ring-2 ring-white/70 dark:ring-white/15">
                <img
                  src="/assets/images/logo.png"
                  alt="Academic X Logo"
                  className="w-full h-full object-cover"
                  onError={() => setLogoFailed(true)}
                />
              </div>
            ) : (
              <div className="w-20 h-20 rounded-[22px] bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] flex items-center justify-center text-white font-extrabold text-2xl shadow-md relative z-10">
                AX
              </div>
            )}
          </div>
          <h1 className="text-[28px] font-extrabold text-[#0B1228] dark:text-white tracking-tight leading-tight">
            Academic <span className="bg-gradient-to-r from-[#06B6D4] via-[#1A64F0] to-[#6D28D9] bg-clip-text text-transparent">X</span>
          </h1>
          <p className="text-[#475569] dark:text-slate-400 text-[13px] font-semibold mt-0.5">
            {lang === 'EN' ? 'Varendra University – CSE' : 'বরেন্দ্র বিশ্ববিদ্যালয় – সিএসই'}
          </p>
        </div>

        {/* Segmented Control: Sign In / Register */}
        <div className="clay-glass p-1.5 rounded-full flex mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setAuthError(null);
              setAuthErrorCode(null);
            }}
            className={`flex-1 py-2.5 rounded-full text-[13px] font-bold transition-all min-h-[42px] ${
              mode === 'signin'
                ? 'clay-glass-blue text-white'
                : 'text-[#0F172A] dark:text-slate-300 hover:text-[#1A64F0]'
            }`}
          >
            {lang === 'EN' ? 'Sign In' : 'সাইন ইন'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setAuthError(null);
              setAuthErrorCode(null);
            }}
            className={`flex-1 py-2.5 rounded-full text-[13px] font-bold transition-all min-h-[42px] ${
              mode === 'register'
                ? 'clay-glass-blue text-white'
                : 'text-[#0F172A] dark:text-slate-300 hover:text-[#1A64F0]'
            }`}
          >
            {lang === 'EN' ? 'Register' : 'রেজিস্টার'}
          </button>
        </div>

        {/* Auth Form */}
        <form onSubmit={handleAuth} className="space-y-3.5">
          {authError && (
            <div className="bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 p-3.5 rounded-2xl text-xs font-medium border border-red-200 dark:border-red-900/40 flex flex-col gap-1">
              <p className="font-bold text-center">
                {lang === 'EN' ? 'Authentication Issue' : 'অথেন্টিকেশন সমস্যা'}
              </p>
              <p className="text-center leading-relaxed">{authError}</p>
              {authErrorCode && (
                <p className="text-[11px] text-center opacity-80 font-mono">
                  Code: {authErrorCode}
                </p>
              )}
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="space-y-3.5"
            >
              {mode === 'register' && (
                <>
                  {/* Full Name */}
                  <div className="relative">
                    <User
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#475569] dark:text-slate-400"
                      size={18}
                    />
                    <input
                      type="text"
                      placeholder={lang === 'EN' ? 'Full Name' : 'পুরো নাম'}
                      className="w-full h-[48px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] focus:border-[#1A64F0] rounded-2xl pl-11 pr-4 text-[13px] font-medium text-[#0F172A] dark:text-white placeholder:text-[#64748B] shadow-[0_4px_12px_rgba(15,23,42,0.03)] outline-none transition-all"
                      value={formData.fullName}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      required
                    />
                  </div>

                  {/* Student ID */}
                  <div className="relative">
                    <Hash
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-[#475569] dark:text-slate-400"
                      size={18}
                    />
                    <input
                      type="text"
                      placeholder={lang === 'EN' ? 'Student ID (e.g. 231311070)' : 'স্টুডেন্ট আইডি'}
                      className="w-full h-[48px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] focus:border-[#1A64F0] rounded-2xl pl-11 pr-4 text-[13px] font-medium text-[#0F172A] dark:text-white placeholder:text-[#64748B] shadow-[0_4px_12px_rgba(15,23,42,0.03)] outline-none transition-all"
                      value={formData.studentId}
                      onChange={(e) => setFormData({ ...formData, studentId: e.target.value })}
                      required
                    />
                  </div>

                  {/* Batch & Semester */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="relative">
                      <select
                        className="w-full h-[48px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] focus:border-[#1A64F0] rounded-2xl pl-4 pr-9 text-[13px] font-medium text-[#0F172A] dark:text-white shadow-[0_4px_12px_rgba(15,23,42,0.03)] outline-none appearance-none transition-all"
                        value={formData.batch}
                        onChange={(e) => setFormData({ ...formData, batch: e.target.value })}
                        required
                      >
                        <option value="" disabled>
                          {lang === 'EN' ? 'Select Batch' : 'ব্যাচ'}
                        </option>
                        <option value="31">31st Batch</option>
                        <option value="32">32nd Batch</option>
                        <option value="33">33rd Batch</option>
                        <option value="34">34th Batch</option>
                        <option value="35">35th Batch</option>
                        <option value="36">36th Batch</option>
                        <option value="37">37th Batch</option>
                        <option value="38">38th Batch</option>
                        <option value="39">39th Batch</option>
                      </select>
                      <ChevronDown
                        size={15}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                      />
                    </div>

                    <div className="relative">
                      <select
                        className="w-full h-[48px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] focus:border-[#1A64F0] rounded-2xl pl-4 pr-9 text-[13px] font-medium text-[#0F172A] dark:text-white shadow-[0_4px_12px_rgba(15,23,42,0.03)] outline-none appearance-none transition-all"
                        value={formData.semester}
                        onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                        required
                      >
                        <option value="" disabled>
                          {lang === 'EN' ? 'Semester' : 'সেমিস্টার'}
                        </option>
                        <option value="1st">1st Sem</option>
                        <option value="2nd">2nd Sem</option>
                        <option value="3rd">3rd Sem</option>
                        <option value="4th">4th Sem</option>
                        <option value="5th">5th Sem</option>
                        <option value="6th">6th Sem</option>
                        <option value="7th">7th Sem</option>
                        <option value="8th">8th Sem</option>
                      </select>
                      <ChevronDown
                        size={15}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                      />
                    </div>
                  </div>

                  {/* Section */}
                  <div className="relative">
                    <select
                      className="w-full h-[48px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] focus:border-[#1A64F0] rounded-2xl pl-4 pr-9 text-[13px] font-medium text-[#0F172A] dark:text-white shadow-[0_4px_12px_rgba(15,23,42,0.03)] outline-none appearance-none transition-all"
                      value={formData.section}
                      onChange={(e) => setFormData({ ...formData, section: e.target.value })}
                      required
                    >
                      <option value="" disabled>
                        {lang === 'EN' ? 'Select Section (A – F)' : 'সেকশন নির্বাচন করুন'}
                      </option>
                      <option value="A">Section A</option>
                      <option value="B">Section B</option>
                      <option value="C">Section C</option>
                      <option value="D">Section D</option>
                      <option value="E">Section E</option>
                      <option value="F">Section F</option>
                    </select>
                    <ChevronDown
                      size={15}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
                    />
                  </div>
                </>
              )}

              {/* Email Address or Student ID */}
              <div className="relative">
                <Mail
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#475569] dark:text-slate-400"
                  size={18}
                />
                <input
                  type={mode === 'signin' ? 'text' : 'email'}
                  placeholder={
                    mode === 'signin'
                      ? lang === 'EN'
                        ? 'Email or Student ID (e.g. 231311070)'
                        : 'ইমেইল বা স্টুডেন্ট আইডি'
                      : lang === 'EN'
                      ? 'Email Address'
                      : 'ইমেইল এড্রেস'
                  }
                  className="w-full h-[48px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] focus:border-[#1A64F0] rounded-2xl pl-11 pr-4 text-[13px] font-medium text-[#0F172A] dark:text-white placeholder:text-[#64748B] shadow-[0_4px_12px_rgba(15,23,42,0.03)] outline-none transition-all"
                  value={formData.identifier}
                  onChange={(e) => setFormData({ ...formData, identifier: e.target.value })}
                  required
                />
              </div>

              {/* Password */}
              <div className="relative">
                <Lock
                  className="absolute left-4 top-1/2 -translate-y-1/2 text-[#475569] dark:text-slate-400"
                  size={18}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder={lang === 'EN' ? 'Password' : 'পাসওয়ার্ড'}
                  className="w-full h-[48px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] focus:border-[#1A64F0] rounded-2xl pl-11 pr-11 text-[13px] font-medium text-[#0F172A] dark:text-white placeholder:text-[#64748B] shadow-[0_4px_12px_rgba(15,23,42,0.03)] outline-none transition-all"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Remember Me & Forgot Password */}
          <div className="flex items-center justify-between px-1 pt-0.5 text-[12px]">
            <label className="flex items-center gap-2 text-[#0F172A] dark:text-slate-300 font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setRememberMe(checked);
                  if (!checked) {
                    try {
                      localStorage.removeItem(REMEMBERED_EMAIL_KEY);
                    } catch {}
                  }
                }}
                className="w-4 h-4 rounded border-[#CBD5E1] text-[#1A64F0] focus:ring-[#1A64F0]"
              />
              {lang === 'EN' ? 'Remember Me' : 'মনে রাখুন'}
            </label>
            <button
              type="button"
              onClick={handleForgotPassword}
              className="text-[#1A64F0] dark:text-[#60A5FA] font-semibold hover:underline"
            >
              {lang === 'EN' ? 'Forgot Password?' : 'পাসওয়ার্ড ভুলে গেছেন?'}
            </button>
          </div>

          {/* Primary Blue Submit CTA */}
          <button
            type="submit"
            disabled={localLoading}
            className="w-full h-[48px] rounded-full gradient-btn text-[15px] flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {localLoading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <>
                <span>
                  {mode === 'signin'
                    ? lang === 'EN'
                      ? 'Sign In'
                      : 'সাইন ইন'
                    : lang === 'EN'
                    ? 'Create Account'
                    : 'রেজিস্টার করুন'}
                </span>
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>

        {/* OR Divider */}
        <div className="flex items-center gap-3 my-4">
          <div className="h-px flex-1 bg-[#DCE8FA] dark:bg-slate-800" />
          <span className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
            {lang === 'EN' ? 'OR' : 'অথবা'}
          </span>
          <div className="h-px flex-1 bg-[#DCE8FA] dark:bg-slate-800" />
        </div>

        {/* Continue with Google Button */}
        <button
          type="button"
          disabled={localLoading}
          onClick={async () => {
            if (localLoading) return;
            try {
              setAuthError(null);
              setAuthErrorCode(null);
              setLocalLoading(true);
              await loginWithGoogle();
            } catch (err: any) {
              console.error('Firebase auth error details:', err);
              setAuthErrorCode(err.code || null);
              setAuthError(err.message || 'Google Login failed.');
            } finally {
              setLocalLoading(false);
            }
          }}
          className="w-full h-[48px] rounded-full clay-glass clay-hover flex items-center justify-center gap-3 disabled:opacity-60 disabled:cursor-not-allowed"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="#EA4335"
              d="M12 5c1.6 0 3 .6 4.1 1.7l3.1-3.1C17.3 1.8 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
            />
            <path
              fill="#4285F4"
              d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
            />
            <path
              fill="#FBBC05"
              d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.9z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.4 7.4 24 12 24z"
            />
          </svg>
          <span className="text-[13px] font-bold text-[#0F172A] dark:text-slate-100">
            {lang === 'EN' ? 'Continue with Google' : 'Google দিয়ে লগইন করুন'}
          </span>
        </button>

        {/* Bottom Varendra University Architectural Illustration & Caption */}
        <div className="mt-auto pt-6 flex flex-col items-center text-center">
          <svg
            className="w-44 h-16 text-[#1A64F0] dark:text-[#60A5FA] opacity-85 mb-1.5"
            viewBox="0 0 220 76"
            fill="none"
          >
            {/* Central Dome & Pediment */}
            <path
              d="M110 6V14M92 26L110 14L128 26H92Z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <rect x="88" y="26" width="44" height="44" stroke="currentColor" strokeWidth="1.8" />
            <rect x="44" y="36" width="44" height="34" stroke="currentColor" strokeWidth="1.8" />
            <rect x="132" y="36" width="44" height="34" stroke="currentColor" strokeWidth="1.8" />
            {/* Arched Windows & Columns */}
            <line x1="97" y1="26" x2="97" y2="70" stroke="currentColor" strokeWidth="1.4" />
            <line x1="123" y1="26" x2="123" y2="70" stroke="currentColor" strokeWidth="1.4" />
            <path
              d="M104 70V54C104 50.5 116 50.5 116 54V70"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <rect x="105" y="33" width="10" height="10" rx="2" stroke="currentColor" strokeWidth="1.4" />
            {/* Left Wing Windows */}
            <rect x="52" y="43" width="7" height="10" rx="3.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="64" y="43" width="7" height="10" rx="3.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="75" y="43" width="7" height="10" rx="3.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="52" y="57" width="7" height="9" rx="1" stroke="currentColor" strokeWidth="1.4" />
            <rect x="64" y="57" width="7" height="9" rx="1" stroke="currentColor" strokeWidth="1.4" />
            <rect x="75" y="57" width="7" height="9" rx="1" stroke="currentColor" strokeWidth="1.4" />
            {/* Right Wing Windows */}
            <rect x="138" y="43" width="7" height="10" rx="3.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="149" y="43" width="7" height="10" rx="3.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="161" y="43" width="7" height="10" rx="3.5" stroke="currentColor" strokeWidth="1.4" />
            <rect x="138" y="57" width="7" height="9" rx="1" stroke="currentColor" strokeWidth="1.4" />
            <rect x="149" y="57" width="7" height="9" rx="1" stroke="currentColor" strokeWidth="1.4" />
            <rect x="161" y="57" width="7" height="9" rx="1" stroke="currentColor" strokeWidth="1.4" />
            {/* Base Line */}
            <line x1="28" y1="70" x2="192" y2="70" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <p className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-tight">
            Varendra University
          </p>
          <p className="text-[11px] font-medium text-[#475569] dark:text-slate-400">
            Department of CSE
          </p>
        </div>
      </div>
    </div>
  );
}
