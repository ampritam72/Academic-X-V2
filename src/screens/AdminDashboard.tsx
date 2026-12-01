/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ChevronLeft, Shield, Users, Database, Settings, Search, MessageSquare, CheckCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { setupSectionConfigs } from '../lib/chatService';
import { assignUserRolesAtomically, recordAuditLog } from '../lib/roleService';
import { UserRole } from '../types';
import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, limit } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ManageRoles } from './ManageRoles';
import { SystemDashboard, SystemPanel } from './SystemDashboard';
import { showToast } from '../components/Toast';
import { AdminStatsSkeleton } from '../components/SkeletonLoaders';

interface AdminDashboardProps {
  onBack: () => void;
}

export function AdminDashboard({ onBack }: AdminDashboardProps) {
  const { user } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [isInitializingChats, setIsInitializingChats] = useState(false);
  const [chatSuccess, setChatSuccess] = useState(false);
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [showManageRoles, setShowManageRoles] = useState(false);
  const [systemPanel, setSystemPanel] = useState<SystemPanel | null>(null);
  const [newUser, setNewUser] = useState({ name: '', studentId: '', role: 'Student' });

  const loadUsers = async () => {
    try {
      const snapshot = await getDocs(query(collection(db, 'users'), limit(150)));
      setUsers(snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })));
    } catch {
      // Ignore transient errors
    } finally {
      setIsLoadingUsers(false);
    }
  };

  const isAdmin = Boolean(user?.roles?.includes('Admin'));

  useEffect(() => {
    if (!isAdmin) {
      setIsLoadingUsers(false);
      return;
    }
    loadUsers();
  }, [isAdmin]);

  if (showManageRoles) {
    return <ManageRoles onBack={() => setShowManageRoles(false)} />;
  }

  if (systemPanel) {
    return <SystemDashboard initialPanel={systemPanel} onBack={() => setSystemPanel(null)} />;
  }

  const handleAddUser = async () => {
    const cleanId = String(newUser.studentId).trim();
    if (!cleanId || !user?.id) return;

    try {
      const q = query(collection(db, 'users'), where('studentId', '==', cleanId), limit(1));
      const snap = await getDocs(q);

      if (snap.empty) {
        showToast('ID not found in user database. The student must register first.', 'error');
        return;
      }

      const userDoc = snap.docs[0];
      const userData = userDoc.data();
      const targetUid = userDoc.id;

      const adminCount = users.filter((u) => Array.isArray(u.roles) && u.roles.includes('Admin')).length;
      const targetCurrentlyAdmin = Array.isArray(userData.roles) && userData.roles.includes('Admin');
      if (targetCurrentlyAdmin && newUser.role !== 'Admin') {
        if (targetUid === user.id) {
          showToast('Cannot demote your own active Admin account.', 'error');
          return;
        }
        if (adminCount <= 1) {
          showToast('Last remaining Admin protection: at least one Admin must remain.', 'error');
          return;
        }
      }

      await assignUserRolesAtomically({
        targetUid,
        studentId: cleanId,
        fullName: userData.fullName || newUser.name || 'Student',
        roles: [newUser.role as UserRole],
        actorUid: user.id,
        actorName: user.fullName,
      });

      showToast(`Role "${newUser.role}" assigned to ${userData.fullName || newUser.name}`, 'success');
      setIsAddingUser(false);
      setNewUser({ name: '', studentId: '', role: 'Student' });
      await loadUsers();
    } catch (err) {
      console.error('AddUser error', err);
      showToast('Failed to process role assignment.', 'error');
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

  if (!user || !user.roles.includes('Admin')) {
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
            onClick={onBack}
            className="mt-6 w-full py-3 bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white rounded-[12px] font-bold text-xs uppercase tracking-wider shadow-md"
          >
            Return Home
          </button>
        </div>
      </div>
    );
  }

  const totalStudents = users.length;
  const elevatedRoleCount = users.filter((u) =>
    u.roles?.some((r: string) => ['Admin', 'CR', 'Club Leader'].includes(r))
  ).length;

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors safe-bottom-scroll">
      <header className="px-5 safe-top-header clay-header flex items-center gap-3.5">
        <button
          onClick={onBack}
          className="w-10 h-10 bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well rounded-[14px] flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] active:scale-90 transition-transform"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 clay-glass-blue rounded-[12px] flex items-center justify-center text-white">
            <Shield size={19} />
          </div>
          <div>
            <h1 className="text-[17px] font-extrabold text-[#0F172A] dark:text-white tracking-tight">Admin Terminal</h1>
            <p className="text-[11px] text-[#1A64F0] dark:text-[#60A5FA] font-semibold">System & Role Management</p>
          </div>
        </div>
      </header>

      <div className="p-5 space-y-5">
        {isLoadingUsers ? (
          <AdminStatsSkeleton />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3.5">
              <StatCard
                icon={<Users size={20} />}
                label="Total Students"
                value={totalStudents.toString()}
                color="text-[#1A64F0] bg-[#EBF3FF] border-[#DCE8FA]"
              />
              <StatCard
                icon={<Database size={20} />}
                label="Role Holders"
                value={elevatedRoleCount.toString()}
                color="text-indigo-600 bg-indigo-50 border-indigo-200"
              />
            </div>

        <section>
          <div className="flex items-center justify-between mb-3 px-1">
            <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider">User Management</h3>
            <div className="flex gap-2">
              <button
                onClick={() => setIsAddingUser(true)}
                className="text-[#1A64F0] dark:text-[#60A5FA] text-[11px] font-bold bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 px-3 py-1.5 rounded-[10px]"
              >
                Add User Role
              </button>
              <button
                onClick={() => setShowManageRoles(true)}
                className="text-white text-[11px] font-bold bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] px-3 py-1.5 rounded-[10px] shadow-sm"
              >
                Manage All
              </button>
            </div>
          </div>

          {isAddingUser && (
            <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-5 safe-top safe-bottom z-50">
              <div className="clay-glass p-6 rounded-[24px] w-full max-w-sm shadow-2xl max-h-[88dvh] overflow-y-auto">
                <h2 className="text-base font-extrabold text-[#0F172A] dark:text-white mb-4">Add User Role</h2>
                <input
                  className="w-full p-3.5 mb-1.5 rounded-[12px] bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  placeholder="Student ID (Compulsory)"
                  value={newUser.studentId}
                  onChange={(e) => {
                    const id = e.target.value;
                    const foundUser = users.find((u) => String(u.studentId).trim() === String(id).trim());
                    setNewUser({
                      ...newUser,
                      studentId: id,
                      name: foundUser ? foundUser.fullName : newUser.name || '',
                    });
                  }}
                  required
                />
                {newUser.studentId &&
                  !users.find((u) => String(u.studentId).trim() === String(newUser.studentId).trim()) && (
                    <p className="text-rose-500 text-[11px] mb-3 px-1 font-bold">⚠️ ID not found in Database 1</p>
                  )}
                <input
                  className="w-full p-3.5 mb-3.5 mt-2 rounded-[12px] bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                  placeholder="Full Name"
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                />
                <div className="mb-5">
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider ml-1 mb-1.5 block">
                    Assign Role
                  </label>
                  <select
                    className="w-full p-3.5 rounded-[12px] bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                    value={newUser.role}
                    onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  >
                    <option value="Student">Student</option>
                    <option value="CR">CR</option>
                    <option value="Club Leader">Club Leader</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>
                <div className="flex gap-2.5">
                  <button
                    onClick={() => setIsAddingUser(false)}
                    className="flex-1 py-3 bg-[#EDF3FC] dark:bg-slate-800 text-[#475569] dark:text-slate-200 rounded-[12px] font-bold text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleAddUser}
                    disabled={!newUser.studentId}
                    className="flex-1 py-3 bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white rounded-[12px] font-bold text-xs disabled:opacity-50 shadow-md"
                  >
                    {users.find((u) => String(u.studentId).trim() === String(newUser.studentId).trim())
                      ? 'Update Role'
                      : 'Create & Assign'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="clay-glass rounded-[20px] p-2 overflow-hidden">
            {users
              .filter((u) => u.roles?.some((r: string) => ['Admin', 'CR', 'Club Leader', 'Faculty'].includes(r)))
              .map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between p-3.5 hover:bg-[#F5F8FF] dark:hover:bg-slate-800/50 rounded-[14px] transition-colors border-b last:border-0 border-[#E2E8F0]/70 dark:border-[#1E2E52]"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] rounded-full flex items-center justify-center font-extrabold text-[#1A64F0] text-xs">
                      {u.fullName?.[0] || 'U'}
                    </div>
                    <div>
                      <p className="text-sm font-extrabold text-[#0F172A] dark:text-slate-100">{u.fullName}</p>
                      <p className="text-[11px] text-[#64748B] font-semibold mt-0.5">
                        ID: {u.studentId || 'N/A'} • <span className="text-[#1A64F0]">{u.roles?.[0] || 'Student'}</span>
                      </p>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </section>
          </>
        )}

        <section>
          <h3 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider px-1 mb-3">System Actions</h3>
          <div className="grid grid-cols-1 gap-2.5">
            <button
              onClick={handleSetupChats}
              disabled={isInitializingChats}
              className="w-full clay-glass clay-hover p-4 rounded-[18px] flex items-center justify-between"
            >
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] flex items-center justify-center">
                  {chatSuccess ? (
                    <CheckCircle className="text-emerald-500" size={18} />
                  ) : (
                    <MessageSquare className="text-[#1A64F0]" size={18} />
                  )}
                </div>
                <span className="text-xs font-extrabold text-[#0F172A] dark:text-slate-200">
                  {isInitializingChats ? 'Configuring...' : chatSuccess ? 'Configs Active' : 'Setup Chat Sections'}
                </span>
              </div>
              <ChevronLeft className="text-slate-400 rotate-180" size={16} />
            </button>
            <ActionItem
              icon={<Settings className="text-[#1A64F0]" size={18} />}
              label="Database Configuration"
              onClick={() => setSystemPanel('database')}
            />
            <ActionItem
              icon={<Shield className="text-emerald-500" size={18} />}
              label="Security Protocol"
              onClick={() => setSystemPanel('security')}
            />
            <ActionItem
              icon={<Search className="text-indigo-500" size={18} />}
              label="System Audit Logs"
              onClick={() => setSystemPanel('audit')}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, color }: { icon: any; label: string; value: string; color: string }) {
  return (
    <div className="clay-glass clay-hover p-4.5 rounded-[20px]">
      <div className={`w-10 h-10 rounded-[12px] border clay-icon-well flex items-center justify-center mb-3 ${color}`}>{icon}</div>
      <p className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider mb-0.5">{label}</p>
      <p className="text-xl font-extrabold text-[#0F172A] dark:text-slate-100 font-mono">{value}</p>
    </div>
  );
}

function ActionItem({ icon, label, onClick }: { icon: any; label: string; onClick?: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full clay-glass clay-hover p-4 rounded-[18px] flex items-center justify-between"
    >
      <div className="flex items-center gap-3.5">
        <div className="w-10 h-10 bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 clay-icon-well rounded-[12px] flex items-center justify-center">
          {icon}
        </div>
        <span className="text-xs font-extrabold text-[#0F172A] dark:text-slate-200">{label}</span>
      </div>
      <ChevronLeft className="text-slate-400 rotate-180" size={16} />
    </button>
  );
}
