/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  X,
  Trash2,
  Copy,
  Check,
  Image as ImageIcon,
  Mic,
  MicOff,
  Video,
  ChevronRight,
  Plus,
  Loader2,
  FileText,
  ClipboardList,
  Calendar,
} from 'lucide-react';
import { generateContent } from '../services/geminiService';
import { getRoutineForDay, getRoutineForSemester } from '../services/routineService';
import { useAuth } from '../context/AuthContext';
import { getDhakaNowParts, normalizeSection, normalizeSemester } from '../utils/academicUtils';
import { SafeMarkdown } from './SafeMarkdown';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { showToast } from './Toast';

interface Message {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: Date;
  attachedImage?: string;
  attachedVideo?: { name: string; duration: string };
  followUps?: string[];
}

interface AskAIModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ActionCardItem {
  id: 'summarize' | 'quiz' | 'viva' | 'routine';
  title: string;
  subtitle: string;
  prompt: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
  iconBg: string;
  iconColor: string;
}

const ACTION_CARDS: ActionCardItem[] = [
  {
    id: 'summarize',
    title: 'Summarize my lecture notes',
    subtitle: 'Get a quick, clear summary',
    prompt: 'Summarize the key points from these lecture notes clearly:\n\n',
    icon: FileText,
    iconBg: 'bg-[#EBF3FF] dark:bg-[#192A52]',
    iconColor: 'text-[#1A64F0] dark:text-[#60A5FA]',
  },
  {
    id: 'quiz',
    title: 'Create a quiz',
    subtitle: 'Practice for your exam',
    prompt: 'Create a 5-question multiple choice quiz with answers on: ',
    icon: ClipboardList,
    iconBg: 'bg-[#EEF2FF] dark:bg-[#1E2452]',
    iconColor: 'text-[#4F46E5] dark:text-[#818CF8]',
  },
  {
    id: 'viva',
    title: 'Prepare for a mock viva',
    subtitle: 'Topic-wise questions & answers',
    prompt: 'Prepare 5 probable CSE viva questions with concise answers on: ',
    icon: Mic,
    iconBg: 'bg-[#E6F4FF] dark:bg-[#152B4D]',
    iconColor: 'text-[#0284C7] dark:text-[#38BDF8]',
  },
  {
    id: 'routine',
    title: 'Check my routine',
    subtitle: "What's my next class?",
    prompt: '',
    icon: Calendar,
    iconBg: 'bg-[#EBF3FF] dark:bg-[#192A52]',
    iconColor: 'text-[#1A64F0] dark:text-[#60A5FA]',
  },
];

const MAX_VIDEO_FILE_BYTES = 50 * 1024 * 1024; // 50 MB client validation limit

function AcademicStarEmblem({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="axAiStarGrad" x1="6" y1="6" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#DCEBFF" />
          <stop offset="100%" stopColor="#93C5FD" />
        </linearGradient>
      </defs>
      <path
        d="M18 3.5C18.95 11.75 24.25 17.05 32.5 18C24.25 18.95 18.95 24.25 18 32.5C17.05 24.25 11.75 18.95 3.5 18C11.75 17.05 17.05 11.75 18 3.5Z"
        fill="url(#axAiStarGrad)"
      />
    </svg>
  );
}

async function extractVideoKeyframe(file: File): Promise<{ dataUrl: string; durationSec: number } | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const videoEl = document.createElement('video');
    videoEl.preload = 'metadata';
    videoEl.muted = true;
    videoEl.playsInline = true;

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      videoEl.remove();
    };

    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, 8000);

    videoEl.onloadeddata = () => {
      try {
        const seekTarget =
          videoEl.duration && Number.isFinite(videoEl.duration)
            ? Math.min(2, Math.max(0.1, videoEl.duration * 0.25))
            : 0.2;
        videoEl.currentTime = seekTarget;
      } catch {
        window.clearTimeout(timer);
        cleanup();
        resolve(null);
      }
    };

    videoEl.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        const targetW = Math.min(960, videoEl.videoWidth || 640);
        const scale = targetW / Math.max(1, videoEl.videoWidth || 640);
        canvas.width = targetW;
        canvas.height = Math.round((videoEl.videoHeight || 360) * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          window.clearTimeout(timer);
          cleanup();
          resolve(null);
          return;
        }
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        const durationSec = Math.round(videoEl.duration || 0);
        window.clearTimeout(timer);
        cleanup();
        resolve({ dataUrl, durationSec });
      } catch {
        window.clearTimeout(timer);
        cleanup();
        resolve(null);
      }
    };

    videoEl.onerror = () => {
      window.clearTimeout(timer);
      cleanup();
      resolve(null);
    };

    videoEl.src = objectUrl;
  });
}

