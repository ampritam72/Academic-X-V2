/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ModalPortal } from '../components/ModalPortal';
import {
  ChevronLeft,
  Search,
  FileText,
  CheckCircle2,
  Plus,
  Upload,
  Trash2,
  BookOpen,
  ExternalLink,
  Bookmark,
  CloudUpload,
  ChevronRight,
  Pencil,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { getCacheData, setCacheData } from '../lib/cacheDB';
import { uploadFileToDrive } from '../lib/googleDriveService';
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { showToast } from '../components/Toast';
import { ResourceHubSkeleton } from '../components/SkeletonLoaders';
import { SEMESTER_LIST, type SemesterId } from '../data/cseCourses';
import { isValidSafeExternalUrl, normalizeSemester } from '../utils/academicUtils';
import { compressImageFile, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { formatSessionLabel } from '../utils/questionBankUtils';
import type {
  QuestionPaper,
  QuestionPaperInput,
  QuestionRequest,
  QuestionRequestInput,
} from '../types/questionBank';
import {
  approveQuestionPaper,
  createQuestionPaper,
  createQuestionRequest,
  deleteQuestionPaper,
  deleteQuestionRequest,
  loadCachedQuestionBank,
  markQuestionRequestFulfilled,
  subscribeQuestionBookmarks,
  subscribeQuestionPapers,
  subscribeQuestionRequests,
  toggleQuestionBookmark,
  toggleQuestionRequestUpvote,
  updateQuestionPaper,
} from '../services/questionBankService';
import { QuestionBankPanel } from '../components/questionBank/QuestionBankPanel';
import { QuestionPaperViewerModal } from '../components/questionBank/QuestionPaperViewerModal';
import {
  AddQuestionPaperSheet,
  type QuestionPaperPrefill,
} from '../components/questionBank/AddQuestionPaperSheet';
import {
  RequestQuestionSheet,
  type QuestionRequestPrefill,
} from '../components/questionBank/RequestQuestionSheet';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';

interface ResourceHubProps {
  onBack: () => void;
}

const DEFAULT_SLIDES = [
  {
    id: '1',
    title: 'Lecture 01: Introduction to AI',
    course: 'CSE 315',
    semester: '6th',
    size: '2.4 MB',
    date: 'Oct 12',
    fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    isDefault: true,
  },
  {
    id: '2',
    title: 'Lecture 02: Search Algorithms (BFS/DFS)',
    course: 'CSE 315',
    semester: '6th',
    size: '3.1 MB',
    date: 'Oct 15',
    fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    isDefault: true,
  },
  {
    id: '3',
    title: 'Process Scheduling & Deadlocks',
    course: 'CSE 305',
    semester: '5th',
    size: '1.8 MB',
    date: 'Oct 18',
    fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    isDefault: true,
  },
  {
    id: '4',
    title: 'Memory Management & Paging',
    course: 'CSE 305',
    semester: '5th',
    size: '4.2 MB',
    date: 'Oct 20',
    fileUrl: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
    isDefault: true,
  },
];

function resolveInitialSemester(raw?: string): 'All' | SemesterId {
  const normalized = normalizeSemester(raw);
  return SEMESTER_LIST.includes(normalized as SemesterId)
    ? (normalized as SemesterId)
    : 'All';
}

export function ResourceHub({ onBack }: ResourceHubProps) {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'slides' | 'questions' | 'offline'>('slides');
  const [selectedSem, setSelectedSem] = useState<'All' | SemesterId>(() =>
    resolveInitialSemester(user?.semester)
  );
  const [slides, setSlides] = useState<any[]>(DEFAULT_SLIDES);
  const [savedIds, setSavedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('academicx_offline_slides');
      return raw ? JSON.parse(raw) : ['1', '3'];
    } catch {
      return ['1', '3'];
    }
  });
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [editingSlideId, setEditingSlideId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoadingSlides, setIsLoadingSlides] = useState(true);

  const [newSlide, setNewSlide] = useState({
    title: '',
    course: '',
    semester: (() => {
      const init = resolveInitialSemester(user?.semester);
      return init === 'All' ? '7th' : init;
    })(),
    size: '1.5 MB',
    fileUrl: '',
  });
  const [selectedSlideFile, setSelectedSlideFile] = useState<File | null>(null);
  const [isUploadingToDrive, setIsUploadingToDrive] = useState(false);

  // Question Bank live state
  const [questionPapers, setQuestionPapers] = useState<QuestionPaper[]>([]);
  const [questionRequests, setQuestionRequests] = useState<QuestionRequest[]>([]);
  const [bookmarkedPaperIds, setBookmarkedPaperIds] = useState<string[]>([]);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(true);
  const [activePaperId, setActivePaperId] = useState<string | null>(null);
  const [isAddPaperOpen, setIsAddPaperOpen] = useState(false);
  const [editingPaper, setEditingPaper] = useState<QuestionPaper | null>(null);
  const [paperPrefill, setPaperPrefill] = useState<QuestionPaperPrefill | null>(null);
  const [isRequestSheetOpen, setIsRequestSheetOpen] = useState(false);
  const [requestPrefill, setRequestPrefill] = useState<QuestionRequestPrefill | null>(null);

  const canManage = Boolean(user?.roles.includes('CR') || user?.roles.includes('Admin'));
  const currentUserId = user?.id || '';

  const SLIDES_CACHE_KEY = 'resourcehub_slides_v1';

  const loadSlides = async (forceRefresh = false) => {
    try {
      if (!forceRefresh) {
        const cached = await getCacheData<any[]>(SLIDES_CACHE_KEY, { maxAgeMs: 10 * 60 * 1000 });
        if (cached && cached.length > 0) {
          setSlides(cached);
          setIsLoadingSlides(false);
          return;
        }
      }
      const q = query(collection(db, 'slides'), orderBy('createdAt', 'desc'), limit(60));
      const snapshot = await getDocs(q);
      if (!snapshot.empty) {
        const fetched = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
        setSlides(fetched);
        await setCacheData(SLIDES_CACHE_KEY, fetched);
      }
    } catch {
      const fallback = await getCacheData<any[]>(SLIDES_CACHE_KEY);
      if (fallback && fallback.length > 0) setSlides(fallback);
    } finally {
      setIsLoadingSlides(false);
    }
  };

  useEffect(() => {
    loadSlides(false);
  }, []);

  // Hydrate & subscribe to Question Bank collections
  useEffect(() => {
    if (!currentUserId) {
      setIsLoadingQuestions(false);
      return;
    }

    let cancelled = false;
    loadCachedQuestionBank(currentUserId)
      .then((cached) => {
        if (cancelled) return;
        if (cached.papers.length > 0) {
          setQuestionPapers(cached.papers);
          setIsLoadingQuestions(false);
        }
        if (cached.requests.length > 0) setQuestionRequests(cached.requests);
        if (cached.bookmarkIds.length > 0) setBookmarkedPaperIds(cached.bookmarkIds);
      })
      .catch(() => {});

    const unsubPapers = subscribeQuestionPapers(
      currentUserId,
      canManage,
      (papers) => {
        if (cancelled) return;
        setQuestionPapers(papers);
        setIsLoadingQuestions(false);
      },
      () => {
        if (!cancelled) setIsLoadingQuestions(false);
      }
    );

    const unsubRequests = subscribeQuestionRequests((reqs) => {
      if (!cancelled) setQuestionRequests(reqs);
    });

    const unsubBookmarks = subscribeQuestionBookmarks(currentUserId, (ids) => {
      if (!cancelled) setBookmarkedPaperIds(ids);
    });

    return () => {
      cancelled = true;
      unsubPapers();
      unsubRequests();
      unsubBookmarks();
    };
  }, [currentUserId, canManage]);

  const activePaper = useMemo(
    () => (activePaperId ? questionPapers.find((p) => p.id === activePaperId) || null : null),
    [activePaperId, questionPapers]
  );

  const bookmarkedPapers = useMemo(
    () => questionPapers.filter((p) => bookmarkedPaperIds.includes(p.id)),
    [questionPapers, bookmarkedPaperIds]
  );

  const toggleOfflineBookmark = (id: string) => {
    const next = savedIds.includes(id) ? savedIds.filter((x) => x !== id) : [...savedIds, id];
    setSavedIds(next);
    try {
      localStorage.setItem('academicx_offline_slides', JSON.stringify(next));
    } catch {}
    showToast(
      savedIds.includes(id) ? 'Removed from Offline Files' : 'Saved to Offline Files',
      'success'
    );
  };

  const handleToggleQuestionBookmark = async (paperId: string) => {
    if (!currentUserId) {
      showToast('Please sign in to save question papers.', 'error');
      return;
    }
    const currentlySaved = bookmarkedPaperIds.includes(paperId);
    // Optimistic toggle
    setBookmarkedPaperIds((prev) =>
      currentlySaved ? prev.filter((id) => id !== paperId) : [...prev, paperId]
    );
    try {
      await toggleQuestionBookmark(currentUserId, paperId, currentlySaved);
      showToast(
        currentlySaved ? 'Removed from Saved Question Papers' : 'Saved to Question Bookmarks',
        'success'
      );
    } catch {
      // Revert on failure
      setBookmarkedPaperIds((prev) =>
        currentlySaved ? [...prev, paperId] : prev.filter((id) => id !== paperId)
      );
      showToast('Could not update bookmark.', 'error');
    }
  };

  const handleOpenAddPaper = (prefill?: QuestionPaperPrefill) => {
    setEditingPaper(null);
    setPaperPrefill(
      prefill || (selectedSem !== 'All' ? { semester: selectedSem } : null)
    );
    setIsAddPaperOpen(true);
  };

  const handleOpenEditPaper = (paper: QuestionPaper) => {
    setActivePaperId(null);
    setPaperPrefill(null);
    setEditingPaper(paper);
    setIsAddPaperOpen(true);
  };

  const handleSubmitQuestionPaper = async (
    input: QuestionPaperInput,
    editing: QuestionPaper | null,
    fulfillRequestId?: string
  ) => {
    if (!user) {
      showToast('Sign in required to submit a question paper.', 'error');
      return;
    }
    try {
      if (editing) {
        await updateQuestionPaper(editing.id, editing, input);
        showToast('Question paper updated.', 'success');
      } else {
        const roleLabel = user.roles.includes('Admin')
          ? 'Admin'
          : user.roles.includes('CR')
          ? 'CR'
          : 'Student';
        const res = await createQuestionPaper({
          userId: user.id,
          uploaderName: user.fullName || 'Student',
          uploaderRole: roleLabel,
          canPublishDirectly: canManage,
          input,
        });
        if (fulfillRequestId) {
          try {
            await markQuestionRequestFulfilled(fulfillRequestId, res.id);
          } catch (err) {
            console.warn('Could not mark request fulfilled:', err);
          }
        }
        showToast(
          res.status === 'approved'
            ? 'Question paper published to archive!'
            : 'Submitted for CR review!',
          'success'
        );
      }
    } catch (err: any) {
      showToast(err?.message || 'Could not save question paper.', 'error');
      throw err;
    }
  };

  const handleApprovePaper = async (paper: QuestionPaper) => {
    try {
      await approveQuestionPaper(paper);
      showToast('Question paper approved and published!', 'success');
    } catch {
      showToast('Failed to approve question paper.', 'error');
    }
  };

  const handleDeletePaper = async (paperId: string) => {
    try {
      await deleteQuestionPaper(paperId);
      if (activePaperId === paperId) setActivePaperId(null);
      showToast('Question paper deleted.', 'info');
    } catch {
      showToast('Failed to delete question paper.', 'error');
    }
  };

  const handleOpenRequest = (prefill?: QuestionRequestPrefill) => {
    setRequestPrefill(
      prefill || (selectedSem !== 'All' ? { semester: selectedSem } : null)
    );
    setIsRequestSheetOpen(true);
  };

  const handleSubmitRequest = async (input: QuestionRequestInput) => {
    if (!user) {
      showToast('Sign in required to request a paper.', 'error');
      return;
    }
    try {
      await createQuestionRequest({
        userId: user.id,
        requesterName: user.fullName || 'Student',
        input,
      });
      showToast('Missing paper request posted!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not submit request.', 'error');
      throw err;
    }
  };

  const handleToggleUpvote = async (req: QuestionRequest) => {
    if (!currentUserId) return;
    try {
      await toggleQuestionRequestUpvote(req, currentUserId);
    } catch {
      showToast('Could not update vote.', 'error');
    }
  };

  const handleDeleteRequest = async (reqId: string) => {
    try {
      await deleteQuestionRequest(reqId);
      showToast('Request removed.', 'info');
    } catch {
      showToast('Failed to delete request.', 'error');
    }
  };

  const handleUploadSlideToDrive = async (): Promise<string | null> => {
    if (!selectedSlideFile) return null;
    if (selectedSlideFile.size > 25 * 1024 * 1024) {
      showToast('File size must be under 25 MB.', 'error');
      return null;
    }
    setIsUploadingToDrive(true);
    try {
      const prepared = await compressImageFile(selectedSlideFile, IMAGE_COMPRESSION_PRESETS.documentScan);
      const fileToUpload = prepared.file;
      const uploaded = await uploadFileToDrive({
        subfolder: 'Class Slides',
        fileName: fileToUpload.name,
        mimeType: fileToUpload.type || 'application/octet-stream',
        data: fileToUpload,
        makePublicReadable: true,
      });
      const link = uploaded.webViewLink || uploaded.webContentLink || '';
      const mbSize = `${Math.max(0.1, fileToUpload.size / (1024 * 1024)).toFixed(1)} MB`;
      if (link) {
        setNewSlide((prev) => ({
          ...prev,
          fileUrl: link,
          size: mbSize,
          title: prev.title || selectedSlideFile.name.replace(/\.[^/.]+$/, ''),
        }));
        setSelectedSlideFile(null);
        const savedMsg =
          prepared.compressed && prepared.savedPercent >= 5
            ? ` (auto-optimized ${prepared.savedPercent}% smaller)`
            : '';
        showToast(`Slide uploaded to your Google Drive${savedMsg}!`, 'success');
        return link;
      }
      throw new Error('Drive did not return a share link.');
    } catch (err: any) {
      console.error(err);
      showToast(err?.message || 'Could not upload slide to Google Drive.', 'error');
      return null;
    } finally {
      setIsUploadingToDrive(false);
    }
  };

  const handleUpload = async () => {
    let resolvedUrl = newSlide.fileUrl.trim();
    let resolvedTitle =
      newSlide.title.trim() ||
      (selectedSlideFile ? selectedSlideFile.name.replace(/\.[^/.]+$/, '') : '');
    let resolvedSize = newSlide.size;

    if (selectedSlideFile && !resolvedUrl) {
      const uploadedUrl = await handleUploadSlideToDrive();
      if (!uploadedUrl) return;
      resolvedUrl = uploadedUrl;
      resolvedSize = `${Math.max(0.1, selectedSlideFile.size / (1024 * 1024)).toFixed(1)} MB`;
    }

    if (!resolvedTitle || !newSlide.course.trim() || !resolvedUrl) {
      showToast('Please fill Title, Course, and upload a file or paste a Drive/PDF URL', 'error');
      return;
    }
    if (!/^https?:\/\//i.test(resolvedUrl) || !isValidSafeExternalUrl(resolvedUrl)) {
      showToast('Resource URL must be a valid http:// or https:// link.', 'error');
      return;
    }
    try {
      const cleanTitle = resolvedTitle.slice(0, 250);
      const cleanCourse = newSlide.course.trim().slice(0, 80);
      const cleanUrl = resolvedUrl.slice(0, 1000);
      const dateStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const uploaderName = (user?.fullName || 'CR').slice(0, 120);

      const payload = {
        title: cleanTitle,
        course: cleanCourse,
        semester: newSlide.semester,
        size: resolvedSize,
        fileUrl: cleanUrl,
        driveUrl: cleanUrl,
        date: dateStr,
        uploadedBy: uploaderName,
        authorId: user?.id || '',
      };

      if (editingSlideId) {
        await updateDoc(doc(db, 'slides', editingSlideId), payload);
        const nextSlides = slides.map((s) =>
          s.id === editingSlideId ? { ...s, ...payload } : s
        );
        setSlides(nextSlides);
        setCacheData(SLIDES_CACHE_KEY, nextSlides).catch(() => {});
        showToast('Resource updated successfully!', 'success');
      } else {
        const created = await addDoc(collection(db, 'slides'), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        const nextSlides = [
          {
            id: created.id,
            ...payload,
          },
          ...slides.filter((s) => !s.isDefault),
        ];
        setSlides(nextSlides);
        setCacheData(SLIDES_CACHE_KEY, nextSlides).catch(() => {});
        showToast('Resource published successfully!', 'success');
      }

      setIsUploadModalOpen(false);
      setEditingSlideId(null);
      setSelectedSlideFile(null);
      setNewSlide({
        title: '',
        course: '',
        semester: (() => {
          const init = resolveInitialSemester(user?.semester);
          return init === 'All' ? '7th' : init;
        })(),
        size: '1.5 MB',
        fileUrl: '',
      });
    } catch (e) {
      console.error(e);
      showToast('Failed to publish resource', 'error');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'slides', id));
      const nextSlides = slides.filter((s) => s.id !== id);
      setSlides(nextSlides);
      setCacheData(SLIDES_CACHE_KEY, nextSlides).catch(() => {});
      showToast('Resource deleted', 'info');
    } catch (e) {
      console.error(e);
    }
  };

  const filteredSlides = slides.filter((s) => {
    const matchesTab =
      activeTab === 'slides' || (activeTab === 'offline' && savedIds.includes(s.id));
    const matchesSem = selectedSem === 'All' || s.semester === selectedSem;
    const matchesSearch =
      s.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.course.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesTab && matchesSem && matchesSearch;
  });

  const filteredSavedPapers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookmarkedPapers.filter((p) => {
      const matchesSem = selectedSem === 'All' || p.semester === selectedSem;
      if (!matchesSem) return false;
      if (!q) return true;
      return `${p.title} ${p.courseCode} ${p.courseTitle} ${p.sessionTerm} ${p.sessionYear} ${p.examType}`
        .toLowerCase()
        .includes(q);
    });
  }, [bookmarkedPapers, selectedSem, searchQuery]);

  const liveSavedSlidesCount = useMemo(
    () => (isLoadingSlides ? savedIds.length : slides.filter((s) => savedIds.includes(s.id)).length),
    [isLoadingSlides, slides, savedIds]
  );
  const totalSavedCount = liveSavedSlidesCount + bookmarkedPapers.length;
  const showHeaderAddButton = activeTab === 'questions' ? Boolean(user) : canManage;

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Header */}
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
              aria-label="Go back"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="min-w-0">
              <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
                Resource Hub
              </h1>
              <p className="text-[11px] text-blue-100/90 font-medium mt-0.5 truncate">
                Slides · Question Bank · Saved
              </p>
            </div>
          </div>
          {showHeaderAddButton && (
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'questions') {
                  handleOpenAddPaper();
                } else {
                  setEditingSlideId(null);
                  setSelectedSlideFile(null);
                  setNewSlide({
                    title: '',
                    course: '',
                    semester: (() => {
                      const init = resolveInitialSemester(user?.semester);
                      return init === 'All' ? '7th' : init;
                    })(),
                    size: '1.5 MB',
                    fileUrl: '',
                  });
                  setIsUploadModalOpen(true);
                }
              }}
              className="w-10 h-10 bg-white hover:bg-[#EBF3FF] text-[#1A64F0] shadow-sm rounded-[13px] flex items-center justify-center active:scale-90 transition-all shrink-0 cursor-pointer"
              aria-label={activeTab === 'questions' ? 'Add question paper' : 'Upload slide'}
              title={activeTab === 'questions' ? 'Add Question Paper' : 'Upload Slide'}
            >
              <Plus size={19} strokeWidth={2.5} />
            </button>
          )}
        </div>

        {/* Search & Semester Filters */}
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B] dark:text-slate-400 pointer-events-none"
              size={17}
            />
            <input
              type="text"
              placeholder={
                activeTab === 'questions'
                  ? 'Search course code, Spring/Summer, Midterm/Final...'
                  : 'Search by course code or topic...'
              }
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-[44px] bg-white dark:bg-[#0B1426] border border-white/30 dark:border-white/15 focus:ring-2 focus:ring-white/60 rounded-2xl pl-10 pr-4 text-[13px] font-medium text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-slate-400 shadow-sm outline-none transition-all"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(['All', ...SEMESTER_LIST] as const).map((sem) => (
              <button
                key={sem}
                type="button"
                onClick={() => setSelectedSem(sem)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all shrink-0 cursor-pointer ${
                  selectedSem === sem
                    ? 'bg-white text-[#1A64F0] shadow-sm'
                    : 'bg-white/15 hover:bg-white/25 text-white border border-white/25'
                }`}
              >
                {sem === 'All' ? 'All Sem' : `${sem} Sem`}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="p-5">
        {/* Resource Hub & Question Bank Visual Feature Banner */}
        {!searchQuery.trim() && (
          <PageFeatureBanner banner={PAGE_BANNERS.resources} className="mb-4" />
        )}

        {/* 3-Tab Switcher */}
        <div className="clay-glass p-1.5 rounded-full grid grid-cols-3 gap-1 mb-5">
          <button
            type="button"
            onClick={() => setActiveTab('slides')}
            className={`py-2 rounded-full text-[12px] font-bold transition-all ${
              activeTab === 'slides'
                ? 'clay-glass-blue text-white'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#1A64F0]'
            }`}
          >
            Slides
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`py-2 rounded-full text-[12px] font-bold transition-all ${
              activeTab === 'questions'
                ? 'clay-glass-blue text-white'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#1A64F0]'
            }`}
          >
            Question Bank
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('offline')}
            className={`py-2 rounded-full text-[12px] font-bold transition-all ${
              activeTab === 'offline'
                ? 'clay-glass-blue text-white'
                : 'text-[#475569] dark:text-slate-400 hover:text-[#1A64F0]'
            }`}
          >
            Saved ({totalSavedCount})
          </button>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'questions' ? (
            <motion.div
              key="questions-tab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <QuestionBankPanel
                papers={questionPapers}
                requests={questionRequests}
                bookmarkIds={bookmarkedPaperIds}
                isLoading={isLoadingQuestions}
                selectedSem={selectedSem}
                searchQuery={searchQuery}
                canModerate={canManage}
                currentUserId={currentUserId}
                onOpenPaper={(paper) => setActivePaperId(paper.id)}
                onToggleBookmark={handleToggleQuestionBookmark}
                onOpenAddPaper={handleOpenAddPaper}
                onOpenRequest={handleOpenRequest}
                onToggleUpvote={handleToggleUpvote}
                onApprovePaper={handleApprovePaper}
                onDeletePaper={handleDeletePaper}
                onDeleteRequest={handleDeleteRequest}
              />
            </motion.div>
          ) : activeTab === 'offline' ? (
            /* Unified Saved Tab: Bookmarked Question Papers + Saved Class Slides */
            <motion.div
              key="offline-tab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              {filteredSavedPapers.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Saved Question Papers ({filteredSavedPapers.length})
                    </h2>
                  </div>
                  {filteredSavedPapers.map((paper) => (
                    <div
                      key={paper.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setActivePaperId(paper.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setActivePaperId(paper.id);
                        }
                      }}
                      className="clay-glass clay-hover p-3.5 rounded-[20px] flex items-center gap-3 cursor-pointer"
                    >
                      <div className="w-11 h-11 bg-[#1A64F0] dark:bg-blue-950/40 border border-[#D4E4FC] dark:border-slate-700 rounded-xl flex items-center justify-center text-white shrink-0 clay-icon-well">
                        <FileText size={19} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                          <span className="font-mono font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                            {paper.courseCode}
                          </span>
                          {' · '}
                          {paper.semester} Sem ·{' '}
                          {formatSessionLabel(paper.sessionTerm, paper.sessionYear)} ·{' '}
                          <span
                            className={
                              paper.examType === 'Final'
                                ? 'text-[#1A64F0] dark:text-[#60A5FA] font-bold'
                                : 'text-amber-600 dark:text-amber-400 font-bold'
                            }
                          >
                            {paper.examType}
                          </span>
                        </p>
                        <h4 className="font-bold text-[#0F172A] dark:text-white text-[14px] truncate mt-0.5">
                          {paper.title}
                        </h4>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleQuestionBookmark(paper.id);
                          }}
                          className="w-10 h-10 rounded-xl bg-[#1A64F0] dark:bg-blue-950/40 text-white flex items-center justify-center clay-icon-well"
                          aria-label="Remove question bookmark"
                        >
                          <Bookmark size={16} fill="currentColor" />
                        </button>
                        <ChevronRight size={16} className="text-[#94A3B8]" />
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {filteredSlides.length > 0 && (
                <section className="space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-[12px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Saved Class Slides ({filteredSlides.length})
                    </h2>
                  </div>
                  {filteredSlides.map((slide, idx) => (
                    <motion.div
                      key={slide.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.03 }}
                      whileHover={{ y: -1.5 }}
                      className="clay-glass clay-hover p-4 rounded-[20px] flex items-center gap-3.5"
                    >
                      <div className="w-11 h-11 bg-[#1A64F0] border border-[#D4E4FC] dark:border-slate-700 clay-icon-well rounded-xl flex items-center justify-center text-white shrink-0">
                        <FileText size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                            {slide.course}
                          </span>
                          <span className="text-[#CBD5E1]">·</span>
                          <span className="text-[11px] font-medium text-[#64748B]">
                            {slide.semester} Sem
                          </span>
                        </div>
                        <h4 className="font-bold text-[#0F172A] dark:text-white text-[14px] truncate">
                          {slide.title}
                        </h4>
                        <p className="text-[#64748B] text-[11px] font-medium mt-0.5">
                          {slide.size} · {slide.date}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleOfflineBookmark(slide.id)}
                          className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#10B981] flex items-center justify-center transition-colors"
                          title="Remove from Saved"
                        >
                          <CheckCircle2 size={17} />
                        </button>
                        {slide.fileUrl && isValidSafeExternalUrl(slide.fileUrl) && (
                          <a
                            href={slide.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-9 h-9 bg-[#1A64F0] text-white rounded-xl flex items-center justify-center clay-icon-well"
                            title="Open Resource"
                          >
                            <ExternalLink size={16} />
                          </a>
                        )}
                      </div>
                    </motion.div>
                  ))}
                </section>
              )}

              {filteredSavedPapers.length === 0 && filteredSlides.length === 0 && (
                <div className="text-center py-14 clay-glass rounded-[20px]">
                  <Bookmark size={36} className="text-[#94A3B8] mx-auto mb-2.5" />
                  <p className="text-[14px] font-bold text-[#0F172A] dark:text-white">
                    No saved resources yet
                  </p>
                  <p className="text-[12px] text-[#64748B] mt-1">
                    Bookmark slides or past exam papers for quick access here.
                  </p>
                </div>
              )}
            </motion.div>
          ) : (
            /* Class Slides Tab */
            <motion.div
              key="slides-tab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-3"
            >
              {isLoadingSlides ? (
                <ResourceHubSkeleton count={4} />
              ) : filteredSlides.length > 0 ? (
                filteredSlides.map((slide, idx) => {
                  const isSaved = savedIds.includes(slide.id);
                  return (
                    <motion.div
                      key={slide.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.03 }}
                      whileHover={{ y: -1.5 }}
                      className="clay-glass clay-hover p-4 rounded-[20px] flex items-center gap-3.5"
                    >
                      <div className="w-11 h-11 bg-[#1A64F0] border border-[#D4E4FC] dark:border-slate-700 clay-icon-well rounded-xl flex items-center justify-center text-white shrink-0">
                        <FileText size={20} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA]">
                            {slide.course}
                          </span>
                          <span className="text-[#CBD5E1]">·</span>
                          <span className="text-[11px] font-medium text-[#64748B]">
                            {slide.semester} Sem
                          </span>
                        </div>
                        <h4 className="font-bold text-[#0F172A] dark:text-white text-[14px] truncate">
                          {slide.title}
                        </h4>
                        <p className="text-[#64748B] text-[11px] font-medium mt-0.5">
                          {slide.size} · {slide.date}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleOfflineBookmark(slide.id)}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors ${
                            isSaved
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#10B981]'
                              : 'bg-[#F5F8FF] dark:bg-slate-800 text-[#64748B] hover:text-[#1A64F0]'
                          }`}
                          title={isSaved ? 'Saved for Offline' : 'Save for Offline'}
                        >
                          {isSaved ? <CheckCircle2 size={17} /> : <Bookmark size={17} />}
                        </button>
                        {slide.fileUrl && isValidSafeExternalUrl(slide.fileUrl) && (
                          <a
                            href={slide.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-9 h-9 bg-[#1A64F0] text-white rounded-xl flex items-center justify-center clay-icon-well"
                            title="Open Resource"
                          >
                            <ExternalLink size={16} />
                          </a>
                        )}
                        {canManage && !slide.isDefault && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSlideId(slide.id);
                                setSelectedSlideFile(null);
                                setNewSlide({
                                  title: slide.title || '',
                                  course: slide.course || '',
                                  semester: slide.semester || '7th',
                                  size: slide.size || '1.5 MB',
                                  fileUrl: slide.fileUrl || '',
                                });
                                setIsUploadModalOpen(true);
                              }}
                              className="w-9 h-9 text-[#94A3B8] hover:text-[#1A64F0] rounded-xl flex items-center justify-center"
                              title="Edit Resource"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(slide.id)}
                              className="w-9 h-9 text-[#94A3B8] hover:text-[#EF4444] rounded-xl flex items-center justify-center"
                              title="Delete Resource"
                            >
                              <Trash2 size={15} />
                            </button>
                          </>
                        )}
                      </div>
                    </motion.div>
                  );
                })
              ) : (
                <div className="text-center py-14 clay-glass rounded-[20px]">
                  <BookOpen size={38} className="text-[#94A3B8] mx-auto mb-2.5" />
                  <p className="text-[13px] font-semibold text-[#64748B]">No materials found</p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Question Bank Modals & Sheets */}
      <QuestionPaperViewerModal
        paper={activePaper}
        isBookmarked={Boolean(activePaper && bookmarkedPaperIds.includes(activePaper.id))}
        canModerate={canManage}
        currentUserId={currentUserId}
        onClose={() => setActivePaperId(null)}
        onToggleBookmark={handleToggleQuestionBookmark}
        onEdit={handleOpenEditPaper}
        onApprove={handleApprovePaper}
        onDelete={handleDeletePaper}
      />

      <AddQuestionPaperSheet
        isOpen={isAddPaperOpen}
        editingPaper={editingPaper}
        prefill={paperPrefill}
        canPublishDirectly={canManage}
        onClose={() => {
          setIsAddPaperOpen(false);
          setEditingPaper(null);
          setPaperPrefill(null);
        }}
        onSubmit={handleSubmitQuestionPaper}
      />

      <RequestQuestionSheet
        isOpen={isRequestSheetOpen}
        prefill={requestPrefill}
        onClose={() => {
          setIsRequestSheetOpen(false);
          setRequestPrefill(null);
        }}
        onSubmit={handleSubmitRequest}
      />

      {/* Upload Modal */}
      <ModalPortal>
        <AnimatePresence>
          {isUploadModalOpen && (
            <div
              onClick={() => {
                setEditingSlideId(null);
                setSelectedSlideFile(null);
                setIsUploadModalOpen(false);
              }}
              className="fixed inset-0 z-[100] flex items-center justify-center p-5 safe-top safe-bottom bg-slate-950/55 backdrop-blur-sm"
            >
              <motion.div
                onClick={(e) => e.stopPropagation()}
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                className="ax-modal-card w-full max-w-sm rounded-[24px] overflow-hidden max-h-[88dvh] flex flex-col"
              >
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 bg-white/15 border border-white/25 rounded-xl flex items-center justify-center text-white shrink-0">
                    <Upload size={17} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[16px] font-extrabold text-white truncate">
                      {editingSlideId ? 'Edit Slide' : 'Upload Slide'}
                    </h2>
                    <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                      Resource &amp; Notes Vault
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingSlideId(null);
                    setSelectedSlideFile(null);
                    setIsUploadModalOpen(false);
                  }}
                  aria-label="Close upload modal"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-5 overflow-y-auto no-scrollbar">

              <div className="space-y-3">
                <input
                  placeholder="Material Title (e.g. Lec 04: Neural Nets)"
                  className="w-full h-[46px] bg-[#F5F8FF] dark:bg-slate-800 px-3.5 rounded-xl text-[13px] font-medium outline-none border border-[#DCE8FA] dark:border-slate-700 focus:border-[#1A64F0] text-[#0F172A] dark:text-white"
                  value={newSlide.title}
                  onChange={(e) => setNewSlide({ ...newSlide, title: e.target.value })}
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    placeholder="Course (e.g. CSE 315)"
                    className="h-[46px] bg-[#F5F8FF] dark:bg-slate-800 px-3.5 rounded-xl text-[13px] font-medium outline-none border border-[#DCE8FA] dark:border-slate-700 text-[#0F172A] dark:text-white"
                    value={newSlide.course}
                    onChange={(e) => setNewSlide({ ...newSlide, course: e.target.value })}
                  />
                  <select
                    className="h-[46px] bg-[#F5F8FF] dark:bg-slate-800 px-3 rounded-xl text-[13px] font-medium outline-none border border-[#DCE8FA] dark:border-slate-700 text-[#0F172A] dark:text-white"
                    value={newSlide.semester}
                    onChange={(e) => setNewSlide({ ...newSlide, semester: e.target.value as SemesterId })}
                  >
                    {['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'].map((s) => (
                      <option key={s} value={s}>
                        {s} Sem
                      </option>
                    ))}
                  </select>
                </div>
                <div className="p-3 rounded-xl bg-[#F5F8FF] dark:bg-slate-800/70 border border-dashed border-[#D4E4FC] dark:border-slate-700 space-y-2">
                  <label className="flex items-center justify-between gap-2 cursor-pointer">
                    <span className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1.5 truncate">
                      <CloudUpload size={15} className="shrink-0" />
                      {selectedSlideFile ? selectedSlideFile.name : 'Or Upload File to My Google Drive'}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-[#EBF3FF] dark:bg-slate-700 text-[10px] font-bold text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
                      Choose
                    </span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.ppt,.pptx,.doc,.docx,.txt,image/*"
                      onChange={(e) => {
                        const picked = e.target.files?.[0] || null;
                        setSelectedSlideFile(picked);
                        if (picked && !newSlide.title) {
                          setNewSlide((prev) => ({
                            ...prev,
                            title: picked.name.replace(/\.[^/.]+$/, ''),
                          }));
                        }
                      }}
                    />
                  </label>
                  {selectedSlideFile && (
                    <button
                      type="button"
                      onClick={handleUploadSlideToDrive}
                      disabled={isUploadingToDrive}
                      className="w-full py-2 rounded-lg bg-[#EBF3FF] dark:bg-slate-700 border border-[#D4E4FC] dark:border-slate-600 text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isUploadingToDrive ? 'Uploading to Drive...' : 'Upload to Drive & Get Link'}
                    </button>
                  )}
                </div>
                <input
                  placeholder="Google Drive / PDF Link"
                  className="w-full h-[46px] bg-[#F5F8FF] dark:bg-slate-800 px-3.5 rounded-xl text-[13px] font-medium outline-none border border-[#DCE8FA] dark:border-slate-700 focus:border-[#1A64F0] text-[#0F172A] dark:text-white"
                  value={newSlide.fileUrl}
                  onChange={(e) => setNewSlide({ ...newSlide, fileUrl: e.target.value })}
                />
              </div>

              <div className="flex gap-2.5 mt-5">
                <button
                  type="button"
                  onClick={() => {
                    setEditingSlideId(null);
                    setSelectedSlideFile(null);
                    setIsUploadModalOpen(false);
                  }}
                  className="flex-1 py-3 bg-[#EDF3FC] dark:bg-slate-800 text-[#475569] dark:text-slate-300 font-bold rounded-xl text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleUpload}
                  disabled={isUploadingToDrive}
                  className="flex-1 py-3 gradient-btn rounded-xl text-[13px] disabled:opacity-50"
                >
                  {isUploadingToDrive ? 'Uploading...' : editingSlideId ? 'Update' : 'Publish'}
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
