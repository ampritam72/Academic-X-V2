/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUp,
  BookMarked,
  Calendar,
  Camera,
  Check,
  CheckSquare,
  Code2,
  Copy,
  FileText,
  GraduationCap,
  Image as ImageIcon,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PanelLeft,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Square,
  SquarePen,
  Trash2,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { streamAiContent } from '../services/geminiService';
import { getRoutineForDay, getRoutineForSemester } from '../services/routineService';
import { useAuth } from '../context/AuthContext';
import { usePlanner } from '../context/PlannerContext';
import { getDhakaNowParts, normalizeSection, normalizeSemester } from '../utils/academicUtils';
import { extractDocumentContent } from '../utils/fileExtractor';
import { SafeMarkdown } from './SafeMarkdown';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { copyTextToClipboard } from '../utils/clipboard';
import { showToast } from './Toast';
import {
  AI_STUDY_MODES,
  type AiChatMessage,
  type AiChatThread,
  type AiModalLaunchAction,
  type AiStudyMode,
} from '../types/aiChat';
import {
  buildApiHistoryFromMessages,
  buildSmartFollowUps,
  derivePreviewText,
  deriveThreadTitle,
  filterAiThreads,
  formatChatMessageNoteTitle,
  formatChatMessageTaskTitle,
  generateAiId,
  groupAiThreadsByDate,
} from '../utils/aiChatUtils';
import {
  deleteAiThread,
  fetchThreadMessages,
  loadCachedAiThreads,
  loadCachedThreadMessages,
  persistAiTurn,
  renameAiThread,
  subscribeAiThreads,
  togglePinAiThread,
} from '../services/aiChatService';

interface AskAIModalProps {
  isOpen: boolean;
  onClose: () => void;
  launchAction?: AiModalLaunchAction | null;
  onConsumeLaunchAction?: () => void;
}

interface AttachedDocumentState {
  name: string;
  pageCount: number;
  text: string;
}

interface AttachedVideoState {
  name: string;
  size: string;
  durationSec: number;
  keyframeDataUrl: string;
}

const MAX_VIDEO_FILE_BYTES = 50 * 1024 * 1024;

function XyraAILogo({ className = 'w-full h-full' }: { className?: string }) {
  return (
    <img
      src="/assets/images/xyra-ai-logo.png"
      alt="Xyra AI"
      className={`${className} object-cover`}
    />
  );
}

function StudyModeIcon({ mode, size = 14 }: { mode: AiStudyMode; size?: number }) {
  switch (mode) {
    case 'exam':
      return <GraduationCap size={size} />;
    case 'code':
      return <Code2 size={size} />;
    case 'bilingual':
      return <Languages size={size} />;
    case 'general':
    default:
      return <Sparkles size={size} />;
  }
}

