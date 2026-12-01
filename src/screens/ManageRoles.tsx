/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ChevronLeft, Trash2 } from 'lucide-react';
import { useState, useEffect, useMemo } from 'react';
import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UserProfile, UserRole } from '../types';
import { showToast } from '../components/Toast';
import { useAuth } from '../context/AuthContext';
import { assignUserRolesAtomically } from '../lib/roleService';

interface ManageRolesProps {
  onBack: () => void;
}

export function ManageRoles({ onBack }: ManageRolesProps) {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roleGrantsMap, setRoleGrantsMap] = useState<Record<string, UserRole[]>>({});
  const [pendingChanges, setPendingChanges] = useState<Record<string, UserRole>>({});
  const [confirmDemoteId, setConfirmDemoteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadRoleHolders = async () => {
    try {
      const [usersSnap, grantsSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'users'),
            where('roles', 'array-contains-any', ['Admin', 'CR', 'Club Leader']),
            limit(100)
          )
        ),
        getDocs(query(collection(db, 'roleGrants'), limit(100))),
      ]);
      setUsers(usersSnap.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() } as UserProfile)));
      const nextMap: Record<string, UserRole[]> = {};
      grantsSnap.docs.forEach((docSnap) => {
        const data = docSnap.data();
        if (Array.isArray(data.roles)) {
          nextMap[docSnap.id] = data.roles as UserRole[];
        }
      });
      setRoleGrantsMap(nextMap);
    } catch {
      // Ignore if offline or permissions disallow
    }
  };

  const isAdmin = Boolean(currentUser?.roles?.includes('Admin'));

  useEffect(() => {
    if (!isAdmin) return;
    loadRoleHolders();
  }, [isAdmin]);

  const getEffectiveRoles = (u: UserProfile): UserRole[] => {
    if (roleGrantsMap[u.id] && roleGrantsMap[u.id].length > 0) {
      return roleGrantsMap[u.id];
    }
    return u.roles && u.roles.length > 0 ? u.roles : ['Student'];
  };

  const elevatedUsers = useMemo(
    () =>
      users.filter((u) =>
        getEffectiveRoles(u).some((r) => r === 'Admin' || r === 'CR' || r === 'Club Leader')
      ),
    [users, roleGrantsMap]
  );

  const currentAdminCount = useMemo(
    () => users.filter((u) => getEffectiveRoles(u).includes('Admin')).length,
    [users, roleGrantsMap]
  );

  const handleRoleChange = (userId: string, newRole: UserRole) => {
    setPendingChanges((prev) => ({ ...prev, [userId]: newRole }));
  };

  const saveChanges = async () => {
    if (!currentUser?.id || saving) return;

    // Last Remaining Admin Protection
    let simulatedAdminCount = currentAdminCount;
    for (const [userId, newRole] of Object.entries(pendingChanges)) {
      const targetUser = users.find((u) => u.id === userId);
      if (!targetUser) continue;
      const currentlyAdmin = getEffectiveRoles(targetUser).includes('Admin');
      const willBeAdmin = newRole === 'Admin';
      if (currentlyAdmin && !willBeAdmin) {
        if (userId === currentUser.id) {
          showToast('You cannot demote your own active Admin account.', 'error');
          return;
        }
        simulatedAdminCount--;
      } else if (!currentlyAdmin && willBeAdmin) {
        simulatedAdminCount++;
      }
    }

    if (simulatedAdminCount < 1) {
      showToast('Last remaining Admin protection: at least one Admin must remain.', 'error');
      return;
    }

    setSaving(true);
    try {
      const entries = Object.entries(pendingChanges) as Array<[string, UserRole]>;
      const updatePromises = entries.map(([userId, role]) => {
        const target = users.find((u) => u.id === userId);
        return assignUserRolesAtomically({
          targetUid: userId,
          studentId: target?.studentId || '',
          fullName: target?.fullName || 'Student',
          roles: [role],
          actorUid: currentUser.id,
          actorName: currentUser.fullName,
        });
      });
      await Promise.all(updatePromises);
      setPendingChanges({});
      await loadRoleHolders();
      showToast('Role changes saved successfully!', 'success');
    } catch (err) {
      console.error('SaveChanges error', err);
      showToast('Failed to save changes.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deleteUserRole = async (userId: string) => {
    if (!currentUser?.id) return;
    const target = users.find((u) => u.id === userId);
    if (!target) return;

    const currentlyAdmin = getEffectiveRoles(target).includes('Admin');
    if (currentlyAdmin && userId === currentUser.id) {
      showToast('You cannot remove Admin access from your own account.', 'error');
      setConfirmDemoteId(null);
      return;
    }
    if (currentlyAdmin && currentAdminCount <= 1) {
      showToast('Last remaining Admin protection: cannot demote the only Admin.', 'error');
      setConfirmDemoteId(null);
      return;
    }

    try {
      await assignUserRolesAtomically({
        targetUid: userId,
        studentId: target.studentId || '',
        fullName: target.fullName || 'Student',
        roles: ['Student'],
        actorUid: currentUser.id,
        actorName: currentUser.fullName,
      });
      setConfirmDemoteId(null);
      await loadRoleHolders();
      showToast('User role reverted to Student.', 'success');
    } catch {
      showToast('Failed to update role.', 'error');
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-[100dvh] bg-transparent flex flex-col items-center justify-center p-6 text-center">
        <div className="clay-glass rounded-[24px] p-6 max-w-[340px] space-y-3">
          <h2 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white">Access Restricted</h2>
          <p className="text-[12.5px] font-medium text-[#64748B] dark:text-slate-400">
            Only administrators can manage elevated roles.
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
      <header className="px-5 safe-top-header clay-header flex items-center gap-3">
        <button
          onClick={onBack}
          className="w-10 h-10 bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well rounded-[14px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-transform"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex-1">
          <h1 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">Manage Roles</h1>
          <p className="text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA]">Elevated Access Control</p>
        </div>
        <button
          onClick={saveChanges}
          disabled={Object.keys(pendingChanges).length === 0 || saving}
          className="px-3.5 py-2 rounded-[12px] gradient-btn text-xs font-bold disabled:opacity-40"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </header>

      <div className="p-5">
        <div className="clay-glass rounded-[20px] p-2">
          {elevatedUsers.length === 0 ? (
            <p className="text-xs font-bold text-[#64748B] text-center py-8">No elevated role holders found.</p>
          ) : (
            elevatedUsers.map((u) => {
              const effRoles = getEffectiveRoles(u);
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between p-3.5 border-b last:border-0 border-[#E2E8F0]/70 dark:border-[#1E2E52] gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm text-[#0F172A] dark:text-white truncate">{u.fullName}</p>
                    <p className="text-[11px] text-[#64748B] font-mono">ID: {u.studentId || 'Unassigned'}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      className="text-xs bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 font-bold text-[#0F172A] dark:text-white rounded-[10px] px-2.5 py-1.5 outline-none"
                      value={pendingChanges[u.id] || effRoles[0] || 'Student'}
                      onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                    >
                      <option value="CR">CR</option>
                      <option value="Club Leader">Club Leader</option>
                      <option value="Admin">Admin</option>
                    </select>
                    {confirmDemoteId === u.id ? (
                      <button
                        onClick={() => deleteUserRole(u.id)}
                        className="px-2.5 py-1.5 rounded-[10px] bg-rose-500 text-white text-[10px] font-bold"
                      >
                        Confirm
                      </button>
                    ) : (
                      <button
                        onClick={() => setConfirmDemoteId(u.id)}
                        className="text-rose-500 p-2 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-[10px] transition-colors"
                        title="Revert to Student"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