export function AskAIModal({ isOpen, onClose }: AskAIModalProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);

  // Media attachments state
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedVideo, setAttachedVideo] = useState<{
    name: string;
    size: string;
    durationSec: number;
    keyframeDataUrl: string;
  } | null>(null);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isProcessingVideo, setIsProcessingVideo] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
  }, [messages, isLoading, isRecordingAudio, isProcessingVideo, prefersReduced]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  if (!isOpen) return null;

  const handleImageClick = () => {
    setShowAttachMenu(false);
    imageInputRef.current?.click();
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WebP).', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('Image must be under 10 MB.', 'error');
      return;
    }
    try {
      const { dataUrl: compressed } = await compressImage(file, IMAGE_COMPRESSION_PRESETS.aiAnalysis);
      setAttachedVideo(null);
      setAttachedImage(compressed);
      setInput((prev) => (prev ? prev : 'Explain what is shown in this image.'));
      inputRef.current?.focus();
    } catch {
      showToast('Could not process the selected image.', 'error');
    }
  };

  const handleVoiceMicClick = () => {
    setShowAttachMenu(false);
    if (isRecordingAudio) {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
      setIsRecordingAudio(false);
      return;
    }

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice speech-to-text is not supported by this browser. Please type your query.', 'error');
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        } else {
          showToast('No speech detected. Try speaking clearly.', 'info');
        }
        setIsRecordingAudio(false);
      };

      recognition.onerror = (event: any) => {
        setIsRecordingAudio(false);
        const code = event?.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          showToast('Microphone permission denied. Enable mic access in your browser settings.', 'error');
        } else if (code !== 'aborted') {
          showToast(`Voice capture error: ${code || 'unavailable'}`, 'error');
        }
      };

      recognition.onend = () => {
        setIsRecordingAudio(false);
      };

      recognitionRef.current = recognition;
      setIsRecordingAudio(true);
      recognition.start();
    } catch {
      setIsRecordingAudio(false);
      showToast('Could not start microphone speech recognition.', 'error');
    }
  };

  const handleVideoClick = () => {
    setShowAttachMenu(false);
    videoInputRef.current?.click();
  };

  const handleVideoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('video/')) {
      showToast('Please select a valid video file.', 'error');
      return;
    }
    if (file.size > MAX_VIDEO_FILE_BYTES) {
      showToast('Video exceeds 50 MB size limit.', 'error');
      return;
    }

    setIsProcessingVideo(true);
    try {
      const frame = await extractVideoKeyframe(file);
      if (!frame) {
        showToast(
          'Your browser could not decode this video format to extract a visual keyframe. Upload a screenshot or MP4/WebM clip.',
          'error'
        );
        return;
      }

      setAttachedVideo({
        name: file.name,
        size: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
        durationSec: frame.durationSec,
        keyframeDataUrl: frame.dataUrl,
      });
      setAttachedImage(frame.dataUrl);
      setInput((prev) =>
        prev ||
        `Analyze this extracted video frame (${frame.durationSec}s clip) and explain what is shown.`
      );
      showToast('Video frame ready to send.', 'info');
      inputRef.current?.focus();
    } finally {
      setIsProcessingVideo(false);
    }
  };

  const handleSend = async (textToSend: string, customImage?: string, hiddenContext?: string) => {
    if ((!textToSend.trim() && !customImage && !attachedImage) || isLoading) return;

    setShowAttachMenu(false);
    const userMsgText = textToSend || (customImage || attachedImage ? 'Analyze attached visual frame' : '');
    const imgToSend = customImage || attachedImage || attachedVideo?.keyframeDataUrl;
    const vidToSend = attachedVideo;

    const userMsg: Message = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      sender: 'user',
      text: userMsgText,
      timestamp: new Date(),
      attachedImage: !vidToSend ? imgToSend || undefined : undefined,
      attachedVideo: vidToSend
        ? { name: vidToSend.name, duration: `${vidToSend.durationSec}s frame` }
        : undefined,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setAttachedImage(null);
    setAttachedVideo(null);
    setIsLoading(true);

    try {
      let promptWithContext = userMsgText.trim();
      if (!promptWithContext && imgToSend) {
        promptWithContext = 'Please analyze this image.';
      } else if (vidToSend) {
        promptWithContext = `Note: Only a visual keyframe captured from video "${vidToSend.name}" (${vidToSend.durationSec}s) is attached (audio track is not transcribed here). Analyze what is visible in the frame and answer: ${promptWithContext}`;
      } else if (hiddenContext) {
        promptWithContext = `${hiddenContext}\n\nStudent request: ${promptWithContext}`;
      }

      const historyPayload = messages.map((m) => ({
        role: m.sender === 'ai' ? 'model' : 'user',
        parts: [{ text: m.text }],
      }));

      const response = await generateContent(promptWithContext, imgToSend || undefined, historyPayload);

      const finalAiResponse = response || 'No response returned. Please try again.';
      const followUps = ['Explain in more detail', 'Give a practical example'];

      const aiMsg: Message = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: 'ai',
        text: finalAiResponse,
        timestamp: new Date(),
        followUps,
      };

      setMessages((prev) => [...prev, aiMsg]);
    } catch (error: any) {
      let errorMsgText =
        error?.message || 'Unable to reach the assistant right now. Please try again.';
      if (error.message && error.message.includes('413')) {
        errorMsgText = 'Request too large. Please shorten your prompt or attach a smaller image.';
      }

      const aiErrorMsg: Message = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: 'ai',
        text: errorMsgText,
        timestamp: new Date(),
        followUps: ['Retry with a shorter question'],
      };
      setMessages((prev) => [...prev, aiErrorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleActionCardClick = async (card: ActionCardItem) => {
    if (card.id === 'routine') {
      const sem = normalizeSemester(user?.semester) || '7th';
      const sec = normalizeSection(user?.section) || 'B';
      const now = getDhakaNowParts();
      const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      const todayKey = dayNames[now.weekdayIndex];
      try {
        await getRoutineForSemester(sem);
      } catch {
        // fallback to cached routine
      }
      const todayClasses = getRoutineForDay(todayKey, sem, sec);
      const formattedTime = `${String(now.hours).padStart(2, '0')}:${String(now.minutes).padStart(2, '0')} (Dhaka time)`;
      const scheduleSummary =
        todayClasses.length > 0
          ? todayClasses
              .map(
                (c, i) =>
                  `${i + 1}. ${c.title || c.code} (${c.code}) — ${c.time}${c.endTime ? ` to ${c.endTime}` : ''}, Room ${c.room || 'TBA'}, Teacher: ${c.teacher || 'TBA'}`
              )
              .join('\n')
          : 'No classes scheduled today.';
      const context = `Live Student Context: Varendra University CSE, Semester ${sem}, Section ${sec}. Today is ${todayKey} (${now.dateStr}), current time ${formattedTime}.\nToday's Routine:\n${scheduleSummary}\nAnswer concisely with their next class and remaining classes today.`;
      await handleSend("What's my next class today?", undefined, context);
      return;
    }

    setInput(card.prompt);
    inputRef.current?.focus();
  };

  const clearChat = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    setMessages([]);
    setAttachedImage(null);
    setAttachedVideo(null);
  };

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const canSend =
    !isLoading && !isRecordingAudio && !isProcessingVideo && Boolean(input.trim() || attachedImage);
  const isWelcomeState = messages.length === 0;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[999] bg-slate-950/40 dark:bg-black/60 backdrop-blur-sm flex justify-center"
    >
      <motion.div
        initial={prefersReduced ? { opacity: 0 } : { y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={prefersReduced ? { opacity: 0 } : { y: 24, opacity: 0 }}
        transition={prefersReduced ? { duration: 0.14 } : { duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[440px] h-[100dvh] bg-[#F5F8FF] dark:bg-[#070D1F] flex flex-col relative overflow-hidden shadow-2xl"
      >
        <input type="file" ref={imageInputRef} accept="image/*" className="hidden" onChange={handleImageChange} />
        <input type="file" ref={videoInputRef} accept="video/*" className="hidden" onChange={handleVideoChange} />

        {/* Atmospheric Cobalt-Midnight Backdrop for Welcome Screen */}
        {isWelcomeState && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[360px]"
            style={{
              background:
                'radial-gradient(ellipse 115% 88% at 50% 10%, #244DB8 0%, #152D73 42%, #0E1D4D 66%, rgba(14, 29, 77, 0) 100%)',
            }}
          />
        )}

        {/* Top Header */}
        {isWelcomeState ? (
          <header className="relative z-10 px-5 pt-[calc(0.9rem+env(safe-area-inset-top,0px))] pb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Go back"
              className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/20 text-white border border-white/15 backdrop-blur-md flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft size={19} strokeWidth={2.2} />
            </button>
          </header>
        ) : (
          <header className="relative z-10 px-4 pt-[calc(0.85rem+env(safe-area-inset-top,0px))] pb-3 bg-[#F5F8FF]/92 dark:bg-[#070D1F]/92 backdrop-blur-xl border-b border-[#E6EEF9] dark:border-[#182542] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Go back"
                className="w-9 h-9 rounded-full bg-white dark:bg-[#111B33] border border-[#E6EEF9] dark:border-[#1E2E52] text-[#0F172A] dark:text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <ArrowLeft size={18} strokeWidth={2.2} />
              </button>
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 border border-blue-300/40"
                style={{
                  background: 'radial-gradient(circle at 35% 30%, #4E9BFF 0%, #1A64F0 58%, #0E2A75 100%)',
                  boxShadow: '0 4px 14px rgba(26, 100, 240, 0.35)',
                }}
              >
                <AcademicStarEmblem size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-[15px] font-extrabold text-[#0F172A] dark:text-white tracking-tight leading-tight truncate">
                  Academic X AI
                </h2>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 leading-tight truncate mt-0.5">
                  Personal study companion
                </p>
              </div>
            </div>

            <button
              onClick={clearChat}
              className={`min-h-[36px] px-2.5 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 text-[11.5px] font-bold shrink-0 ${
                confirmClear
                  ? 'bg-rose-500 text-white'
                  : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white hover:bg-[#EAF1FC] dark:hover:bg-[#16223E]'
              }`}
              title="Clear conversation"
              type="button"
            >
              <Trash2 size={15} />
              <span>{confirmClear ? 'Confirm?' : 'New'}</span>
            </button>
          </header>
        )}

        {/* Active Speech Capture Bar */}
        {isRecordingAudio && (
          <div className="relative z-10 bg-[#1A64F0] text-white px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400 animate-pulse shrink-0" />
              <div className="min-w-0">
                <p className="text-[12px] font-semibold truncate">Listening...</p>
                <p className="text-[10px] text-white/80 truncate">Speak clearly to transcribe into text</p>
              </div>
            </div>
            <button
              onClick={handleVoiceMicClick}
              className="bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold px-3 py-1 rounded-lg active:scale-95 transition-all shrink-0 cursor-pointer"
              type="button"
            >
              Stop
            </button>
          </div>
        )}

        {/* Video Frame Processing Bar */}
        {isProcessingVideo && (
          <div className="relative z-10 bg-[#EBF3FF] dark:bg-[#111B33] px-4 py-2.5 border-b border-[#DCE8FA] dark:border-[#1E2E52] flex items-center gap-2 text-[12px] font-medium text-[#1A64F0] dark:text-[#60A5FA]">
            <Loader2 className="animate-spin shrink-0" size={14} />
            <span>Preparing video frame...</span>
          </div>
        )}

        {/* Main Feed / Welcome Content */}
        <div className="relative z-10 flex-1 overflow-y-auto px-5 py-3 no-scrollbar">
          {isWelcomeState ? (
            <div className="flex flex-col min-h-full justify-between pb-4">
              {/* Glowing Living AI Orb + Brand Header */}
              <div className="flex flex-col items-center text-center pt-2 pb-8">
                <div className="relative flex items-center justify-center mb-5">
                  {/* Breathing Outer Luminous Aura (reacts faster/brighter when thinking or listening) */}
                  <motion.div
                    aria-hidden="true"
                    animate={
                      prefersReduced
                        ? undefined
                        : isLoading || isRecordingAudio
                          ? { scale: [1, 1.24, 1], opacity: [0.65, 0.95, 0.65] }
                          : { scale: [1, 1.12, 1], opacity: [0.58, 0.82, 0.58] }
                    }
                    transition={{
                      duration: isLoading || isRecordingAudio ? 1.5 : 3.6,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="absolute w-36 h-36 rounded-full blur-2xl pointer-events-none will-change-transform"
                    style={{
                      background: isRecordingAudio
                        ? 'radial-gradient(circle, rgba(244, 63, 94, 0.62) 0%, rgba(56, 189, 248, 0.22) 65%, transparent 100%)'
                        : 'radial-gradient(circle, rgba(96, 165, 250, 0.78) 0%, rgba(26, 100, 240, 0.2) 68%, transparent 100%)',
                    }}
                  />

                  {/* Rotating Conic Halo Ring */}
                  <div
                    aria-hidden="true"
                    className={`absolute w-[98px] h-[98px] rounded-full p-[2px] pointer-events-none ${
                      isLoading || isRecordingAudio ? 'ax-ai-ring-spin-fast' : 'ax-ai-ring-spin'
                    }`}
                    style={{
                      background: isRecordingAudio
                        ? 'conic-gradient(from 0deg, rgba(251,113,133,0.95), rgba(56,189,248,0.12), rgba(255,255,255,0.85), rgba(244,63,94,0.18), rgba(251,113,133,0.95))'
                        : 'conic-gradient(from 0deg, rgba(147,197,253,0.95), rgba(56,189,248,0.08), rgba(255,255,255,0.88), rgba(37,99,235,0.15), rgba(147,197,253,0.95))',
                      WebkitMask:
                        'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1.5px))',
                      mask: 'radial-gradient(farthest-side, transparent calc(100% - 2.5px), #000 calc(100% - 1.5px))',
                    }}
                  />

                  {/* Core Luminous Sphere */}
                  <motion.div
                    animate={
                      prefersReduced
                        ? undefined
                        : isLoading || isRecordingAudio
                          ? { scale: [1, 1.05, 1] }
                          : { y: [0, -3, 0] }
                    }
                    transition={{
                      duration: isLoading || isRecordingAudio ? 1.2 : 3.8,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                    className="relative w-[86px] h-[86px] rounded-full flex items-center justify-center border border-blue-200/70 overflow-hidden will-change-transform"
                    style={{
                      background:
                        'radial-gradient(circle at 32% 28%, #67B7FF 0%, #246BFD 52%, #132C74 100%)',
                      boxShadow:
                        '0 0 34px rgba(78, 155, 255, 0.68), inset 0 2px 10px rgba(255, 255, 255, 0.58)',
                    }}
                  >
                    <div aria-hidden="true" className="ax-hero-grain" />
                    <motion.div
                      animate={
                        prefersReduced
                          ? undefined
                          : { scale: [1, 1.08, 1], rotate: [0, 6, 0, -6, 0] }
                      }
                      transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
                    >
                      <AcademicStarEmblem size={38} />
                    </motion.div>
                  </motion.div>
                </div>

                <h1 className="text-[24px] font-extrabold text-white tracking-tight leading-tight drop-shadow-sm">
                  Academic X AI
                </h1>
                <p className="text-[13px] font-medium text-blue-100/90 mt-1">
                  {isRecordingAudio
                    ? 'Listening to your question...'
                    : isLoading
                      ? 'Thinking through your study request...'
                      : 'Your personal study companion'}
                </p>
              </div>

              {/* Action Prompt Cards (Staggered Spring Entrance) */}
              <div className="pt-2">
                <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight text-center mb-4">
                  What would you like to do today?
                </h2>

                <div className="space-y-3">
                  {ACTION_CARDS.map((card, index) => {
                    const Icon = card.icon;
                    return (
                      <motion.button
                        key={card.id}
                        type="button"
                        initial={prefersReduced ? false : { opacity: 0, y: 14, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : {
                                type: 'spring',
                                stiffness: 360,
                                damping: 26,
                                delay: 0.05 + index * 0.055,
                              }
                        }
                        whileHover={prefersReduced ? undefined : { y: -2 }}
                        whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                        onClick={() => handleActionCardClick(card)}
                        className="w-full ax-card clay-hover rounded-[18px] px-4 py-3.5 flex items-center gap-3.5 text-left cursor-pointer"
                      >
                        <div
                          className={`w-10 h-10 rounded-xl ${card.iconBg} ${card.iconColor} flex items-center justify-center shrink-0`}
                        >
                          <Icon size={19} strokeWidth={2.1} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[14px] font-bold text-[#0F172A] dark:text-white leading-snug truncate">
                            {card.title}
                          </p>
                          <p className="text-[12px] font-medium text-[#64748B] dark:text-slate-400 leading-snug truncate mt-0.5">
                            {card.subtitle}
                          </p>
                        </div>
                        <ChevronRight size={17} className="text-[#94A3B8] dark:text-slate-500 shrink-0" />
                      </motion.button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 py-2">
              {messages.map((msg) => (
                <div key={msg.id} className={msg.sender === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                  {msg.sender === 'user' ? (
                    <div className="max-w-[84%] flex flex-col items-end">
                      <div className="bg-[#1A64F0] text-white rounded-[20px] rounded-br-[6px] px-3.5 py-2.5 text-[13.5px] leading-relaxed shadow-[0_6px_18px_-6px_rgba(26,100,240,0.45)] [word-break:break-word]">
                        {msg.attachedImage && (
                          <div className="mb-2 rounded-xl overflow-hidden max-h-48 border border-white/20 bg-black/10">
                            <img
                              src={msg.attachedImage}
                              alt="Uploaded study material"
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}

                        {msg.attachedVideo && (
                          <div className="mb-2 bg-white/15 px-2.5 py-2 rounded-xl flex items-center gap-2">
                            <Video size={14} className="shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-[11px] font-semibold truncate">{msg.attachedVideo.name}</p>
                              <p className="text-[10px] text-white/80">{msg.attachedVideo.duration}</p>
                            </div>
                          </div>
                        )}

                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      </div>
                      <span className="text-[10px] text-[#94A3B8] mt-1 px-1 tabular-nums">
                        {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                  ) : (
                    <div className="w-full max-w-[96%] space-y-2">
                      <div className="ax-card rounded-[20px] rounded-tl-[6px] px-4 py-3 text-[13.5px] leading-relaxed text-[#1E293B] dark:text-slate-200 [word-break:break-word]">
                        <SafeMarkdown content={msg.text} compact />

                        <div className="mt-2.5 pt-2 border-t border-[#EDF3FC] dark:border-[#1B2A4A] flex items-center justify-between text-[11px] text-[#94A3B8]">
                          <span className="tabular-nums">
                            {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <button
                            onClick={() => copyToClipboard(msg.text, msg.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[#64748B] dark:text-slate-400 hover:text-[#1A64F0] dark:hover:text-[#60A5FA] hover:bg-[#F5F8FF] dark:hover:bg-[#172544] transition-colors cursor-pointer"
                            type="button"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check size={12} className="text-emerald-500" />
                                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy size={12} />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {msg.followUps && msg.followUps.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pl-1">
                          {msg.followUps.map((action, actionIdx) => (
                            <button
                              key={actionIdx}
                              onClick={() => handleSend(action)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-[#111B33] hover:bg-[#EBF3FF] dark:hover:bg-[#182747] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-semibold text-[#334155] dark:text-slate-300 rounded-full transition-colors cursor-pointer active:scale-95"
                              type="button"
                            >
                              <span>{action}</span>
                              <ChevronRight size={12} className="text-slate-400" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {isLoading && (
                <div className="flex justify-start">
                  <div className="ax-card rounded-[18px] rounded-tl-[6px] px-4 py-3 inline-flex items-center gap-2 text-[12px] font-medium text-[#64748B] dark:text-slate-400">
                    <span className="w-1.5 h-1.5 bg-[#1A64F0] rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <span className="w-1.5 h-1.5 bg-[#1A64F0] rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <span className="w-1.5 h-1.5 bg-[#1A64F0] rounded-full animate-bounce" />
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Attachment Preview Strip */}
        {(attachedImage || attachedVideo) && (
          <div className="relative z-10 px-4 py-2 bg-white dark:bg-[#0E172E] border-t border-[#E6EEF9] dark:border-[#1B2A4A] flex items-center gap-3">
            {attachedImage && (
              <div className="relative shrink-0">
                <img
                  src={attachedImage}
                  alt="Attachment preview"
                  className="w-11 h-11 object-cover rounded-lg border border-[#DCE8FA] dark:border-[#243963]"
                />
                <button
                  onClick={() => {
                    setAttachedImage(null);
                    setAttachedVideo(null);
                  }}
                  aria-label="Remove attachment"
                  className="absolute -top-1.5 -right-1.5 bg-slate-800 text-white rounded-full p-0.5 shadow cursor-pointer"
                  type="button"
                >
                  <X size={11} />
                </button>
              </div>
            )}

            <div className="flex-1 min-w-0">
              <p className="text-[12px] font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                {attachedVideo ? attachedVideo.name : 'Image attached'}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                {attachedVideo ? `${attachedVideo.size} · Frame ready` : 'Ready to send'}
              </p>
            </div>
          </div>
        )}

        {/* Bottom Floating Pill Composer */}
        <footer className="relative z-10 px-4 pt-2 pb-[calc(0.9rem+env(safe-area-inset-bottom,0px))] bg-[#F5F8FF]/95 dark:bg-[#070D1F]/95 backdrop-blur-md">
          {showAttachMenu && (
            <div className="mb-2.5 flex items-center gap-2">
              <button
                onClick={handleImageClick}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] hover:bg-[#EBF3FF] dark:hover:bg-[#182747] text-[12px] font-semibold text-[#0F172A] dark:text-slate-100 transition-colors cursor-pointer"
                type="button"
              >
                <ImageIcon size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                <span>Photo</span>
              </button>
              <button
                onClick={handleVideoClick}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] hover:bg-[#EBF3FF] dark:hover:bg-[#182747] text-[12px] font-semibold text-[#0F172A] dark:text-slate-100 transition-colors cursor-pointer"
                type="button"
              >
                <Video size={15} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                <span>Video Frame</span>
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend(input);
            }}
            className="ax-ai-composer-glow flex items-center gap-1.5 bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] rounded-full p-1.5 shadow-[0_8px_24px_-12px_rgba(26,100,240,0.22)] focus-within:border-[#1A64F0] dark:focus-within:border-[#60A5FA]"
          >
            <button
              onClick={() => setShowAttachMenu((v) => !v)}
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                showAttachMenu || attachedImage
                  ? 'bg-[#EBF3FF] dark:bg-[#1A2D54] text-[#1A64F0] dark:text-[#60A5FA]'
                  : 'text-[#64748B] dark:text-slate-400 hover:bg-[#F1F5FF] dark:hover:bg-[#182747]'
              }`}
              aria-label="Attach photo or video"
              type="button"
            >
              <Plus size={18} className={`transition-transform duration-150 ${showAttachMenu ? 'rotate-45' : ''}`} />
            </button>

            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about your study..."
              disabled={isLoading || isRecordingAudio || isProcessingVideo}
              className="flex-1 min-w-0 bg-transparent border-none outline-none text-[13.5px] text-[#0F172A] dark:text-slate-100 placeholder-[#94A3B8] dark:placeholder-slate-500 px-1.5 py-1.5 font-medium"
            />

            <button
              onClick={handleVoiceMicClick}
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                isRecordingAudio
                  ? 'bg-rose-500 text-white'
                  : 'text-[#64748B] dark:text-slate-400 hover:bg-[#F1F5FF] dark:hover:bg-[#182747]'
              }`}
              aria-label={isRecordingAudio ? 'Stop voice input' : 'Voice input'}
              type="button"
            >
              {isRecordingAudio ? <MicOff size={16} /> : <Mic size={17} />}
            </button>

            <button
              type="submit"
              disabled={!canSend}
              className="w-9 h-9 bg-[#1A64F0] hover:bg-[#1555D4] text-white rounded-full flex items-center justify-center active:scale-90 disabled:opacity-35 disabled:hover:bg-[#1A64F0] transition-all cursor-pointer shrink-0 shadow-[0_4px_12px_rgba(26,100,240,0.35)]"
              aria-label="Send message"
            >
              <ArrowRight size={17} strokeWidth={2.4} />
            </button>
          </form>
        </footer>
      </motion.div>
    </motion.div>
  );
}