async function extractVideoKeyframe(
  file: File
): Promise<{ dataUrl: string; durationSec: number } | null> {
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

export function AskAIModal({
  isOpen,
  onClose,
  launchAction,
  onConsumeLaunchAction,
}: AskAIModalProps) {
  const { user } = useAuth();
  const { tasks, todayStr, addNote, addTask } = usePlanner();
  const prefersReduced = useReducedMotion();
  const uid = user?.id || '';

  // Conversation & History state
  const [threads, setThreads] = useState<AiChatThread[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [loadingThreadId, setLoadingThreadId] = useState<string | null>(null);

  // Drawer & thread management state
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [renamingThreadId, setRenamingThreadId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteThreadId, setConfirmDeleteThreadId] = useState<string | null>(null);

  // Composer & mode state
  const [studyMode, setStudyMode] = useState<AiStudyMode>('general');
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);

  // Inline editing & message feedback state
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedNoteIds, setSavedNoteIds] = useState<Record<string, boolean>>({});
  const [savedTaskIds, setSavedTaskIds] = useState<Record<string, boolean>>({});
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);

  // Attachments state
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedDoc, setAttachedDoc] = useState<AttachedDocumentState | null>(null);
  const [attachedVideo, setAttachedVideo] = useState<AttachedVideoState | null>(null);
  const [isRecordingAudio, setIsRecordingAudio] = useState(false);
  const [isProcessingMedia, setIsProcessingMedia] = useState(false);

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const attachMenuRef = useRef<HTMLDivElement>(null);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) || null,
    [threads, activeThreadId]
  );

  const groupedThreads = useMemo(() => {
    const filtered = filterAiThreads(threads, historySearch);
    return groupAiThreadsByDate(filtered);
  }, [threads, historySearch]);

  const firstName = useMemo(() => {
    const raw = (user?.fullName || 'Student').trim().split(' ')[0];
    return raw || 'Student';
  }, [user?.fullName]);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(124, Math.max(40, el.scrollHeight));
    el.style.height = `${nextHeight}px`;
  }, [input, isOpen]);

  // Subscribe to cloud-synced Xyra AI threads
  useEffect(() => {
    if (!uid) {
      setThreads([]);
      return;
    }

    let cancelled = false;
    loadCachedAiThreads(uid)
      .then((cached) => {
        if (!cancelled && cached.length > 0) {
          setThreads(cached);
        }
      })
      .catch(() => {});

    const unsub = subscribeAiThreads(
      uid,
      (list) => {
        if (!cancelled) setThreads(list);
      },
      () => {}
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [uid]);

  // Smooth auto-scroll on new messages / streaming chunks
  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth' });
  }, [messages, isStreaming, isRecordingAudio, isProcessingMedia, isOpen, prefersReduced]);

  // Close attachment sheet on outside click
  useEffect(() => {
    if (!showAttachMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setShowAttachMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showAttachMenu]);

  // Stop speech synthesis and recognition on close or unmount
  const stopTts = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeakingMessageId(null);
  }, []);

  useEffect(() => {
    if (!isOpen) {
      stopTts();
      setIsDrawerOpen(false);
      setShowAttachMenu(false);
    }
  }, [isOpen, stopTts]);

  useEffect(() => {
    return () => {
      stopTts();
      abortControllerRef.current?.abort();
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, [stopTts]);

  const startVoiceCapture = useCallback(() => {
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

    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice input is not supported in this browser. Please type your prompt.', 'error');
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = studyMode === 'bilingual' ? 'bn-BD' : 'en-US';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
          textareaRef.current?.focus();
        } else {
          showToast('No speech detected. Try speaking clearly.', 'info');
        }
        setIsRecordingAudio(false);
      };

      recognition.onerror = (event: any) => {
        setIsRecordingAudio(false);
        const code = event?.error;
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          showToast('Microphone permission denied. Enable mic access in settings.', 'error');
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
  }, [isRecordingAudio, studyMode]);

  // Handle deep-link launch triggers (e.g. from Dashboard Xyra AI Voice/Photo quick buttons)
  useEffect(() => {
    if (!isOpen || !launchAction) return;
    if (launchAction.studyMode) {
      setStudyMode(launchAction.studyMode);
    }
    if (launchAction.initialPrompt) {
      setInput(launchAction.initialPrompt);
    }
    const timer = window.setTimeout(() => {
      if (launchAction.mode === 'voice') {
        startVoiceCapture();
      } else if (launchAction.mode === 'photo') {
        imageInputRef.current?.click();
      } else {
        textareaRef.current?.focus();
      }
      onConsumeLaunchAction?.();
    }, 220);
    return () => window.clearTimeout(timer);
  }, [isOpen, launchAction, onConsumeLaunchAction, startVoiceCapture]);

  if (!isOpen) return null;

  const handleStartNewChat = () => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    stopTts();
    setActiveThreadId(null);
    setMessages([]);
    setInput('');
    setAttachedImage(null);
    setAttachedDoc(null);
    setAttachedVideo(null);
    setEditingMessageId(null);
    setIsDrawerOpen(false);
    setShowAttachMenu(false);
    setTimeout(() => textareaRef.current?.focus(), 60);
  };

  const handleSelectThread = async (thread: AiChatThread) => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
    }
    stopTts();
    setActiveThreadId(thread.id);
    setStudyMode(thread.mode);
    setIsDrawerOpen(false);
    setEditingMessageId(null);
    setLoadingThreadId(thread.id);

    try {
      if (uid) {
        const cached = await loadCachedThreadMessages(uid, thread.id);
        if (cached.length > 0) {
          setMessages(cached);
        }
        const fresh = await fetchThreadMessages(uid, thread.id);
        setMessages(fresh);
      }
    } catch {
      showToast('Could not load chat history.', 'error');
    } finally {
      setLoadingThreadId(null);
    }
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image (PNG, JPG, WebP).', 'error');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('Image must be under 10 MB.', 'error');
      return;
    }
    setIsProcessingMedia(true);
    try {
      const { dataUrl } = await compressImage(file, IMAGE_COMPRESSION_PRESETS.aiAnalysis);
      setAttachedVideo(null);
      setAttachedDoc(null);
      setAttachedImage(dataUrl);
      setInput((prev) => (prev ? prev : 'Explain what is shown in this image clearly.'));
      textareaRef.current?.focus();
    } catch {
      showToast('Could not process the selected image.', 'error');
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const handleDocChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsProcessingMedia(true);
    try {
      const result = await extractDocumentContent(file);
      if (result.error) {
        showToast(result.error, 'error');
        return;
      }
      if (!result.text.trim()) {
        showToast('No readable text could be extracted from this file.', 'error');
        return;
      }
      setAttachedImage(null);
      setAttachedVideo(null);
      setAttachedDoc({
        name: file.name,
        pageCount: result.pageCount || 1,
        text: result.text,
      });
      setInput((prev) =>
        prev || `Summarize the key concepts and likely exam questions from "${file.name}".`
      );
      showToast(`Attached ${file.name} (${result.pageCount} page${result.pageCount > 1 ? 's' : ''}).`, 'info');
      textareaRef.current?.focus();
    } finally {
      setIsProcessingMedia(false);
    }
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

    setIsProcessingMedia(true);
    try {
      const frame = await extractVideoKeyframe(file);
      if (!frame) {
        showToast(
          'Could not extract a visual keyframe from this video. Upload an image or MP4/WebM clip.',
          'error'
        );
        return;
      }
      setAttachedDoc(null);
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
      showToast('Video keyframe attached.', 'info');
      textareaRef.current?.focus();
    } finally {
      setIsProcessingMedia(false);
    }
  };

  const buildLiveStudentContext = async (): Promise<string> => {
    const sem = normalizeSemester(user?.semester) || '7th';
    const sec = normalizeSection(user?.section) || 'B';
    const now = getDhakaNowParts();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const todayKey = dayNames[now.weekdayIndex];
    try {
      await getRoutineForSemester(sem);
    } catch {
      // use cached routine if offline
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

    const pendingTasks = tasks.filter((t) => !t.completed).slice(0, 8);
    const taskSummary =
      pendingTasks.length > 0
        ? pendingTasks
            .map(
              (t, i) =>
                `${i + 1}. [${t.priority.toUpperCase()}] ${t.title}${t.dueDate ? ` (Due: ${t.dueDate}${t.dueTime ? ` ${t.dueTime}` : ''})` : ''}${t.courseCode ? ` [${t.courseCode}]` : ''}`
            )
            .join('\n')
        : 'No pending personal tasks.';

    return `Live Student Context:
- Student: Varendra University CSE, Semester ${sem}, Section ${sec}
- Current Date & Time: ${todayKey}, ${now.dateStr} (Today marker: ${todayStr}), ${formattedTime}
- Today's Class Routine:
${scheduleSummary}
- Active Pending Tasks:
${taskSummary}`;
  };

  const runStreamingTurn = async (params: {
    promptText: string;
    modeOverride?: AiStudyMode;
    customImage?: string;
    docAttachment?: AttachedDocumentState | null;
    videoAttachment?: AttachedVideoState | null;
    hiddenContext?: string;
    baseMessages?: AiChatMessage[];
    existingUserMessage?: AiChatMessage;
    removedMessageIds?: string[];
  }) => {
    if (isStreaming) return;

    const effectiveMode = params.modeOverride || studyMode;
    const baseMsgs = params.baseMessages ?? messages;
    const imgToSend =
      params.customImage ||
      params.videoAttachment?.keyframeDataUrl ||
      params.existingUserMessage?.imageUrl ||
      undefined;

    const attachmentName =
      params.docAttachment?.name ||
      params.videoAttachment?.name ||
      params.existingUserMessage?.attachmentName ||
      '';
    const attachmentType = params.docAttachment
      ? ('pdf' as const)
      : params.videoAttachment
      ? ('video' as const)
      : imgToSend
      ? ('image' as const)
      : params.existingUserMessage?.attachmentType || '';

    const cleanUserDisplayText =
      params.promptText.trim() ||
      (attachmentName ? `Analyze ${attachmentName}` : imgToSend ? 'Analyze attached image' : '');

    if (!cleanUserDisplayText && !imgToSend) return;

    const nowEpoch = Date.now();
    const isNewThread = !activeThreadId;
    const targetThreadId = activeThreadId || generateAiId('thr');
    if (isNewThread) {
      setActiveThreadId(targetThreadId);
    }

    const userMsg: AiChatMessage = params.existingUserMessage
      ? {
          ...params.existingUserMessage,
          text: cleanUserDisplayText,
          mode: effectiveMode,
          createdEpoch: nowEpoch,
        }
      : {
          id: generateAiId('usr'),
          threadId: targetThreadId,
          sender: 'user',
          text: cleanUserDisplayText,
          mode: effectiveMode,
          attachmentName,
          attachmentType,
          imageUrl: imgToSend || '',
          createdEpoch: nowEpoch,
        };

    const aiMsgId = generateAiId('ai');
    const placeholderAiMsg: AiChatMessage = {
      id: aiMsgId,
      threadId: targetThreadId,
      sender: 'ai',
      text: '',
      mode: effectiveMode,
      followUps: [],
      createdEpoch: nowEpoch + 1,
      isStreaming: true,
    };

    const messagesBeforeNewAi = [...baseMsgs, userMsg];
    setMessages([...messagesBeforeNewAi, placeholderAiMsg]);

    let promptForModel = cleanUserDisplayText;
    if (params.docAttachment) {
      promptForModel = `[Attached Document: "${params.docAttachment.name}" (${params.docAttachment.pageCount} page(s))]\n${params.docAttachment.text}\n\nStudent Question: ${cleanUserDisplayText}`;
    } else if (params.videoAttachment) {
      promptForModel = `Note: A visual keyframe from video "${params.videoAttachment.name}" (${params.videoAttachment.durationSec}s) is attached.\nStudent Question: ${cleanUserDisplayText}`;
    } else if (params.hiddenContext) {
      promptForModel = `${params.hiddenContext}\n\nStudent Request: ${cleanUserDisplayText}`;
    }

    const historyPayload = buildApiHistoryFromMessages(baseMsgs);
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsStreaming(true);

    let streamedText = '';
    let wasAborted = false;
    let streamError = '';

    try {
      const res = await streamAiContent({
        prompt: promptForModel,
        image: imgToSend,
        history: historyPayload,
        mode: effectiveMode,
        signal: controller.signal,
        onDelta: (_delta, accumulated) => {
          streamedText = accumulated;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiMsgId ? { ...m, text: accumulated, isStreaming: true } : m
            )
          );
        },
      });
      streamedText = res.text || streamedText;
      wasAborted = res.aborted;
    } catch (err: any) {
      streamError = err?.message || 'Unable to reach Xyra AI right now. Please try again.';
      if (streamError.includes('413')) {
        streamError = 'Request too large. Please shorten your prompt or attach a smaller file.';
      }
    } finally {
      abortControllerRef.current = null;
      setIsStreaming(false);
    }

    const finalAiText = streamError
      ? streamedText
        ? `${streamedText}\n\n_${streamError}_`
        : streamError
      : streamedText.trim()
      ? streamedText
      : wasAborted
      ? 'Generation stopped.'
      : 'No response returned. Please try again.';

    const followUps =
      !streamError && !wasAborted ? buildSmartFollowUps(finalAiText, effectiveMode) : [];

    const finalizedAiMsg: AiChatMessage = {
      id: aiMsgId,
      threadId: targetThreadId,
      sender: 'ai',
      text: finalAiText,
      mode: effectiveMode,
      followUps,
      createdEpoch: nowEpoch + 1,
      isStreaming: false,
      isError: Boolean(streamError && !streamedText),
      aborted: wasAborted,
    };

    const fullNextMessages = [...messagesBeforeNewAi, finalizedAiMsg];
    setMessages(fullNextMessages);

    // Persist thread + new turns to Firestore (including regenerated/edited turns)
    if (uid) {
      const existingThread = threads.find((t) => t.id === targetThreadId);
      const threadRecord: AiChatThread = {
        id: targetThreadId,
        userId: uid,
        title:
          existingThread?.title ||
          deriveThreadTitle(cleanUserDisplayText, attachmentName),
        mode: effectiveMode,
        pinned: existingThread?.pinned || false,
        lastMessagePreview: derivePreviewText(finalAiText),
        messageCount: fullNextMessages.length,
        updatedEpoch: Date.now(),
      };

      const messagesToWrite = params.existingUserMessage
        ? [finalizedAiMsg]
        : [userMsg, finalizedAiMsg];

      // Optimistic local thread sync while Firestore commits
      setThreads((prev) => {
        const without = prev.filter((t) => t.id !== targetThreadId);
        return [threadRecord, ...without];
      });

      persistAiTurn({
        userId: uid,
        thread: threadRecord,
        isNewThread,
        messagesToAdd: messagesToWrite,
        allThreadMessagesForCache: fullNextMessages,
        removedMessageIds: params.removedMessageIds || [],
      }).catch(() => {
        // Offline cache already updated cleanly
      });
    }
  };

  const handleSend = async (textOverride?: string, customContext?: string) => {
    if (isStreaming || isRecordingAudio || isProcessingMedia) return;
    const rawText = textOverride !== undefined ? textOverride : input;
    const hasMedia = Boolean(attachedImage || attachedDoc || attachedVideo);
    if (!rawText.trim() && !hasMedia) return;

    setShowAttachMenu(false);
    const docSnapshot = attachedDoc;
    const vidSnapshot = attachedVideo;
    const imgSnapshot = attachedImage || undefined;

    if (textOverride === undefined) {
      setInput('');
    }
    setAttachedImage(null);
    setAttachedDoc(null);
    setAttachedVideo(null);

    await runStreamingTurn({
      promptText: rawText,
      customImage: imgSnapshot,
      docAttachment: docSnapshot,
      videoAttachment: vidSnapshot,
      hiddenContext: customContext,
    });
  };

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
  };

  const handleQuickRoutineAndTasks = async () => {
    setShowAttachMenu(false);
    const context = await buildLiveStudentContext();
    await handleSend("What's my next class today & which pending tasks should I prioritize?", context);
  };

  const handleInjectScheduleContext = async () => {
    setShowAttachMenu(false);
    const context = await buildLiveStudentContext();
    const promptText = input.trim() || "Plan my study schedule for today based on my routine and pending tasks.";
    setInput('');
    await runStreamingTurn({
      promptText,
      hiddenContext: context,
    });
  };

  const handleWelcomeCard = async (cardId: 'schedule' | 'pdf' | 'exam' | 'code') => {
    if (cardId === 'schedule') {
      await handleQuickRoutineAndTasks();
      return;
    }
    if (cardId === 'pdf') {
      docInputRef.current?.click();
      return;
    }
    if (cardId === 'exam') {
      setStudyMode('exam');
      setInput('Create 5 likely exam & viva questions with concise answers on: ');
      textareaRef.current?.focus();
      return;
    }
    if (cardId === 'code') {
      setStudyMode('code');
      setInput('Explain and analyze complexity of this algorithm or fix this bug:\n\n');
      textareaRef.current?.focus();
    }
  };

  const handleStartEditMessage = (msg: AiChatMessage) => {
    if (isStreaming) return;
    setEditingMessageId(msg.id);
    setEditDraft(msg.text);
  };

  const handleSubmitEditMessage = async (msg: AiChatMessage) => {
    const clean = editDraft.trim();
    if (!clean || isStreaming) return;
    setEditingMessageId(null);

    const idx = messages.findIndex((m) => m.id === msg.id);
    if (idx === -1) return;

    const preceding = messages.slice(0, idx);
    const removedIds = messages.slice(idx + 1).map((m) => m.id);
    const updatedUserMsg: AiChatMessage = {
      ...msg,
      text: clean,
      mode: studyMode,
    };

    // Update user message too if edited
    if (uid && activeThreadId) {
      const baseThread: AiChatThread = activeThread || {
        id: activeThreadId,
        userId: uid,
        title: deriveThreadTitle(clean),
        mode: studyMode,
        pinned: false,
        lastMessagePreview: clean,
        messageCount: preceding.length + 2,
        updatedEpoch: Date.now(),
      };
      // Write updated user message + removed old trailing messages via runStreamingTurn
      await runStreamingTurn({
        promptText: clean,
        baseMessages: preceding,
        existingUserMessage: undefined,
        removedMessageIds: [msg.id, ...removedIds],
      });
      void baseThread;
      void updatedUserMsg;
      return;
    }

    await runStreamingTurn({
      promptText: clean,
      baseMessages: preceding,
      removedMessageIds: [msg.id, ...removedIds],
    });
  };

  const handleRegenerateMessage = async (aiMsg: AiChatMessage) => {
    if (isStreaming) return;
    const idx = messages.findIndex((m) => m.id === aiMsg.id);
    if (idx <= 0) return;

    let userIdx = idx - 1;
    while (userIdx >= 0 && messages[userIdx].sender !== 'user') {
      userIdx -= 1;
    }
    if (userIdx < 0) return;

    const sourceUserMsg = messages[userIdx];
    const preceding = messages.slice(0, userIdx);
    const removedIds = messages.slice(idx).map((m) => m.id);

    await runStreamingTurn({
      promptText: sourceUserMsg.text,
      modeOverride: studyMode,
      customImage: sourceUserMsg.imageUrl || undefined,
      baseMessages: preceding,
      existingUserMessage: sourceUserMsg,
      removedMessageIds: removedIds,
    });
  };

  const handleCopyMessage = async (text: string, id: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } else {
      showToast('Could not copy message.', 'error');
    }
  };

  const handleToggleSpeak = (msg: AiChatMessage) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showToast('Read aloud is not supported in this browser.', 'error');
      return;
    }
    if (speakingMessageId === msg.id) {
      stopTts();
      return;
    }
    stopTts();
    const cleanText = msg.text
      .replace(/```[\s\S]*?```/g, ' Code block omitted. ')
      .replace(/[#>*_`~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 3500);

    if (!cleanText) return;
    try {
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = msg.mode === 'bilingual' ? 'bn-BD' : 'en-US';
      utterance.rate = 1.0;
      utterance.onend = () => setSpeakingMessageId(null);
      utterance.onerror = () => setSpeakingMessageId(null);
      setSpeakingMessageId(msg.id);
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeakingMessageId(null);
      showToast('Could not start speech playback.', 'error');
    }
  };

  const handleSaveToNotepad = async (msg: AiChatMessage) => {
    if (!uid) {
      showToast('Sign in to save notes.', 'error');
      return;
    }
    try {
      await addNote({
        title: formatChatMessageNoteTitle(msg.text),
        content: msg.text,
        category: msg.mode === 'exam' ? 'Exam' : msg.mode === 'code' ? 'Lab' : 'Lecture',
        courseCode: '',
        pinned: false,
        checklist: [],
      });
      setSavedNoteIds((prev) => ({ ...prev, [msg.id]: true }));
      showToast('Saved to Personal Notepad!', 'success');
    } catch {
      showToast('Could not save note right now.', 'error');
    }
  };

  const handleAddAsTask = async (msg: AiChatMessage) => {
    if (!uid) {
      showToast('Sign in to save tasks.', 'error');
      return;
    }
    try {
      await addTask({
        title: formatChatMessageTaskTitle(msg.text),
        description: msg.text.slice(0, 450),
        priority: msg.mode === 'exam' ? 'high' : 'medium',
        category: msg.mode === 'exam' ? 'Exam' : 'Study',
        courseCode: '',
        dueDate: '',
        dueTime: '',
        completed: false,
        subtasks: [],
      });
      setSavedTaskIds((prev) => ({ ...prev, [msg.id]: true }));
      showToast('Added to Task Planner!', 'success');
    } catch {
      showToast('Could not add task right now.', 'error');
    }
  };

  const handleRenameSubmit = async (threadId: string) => {
    if (!uid) return;
    const clean = renameDraft.trim();
    setRenamingThreadId(null);
    if (!clean) return;
    try {
      await renameAiThread(uid, threadId, clean);
    } catch {
      showToast('Could not rename chat.', 'error');
    }
  };

  const handlePinToggle = async (thread: AiChatThread) => {
    if (!uid) return;
    try {
      await togglePinAiThread(uid, thread.id, !thread.pinned);
    } catch {
      showToast('Could not update pin status.', 'error');
    }
  };

  const handleDeleteThread = async (threadId: string) => {
    if (!uid) return;
    if (confirmDeleteThreadId !== threadId) {
      setConfirmDeleteThreadId(threadId);
      window.setTimeout(
        () => setConfirmDeleteThreadId((prev) => (prev === threadId ? null : prev)),
        3000
      );
      return;
    }
    setConfirmDeleteThreadId(null);
    try {
      await deleteAiThread(uid, threadId);
      if (activeThreadId === threadId) {
        handleStartNewChat();
      }
      showToast('Chat deleted.', 'info');
    } catch {
      showToast('Could not delete chat.', 'error');
    }
  };

  const isWelcomeState = messages.length === 0 && !loadingThreadId;
  const canSend =
    !isStreaming &&
    !isRecordingAudio &&
    !isProcessingMedia &&
    Boolean(input.trim() || attachedImage || attachedDoc || attachedVideo);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-[999] bg-slate-950/45 dark:bg-black/70 backdrop-blur-sm flex justify-center"
    >
      <motion.div
        initial={prefersReduced ? { opacity: 0 } : { y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={prefersReduced ? { opacity: 0 } : { y: 20, opacity: 0 }}
        transition={prefersReduced ? { duration: 0.14 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-[440px] h-[100dvh] bg-[#F5F8FF] dark:bg-[#070D1F] flex flex-col relative overflow-hidden shadow-2xl"
      >
        {/* Hidden File Inputs */}
        <input
          type="file"
          ref={imageInputRef}
          accept="image/*"
          className="hidden"
          onChange={handleImageChange}
        />
        <input
          type="file"
          ref={cameraInputRef}
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleImageChange}
        />
        <input
          type="file"
          ref={docInputRef}
          accept=".pdf,.txt,.md,.csv,.json,.js,.ts,.tsx,.jsx,.py,.c,.cpp,.java,.html,.css,application/pdf,text/plain"
          className="hidden"
          onChange={handleDocChange}
        />
        <input
          type="file"
          ref={videoInputRef}
          accept="video/*"
          className="hidden"
          onChange={handleVideoChange}
        />

        {/* Atmospheric Cobalt-Midnight Backdrop for Welcome Screen */}
        {isWelcomeState && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[320px]"
            style={{
              background:
                'radial-gradient(ellipse 118% 92% at 50% 8%, #2457D6 0%, #153488 42%, #0D1C4A 68%, rgba(13, 28, 74, 0) 100%)',
            }}
          />
        )}

        {/* Top Header Bar */}
        <header
          className={`relative z-20 px-3.5 pt-[calc(0.85rem+env(safe-area-inset-top,0px))] pb-2.5 flex flex-col gap-2.5 ${
            isWelcomeState
              ? 'text-white'
              : 'bg-[#F5F8FF]/95 dark:bg-[#070D1F]/95 backdrop-blur-xl border-b border-[#E4ECFA] dark:border-[#182542]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close Xyra AI"
                className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0 ${
                  isWelcomeState
                    ? 'bg-white/14 hover:bg-white/22 text-white border border-white/15 backdrop-blur-md'
                    : 'bg-white dark:bg-[#111B33] border border-[#E4ECFA] dark:border-[#1E2E52] text-[#0F172A] dark:text-white'
                }`}
              >
                <ArrowLeft size={18} strokeWidth={2.2} />
              </button>

              <button
                type="button"
                onClick={() => setIsDrawerOpen(true)}
                aria-label="Open chat history"
                className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer shrink-0 relative ${
                  isWelcomeState
                    ? 'bg-white/14 hover:bg-white/22 text-white border border-white/15 backdrop-blur-md'
                    : 'bg-white dark:bg-[#111B33] border border-[#E4ECFA] dark:border-[#1E2E52] text-[#0F172A] dark:text-white'
                }`}
              >
                <PanelLeft size={17} strokeWidth={2.1} />
              </button>

              {!isWelcomeState && (
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-lg overflow-hidden shrink-0 border border-indigo-400/40">
                    <XyraAILogo />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white leading-tight truncate">
                      {activeThread?.title || 'Xyra AI'}
                    </h2>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleStartNewChat}
              aria-label="New chat"
              title="New chat"
              className={`h-9 px-3 rounded-full flex items-center gap-1.5 text-[12px] font-bold active:scale-95 transition-all cursor-pointer shrink-0 ${
                isWelcomeState
                  ? 'bg-white/14 hover:bg-white/22 text-white border border-white/15 backdrop-blur-md'
                  : 'bg-[#1A64F0]/10 hover:bg-[#1A64F0]/18 text-[#1A64F0] dark:text-[#60A5FA] border border-[#1A64F0]/20'
              }`}
            >
              <SquarePen size={14} strokeWidth={2.2} />
              <span>New</span>
            </button>
          </div>

          {/* Segmented Study Mode Selector */}
          <div
            className={`grid grid-cols-4 gap-1 p-1 rounded-[13px] ${
              isWelcomeState
                ? 'bg-white/14 backdrop-blur-md border border-white/15'
                : 'bg-[#E9F0FC] dark:bg-[#101A32] border border-[#DCE6F8] dark:border-[#1D2D50]'
            }`}
          >
            {AI_STUDY_MODES.map((m) => {
              const selected = studyMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setStudyMode(m.id)}
                  title={m.description}
                  className={`flex items-center justify-center gap-1 py-1.5 px-1 rounded-[10px] text-[11px] font-bold transition-all cursor-pointer ${
                    selected
                      ? isWelcomeState
                        ? 'bg-white text-[#1A64F0] shadow-sm'
                        : 'bg-[#1A64F0] text-white shadow-sm'
                      : isWelcomeState
                      ? 'text-white/85 hover:text-white hover:bg-white/10'
                      : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
                  }`}
                >
                  <StudyModeIcon mode={m.id} size={12} />
                  <span className="truncate">{m.shortLabel}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Scrollable Content Area */}
        <div className="relative z-10 flex-1 overflow-y-auto no-scrollbar px-4 pt-3 pb-4">
          {loadingThreadId ? (
            <div className="h-full flex flex-col items-center justify-center gap-2 text-[#64748B] dark:text-[#94A3B8]">
              <Loader2 size={24} className="animate-spin text-[#1A64F0]" />
              <p className="text-[12.5px] font-semibold">Loading conversation...</p>
            </div>
          ) : isWelcomeState ? (
            <div className="flex flex-col pt-3 pb-2">
              {/* Centered Brand Hero */}
              <div className="flex flex-col items-center text-center mb-6">
                <div className="w-16 h-16 rounded-[20px] overflow-hidden border border-white/30 shadow-[0_14px_30px_rgba(12,34,110,0.45)] mb-3.5">
                  <XyraAILogo />
                </div>
                <h1 className="text-[22px] font-extrabold text-white tracking-tight leading-snug">
                  Hey {firstName}, ask Xyra AI
                </h1>
                <p className="text-[12.5px] font-medium text-white/85 mt-1 max-w-[290px]">
                  {AI_STUDY_MODES.find((m) => m.id === studyMode)?.description}
                </p>
              </div>

              {/* 4 Focused Action Cards */}
              <div className="grid grid-cols-2 gap-2.5 mt-1">
                <button
                  type="button"
                  onClick={() => handleWelcomeCard('schedule')}
                  className="bg-white dark:bg-[#0F1830] border border-[#E5EEFB] dark:border-[#1B2B4B] rounded-[18px] p-3.5 text-left shadow-sm hover:border-[#1A64F0]/45 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-[11px] bg-[#EBF3FF] dark:bg-[#192A52] text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center mb-2.5">
                    <Calendar size={17} />
                  </div>
                  <h3 className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-snug">
                    Next Class & Tasks
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-snug">
                    Live routine & priority tasks
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleWelcomeCard('pdf')}
                  className="bg-white dark:bg-[#0F1830] border border-[#E5EEFB] dark:border-[#1B2B4B] rounded-[18px] p-3.5 text-left shadow-sm hover:border-[#1A64F0]/45 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-[11px] bg-[#EEF2FF] dark:bg-[#1E2452] text-[#4F46E5] dark:text-[#818CF8] flex items-center justify-center mb-2.5">
                    <FileText size={17} />
                  </div>
                  <h3 className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-snug">
                    Analyze PDF / Notes
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-snug">
                    Extract & summarize slides
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleWelcomeCard('exam')}
                  className="bg-white dark:bg-[#0F1830] border border-[#E5EEFB] dark:border-[#1B2B4B] rounded-[18px] p-3.5 text-left shadow-sm hover:border-[#1A64F0]/45 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-[11px] bg-[#E6F4FF] dark:bg-[#152B4D] text-[#0284C7] dark:text-[#38BDF8] flex items-center justify-center mb-2.5">
                    <GraduationCap size={17} />
                  </div>
                  <h3 className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-snug">
                    Exam & Viva Prep
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-snug">
                    Probable questions & keys
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => handleWelcomeCard('code')}
                  className="bg-white dark:bg-[#0F1830] border border-[#E5EEFB] dark:border-[#1B2B4B] rounded-[18px] p-3.5 text-left shadow-sm hover:border-[#1A64F0]/45 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-[11px] bg-[#ECFDF5] dark:bg-[#113128] text-[#059669] dark:text-[#34D399] flex items-center justify-center mb-2.5">
                    <Code2 size={17} />
                  </div>
                  <h3 className="text-[13px] font-bold text-[#0F172A] dark:text-white leading-snug">
                    Code & Debug Help
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] mt-1 leading-snug">
                    Algorithms, fixes & Big-O
                  </p>
                </button>
              </div>

              {threads.length > 0 && (
                <div className="mt-5">
                  <div className="flex items-center justify-between mb-2 px-0.5">
                    <span className="text-[11.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                      Recent Conversations
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsDrawerOpen(true)}
                      className="text-[11.5px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:underline cursor-pointer"
                    >
                      View all ({threads.length})
                    </button>
                  </div>
                  <div className="space-y-2">
                    {threads.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectThread(t)}
                        className="w-full bg-white dark:bg-[#0F1830] border border-[#E5EEFB] dark:border-[#1B2B4B] rounded-[14px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:border-[#1A64F0]/40 transition-all cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {t.pinned && <Pin size={11} className="text-[#1A64F0] shrink-0" />}
                            <p className="text-[13px] font-bold text-[#0F172A] dark:text-white truncate">
                              {t.title}
                            </p>
                          </div>
                          {t.lastMessagePreview && (
                            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                              {t.lastMessagePreview}
                            </p>
                          )}
                        </div>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#192A52] text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
                          {t.mode}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5 pb-2">
              {messages.map((msg, idx) => {
                const isLastAi =
                  msg.sender === 'ai' && idx === messages.length - 1;

                if (msg.sender === 'user') {
                  const isEditingThis = editingMessageId === msg.id;

                  return (
                    <div key={msg.id} className="flex flex-col items-end">
                      {isEditingThis ? (
                        <div className="w-full max-w-[92%] bg-white dark:bg-[#111C36] border border-[#1A64F0] rounded-[18px] p-3 shadow-sm">
                          <textarea
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            rows={3}
                            className="w-full bg-transparent text-[13.5px] text-[#0F172A] dark:text-white resize-none focus:outline-none leading-relaxed"
                          />
                          <div className="flex items-center justify-end gap-2 mt-2">
                            <button
                              type="button"
                              onClick={() => setEditingMessageId(null)}
                              className="px-3 py-1.5 rounded-lg text-[12px] font-semibold text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSubmitEditMessage(msg)}
                              disabled={!editDraft.trim() || isStreaming}
                              className="px-3.5 py-1.5 rounded-lg bg-[#1A64F0] text-white text-[12px] font-bold disabled:opacity-50 cursor-pointer"
                            >
                              Save & Resend
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="max-w-[85%] flex flex-col items-end gap-1.5">
                          {msg.imageUrl && (
                            <div className="rounded-[14px] overflow-hidden border border-[#DCE6F8] dark:border-[#1E2E52] max-w-[210px] shadow-sm">
                              <img
                                src={msg.imageUrl}
                                alt={msg.attachmentName || 'Attachment'}
                                className="w-full h-auto max-h-44 object-cover"
                              />
                            </div>
                          )}
                          {msg.attachmentName && !msg.imageUrl && (
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#E9F0FC] dark:bg-[#152344] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold border border-[#D4E2FA] dark:border-[#223562]">
                              <FileText size={12} />
                              <span className="truncate max-w-[200px]">{msg.attachmentName}</span>
                            </div>
                          )}
                          <div className="bg-[#1A64F0] text-white px-4 py-2.5 rounded-[18px] rounded-br-[6px] shadow-[0_6px_16px_rgba(26,100,240,0.22)]">
                            <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">
                              {msg.text}
                            </p>
                          </div>
                          {!isStreaming && (
                            <button
                              type="button"
                              onClick={() => handleStartEditMessage(msg)}
                              aria-label="Edit prompt"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8] hover:text-[#1A64F0] px-1.5 py-0.5 cursor-pointer"
                            >
                              <Pencil size={11} />
                              <span>Edit</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                // ChatGPT-style full-width clean AI response layout
                return (
                  <div key={msg.id} className="flex flex-col items-start">
                    <div className="flex items-center gap-2 mb-1.5">
                      <div className="w-6 h-6 rounded-lg overflow-hidden border border-indigo-400/35 shrink-0">
                        <XyraAILogo />
                      </div>
                      <span className="text-[12px] font-extrabold text-[#0F172A] dark:text-white">
                        Xyra AI
                      </span>
                      <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {AI_STUDY_MODES.find((m) => m.id === msg.mode)?.shortLabel || 'General'}
                      </span>
                    </div>

                    <div
                      className={`w-full rounded-[18px] px-4 py-3.5 border ${
                        msg.isError
                          ? 'bg-[#FFF5F5] dark:bg-red-950/25 border-red-200 dark:border-red-900/50'
                          : 'bg-white dark:bg-[#0E172E] border-[#E4ECFA] dark:border-[#19284A] shadow-[0_4px_18px_rgba(15,23,42,0.04)]'
                      }`}
                    >
                      {msg.text ? (
                        <div className="text-[13.5px] leading-relaxed text-[#0F172A] dark:text-slate-100">
                          <SafeMarkdown content={msg.text} />
                          {msg.isStreaming && (
                            <span
                              aria-hidden="true"
                              className="inline-block w-2 h-4 ml-1 align-middle bg-[#1A64F0] rounded-sm animate-pulse"
                            />
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-[#64748B] dark:text-[#94A3B8] py-1">
                          <Loader2 size={15} className="animate-spin text-[#1A64F0]" />
                          <span className="text-[12.5px] font-medium">Thinking...</span>
                        </div>
                      )}
                    </div>

                    {/* Action Bar (only once streaming stops) */}
                    {!msg.isStreaming && msg.text && (
                      <div className="flex flex-wrap items-center gap-1 mt-2 pl-0.5">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg.text, msg.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#132042] hover:text-[#1A64F0] transition-colors cursor-pointer"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check size={12} className="text-emerald-600" />
                              <span className="text-emerald-600">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Copy</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSpeak(msg)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                            speakingMessageId === msg.id
                              ? 'bg-[#1A64F0]/12 text-[#1A64F0] dark:text-[#60A5FA]'
                              : 'text-[#475569] dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#132042] hover:text-[#1A64F0]'
                          }`}
                        >
                          {speakingMessageId === msg.id ? (
                            <>
                              <Square size={11} className="fill-current" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Volume2 size={12} />
                              <span>Read</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRegenerateMessage(msg)}
                          disabled={isStreaming}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#132042] hover:text-[#1A64F0] transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <RotateCcw size={12} />
                          <span>Retry</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSaveToNotepad(msg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#132042] hover:text-[#1A64F0] transition-colors cursor-pointer"
                        >
                          {savedNoteIds[msg.id] ? (
                            <>
                              <Check size={12} className="text-emerald-600" />
                              <span className="text-emerald-600">Saved Note</span>
                            </>
                          ) : (
                            <>
                              <BookMarked size={12} />
                              <span>Save Note</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleAddAsTask(msg)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#475569] dark:text-[#94A3B8] hover:bg-white dark:hover:bg-[#132042] hover:text-[#1A64F0] transition-colors cursor-pointer"
                        >
                          {savedTaskIds[msg.id] ? (
                            <>
                              <Check size={12} className="text-emerald-600" />
                              <span className="text-emerald-600">Added Task</span>
                            </>
                          ) : (
                            <>
                              <CheckSquare size={12} />
                              <span>Add Task</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {/* Follow-up Suggestion Chips under Latest AI Message */}
                    {isLastAi &&
                      !msg.isStreaming &&
                      !isStreaming &&
                      msg.followUps &&
                      msg.followUps.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2.5">
                          {msg.followUps.map((promptSuggestion) => (
                            <button
                              key={promptSuggestion}
                              type="button"
                              onClick={() => handleSend(promptSuggestion)}
                              className="text-left text-[11.5px] font-semibold px-3 py-1.5 rounded-xl bg-white dark:bg-[#101C38] border border-[#DCE6F8] dark:border-[#1F315A] text-[#1E293B] dark:text-slate-200 hover:border-[#1A64F0] hover:text-[#1A64F0] dark:hover:text-[#60A5FA] transition-all cursor-pointer"
                            >
                              {promptSuggestion}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                );
              })}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Bottom Composer Dock */}
        <div className="relative z-20 px-3.5 pt-2 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] bg-[#F5F8FF]/95 dark:bg-[#070D1F]/95 backdrop-blur-xl border-t border-[#E4ECFA] dark:border-[#182542]">
          {/* Active Attachment Preview Strip */}
          {(attachedImage || attachedDoc || attachedVideo || isProcessingMedia) && (
            <div className="mb-2 flex items-center gap-2 flex-wrap">
              {isProcessingMedia && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111C38] border border-[#DCE6F8] dark:border-[#1E2E52] text-[12px] font-semibold text-[#1A64F0]">
                  <Loader2 size={13} className="animate-spin" />
                  <span>Processing file...</span>
                </div>
              )}

              {attachedImage && !attachedVideo && (
                <div className="relative inline-flex items-center gap-2 pr-7 pl-1.5 py-1 rounded-xl bg-white dark:bg-[#111C38] border border-[#DCE6F8] dark:border-[#1E2E52]">
                  <img
                    src={attachedImage}
                    alt="Preview"
                    className="w-8 h-8 rounded-lg object-cover"
                  />
                  <span className="text-[11.5px] font-semibold text-[#0F172A] dark:text-white">
                    Image ready
                  </span>
                  <button
                    type="button"
                    aria-label="Remove image"
                    onClick={() => setAttachedImage(null)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}

              {attachedDoc && (
                <div className="relative inline-flex items-center gap-2 pr-7 pl-2.5 py-1.5 rounded-xl bg-white dark:bg-[#111C38] border border-[#DCE6F8] dark:border-[#1E2E52]">
                  <FileText size={15} className="text-[#1A64F0] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-bold text-[#0F172A] dark:text-white truncate max-w-[180px]">
                      {attachedDoc.name}
                    </p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      {attachedDoc.pageCount} page{attachedDoc.pageCount > 1 ? 's' : ''} extracted
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove document"
                    onClick={() => setAttachedDoc(null)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}

              {attachedVideo && (
                <div className="relative inline-flex items-center gap-2 pr-7 pl-2.5 py-1.5 rounded-xl bg-white dark:bg-[#111C38] border border-[#DCE6F8] dark:border-[#1E2E52]">
                  <Video size={15} className="text-[#1A64F0] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11.5px] font-bold text-[#0F172A] dark:text-white truncate max-w-[175px]">
                      {attachedVideo.name}
                    </p>
                    <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                      {attachedVideo.durationSec}s frame • {attachedVideo.size}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove video"
                    onClick={() => {
                      setAttachedVideo(null);
                      setAttachedImage(null);
                    }}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Composer Input Card */}
          <div
            ref={attachMenuRef}
            className="relative bg-white dark:bg-[#0E172E] border border-[#DCE6F8] dark:border-[#1F315A] rounded-[22px] p-1.5 flex items-end gap-1.5 shadow-[0_6px_20px_rgba(15,23,42,0.06)] focus-within:border-[#1A64F0] transition-colors"
          >
            {/* + Attachment Popover */}
            <AnimatePresence>
              {showAttachMenu && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.14 }}
                  className="absolute bottom-[calc(100%+10px)] left-0 w-[235px] bg-white dark:bg-[#0F1933] border border-[#DCE6F8] dark:border-[#1F315A] rounded-[18px] p-1.5 shadow-2xl z-30"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      docInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-[#F1F6FF] dark:hover:bg-[#17264B] cursor-pointer"
                  >
                    <FileText size={16} className="text-[#4F46E5]" />
                    <span>Upload PDF / Notes</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      imageInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-[#F1F6FF] dark:hover:bg-[#17264B] cursor-pointer"
                  >
                    <ImageIcon size={16} className="text-[#1A64F0]" />
                    <span>Choose Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      cameraInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-[#F1F6FF] dark:hover:bg-[#17264B] cursor-pointer"
                  >
                    <Camera size={16} className="text-[#0284C7]" />
                    <span>Take Photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAttachMenu(false);
                      videoInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold text-[#0F172A] dark:text-white hover:bg-[#F1F6FF] dark:hover:bg-[#17264B] cursor-pointer"
                  >
                    <Video size={16} className="text-[#059669]" />
                    <span>Extract Video Frame</span>
                  </button>
                  <div className="my-1 border-t border-[#E8EFFC] dark:border-[#1E2E52]" />
                  <button
                    type="button"
                    onClick={handleInjectScheduleContext}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[12.5px] font-semibold text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#F1F6FF] dark:hover:bg-[#17264B] cursor-pointer"
                  >
                    <Calendar size={16} />
                    <span>Use Routine & Tasks</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => setShowAttachMenu((v) => !v)}
              aria-label="Attach file or context"
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                showAttachMenu
                  ? 'bg-[#1A64F0] text-white'
                  : 'bg-[#F1F5FF] dark:bg-[#162242] text-[#475569] dark:text-[#94A3B8] hover:text-[#1A64F0]'
              }`}
            >
              <Plus size={18} strokeWidth={2.2} className={showAttachMenu ? 'rotate-45 transition-transform' : 'transition-transform'} />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (canSend) {
                    void handleSend();
                  }
                }
              }}
              placeholder={
                isRecordingAudio
                  ? 'Listening...'
                  : 'Message Xyra AI...'
              }
              className="flex-1 bg-transparent py-2 px-1 text-[13.5px] text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] resize-none focus:outline-none max-h-[124px] leading-snug"
            />

            <button
              type="button"
              onClick={startVoiceCapture}
              aria-label={isRecordingAudio ? 'Stop listening' : 'Voice input'}
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                isRecordingAudio
                  ? 'bg-red-500 text-white animate-pulse'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:bg-[#F1F5FF] dark:hover:bg-[#162242] hover:text-[#1A64F0]'
              }`}
            >
              {isRecordingAudio ? <MicOff size={17} /> : <Mic size={17} />}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={handleStopGenerating}
                aria-label="Stop generating"
                className="w-9 h-9 rounded-full bg-[#0F172A] dark:bg-white text-white dark:text-[#0F172A] flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer shadow-sm"
              >
                <Square size={14} className="fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={!canSend}
                aria-label="Send message"
                className="w-9 h-9 rounded-full bg-[#1A64F0] text-white flex items-center justify-center shrink-0 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-[0_4px_12px_rgba(26,100,240,0.3)]"
              >
                <ArrowUp size={18} strokeWidth={2.4} />
              </button>
            )}
          </div>
        </div>

        {/* Slide-Out ChatGPT-Style History Drawer */}
        <AnimatePresence>
          {isDrawerOpen && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsDrawerOpen(false)}
                className="absolute inset-0 z-40 bg-slate-950/45 backdrop-blur-[2px]"
              />
              <motion.aside
                initial={prefersReduced ? { opacity: 0 } : { x: '-100%' }}
                animate={{ x: 0, opacity: 1 }}
                exit={prefersReduced ? { opacity: 0 } : { x: '-100%' }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-y-0 left-0 z-50 w-[305px] max-w-[85%] bg-white dark:bg-[#0B1328] border-r border-[#E4ECFA] dark:border-[#1B2A4A] flex flex-col shadow-2xl"
              >
                <div className="px-4 pt-[calc(0.95rem+env(safe-area-inset-top,0px))] pb-3 border-b border-[#E4ECFA] dark:border-[#1B2A4A] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg overflow-hidden border border-indigo-400/35">
                      <XyraAILogo />
                    </div>
                    <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
                      Chat History
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsDrawerOpen(false)}
                    aria-label="Close drawer"
                    className="w-8 h-8 rounded-full bg-[#F1F5FF] dark:bg-[#152242] text-[#475569] dark:text-[#94A3B8] flex items-center justify-center cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="p-3 space-y-2.5 border-b border-[#E4ECFA] dark:border-[#1B2A4A]">
                  <button
                    type="button"
                    onClick={handleStartNewChat}
                    className="w-full py-2.5 px-3.5 rounded-[13px] bg-[#1A64F0] hover:bg-[#1554D0] text-white text-[13px] font-bold flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(26,100,240,0.28)] cursor-pointer"
                  >
                    <SquarePen size={15} />
                    <span>New Study Chat</span>
                  </button>

                  <div className="relative">
                    <Search
                      size={14}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#94A3B8]"
                    />
                    <input
                      type="text"
                      value={historySearch}
                      onChange={(e) => setHistorySearch(e.target.value)}
                      placeholder="Search chats..."
                      className="w-full pl-8 pr-3 py-2 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111C38] border border-[#DCE6F8] dark:border-[#1E2E52] text-[12.5px] text-[#0F172A] dark:text-white placeholder:text-[#94A3B8] focus:outline-none focus:border-[#1A64F0]"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto no-scrollbar p-2.5 space-y-4">
                  {groupedThreads.length === 0 ? (
                    <div className="text-center py-10 px-4">
                      <p className="text-[12.5px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                        {historySearch.trim()
                          ? 'No matching chats found.'
                          : 'Your Xyra AI conversations will appear here.'}
                      </p>
                    </div>
                  ) : (
                    groupedThreads.map((bucket) => (
                      <div key={bucket.group}>
                        <p className="px-2 mb-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-[#94A3B8]">
                          {bucket.group}
                        </p>
                        <div className="space-y-1">
                          {bucket.threads.map((thread) => {
                            const isActive = thread.id === activeThreadId;
                            const isRenaming = renamingThreadId === thread.id;

                            return (
                              <div
                                key={thread.id}
                                className={`rounded-[12px] p-2 transition-colors ${
                                  isActive
                                    ? 'bg-[#EBF3FF] dark:bg-[#17284E] border border-[#1A64F0]/25'
                                    : 'hover:bg-[#F5F8FF] dark:hover:bg-[#111C38]'
                                }`}
                              >
                                {isRenaming ? (
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="text"
                                      value={renameDraft}
                                      onChange={(e) => setRenameDraft(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') void handleRenameSubmit(thread.id);
                                        if (e.key === 'Escape') setRenamingThreadId(null);
                                      }}
                                      autoFocus
                                      className="flex-1 px-2 py-1 rounded-lg bg-white dark:bg-[#0B1328] border border-[#1A64F0] text-[12px] text-[#0F172A] dark:text-white focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => void handleRenameSubmit(thread.id)}
                                      className="w-6 h-6 rounded-md bg-[#1A64F0] text-white flex items-center justify-center cursor-pointer"
                                    >
                                      <Check size={12} />
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex items-start justify-between gap-1.5">
                                    <div
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => void handleSelectThread(thread)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          void handleSelectThread(thread);
                                        }
                                      }}
                                      className="flex-1 min-w-0 cursor-pointer"
                                    >
                                      <p className="text-[12.5px] font-bold text-[#0F172A] dark:text-white truncate">
                                        {thread.title}
                                      </p>
                                      <p className="text-[10.5px] text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                                        {thread.lastMessagePreview || `${thread.messageCount} messages`}
                                      </p>
                                    </div>

                                    <div className="flex items-center gap-0.5 shrink-0">
                                      <button
                                        type="button"
                                        aria-label={thread.pinned ? 'Unpin chat' : 'Pin chat'}
                                        onClick={() => void handlePinToggle(thread)}
                                        className={`w-6 h-6 rounded-md flex items-center justify-center cursor-pointer ${
                                          thread.pinned
                                            ? 'text-[#1A64F0]'
                                            : 'text-[#94A3B8] hover:text-[#1A64F0]'
                                        }`}
                                      >
                                        {thread.pinned ? <PinOff size={12} /> : <Pin size={12} />}
                                      </button>
                                      <button
                                        type="button"
                                        aria-label="Rename chat"
                                        onClick={() => {
                                          setRenamingThreadId(thread.id);
                                          setRenameDraft(thread.title);
                                        }}
                                        className="w-6 h-6 rounded-md text-[#94A3B8] hover:text-[#1A64F0] flex items-center justify-center cursor-pointer"
                                      >
                                        <Pencil size={12} />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label="Delete chat"
                                        onClick={() => void handleDeleteThread(thread.id)}
                                        className={`h-6 px-1.5 rounded-md flex items-center justify-center cursor-pointer ${
                                          confirmDeleteThreadId === thread.id
                                            ? 'bg-red-500 text-white text-[10px] font-bold'
                                            : 'text-[#94A3B8] hover:text-red-500'
                                        }`}
                                      >
                                        {confirmDeleteThreadId === thread.id ? (
                                          'Del?'
                                        ) : (
                                          <Trash2 size={12} />
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </motion.aside>
            </>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
