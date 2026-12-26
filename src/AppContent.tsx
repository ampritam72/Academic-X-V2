/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, lazy, Suspense, type ComponentType } from 'react';
import { SplashScreen } from './screens/SplashScreen';
import { AuthScreen } from './screens/AuthScreen';
import { Dashboard } from './screens/Dashboard';
import { BottomNav } from './components/BottomNav';
import { useAuth } from './context/AuthContext';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { startClassReminderService, stopClassReminderService, registerWebPushIfConfigured } from './services/notificationService';
import { ToastContainer } from './components/Toast';
import { SkeletonBone } from './components/SkeletonLoaders';
import { CalendarProvider } from './context/CalendarContext';
import { SpendingProvider } from './context/SpendingContext';
import { PlannerProvider } from './context/PlannerContext';
import { UnreadProvider, useUnread } from './context/UnreadContext';
import { BannerProvider } from './context/BannerContext';
import { CalendarModalsHost } from './components/calendar/CalendarModalsHost';
import { AskAIModal } from './components/AskAIModal';
import { useTheme } from './context/ThemeContext';
import { setupNativeBackButton, syncNativeStatusBar } from './utils/nativeApp';
import { CompleteProfileGate } from './components/CompleteProfileGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import type { AiModalLaunchAction } from './types/aiChat';

function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    const delays = [350, 900];
    let lastErr: unknown;
    for (let attempt = 0; attempt <= delays.length; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastErr = err;
        if (attempt < delays.length) {
          await new Promise((resolve) => setTimeout(resolve, delays[attempt]));
        }
      }
    }
    throw lastErr;
  });
}

