/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ModalPortal } from '../components/ModalPortal';
import {
  ChevronLeft,
  Search,
  Shield,
  Users,
  Check,
  X,
  RefreshCw,
  UserCheck,
  Lock,
} from 'lucide-react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import { UserProfile, UserRole } from '../types';
import { showToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import {
  assignUserRolesAtomically,
  fetchRoleGrantsMap,
  fetchTotalUsersCount,
  fetchUsersDirectoryPage,
  isProtectedLifetimeAdminEmail,
  searchUsersForAdmin,
} from '../lib/roleService';

interface ManageRolesProps {
  onBack: () => void;
}

type RoleFilter = 'All' | 'Admin' | 'CR' | 'Club Leader' | 'Student';
const ASSIGNABLE_ELEVATED: UserRole[] = ['CR', 'Club Leader', 'Admin'];
const PAGE_SIZE = 50;

export function ManageRoles({ onBack }: ManageRolesProps) {
  const { user: currentUser } = useAuth();
  const isAdmin = Boolean(currentUser?.roles?.includes('Admin'));

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchingCloud, setSearchingCloud] = useState(false);
  const [roleGrantsMap, setRoleGrantsMap] = useState<Record<string, UserRole[]>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RoleFilter>('All');

  // Role edit sheet
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [draftRoles, setDraftRoles] = useState<UserRole[]>(['Student']);
  const [saving, setSaving] = useState(false);

  const mergeUsers = (prev: UserProfile[], incoming: UserProfile[]) => {
    const byId = new Map<string, UserProfile>();
    prev.forEach((u) => byId.set(u.id, u));
    incoming.forEach((u) => byId.set(u.id, u));
    return Array.from(byId.values()).sort((a, b) =>
      (a.fullName || '').localeCompare(b.fullName || '')
    );
  };

  const loadDirectory = async () => {
    setLoading(true);
    try {
      const [pageRes, grantsRes, exactCount] = await Promise.all([
        fetchUsersDirectoryPage({ pageSize: PAGE_SIZE }),
        fetchRoleGrantsMap(),
        fetchTotalUsersCount(),
      ]);

      setUsers(
        [...pageRes.users].sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
      );
      setLastDoc(pageRes.lastDoc);
      setHasMore(pageRes.hasMore);
      setRoleGrantsMap(grantsRes.grantsByUid);
      setTotalCount(exactCount);
    } catch (err) {
      console.error('Failed to load users for role management:', err);
      showToast('Failed to load student directory.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (!hasMore || !lastDoc || loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = await fetchUsersDirectoryPage({ cursor: lastDoc, pageSize: PAGE_SIZE });
      setUsers((prev) => mergeUsers(prev, nextPage.users));
      setLastDoc(nextPage.lastDoc);
      setHasMore(nextPage.hasMore);
    } catch (err) {
      console.error('Failed to load more users:', err);
      showToast('Could not load next page of users.', 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleCloudSearch = async () => {
    const q = search.trim();
    if (!q || searchingCloud) return;
    setSearchingCloud(true);
    try {
      const found = await searchUsersForAdmin(q);
      if (found.length === 0) {
        showToast('No exact Student ID or Email match found in cloud directory.', 'info');
      } else {
        setUsers((prev) => mergeUsers(prev, found));
        showToast(`Loaded ${found.length} matching account(s).`, 'success');
      }
    } catch (err) {
      console.error('Cloud directory lookup error:', err);
      showToast('Cloud lookup failed.', 'error');
    } finally {
      setSearchingCloud(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    loadDirectory();
  }, [isAdmin]);

  const getEffectiveRoles = (u: UserProfile): UserRole[] => {
    const base =
      roleGrantsMap[u.id] && roleGrantsMap[u.id].length > 0
        ? roleGrantsMap[u.id]
        : u.roles && u.roles.length > 0
        ? u.roles
        : (['Student'] as UserRole[]);
    if (isProtectedLifetimeAdminEmail(u.email) && !base.includes('Admin')) {
      return ['Admin', ...base.filter((r) => r !== 'Student')];
    }
    return base;
  };

  const currentAdminCount = useMemo(
    () => users.filter((u) => getEffectiveRoles(u).includes('Admin')).length,
    [users, roleGrantsMap]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const eff = getEffectiveRoles(u);
      const matchesFilter =
        filter === 'All' ||
        (filter === 'Student'
          ? eff.every((r) => r === 'Student')
          : eff.includes(filter));
      if (!matchesFilter) return false;
      if (!q) return true;
      return `${u.fullName || ''} ${u.studentId || ''} ${u.email || ''} ${u.semester || ''} ${u.section || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [users, roleGrantsMap, search, filter]);

  const editingIsLifetimeAdmin = Boolean(
    editingUser && isProtectedLifetimeAdminEmail(editingUser.email)
  );

  const openEditor = (target: UserProfile) => {
    setEditingUser(target);
    setDraftRoles(getEffectiveRoles(target));
  };

  const toggleElevatedRole = (role: UserRole) => {
    if (role === 'Admin' && editingIsLifetimeAdmin) {
      showToast('Lifetime root Admin access cannot be removed.', 'info');
      return;
    }
    setDraftRoles((prev) => {
      const has = prev.includes(role);
      const withoutStudent = prev.filter((r) => r !== 'Student');
      if (has) {
        const next = withoutStudent.filter((r) => r !== role);
        return next.length > 0 ? next : ['Student'];
      }
      return Array.from(new Set([...withoutStudent, role]));
    });
  };

  const resetToStudentOnly = () => {
    if (editingIsLifetimeAdmin) {
      showToast('Lifetime root Admin cannot be demoted to Student.', 'info');
      return;
    }
    setDraftRoles(['Student']);
  };

  const handleSaveRoles = async () => {
    if (!currentUser?.id || !editingUser || saving) return;

    const currentlyAdmin = getEffectiveRoles(editingUser).includes('Admin');
    const willBeAdmin = draftRoles.includes('Admin');

    if (currentlyAdmin && !willBeAdmin) {
      if (editingIsLifetimeAdmin) {
        showToast('Lifetime root Admin access is protected and cannot be revoked.', 'error');
        return;
      }
      if (editingUser.id === currentUser.id) {
        showToast('You cannot remove Admin access from your own active account.', 'error');
        return;
      }
      if (currentAdminCount <= 1) {
        showToast('Last remaining Admin protection: at least one Admin must remain.', 'error');
        return;
      }
    }

    setSaving(true);
    try {
      await assignUserRolesAtomically({
        targetUid: editingUser.id,
        targetEmail: editingUser.email,
        studentId: editingUser.studentId || '',
        fullName: editingUser.fullName || 'Student',
        roles: draftRoles,
        actorUid: currentUser.id,
        actorName: currentUser.fullName,
      });
      showToast(`Updated roles for ${editingUser.fullName}`, 'success');
      setEditingUser(null);
      await loadDirectory();
    } catch (err: any) {
      console.error('Assign roles error:', err);
      showToast(err?.message || 'Failed to save role assignment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const roleBadgeClass = (role: UserRole) => {
    if (role === 'Admin')
      return 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25';
    if (role === 'CR')
      return 'bg-blue-500/12 text-[#1A64F0] dark:text-[#60A5FA] border-blue-500/25';
    if (role === 'Club Leader')
      return 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#134AC0] dark:text-[#93C5FD] border-[#C8DCFB] dark:border-[#1A64F0]/35';
    return 'bg-slate-500/10 text-[#64748B] dark:text-slate-400 border-slate-300/60 dark:border-slate-700';
  };

  if (!isAdmin) {
    return (
      <div className="min-h-[100dvh] bg-transparent flex flex-col items-center justify-center p-6 text-center">
        <div className="clay-glass rounded-[24px] p-6 max-w-[340px] space-y-3">
          <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white">Access Restricted</h2>
          <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-400">
            Only administrators can manage user roles.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="w-full h-11 rounded-xl bg-[#1A64F0] text-white text-[13px] font-bold cursor-pointer"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Go back"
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
                Users &amp; Roles
              </h1>
              <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
                {totalCount ?? users.length} Registered · Multi-Role RBAC
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={loadDirectory}
          disabled={loading}
          className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center shrink-0 active:scale-90 transition-all cursor-pointer"
          title="Refresh users"
        >
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </header>

      <div className="p-5 space-y-3.5">
        {/* Search */}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && search.trim()) {
                  void handleCloudSearch();
                }
              }}
              placeholder="Search Name, Student ID, Email..."
              className="w-full h-11 pl-10 pr-4 rounded-[14px] bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
          </div>
          {search.trim().length >= 3 && (
            <button
              type="button"
              onClick={handleCloudSearch}
              disabled={searchingCloud}
              className="px-3.5 h-11 rounded-[14px] bg-[#EBF3FF] dark:bg-[#17264A] border border-[#C8DCFB] dark:border-[#243B6E] text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-extrabold shrink-0 cursor-pointer disabled:opacity-50"
            >
              {searchingCloud ? 'Searching...' : 'Cloud Find'}
            </button>
          )}
        </div>

        {/* Role Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(['All', 'Admin', 'CR', 'Club Leader', 'Student'] as RoleFilter[]).map((rf) => (
            <button
              key={rf}
              type="button"
              onClick={() => setFilter(rf)}
              className={`px-3.5 py-1.5 rounded-full text-[11px] font-extrabold shrink-0 border transition-all cursor-pointer ${
                filter === rf
                  ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] border-[#1A64F0] text-white shadow-[0_6px_14px_-4px_rgba(26,100,240,0.45)]'
                  : 'bg-white dark:bg-[#111B33] text-[#1A64F0] dark:text-[#60A5FA] border-[#8BB8FE] dark:border-[#2563EB]'
              }`}
            >
              {rf}
            </button>
          ))}
        </div>

        {/* Users List */}
        <div className="clay-glass rounded-[20px] p-2 divide-y divide-[#E2E8F0]/70 dark:divide-[#1E2E52]">
          {loading ? (
            <p className="text-xs font-bold text-[#64748B] text-center py-10">Loading student directory...</p>
          ) : filteredUsers.length === 0 ? (
            <div className="text-center py-10 space-y-2.5">
              <Users size={28} className="mx-auto text-[#94A3B8]" />
              <p className="text-xs font-bold text-[#64748B]">No matching users in loaded pages.</p>
              {search.trim().length >= 3 && hasMore && (
                <button
                  type="button"
                  onClick={handleCloudSearch}
                  disabled={searchingCloud}
                  className="px-4 py-2 rounded-xl bg-[#1A64F0] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  {searchingCloud ? 'Searching Cloud...' : 'Search by Exact Email / Student ID'}
                </button>
              )}
            </div>
          ) : (
            filteredUsers.map((u) => {
              const effRoles = getEffectiveRoles(u);
              const isSelf = u.id === currentUser?.id;
              const isLifetime = isProtectedLifetimeAdminEmail(u.email);
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2.5 p-3 hover:bg-[#F5F8FF]/60 dark:hover:bg-slate-800/40 rounded-[14px] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-extrabold text-[13px] text-[#0F172A] dark:text-white truncate">
                        {u.fullName || 'Unnamed Student'}
                      </p>
                      {isSelf && (
                        <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          YOU
                        </span>
                      )}
                      {isLifetime && (
                        <span className="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 inline-flex items-center gap-0.5">
                          <Lock size={9} /> LIFETIME
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#64748B] font-mono truncate">
                      ID: {u.studentId || 'Unassigned'}
                      {u.semester ? ` · ${u.semester} Sem` : ''}
                      {u.section ? ` (${u.section})` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {effRoles.map((r) => (
                        <span
                          key={r}
                          className={`text-[9.5px] font-extrabold px-2 py-0.5 rounded-md border ${roleBadgeClass(r)}`}
                        >
                          {r}
                        </span>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditor(u)}
                    className="px-3.5 py-2 rounded-[11px] bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white text-[11px] font-extrabold flex items-center gap-1 shrink-0 shadow-[0_4px_12px_-3px_rgba(26,100,240,0.4)] active:scale-95 transition-transform cursor-pointer"
                  >
                    <UserCheck size={13} /> Roles
                  </button>
                </div>
              );
            })
          )}
        </div>

        {hasMore && !loading && (
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="w-full py-3 rounded-[16px] clay-glass text-xs font-extrabold text-[#1A64F0] dark:text-[#60A5FA] border border-[#DCE8FA] dark:border-[#1E2E52] hover:bg-[#EBF3FF]/60 dark:hover:bg-[#17264A]/60 transition-colors cursor-pointer disabled:opacity-50"
          >
            {loadingMore
              ? 'Loading more students...'
              : `Load More Students (${users.length}${totalCount ? ` / ${totalCount}` : ''})`}
          </button>
        )}
      </div>

      {/* Multi-Role Assignment Sheet */}
      <ModalPortal>
        <AnimatePresence>
          {editingUser && (
            <div
              onClick={() => setEditingUser(null)}
              className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-5 safe-top safe-bottom"
            >
              <motion.div
                onClick={(e) => e.stopPropagation()}
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.94, opacity: 0 }}
                className="ax-modal-card w-full max-w-sm rounded-[24px] overflow-hidden"
              >
              <div className="ax-brand-header px-5 py-4 flex items-center justify-between gap-2 text-white">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Shield size={17} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[16px] font-extrabold text-white truncate">
                      Assign Roles
                    </h2>
                    <p className="text-[11px] font-medium text-blue-100/90 truncate">
                      {editingUser.fullName} · {editingUser.studentId || 'No ID'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-5 space-y-4">

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={resetToStudentOnly}
                  disabled={editingIsLifetimeAdmin}
                  className={`w-full p-3 rounded-xl border text-left flex items-center justify-between transition-all ${
                    draftRoles.length === 1 && draftRoles[0] === 'Student'
                      ? 'bg-[#EBF3FF] dark:bg-blue-500/15 border-[#1A64F0]'
                      : 'bg-[#F5F8FF] dark:bg-slate-800/70 border-[#DCE8FA] dark:border-slate-700'
                  } ${editingIsLifetimeAdmin ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div>
                    <p className="text-xs font-extrabold text-[#0F172A] dark:text-white">Standard Student</p>
                    <p className="text-[10.5px] text-[#64748B]">Default access with no elevated privileges</p>
                  </div>
                  {draftRoles.length === 1 && draftRoles[0] === 'Student' && (
                    <Check size={16} className="text-[#1A64F0]" />
                  )}
                </button>

                {ASSIGNABLE_ELEVATED.map((role) => {
                  const selected = draftRoles.includes(role);
                  const locked = role === 'Admin' && editingIsLifetimeAdmin;
                  const subtitle =
                    role === 'CR'
                      ? 'Post section notices, slides, assignments & approve exam papers'
                      : role === 'Club Leader'
                      ? 'Manage assigned club profile & publish campus events'
                      : locked
                      ? 'Protected Lifetime Root Admin (cannot be revoked)'
                      : 'Full system administration, banners, directory & RBAC control';
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => toggleElevatedRole(role)}
                      className={`w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all ${
                        selected
                          ? 'bg-[#EBF3FF] dark:bg-blue-500/15 border-[#1A64F0]'
                          : 'bg-[#F5F8FF] dark:bg-slate-800/70 border-[#DCE8FA] dark:border-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#0F172A] dark:text-white flex items-center gap-1.5">
                          {role === 'Admin' && <Shield size={13} className="text-rose-500" />}
                          {role}
                          {locked && <Lock size={11} className="text-rose-500" />}
                        </p>
                        <p className="text-[10.5px] text-[#64748B] leading-snug">{subtitle}</p>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#1A64F0] border-[#1A64F0] text-white'
                            : 'border-[#CBD5E1] dark:border-slate-600'
                        }`}
                      >
                        {selected && <Check size={13} />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="flex-1 py-3 rounded-xl bg-[#EDF3FC] dark:bg-slate-800 text-xs font-bold text-[#475569] dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveRoles}
                  disabled={saving}
                  className="flex-1 py-3 gradient-btn text-xs font-bold disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Roles'}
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
