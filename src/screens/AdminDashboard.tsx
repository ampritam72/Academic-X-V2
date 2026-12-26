/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  ChevronLeft,
  Shield,
  Users,
  Database,
  Settings,
  Search,
  MessageSquare,
  CheckCircle,
  Image as ImageIcon,
  FileCheck2,
  Building2,
  CalendarDays,
  UserPlus,
  X,
  UploadCloud,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { setupSectionConfigs } from '../lib/chatService';
import {
  assignUserRolesAtomically,
  fetchRoleGrantsMap,
  fetchTotalUsersCount,
  fetchUsersDirectoryPage,
  isProtectedLifetimeAdminEmail,
  recordAuditLog,
  searchUsersForAdmin,
} from '../lib/roleService';
import {
  getCommonDataSourceState,
  publishCommonDataToFirestore,
} from '../services/commonAcademicSyncService';
import {
  fetchClubsAndEvents,
  seedStarterClubsToFirestore,
  syncClubsFacebookPostsViaApify,
} from '../services/clubService';
import { UserRole } from '../types';
import { useState, useEffect, useMemo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  collection,
  getCountFromServer,
  getDocs,
  limit,
  query,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ManageRoles } from './ManageRoles';
import { SystemDashboard, SystemPanel } from './SystemDashboard';
import { AdminBannerManager } from './AdminBannerManager';
import { AdminContentManager } from './AdminContentManager';
import { showToast } from '../components/Toast';
import { AdminStatsSkeleton } from '../components/SkeletonLoaders';
import { ModalPortal } from '../components/ModalPortal';

interface AdminDashboardProps {
  onBack: () => void;
  onNavigate?: (path: string) => void;
}