const SlideAnalyzer = lazyWithRetry(() => import('./screens/SlideAnalyzer').then((m) => ({ default: m.SlideAnalyzer })));
const CGPACalculator = lazyWithRetry(() => import('./screens/CGPACalculator').then((m) => ({ default: m.CGPACalculator })));
const RoutineScreen = lazyWithRetry(() => import('./screens/RoutineScreen').then((m) => ({ default: m.RoutineScreen })));
const CodeExplainer = lazyWithRetry(() => import('./screens/CodeExplainer').then((m) => ({ default: m.CodeExplainer })));
const ResourceHub = lazyWithRetry(() => import('./screens/ResourceHub').then((m) => ({ default: m.ResourceHub })));
const ClubZone = lazyWithRetry(() => import('./screens/ClubZone').then((m) => ({ default: m.ClubZone })));
const ProfileScreen = lazyWithRetry(() => import('./screens/ProfileScreen').then((m) => ({ default: m.ProfileScreen })));
const ChatScreen = lazyWithRetry(() => import('./screens/ChatScreen').then((m) => ({ default: m.ChatScreen })));
const NoticeBoard = lazyWithRetry(() => import('./screens/NoticeBoard').then((m) => ({ default: m.NoticeBoard })));
const RecentActivities = lazyWithRetry(() => import('./screens/RecentActivities').then((m) => ({ default: m.RecentActivities })));
const AdminDashboard = lazyWithRetry(() => import('./screens/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const SmartStudySuite = lazyWithRetry(() => import('./screens/SmartStudySuite').then((m) => ({ default: m.SmartStudySuite })));
const LRCoverMaker = lazyWithRetry(() => import('./screens/LRCoverMaker').then((m) => ({ default: m.LRCoverMaker })));
import type { CoverMakerPrefill } from './screens/LRCoverMaker';
const AttendanceTracker = lazyWithRetry(() => import('./screens/AttendanceTracker').then((m) => ({ default: m.AttendanceTracker })));
const ResumeBuilder = lazyWithRetry(() => import('./screens/ResumeBuilder').then((m) => ({ default: m.ResumeBuilder })));
const CampusDirectory = lazyWithRetry(() => import('./screens/CampusDirectory').then((m) => ({ default: m.CampusDirectory })));
const AcademicCalendar = lazyWithRetry(() => import('./screens/AcademicCalendar').then((m) => ({ default: m.AcademicCalendar })));
const SyllabusExplorer = lazyWithRetry(() => import('./screens/SyllabusExplorer').then((m) => ({ default: m.SyllabusExplorer })));
const GradingGuide = lazyWithRetry(() => import('./screens/GradingGuide').then((m) => ({ default: m.GradingGuide })));
const HelpSupport = lazyWithRetry(() => import('./screens/HelpSupport').then((m) => ({ default: m.HelpSupport })));
const StudyToolsScreen = lazyWithRetry(() => import('./screens/StudyToolsScreen').then((m) => ({ default: m.StudyToolsScreen })));
const CalendarScheduleScreen = lazyWithRetry(() => import('./screens/CalendarScheduleScreen').then((m) => ({ default: m.CalendarScheduleScreen })));
const SpendingTrackerScreen = lazyWithRetry(() => import('./screens/SpendingTrackerScreen').then((m) => ({ default: m.SpendingTrackerScreen })));
const StudentsCorner = lazyWithRetry(() => import('./screens/StudentsCorner').then((m) => ({ default: m.StudentsCorner })));
const JobCorner = lazyWithRetry(() => import('./screens/JobCorner').then((m) => ({ default: m.JobCorner })));
const NotepadScreen = lazyWithRetry(() => import('./screens/NotepadScreen').then((m) => ({ default: m.NotepadScreen })));
const TaskPlannerScreen = lazyWithRetry(() => import('./screens/TaskPlannerScreen').then((m) => ({ default: m.TaskPlannerScreen })));
const ResearchHub = lazyWithRetry(() => import('./screens/ResearchHub').then((m) => ({ default: m.ResearchHub })));
const WritingStudio = lazyWithRetry(() => import('./screens/WritingStudio').then((m) => ({ default: m.WritingStudio })));
const TeacherProfileScreen = lazyWithRetry(() => import('./screens/TeacherProfileScreen').then((m) => ({ default: m.TeacherProfileScreen })));

function ScreenLoadingFallback() {
  return (
    <div className="min-h-[100dvh] safe-bottom-scroll" aria-busy="true" aria-label="Loading module">
      <div className="px-5 safe-top-header ax-brand-header text-white flex items-center gap-3">
        <div className="w-10 h-10 rounded-[13px] bg-white/20 animate-pulse shrink-0" />
        <div className="flex-1 space-y-1.5">
          <div className="h-4 w-36 rounded-md bg-white/25 animate-pulse" />
          <div className="h-3 w-24 rounded-md bg-white/15 animate-pulse" />
        </div>
      </div>
      <div className="px-5 pt-5 space-y-3.5">
        <div className="clay-glass rounded-[22px] p-5 space-y-3">
          <SkeletonBone className="h-5 w-44 rounded-md" />
          <SkeletonBone className="h-3.5 w-full rounded-md" />
          <SkeletonBone className="h-3.5 w-4/5 rounded-md" />
        </div>
        <div className="clay-glass rounded-[20px] p-4 space-y-3">
          <SkeletonBone className="h-4 w-32 rounded-md" />
          <SkeletonBone className="h-20 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

const TAB_ORDER = ['home', 'tools', 'clubs', 'chat', 'profile'] as const;
const VALID_TABS = new Set<string>(TAB_ORDER);
const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;
const VALID_SUBPAGES = new Set([
  '/slide-analyzer',
  '/cgpa-calculator',
  '/routine',
  '/code-explainer',
  '/all-slides',
  '/notices',
  '/admin',
  '/smart-study',
  '/clubs',
  '/recent-activities',
  '/lr-cover',
  '/attendance',
  '/resume-builder',
  '/smart-navigation',
  '/academic-calendar',
  '/calendar-schedule',
  '/spending-tracker',
  '/syllabus',
  '/grading-guide',
  '/help-support',
  '/students-corner',
  '/job-corner',
  '/notepad',
  '/task-planner',
  '/research-hub',
  '/writing-studio',
  '/teacher-profile',
]);

export default function AppContent() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const { theme } = useTheme();
  const prefersReduced = useReducedMotion();
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState('home');
  const [tabDirection, setTabDirection] = useState(1);
  const [currentSubPage, setCurrentSubPage] = useState<string | null>(null);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiLaunchAction, setAiLaunchAction] = useState<AiModalLaunchAction | null>(null);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [teacherProfileReturnTo, setTeacherProfileReturnTo] = useState<string | null>(null);
  const [directoryInitialTab, setDirectoryInitialTab] = useState<'faculty' | 'free' | 'officers'>('faculty');
  const [coverMakerPrefill, setCoverMakerPrefill] = useState<CoverMakerPrefill | null>(null);
  const prevTabRef = useRef('home');
  const subPageScrollRef = useRef<HTMLDivElement>(null);

  // Restore valid route on initial load / handle browser Back button cleanly
  useEffect(() => {
    const syncFromLocation = () => {
      const path = window.location.pathname;
      if (path === '/' || path === '/index.html') {
        setCurrentSubPage(null);
        setActiveTab('home');
        return;
      }
      if (VALID_SUBPAGES.has(path)) {
        if (path === '/teacher-profile') {
          const params = new URLSearchParams(window.location.search);
          const idFromQuery = params.get('id')?.trim() || '';
          const idFromState =
            typeof window.history.state?.teacherId === 'string'
              ? window.history.state.teacherId.trim()
              : '';
          const resolvedTeacherId = idFromQuery || idFromState;
          if (!resolvedTeacherId) {
            window.history.replaceState(
              { tab: 'home', subPage: '/smart-navigation' },
              '',
              '/smart-navigation'
            );
            setCurrentSubPage('/smart-navigation');
            return;
          }
          setSelectedTeacherId(resolvedTeacherId);
        }
        setCurrentSubPage(path);
        return;
      }
      const tabCandidate = path.replace(/^\//, '');
      if (VALID_TABS.has(tabCandidate)) {
        setCurrentSubPage(null);
        setActiveTab(tabCandidate);
        return;
      }
      // Unknown route fallback cleanly restores dashboard root
      window.history.replaceState({ tab: 'home', subPage: null }, '', '/');
      setCurrentSubPage(null);
      setActiveTab('home');
    };

    syncFromLocation();
    const handlePopState = (e: PopStateEvent) => {
      if (e.state && typeof e.state === 'object') {
        setActiveTab(VALID_TABS.has(e.state.tab) ? e.state.tab : 'home');
        if (typeof e.state.teacherId === 'string') setSelectedTeacherId(e.state.teacherId);
        if (typeof e.state.returnTo === 'string' || e.state.returnTo === null) {
          setTeacherProfileReturnTo(e.state.returnTo);
        }
        setCurrentSubPage(VALID_SUBPAGES.has(e.state.subPage) ? e.state.subPage : null);
      } else {
        syncFromLocation();
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!user?.id) {
      stopClassReminderService();
      return;
    }
    startClassReminderService({ semester: user.semester, section: user.section });
    void registerWebPushIfConfigured(user.id);
    return () => {
      stopClassReminderService();
    };
  }, [user?.id, user?.semester, user?.section]);

  // Reset scroll to top on tab or subpage selection
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as any });
    document.documentElement.scrollTo({ top: 0, behavior: 'instant' as any });
    document.body.scrollTo({ top: 0, behavior: 'instant' as any });
    if (subPageScrollRef.current) {
      subPageScrollRef.current.scrollTop = 0;
    }
  }, [activeTab, currentSubPage]);

  const selectTab = (tab: string) => {
    const nextTab = VALID_TABS.has(tab) ? tab : 'home';
    const prevIdx = TAB_ORDER.indexOf(prevTabRef.current as (typeof TAB_ORDER)[number]);
    const nextIdx = TAB_ORDER.indexOf(nextTab as (typeof TAB_ORDER)[number]);
    if (prevIdx !== -1 && nextIdx !== -1 && prevIdx !== nextIdx) {
      setTabDirection(nextIdx > prevIdx ? 1 : -1);
    }
    prevTabRef.current = nextTab;
    setActiveTab(nextTab);
    setCurrentSubPage(null);
    const nextUrl = nextTab === 'home' ? '/' : `/${nextTab}`;
    if (window.location.pathname !== nextUrl) {
      window.history.pushState({ tab: nextTab, subPage: null }, '', nextUrl);
    }
  };

  const closeSubPage = () => {
    setCurrentSubPage(null);
    const baseUrl = activeTab === 'home' ? '/' : `/${activeTab}`;
    if (window.location.pathname !== baseUrl) {
      window.history.pushState({ tab: activeTab, subPage: null }, '', baseUrl);
    }
  };

  const openTeacherProfile = (teacherId: string, returnTo: string | null) => {
    setSelectedTeacherId(teacherId);
    setTeacherProfileReturnTo(returnTo);
    setCurrentSubPage('/teacher-profile');
    const targetUrl = `/teacher-profile?id=${encodeURIComponent(teacherId)}`;
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.pushState(
        { tab: activeTab, subPage: '/teacher-profile', teacherId, returnTo },
        '',
        targetUrl
      );
    }
  };

  const closeTeacherProfile = () => {
    const backTarget = teacherProfileReturnTo && VALID_SUBPAGES.has(teacherProfileReturnTo)
      ? teacherProfileReturnTo
      : null;
    if (backTarget) {
      setCurrentSubPage(backTarget);
      if (window.location.pathname !== backTarget) {
        window.history.pushState({ tab: activeTab, subPage: backTarget }, '', backTarget);
      }
    } else {
      closeSubPage();
    }
  };

  const openDirectoryWithTab = (tab: 'faculty' | 'free' | 'officers') => {
    setDirectoryInitialTab(tab);
    setCurrentSubPage('/smart-navigation');
    if (window.location.pathname !== '/smart-navigation') {
      window.history.pushState({ tab: activeTab, subPage: '/smart-navigation' }, '', '/smart-navigation');
    }
  };

  const handleNavigate = (path: string) => {
    if (path === '/ask-ai' || path.startsWith('/ask-ai?')) {
      const queryPart = path.includes('?') ? path.split('?')[1] : '';
      const params = new URLSearchParams(queryPart);
      const action = params.get('action');
      if (action === 'voice' || action === 'photo') {
        setAiLaunchAction({ mode: action });
      } else {
        setAiLaunchAction(null);
      }
      setIsAiModalOpen(true);
      return;
    }
    if (path === '/profile') {
      selectTab('profile');
    } else if (path === '/tools') {
      selectTab('tools');
    } else if (path === '/chat') {
      selectTab('chat');
    } else if (VALID_SUBPAGES.has(path)) {
      if (path === '/smart-navigation') {
        setDirectoryInitialTab('faculty');
      }
      if (path === '/lr-cover') {
        setCoverMakerPrefill(null);
      }
      setCurrentSubPage(path);
      if (window.location.pathname !== path) {
        window.history.pushState({ tab: activeTab, subPage: path }, '', path);
      }
    } else {
      selectTab('home');
    }
  };

  useEffect(() => {
    void syncNativeStatusBar(theme);
  }, [theme]);

  const backStateRef = useRef({
    isAiModalOpen,
    currentSubPage,
    activeTab,
    closeSubPage,
    closeTeacherProfile,
    selectTab,
  });
  backStateRef.current = {
    isAiModalOpen,
    currentSubPage,
    activeTab,
    closeSubPage,
    closeTeacherProfile,
    selectTab,
  };

  useEffect(() => {
    return setupNativeBackButton(() => {
      const state = backStateRef.current;
      if (state.isAiModalOpen) {
        setIsAiModalOpen(false);
        return true;
      }
      if (state.currentSubPage === '/teacher-profile') {
        state.closeTeacherProfile();
        return true;
      }
      if (state.currentSubPage) {
        state.closeSubPage();
        return true;
      }
      if (state.activeTab !== 'home') {
        state.selectTab('home');
        return true;
      }
      return false;
    });
  }, []);

  useEffect(() => {
    if (!isAuthLoading) {
      const timer = setTimeout(() => setShowSplash(false), 450);
      return () => clearTimeout(timer);
    }
  }, [isAuthLoading]);

  if (showSplash || isAuthLoading) {
    return <SplashScreen onComplete={() => setShowSplash(false)} />;
  }

  if (!user) {
    return (
      <>
        <ToastContainer />
        <AuthScreen />
      </>
    );
  }

  const isProfileIncomplete =
    !user.studentId?.trim() ||
    !user.batch?.trim() ||
    !user.semester?.trim() ||
    !user.section?.trim();

  if (isProfileIncomplete) {
    return (
      <>
        <ToastContainer />
        <CompleteProfileGate />
      </>
    );
  }

  const tabVariants = {
    enter: (dir: number) =>
      prefersReduced
        ? { opacity: 0 }
        : { opacity: 0, x: dir * 34, scale: 0.978 },
    center: {
      opacity: 1,
      x: 0,
      scale: 1,
      transition: prefersReduced
        ? { duration: 0.12 }
        : { type: 'spring' as const, stiffness: 360, damping: 30, mass: 0.82 },
    },
    exit: (dir: number) =>
      prefersReduced
        ? { opacity: 0, transition: { duration: 0.1 } }
        : {
            opacity: 0,
            x: dir * -26,
            scale: 0.978,
            transition: { duration: 0.16, ease: EASE_OUT_EXPO },
          },
  };

  const navActiveTab =
    currentSubPage === '/clubs'
      ? 'clubs'
      : currentSubPage === '/spending-tracker'
      ? 'tools'
      : activeTab;

  return (
    <BannerProvider>
    <UnreadProvider>
    <CalendarProvider>
    <SpendingProvider>
    <PlannerProvider>
    <div className="relative min-h-[100dvh] transition-colors overflow-x-hidden">
      <ToastContainer />

      {/* Main Tab Views with Directional Spatial Transitions (zero heavy full-tab scale repaint) */}
      <div
        className="origin-top"
        aria-hidden={Boolean(currentSubPage)}
      >
        <AnimatePresence mode="wait" custom={tabDirection}>
          <motion.div
            key={activeTab}
            custom={tabDirection}
            variants={tabVariants}
            initial="enter"
            animate="center"
            exit="exit"
          >
            {activeTab === 'home' && <Dashboard onNavigate={handleNavigate} />}
            {activeTab !== 'home' && (
              <ErrorBoundary
                key={`tab-${activeTab}`}
                title="This tab could not load"
                description="A temporary issue interrupted this view. Return Home or try again."
                onGoHome={() => selectTab('home')}
              >
                <Suspense fallback={<ScreenLoadingFallback />}>
                  {activeTab === 'tools' && <StudyToolsScreen onNavigate={handleNavigate} />}
                  {activeTab === 'clubs' && <ClubZone onBack={() => selectTab('home')} />}
                  {activeTab === 'chat' && <ChatScreen onBack={() => selectTab('home')} />}
                  {activeTab === 'profile' && <ProfileScreen onNavigate={handleNavigate} />}
                </Suspense>
              </ErrorBoundary>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Subpage Push Overlay Transition (GPU translate3d only, opaque surface — no duplicate AmbientBackground) */}
      <AnimatePresence>
        {currentSubPage && (
          <motion.div
            key={currentSubPage}
            initial={prefersReduced ? { opacity: 0 } : { x: '100%' }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { x: '100%' }}
            transition={
              prefersReduced
                ? { duration: 0.12 }
                : { type: 'spring', stiffness: 420, damping: 38, mass: 0.8 }
            }
            ref={subPageScrollRef}
            className="fixed inset-x-0 top-0 bottom-0 max-w-[440px] mx-auto h-[100dvh] z-40 overflow-y-auto no-scrollbar will-change-transform transform-gpu ax-subpage-surface"
          >
            <div className="relative z-10">
              <ErrorBoundary
                key={`sub-${currentSubPage}`}
                title="Screen encountered an error"
                description="Check your connection and tap Try Again, or go back to the Home dashboard."
                onGoHome={() => {
                  setCurrentSubPage(null);
                  setSelectedTeacherId(null);
                  selectTab('home');
                }}
              >
                <Suspense fallback={<ScreenLoadingFallback />}>
              {currentSubPage === '/slide-analyzer' && (
                <SlideAnalyzer onBack={closeSubPage} />
              )}
              {currentSubPage === '/cgpa-calculator' && (
                <CGPACalculator onBack={closeSubPage} />
              )}
              {currentSubPage === '/routine' && (
                <RoutineScreen
                  onBack={closeSubPage}
                  onOpenTeacherProfile={(id) => openTeacherProfile(id, '/routine')}
                  onOpenFreeTeachers={() => openDirectoryWithTab('free')}
                  onCreateCover={(prefill) => {
                    setCoverMakerPrefill(prefill);
                    setCurrentSubPage('/lr-cover');
                    if (window.location.pathname !== '/lr-cover') {
                      window.history.pushState({ tab: activeTab, subPage: '/lr-cover' }, '', '/lr-cover');
                    }
                  }}
                />
              )}
              {currentSubPage === '/code-explainer' && (
                <CodeExplainer onBack={closeSubPage} />
              )}
              {currentSubPage === '/all-slides' && (
                <ResourceHub onBack={closeSubPage} />
              )}
              {currentSubPage === '/notices' && (
                <NoticeBoard onBack={closeSubPage} />
              )}
              {currentSubPage === '/admin' && (
                <AdminDashboard onBack={closeSubPage} onNavigate={handleNavigate} />
              )}
              {currentSubPage === '/smart-study' && (
                <SmartStudySuite onBack={closeSubPage} />
              )}
              {currentSubPage === '/clubs' && (
                <ClubZone onBack={closeSubPage} />
              )}
              {currentSubPage === '/recent-activities' && (
                <RecentActivities onBack={closeSubPage} />
              )}
              {currentSubPage === '/lr-cover' && (
                <LRCoverMaker onBack={closeSubPage} initialPrefill={coverMakerPrefill} />
              )}
              {currentSubPage === '/attendance' && (
                <AttendanceTracker onBack={closeSubPage} />
              )}
              {currentSubPage === '/resume-builder' && (
                <ResumeBuilder onBack={closeSubPage} />
              )}
              {currentSubPage === '/smart-navigation' && (
                <CampusDirectory
                  onBack={closeSubPage}
                  initialTab={directoryInitialTab}
                  onOpenTeacherProfile={(id) => openTeacherProfile(id, '/smart-navigation')}
                />
              )}
              {currentSubPage === '/teacher-profile' &&
                (selectedTeacherId ? (
                  <TeacherProfileScreen
                    teacherId={selectedTeacherId}
                    onBack={closeTeacherProfile}
                  />
                ) : (
                  <CampusDirectory
                    onBack={closeSubPage}
                    initialTab={directoryInitialTab}
                    onOpenTeacherProfile={(id) => openTeacherProfile(id, '/smart-navigation')}
                  />
                ))}
              {currentSubPage === '/academic-calendar' && (
                <AcademicCalendar onBack={closeSubPage} />
              )}
              {currentSubPage === '/calendar-schedule' && (
                <CalendarScheduleScreen onBack={closeSubPage} />
              )}
              {currentSubPage === '/spending-tracker' && (
                <SpendingTrackerScreen onBack={closeSubPage} />
              )}
              {currentSubPage === '/syllabus' && (
                <SyllabusExplorer onBack={closeSubPage} />
              )}
              {currentSubPage === '/grading-guide' && (
                <GradingGuide onBack={closeSubPage} />
              )}
              {currentSubPage === '/help-support' && (
                <HelpSupport onBack={closeSubPage} />
              )}
              {currentSubPage === '/students-corner' && (
                <StudentsCorner onBack={closeSubPage} />
              )}
              {currentSubPage === '/job-corner' && (
                <JobCorner onBack={closeSubPage} onNavigate={handleNavigate} />
              )}
              {currentSubPage === '/notepad' && (
                <NotepadScreen onBack={closeSubPage} />
              )}
              {currentSubPage === '/task-planner' && (
                <TaskPlannerScreen onBack={closeSubPage} />
              )}
              {currentSubPage === '/research-hub' && (
                <ResearchHub onBack={closeSubPage} />
              )}
              {currentSubPage === '/writing-studio' && (
                <WritingStudio onBack={closeSubPage} />
              )}
                </Suspense>
              </ErrorBoundary>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Persistent Mobile Bottom Navigation Bar Across Every Authenticated Page */}
      <motion.div
        key="bottom-nav-bar"
        initial={prefersReduced ? { opacity: 0 } : { y: 18, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
      >
        <BottomNavWithBadges activeTab={navActiveTab} onTabChange={selectTab} />
      </motion.div>

      <AnimatePresence>
        {isAiModalOpen && (
          <AskAIModal
            isOpen={isAiModalOpen}
            onClose={() => setIsAiModalOpen(false)}
            launchAction={aiLaunchAction}
            onConsumeLaunchAction={() => setAiLaunchAction(null)}
          />
        )}
      </AnimatePresence>

      <CalendarModalsHost />
    </div>
    </PlannerProvider>
    </SpendingProvider>
    </CalendarProvider>
    </UnreadProvider>
    </BannerProvider>
  );
}

function BottomNavWithBadges({
  activeTab,
  onTabChange,
}: {
  activeTab: string;
  onTabChange: (tab: string) => void;
}) {
  const { unreadChatsCount } = useUnread();
  return <BottomNav activeTab={activeTab} onTabChange={onTabChange} chatUnreadCount={unreadChatsCount} />;
}