export function AdminDashboard({ onBack, onNavigate }: AdminDashboardProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const [users, setUsers] = useState<any[]>([]);
  const [totalStudentsCount, setTotalStudentsCount] = useState<number>(0);
  const [roleHolders, setRoleHolders] = useState<
    Array<{ id: string; fullName: string; studentId: string; roles: UserRole[] }>
  >([]);
  const [usersCursor, setUsersCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreUsers, setHasMoreUsers] = useState(false);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);
  const [searchingCloudUser, setSearchingCloudUser] = useState(false);
  const [pendingPapersCount, setPendingPapersCount] = useState<number>(0);
  const [slidesCount, setSlidesCount] = useState<number>(0);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [isInitializingChats, setIsInitializingChats] = useState(false);
  const [chatSuccess, setChatSuccess] = useState(false);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [isPublishingCommon, setIsPublishingCommon] = useState(false);
  const [isSyncingClubFb, setIsSyncingClubFb] = useState(false);
  const [clubFbSyncBadge, setClubFbSyncBadge] = useState<string>('Ready');
  const [commonSynced, setCommonSynced] = useState(
    () =>
      getCommonDataSourceState().facultySource === 'cloud' &&
      getCommonDataSourceState().routineSource === 'cloud'
  );

  // Sub-views inside Admin Terminal
  const [showManageRoles, setShowManageRoles] = useState(false);
  const [showBannerManager, setShowBannerManager] = useState(false);
  const [contentManagerTab, setContentManagerTab] = useState<'approvals' | 'slides' | 'notices' | null>(null);
  const [systemPanel, setSystemPanel] = useState<SystemPanel | null>(null);

  // Quick Role Picker state
  const [studentPickerSearch, setStudentPickerSearch] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string>('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('CR');
  const [assigning, setAssigning] = useState(false);

  const loadAdminOverview = async () => {
    try {
      const [usersPage, grantsRes, aggUsersCount, pendingCountRes, slidesCountRes] =
        await Promise.all([
          fetchUsersDirectoryPage({ pageSize: 50 }),
          fetchRoleGrantsMap(),
          fetchTotalUsersCount(),
          getCountFromServer(
            query(collection(db, 'question_papers'), where('status', '==', 'pending'))
          ).catch(() => null),
          getCountFromServer(collection(db, 'slides')).catch(() => null),
        ]);

      setUsers(usersPage.users);
      setUsersCursor(usersPage.lastDoc);
      setHasMoreUsers(usersPage.hasMore);
      setTotalStudentsCount(aggUsersCount ?? usersPage.users.length);

      // Build authoritative elevated role holders list from roleGrants + first page fallback
      const holdersById = new Map<
        string,
        { id: string; fullName: string; studentId: string; roles: UserRole[] }
      >();
      for (const g of grantsRes.grantDetails) {
        if (g.roles.some((r) => ['Admin', 'CR', 'Club Leader'].includes(r))) {
          holdersById.set(g.uid, {
            id: g.uid,
            fullName: g.fullName || 'Student',
            studentId: g.studentId || '',
            roles: g.roles,
          });
        }
      }
      for (const u of usersPage.users) {
        if (
          !holdersById.has(u.id) &&
          Array.isArray(u.roles) &&
          u.roles.some((r: string) => ['Admin', 'CR', 'Club Leader'].includes(r))
        ) {
          holdersById.set(u.id, {
            id: u.id,
            fullName: u.fullName || 'Student',
            studentId: String(u.studentId || ''),
            roles: u.roles,
          });
        }
      }
      setRoleHolders(Array.from(holdersById.values()));

      if (pendingCountRes) {
        setPendingPapersCount(pendingCountRes.data().count);
      } else {
        const snap = await getDocs(
          query(collection(db, 'question_papers'), where('status', '==', 'pending'), limit(60))
        );
        setPendingPapersCount(snap.size);
      }

      if (slidesCountRes) {
        setSlidesCount(slidesCountRes.data().count);
      } else {
        const snap = await getDocs(query(collection(db, 'slides'), limit(100)));
        setSlidesCount(snap.size);
      }
    } catch {
      // Ignore transient errors
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const handleLoadMorePickerUsers = async () => {
    if (!hasMoreUsers || !usersCursor || loadingMoreUsers) return;
    setLoadingMoreUsers(true);
    try {
      const next = await fetchUsersDirectoryPage({ cursor: usersCursor, pageSize: 50 });
      setUsers((prev) => {
        const byId = new Map(prev.map((u) => [u.id, u]));
        next.users.forEach((u) => byId.set(u.id, u));
        return Array.from(byId.values());
      });
      setUsersCursor(next.lastDoc);
      setHasMoreUsers(next.hasMore);
    } catch {
      showToast('Could not load more students.', 'error');
    } finally {
      setLoadingMoreUsers(false);
    }
  };

  const handleCloudPickerSearch = async () => {
    const q = studentPickerSearch.trim();
    if (!q || searchingCloudUser) return;
    setSearchingCloudUser(true);
    try {
      const found = await searchUsersForAdmin(q);
      if (found.length === 0) {
        showToast('No exact Student ID or Email match found.', 'info');
      } else {
        setUsers((prev) => {
          const byId = new Map(prev.map((u) => [u.id, u]));
          found.forEach((u) => byId.set(u.id, u));
          return Array.from(byId.values());
        });
      }
    } catch {
      showToast('Cloud lookup failed.', 'error');
    } finally {
      setSearchingCloudUser(false);
    }
  };

  const isAdmin = Boolean(user?.roles?.includes('Admin'));

  useEffect(() => {
    if (!isAdmin) {
      setIsLoadingUsers(false);
      return;
    }
    loadAdminOverview();
  }, [isAdmin]);

  const pickerMatches = useMemo(() => {
    const q = studentPickerSearch.trim().toLowerCase();
    const list = users.filter((u) => {
      if (!q) return true;
      return `${u.fullName || ''} ${u.studentId || ''} ${u.email || ''}`.toLowerCase().includes(q);
    });
    return list.slice(0, 12);
  }, [users, studentPickerSearch]);

  if (showManageRoles) {
    return (
      <ManageRoles
        onBack={() => {
          setShowManageRoles(false);
          loadAdminOverview();
        }}
      />
    );
  }

  if (showBannerManager) {
    return <AdminBannerManager onBack={() => setShowBannerManager(false)} />;
  }

  if (contentManagerTab) {
    return (
      <AdminContentManager
        initialTab={contentManagerTab}
        onBack={() => {
          setContentManagerTab(null);
          loadAdminOverview();
        }}
      />
    );
  }

  if (systemPanel) {
    return <SystemDashboard initialPanel={systemPanel} onBack={() => setSystemPanel(null)} />;
  }

  const handleQuickAssignRole = async () => {
    if (!user?.id || !selectedUserId || assigning) return;
    const targetUser = users.find((u) => u.id === selectedUserId);
    if (!targetUser) {
      showToast('Select a registered student first.', 'error');
      return;
    }

    const existingSpecialRoles = (Array.isArray(targetUser.roles) ? targetUser.roles : []).filter(
      (r: UserRole): r is UserRole => r === 'Admin' || r === 'CR' || r === 'Club Leader'
    );
    const nextRoles: UserRole[] =
      selectedRole === 'Student'
        ? ['Student']
        : Array.from(new Set<UserRole>([...existingSpecialRoles, selectedRole]));

    const adminCount = roleHolders.filter((u) => u.roles.includes('Admin')).length;
    const targetCurrentlyAdmin = Array.isArray(targetUser.roles) && targetUser.roles.includes('Admin');
    if (targetCurrentlyAdmin && !nextRoles.includes('Admin')) {
      if (isProtectedLifetimeAdminEmail(targetUser.email)) {
        showToast('Lifetime root Admin access is protected and cannot be revoked.', 'error');
        return;
      }
      if (targetUser.id === user.id) {
        showToast('Cannot demote your own active Admin account.', 'error');
        return;
      }
      if (adminCount <= 1) {
        showToast('Last remaining Admin protection: at least one Admin must remain.', 'error');
        return;
      }
    }

    setAssigning(true);
    try {
      await assignUserRolesAtomically({
        targetUid: targetUser.id,
        targetEmail: targetUser.email,
        studentId: String(targetUser.studentId || '').trim(),
        fullName: targetUser.fullName || 'Student',
        roles: nextRoles,
        actorUid: user.id,
        actorName: user.fullName,
      });

      showToast(
        `Roles updated for ${targetUser.fullName}: ${nextRoles.join(', ')}`,
        'success'
      );
      setIsAddingUser(false);
      setSelectedUserId('');
      setStudentPickerSearch('');
      setSelectedRole('CR');
      await loadAdminOverview();
    } catch (err: any) {
      console.error('QuickAssignRole error', err);
      showToast(err?.message || 'Failed to assign role.', 'error');
    } finally {
      setAssigning(false);
    }
  };

  const handleSetupChats = async () => {
    if (!user?.id) return;
    setIsInitializingChats(true);
    try {
      await setupSectionConfigs();
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'setup_section_configs',
        targetType: 'sectionConfigs',
        targetId: 'batch_60',
        details: 'Initialized default section ID range configs',
      });
      setChatSuccess(true);
      showToast('Section chat configurations activated!', 'success');
      setTimeout(() => setChatSuccess(false), 3000);
    } catch (err) {
      console.error(err);
      showToast('Failed to setup section chats', 'error');
    } finally {
      setIsInitializingChats(false);
    }
  };

  const handleSyncAllClubFbFeeds = async () => {
    if (!user?.id || isSyncingClubFb) return;
    setIsSyncingClubFb(true);
    setClubFbSyncBadge('Syncing...');
    try {
      await seedStarterClubsToFirestore(user.id, user.fullName || 'Admin');
      const snap = await fetchClubsAndEvents(true);
      const clubsWithFb = snap.clubs.filter(
        (c) => snap.firestoreIds.has(c.id) && Boolean((c.fbPageUrl || '').trim())
      );
      if (clubsWithFb.length === 0) {
        setClubFbSyncBadge('No Links');
        showToast('No clubs with public Facebook Page URLs found.', 'info');
        return;
      }

      const result = await syncClubsFacebookPostsViaApify({
        clubs: clubsWithFb,
        mode: 'manual',
        uid: user.id,
      });

      if (result.errorCode && result.errorMessage) {
        setClubFbSyncBadge('Error');
        showToast(result.errorMessage, 'error');
        return;
      }

      if (result.syncedClubs === 0 && result.skippedCooldown > 0) {
        const waitMins = result.nextSyncAtMs
          ? Math.max(1, Math.ceil((result.nextSyncAtMs - Date.now()) / 60_000))
          : 30;
        setClubFbSyncBadge(`${waitMins}m Wait`);
        showToast(`Cooldown active (${result.skippedCooldown} clubs). Try again in ${waitMins} min.`, 'info');
        return;
      }

      setClubFbSyncBadge(result.savedPosts > 0 ? `${result.savedPosts} Posts` : 'Checked');
      showToast(
        result.savedPosts > 0
          ? `Synced ${result.savedPosts} posts across ${result.syncedClubs} clubs!`
          : `Checked ${result.syncedClubs} clubs — no new posts right now.`,
        'success'
      );
    } catch (err) {
      console.error('Admin club FB sync failed:', err);
      setClubFbSyncBadge('Error');
      showToast('Failed to sync club Facebook feeds.', 'error');
    } finally {
      setIsSyncingClubFb(false);
    }
  };

  const handlePublishCommonData = async () => {
    if (!user?.id || isPublishingCommon) return;
    setIsPublishingCommon(true);
    try {
      const res = await publishCommonDataToFirestore(user.id, user.fullName);
      setCommonSynced(true);
      showToast(
        `Synced ${res.facultyCount} faculty, ${res.officerCount} officers & ${res.semesterCount} routine semesters to Firestore!`,
        'success'
      );
    } catch (err) {
      console.error('Admin publish common data failed:', err);
      showToast('Failed to publish common data to Firestore.', 'error');
    } finally {
      setIsPublishingCommon(false);
    }
  };

  if (!user || !Array.isArray(user.roles) || !user.roles.includes('Admin')) {
    return (
      <div className="min-h-[100dvh] bg-transparent flex items-center justify-center p-6 safe-top safe-bottom text-center">
        <div className="clay-glass rounded-[24px] p-8 max-w-xs w-full">
          <div className="w-14 h-14 bg-rose-50 dark:bg-rose-500/10 rounded-[16px] flex items-center justify-center mx-auto mb-4 text-rose-500 border border-rose-200 dark:border-rose-500/20">
            <Shield size={28} />
          </div>
          <h2 className="text-lg font-extrabold text-[#0F172A] dark:text-white">Access Denied</h2>
          <p className="text-[#64748B] text-xs mt-1.5 font-medium">
            Only system administrators can access this area.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-6 w-full py-3 bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white rounded-[12px] font-bold text-xs uppercase tracking-wider shadow-md"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  const totalStudents = totalStudentsCount;
  const elevatedRoleCount = roleHolders.length;

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors safe-bottom-scroll">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center gap-3.5 sticky top-0 z-30">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go Back"
          className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
            <Shield size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              Admin Terminal
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              Content, Banners, Directory &amp; RBAC
            </p>
          </div>
        </div>
      </header>

      <div className="p-5 space-y-5">
        {isLoadingUsers ? (
          <AdminStatsSkeleton />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <StatCard
                icon={<Users size={18} />}
                label="Total Students"
                value={totalStudents.toString()}
                color="text-[#1A64F0] dark:text-[#60A5FA] bg-[#EBF3FF] dark:bg-[#16274D] border-[#DCE8FA] dark:border-[#243B6E]"
              />
              <StatCard
                icon={<Database size={18} />}
                label="Role Holders"
                value={elevatedRoleCount.toString()}
                color="text-[#134AC0] dark:text-[#93C5FD] bg-[#EBF3FF] dark:bg-[#16274D] border-[#C8DCFB] dark:border-[#243B6E]"
              />
              <StatCard
                icon={<FileCheck2 size={18} />}
                label="Pending Papers"
                value={pendingPapersCount.toString()}
                color={
                  pendingPapersCount > 0
                    ? 'text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/50'
                    : 'text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/50'
                }
              />
              <StatCard
                icon={<ImageIcon size={18} />}
                label="Cloud Slides"
                value={slidesCount.toString()}
                color="text-sky-600 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800/50"
              />
            </div>

            {/* Content & Dynamic App Controls */}
            <section>
              <h3 className="text-[11px] font-extrabold text-[#64748B] dark:text-slate-400 uppercase tracking-wider px-1 mb-3">
                Dynamic Content & Campus Controls
              </h3>
              <div className="grid grid-cols-1 gap-2.5">
                <ActionItem
                  icon={<FileCheck2 className="text-amber-500" size={18} />}
                  label="Content & Moderation Hub"
                  subtitle="Approve exam papers, upload slides & post official notices"
                  badge={pendingPapersCount > 0 ? `${pendingPapersCount} Pending` : undefined}
                  onClick={() => setContentManagerTab(pendingPapersCount > 0 ? 'approvals' : 'slides')}
                />
                <ActionItem
                  icon={<ImageIcon className="text-[#1A64F0] dark:text-[#60A5FA]" size={18} />}
                  label="App Banner Manager"
                  subtitle="Customize Home carousel slides & all 11 page banners live"
                  onClick={() => setShowBannerManager(true)}
                />
                {onNavigate && (
                  <>
                    <ActionItem
                      icon={<Building2 className="text-emerald-500" size={18} />}
                      label="Campus & Faculty Directory"
                      subtitle="Add, edit or remove VU CSE faculty profiles & lab rooms"
                      onClick={() => onNavigate('/smart-navigation')}
                    />
                    <ActionItem
                      icon={<CalendarDays className="text-[#1A64F0]" size={18} />}
                      label="Official Academic Calendar"
                      subtitle="Manage official VU CSE exam dates & holiday milestones"
                      onClick={() => onNavigate('/academic-calendar')}
                    />
                  </>
                )}
                <ActionItem
                  icon={<UploadCloud className="text-[#1A64F0]" size={18} />}
                  label={
                    isPublishingCommon
                      ? 'Syncing Directory & Routine...'
                      : commonSynced
                        ? 'Re-sync Directory & Routine'
                        : 'Sync Directory & Routine'
                  }
                  subtitle="71 faculty, 9 officers & Summer 2026 routine"
                  badge={commonSynced ? 'Synced' : 'Pending'}
                  onClick={handlePublishCommonData}
                />
                <ActionItem
                  icon={
                    <RefreshCw
                      className={`text-[#1A64F0] ${isSyncingClubFb ? 'animate-spin' : ''}`}
                      size={18}
                    />
                  }
                  label={
                    isSyncingClubFb
                      ? 'Syncing Club Facebook Feeds...'
                      : 'Sync Club Facebook Feeds'
                  }
                  subtitle="Fetch latest posts for all 10 clubs via Apify (Admin only)"
                  badge={clubFbSyncBadge}
                  onClick={handleSyncAllClubFbFeeds}
                />
              </div>
            </section>

            {/* User & Role Management */}
            <section>
              <div className="flex items-center justify-between mb-3 px-1">
                <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider">
                  User & Role Management
                </h3>
                <div className="flex gap-2">
                  <motion.button
                    type="button"
                    whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.03 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                    onClick={() => setIsAddingUser(true)}
                    className="text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 px-3 py-1.5 rounded-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus size={12} /> Assign Role
                  </motion.button>
                  <motion.button
                    type="button"
                    whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.03 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                    onClick={() => setShowManageRoles(true)}
                    className="text-white text-[11px] font-bold bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] px-3 py-1.5 rounded-[10px] shadow-sm cursor-pointer"
                  >
                    All Users ({totalStudents})
                  </motion.button>
                </div>
              </div>

              <div className="clay-glass rounded-[20px] p-2 overflow-hidden">
                {roleHolders.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between p-3.5 hover:bg-[#F5F8FF] dark:hover:bg-slate-800/50 rounded-[14px] transition-colors border-b last:border-0 border-[#E2E8F0]/70 dark:border-[#1E2E52]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] dark:border-[#243B6E] rounded-full flex items-center justify-center font-extrabold text-[#1A64F0] dark:text-[#60A5FA] text-xs shrink-0">
                        {u.fullName?.[0] || 'U'}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-[#0F172A] dark:text-slate-100 truncate">
                          {u.fullName}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400 font-semibold mt-0.5 truncate">
                          ID: {u.studentId || 'N/A'} •{' '}
                          <span className="text-[#1A64F0] dark:text-[#60A5FA]">{(u.roles || ['Student']).join(', ')}</span>
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {/* System Actions */}
        <section>
          <h3 className="text-[11px] font-extrabold text-[#64748B] dark:text-slate-400 uppercase tracking-wider px-1 mb-3">
            System Actions
          </h3>
          <div className="grid grid-cols-1 gap-2.5">
            <motion.button
              type="button"
              whileHover={prefersReduced ? undefined : { y: -2.5, scale: 1.008 }}
              whileTap={prefersReduced ? undefined : { scale: 0.985 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              onClick={handleSetupChats}
              disabled={isInitializingChats}
              className="w-full clay-glass clay-hover p-4 rounded-[18px] flex items-center justify-between cursor-pointer group"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] dark:border-slate-700 clay-icon-well rounded-[12px] flex items-center justify-center">
                  {chatSuccess ? (
                    <CheckCircle className="text-emerald-500" size={18} />
                  ) : (
                    <MessageSquare className="text-[#1A64F0] dark:text-[#60A5FA]" size={18} />
                  )}
                </div>
                <span className="text-xs font-extrabold text-[#0F172A] dark:text-slate-200">
                  {isInitializingChats ? 'Configuring...' : chatSuccess ? 'Configs Active' : 'Setup Chat Sections'}
                </span>
              </div>
              <ChevronLeft className="text-slate-400 rotate-180 transition-transform duration-200 group-hover:translate-x-0.5" size={16} />
            </motion.button>
            <ActionItem
              icon={<Settings className="text-[#1A64F0] dark:text-[#60A5FA]" size={18} />}
              label="Database Configuration"
              onClick={() => setSystemPanel('database')}
            />
            <ActionItem
              icon={<Shield className="text-emerald-500" size={18} />}
              label="Security Protocol"
              onClick={() => setSystemPanel('security')}
            />
            <ActionItem
              icon={<Search className="text-[#1A64F0] dark:text-[#60A5FA]" size={18} />}
              label="System Audit Logs"
              onClick={() => setSystemPanel('audit')}
            />
          </div>
        </section>
      </div>

      {/* Quick Searchable Student Role Picker Modal */}
      {isAddingUser && (
        <ModalPortal>
          <div
            onClick={() => !assigning && setIsAddingUser(false)}
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-5 safe-top safe-bottom z-[100]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="ax-modal-card rounded-[24px] w-full max-w-sm max-h-[88dvh] overflow-hidden flex flex-col"
            >
            <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h2 className="text-[15.5px] font-extrabold text-white truncate">
                  Quick Assign Role
                </h2>
                <p className="text-[11px] font-semibold text-blue-100 mt-0.5">
                  Admin Access Control
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingUser(false)}
                aria-label="Close modal"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto no-scrollbar space-y-3.5">

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                <input
                  className="w-full pl-9 pr-3.5 py-3 rounded-[12px] bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  placeholder="Search registered student by name, ID or email..."
                  value={studentPickerSearch}
                  onChange={(e) => setStudentPickerSearch(e.target.value)}
                />
              </div>
              {studentPickerSearch.trim().length >= 3 && (
                <button
                  type="button"
                  onClick={handleCloudPickerSearch}
                  disabled={searchingCloudUser}
                  className="px-3 rounded-[12px] bg-[#EBF3FF] dark:bg-slate-800 border border-[#C8DCFB] dark:border-slate-700 text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {searchingCloudUser ? '...' : 'Find'}
                </button>
              )}
            </div>

            <div className="max-h-44 overflow-y-auto rounded-[14px] border border-[#DCE8FA] dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 divide-y divide-[#E2E8F0]/70 dark:divide-slate-800">
              {pickerMatches.length === 0 ? (
                <div className="text-center py-5 space-y-2">
                  <p className="text-[11px] font-bold text-[#64748B]">
                    No match in loaded slice.
                  </p>
                  {studentPickerSearch.trim().length >= 3 && hasMoreUsers && (
                    <button
                      type="button"
                      onClick={handleCloudPickerSearch}
                      disabled={searchingCloudUser}
                      className="px-3 py-1.5 rounded-lg bg-[#1A64F0] text-white text-[10.5px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {searchingCloudUser ? 'Searching...' : 'Search by Student ID / Email'}
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {pickerMatches.map((u) => {
                    const isPicked = selectedUserId === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelectedUserId(u.id)}
                        className={`w-full text-left px-3 py-2.5 transition-colors flex items-center justify-between gap-2 ${
                          isPicked
                            ? 'bg-[#EBF3FF] dark:bg-blue-500/20'
                            : 'hover:bg-[#F5F8FF] dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0F172A] dark:text-white truncate">
                            {u.fullName || 'Student'}
                          </p>
                          <p className="text-[10.5px] font-mono text-[#64748B] truncate">
                            ID: {u.studentId || 'Unassigned'} · {(u.roles || ['Student']).join(', ')}
                          </p>
                        </div>
                        {isPicked && <CheckCircle size={15} className="text-[#1A64F0] shrink-0" />}
                      </button>
                    );
                  })}
                  {hasMoreUsers && (
                    <button
                      type="button"
                      onClick={handleLoadMorePickerUsers}
                      disabled={loadingMoreUsers}
                      className="w-full py-2 text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] hover:bg-[#F5F8FF] dark:hover:bg-slate-800/50 cursor-pointer disabled:opacity-50"
                    >
                      {loadingMoreUsers ? 'Loading...' : 'Load more students...'}
                    </button>
                  )}
                </>
              )}
            </div>

            <div>
              <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider ml-1 mb-1.5 block">
                Assign Role
              </label>
              <select
                className="w-full p-3 rounded-[12px] bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as UserRole)}
              >
                <option value="Student">Student (Reset all special roles)</option>
                <option value="CR">CR (Add Class Representative)</option>
                <option value="Club Leader">Club Leader (Add Club Leader)</option>
                <option value="Admin">Admin (Add System Admin)</option>
              </select>
              <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 mt-1.5 px-1">
                {selectedRole === 'Student'
                  ? 'Resets the selected user back to base Student role only.'
                  : `Adds ${selectedRole} while preserving existing special roles. Use "Manage Roles" to remove individual roles.`}
              </p>
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setIsAddingUser(false)}
                className="flex-1 py-3 bg-[#EDF3FC] dark:bg-slate-800 text-[#475569] dark:text-slate-200 rounded-[12px] font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleQuickAssignRole}
                disabled={!selectedUserId || assigning}
                className="flex-1 py-3 gradient-btn text-white rounded-[12px] font-bold text-xs disabled:opacity-50"
              >
                {assigning ? 'Updating...' : 'Save Role'}
              </button>
            </div>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  color,
}: {
  icon: any;
  label: string;
  value: string;
  color: string;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={prefersReduced ? undefined : { y: -3, scale: 1.016 }}
      transition={{ type: 'spring', stiffness: 360, damping: 26 }}
      className="clay-glass clay-hover p-4 rounded-[20px]"
    >
      <div className={`w-9 h-9 rounded-[11px] border clay-icon-well flex items-center justify-center mb-2.5 ${color}`}>
        {icon}
      </div>
      <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-0.5">{label}</p>
      <p className="text-xl font-extrabold text-[#0F172A] dark:text-slate-100 font-mono">{value}</p>
    </motion.div>
  );
}

function ActionItem({
  icon,
  label,
  subtitle,
  badge,
  onClick,
}: {
  icon: any;
  label: string;
  subtitle?: string;
  badge?: string;
  onClick?: () => void;
}) {
  const prefersReduced = useReducedMotion();
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={prefersReduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={prefersReduced ? undefined : { y: -2.5, scale: 1.008 }}
      whileTap={prefersReduced ? undefined : { scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 380, damping: 27 }}
      className="w-full text-left clay-glass clay-hover p-4 rounded-[18px] flex items-center justify-between gap-2.5 cursor-pointer group"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="w-10 h-10 bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 clay-icon-well rounded-[12px] flex items-center justify-center shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-extrabold text-[#0F172A] dark:text-slate-200 truncate">
              {label}
            </span>
            {badge && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[9.5px] font-extrabold shrink-0">
                {badge}
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <ChevronLeft className="text-slate-400 rotate-180 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" size={16} />
    </motion.button>
  );
}
