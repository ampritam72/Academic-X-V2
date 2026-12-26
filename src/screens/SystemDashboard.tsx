/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  ChevronLeft,
  MessageSquare,
  Database,
  Shield,
  FileText,
  RefreshCw,
  CheckCircle2,
  Lock,
} from 'lucide-react';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { setupSectionConfigs } from '../lib/chatService';
import { recordAuditLog, syncLegacyDirectoryRecords } from '../lib/roleService';
import { showToast } from '../components/Toast';
import firebaseConfig from '../../firebase-applet-config.json';

export type SystemPanel = 'menu' | 'sections' | 'database' | 'security' | 'audit';

interface SystemDashboardProps {
  onBack: () => void;
  initialPanel?: SystemPanel;
}

interface SectionConfigDoc {
  id: string;
  section?: string;
  batch?: string;
  semester?: string;
  minId?: string;
  maxId?: string;
}

interface AuditLogDoc {
  id: string;
  actorUid: string;
  actorName?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  details?: string;
  createdAt?: any;
}

export function SystemDashboard({ onBack, initialPanel = 'menu' }: SystemDashboardProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const [activePanel, setActivePanel] = useState<SystemPanel>(initialPanel);
  const [sectionConfigs, setSectionConfigs] = useState<SectionConfigDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDoc[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [isRunningAction, setIsRunningAction] = useState(false);

  const isAdmin = Boolean(user?.roles?.includes('Admin'));

  const loadSectionConfigs = async () => {
    setIsLoadingData(true);
    try {
      const snap = await getDocs(query(collection(db, 'sectionConfigs'), limit(50)));
      setSectionConfigs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    } catch (err) {
      console.error('Failed to load sectionConfigs:', err);
      showToast('Failed to inspect sectionConfigs collection.', 'error');
    } finally {
      setIsLoadingData(false);
    }
  };

  const loadAuditLogs = async () => {
    setIsLoadingData(true);
    try {
      const q = query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(50));
      const snap = await getDocs(q);
      setAuditLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })));
    } catch (err) {
      console.error('Failed to load auditLogs:', err);
      showToast('Could not load audit logs (check Admin rules deployment).', 'error');
    } finally {
      setIsLoadingData(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    if (activePanel === 'database' || activePanel === 'sections') {
      loadSectionConfigs();
    } else if (activePanel === 'audit') {
      loadAuditLogs();
    }
  }, [activePanel, isAdmin]);

  if (!isAdmin) {
    return (
      <div className="min-h-[100dvh] bg-transparent flex items-center justify-center p-6 safe-top safe-bottom text-center">
        <div className="clay-glass rounded-[24px] p-8 max-w-xs w-full">
          <div className="w-14 h-14 bg-rose-50 dark:bg-rose-500/10 rounded-[16px] flex items-center justify-center mx-auto mb-4 text-rose-500 border border-rose-200 dark:border-rose-500/20">
            <Lock size={26} />
          </div>
          <h2 className="text-lg font-extrabold text-[#0F172A] dark:text-white">Admin Only</h2>
          <p className="text-[#64748B] text-xs mt-1.5 font-medium">
            Infrastructure controls and audit logs are restricted to verified administrators.
          </p>
          <button
            onClick={onBack}
            className="mt-6 w-full py-3 bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white rounded-[12px] font-bold text-xs uppercase tracking-wider shadow-md"
          >
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const handleSetupChatSections = async () => {
    if (!user?.id) return;
    setIsRunningAction(true);
    try {
      await setupSectionConfigs();
      await recordAuditLog({
        actorUid: user.id,
        actorName: user.fullName,
        action: 'setup_section_configs',
        targetType: 'sectionConfigs',
        targetId: 'batch_60',
        details: 'Initialized default section ID range configs via SystemDashboard',
      });
      await loadSectionConfigs();
      showToast('Section configurations initialized successfully.', 'success');
    } catch (err) {
      console.error(err);
      showToast('Failed to initialize section configurations.', 'error');
    } finally {
      setIsRunningAction(false);
    }
  };

  const handleSyncDirectory = async () => {
    if (!user?.id || isRunningAction) return;
    setIsRunningAction(true);
    try {
      let totalScanned = 0;
      let totalSynced = 0;
      let cursor: any = null;

      for (let round = 0; round < 5; round++) {
        const res = await syncLegacyDirectoryRecords(user.id, user.fullName, {
          cursor,
          pageSize: 90,
          maxPages: 20,
        });
        totalScanned += res.scannedUsers;
        totalSynced += res.profilesSynced;
        cursor = res.lastDoc;
        if (!res.hasMore || !cursor) break;
      }

      showToast(
        `Directory sync complete (${totalSynced} profile(s) backfilled across ${totalScanned} scanned).`,
        'success'
      );
    } catch (err) {
      console.error(err);
      showToast('Directory sync failed. Verify Firestore permissions.', 'error');
    } finally {
      setIsRunningAction(false);
    }
  };

  const actions: Array<{
    id: SystemPanel;
    name: string;
    icon: any;
    description: string;
  }> = [
    {
      id: 'sections',
      name: 'Setup Chat Sections',
      icon: MessageSquare,
      description: 'Initialize & inspect section ID ranges',
    },
    {
      id: 'database',
      name: 'Database Configuration',
      icon: Database,
      description: 'Inspect named Firestore instance & directory sync',
    },
    {
      id: 'security',
      name: 'Security Protocol',
      icon: Shield,
      description: 'Review RBAC rules, collections & deployment steps',
    },
    {
      id: 'audit',
      name: 'System Audit Logs',
      icon: FileText,
      description: 'Live immutable administrative action history',
    },
  ];

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center gap-3">
        <button
          type="button"
          onClick={() => (activePanel === 'menu' || activePanel === initialPanel ? onBack() : setActivePanel('menu'))}
          className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          aria-label="Go Back"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
            <Database size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
              {activePanel === 'menu'
                ? 'System Actions'
                : actions.find((a) => a.id === activePanel)?.name || 'System Actions'}
            </h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              Core Infrastructure Controls
            </p>
          </div>
        </div>
      </header>

      <div className="p-5">
        <AnimatePresence mode="wait">
          {activePanel === 'menu' && (
            <motion.div
              key="menu"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="space-y-3.5"
            >
              <div className="clay-glass-blue rounded-[22px] p-4.5 text-white flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100/85">
                    Admin Operations Console
                  </p>
                  <h2 className="text-[16px] font-extrabold tracking-tight mt-0.5">
                    Infrastructure &amp; RBAC Control
                  </h2>
                  <p className="text-[11px] text-blue-100/90 mt-0.5">
                    Manage section configs, directory backfill, security rules, and audit logs.
                  </p>
                </div>
                <div className="w-11 h-11 rounded-[14px] bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
                  <Shield size={20} />
                </div>
              </div>
              {actions.map((action, idx) => (
                <motion.button
                  key={action.id}
                  type="button"
                  initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={prefersReduced ? undefined : { y: -2.5, scale: 1.008 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.985 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 27, delay: prefersReduced ? 0 : idx * 0.04 }}
                  onClick={() => setActivePanel(action.id)}
                  className="w-full text-left flex items-center justify-between p-4.5 clay-glass clay-hover rounded-[20px] cursor-pointer group"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] border border-[#8BB8FE] dark:border-[#2563EB] clay-icon-well text-white rounded-[14px] flex items-center justify-center shrink-0">
                      <action.icon size={20} />
                    </div>
                    <div>
                      <p className="font-extrabold text-sm text-[#0F172A] dark:text-white">{action.name}</p>
                      <p className="text-xs text-[#64748B] dark:text-slate-400 font-medium">{action.description}</p>
                    </div>
                  </div>
                  <ChevronLeft className="text-slate-400 rotate-180 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" size={16} />
                </motion.button>
              ))}
            </motion.div>
          )}

          {activePanel === 'sections' && (
            <motion.div
              key="sections"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="space-y-4"
            >
              <div className="clay-glass p-5 rounded-[20px] space-y-3">
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-white">Section Mapping & Group Chat Configs</h2>
                <p className="text-xs text-[#64748B] dark:text-slate-400 leading-relaxed">
                  Section chat IDs follow <code className="font-mono text-[#1A64F0] dark:text-[#60A5FA]">group_sem_&lt;sem&gt;_sec_&lt;sec&gt;</code>. Initialize default Batch 60 range mappings or inspect current Firestore `sectionConfigs` entries below.
                </p>
                <motion.button
                  type="button"
                  whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.01 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.975 }}
                  onClick={handleSetupChatSections}
                  disabled={isRunningAction}
                  className="w-full py-3 rounded-[12px] gradient-btn text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw size={14} className={isRunningAction ? 'animate-spin' : ''} />
                  {isRunningAction ? 'Configuring...' : 'Initialize / Refresh Section Configs'}
                </motion.button>
              </div>

              <div className="clay-glass p-4 rounded-[20px] space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  Live SectionConfigs ({sectionConfigs.length})
                </p>
                {isLoadingData ? (
                  <p className="text-xs text-[#64748B] py-4 text-center">Loading Firestore configs...</p>
                ) : sectionConfigs.length === 0 ? (
                  <p className="text-xs text-[#64748B] py-4 text-center">No `sectionConfigs` documents found yet.</p>
                ) : (
                  sectionConfigs.map((cfg, idx) => (
                    <motion.div
                      key={cfg.id}
                      initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: prefersReduced ? 0 : Math.min(idx * 0.03, 0.2) }}
                      className="p-3 rounded-[12px] bg-[#F5F8FF] dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700 flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-extrabold text-[#0F172A] dark:text-white">
                          Batch {cfg.batch || '-'} • Sem {cfg.semester || '-'} • Sec {cfg.section || '-'}
                        </p>
                        <p className="text-[11px] text-[#64748B] font-mono">
                          ID Range: {cfg.minId || '?'} – {cfg.maxId || '?'}
                        </p>
                      </div>
                      <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
                    </motion.div>
                  ))
                )}
              </div>
            </motion.div>
          )}

          {activePanel === 'database' && (
            <motion.div
              key="database"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="space-y-4"
            >
              <div className="clay-glass p-5 rounded-[20px] space-y-2.5">
                <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-white">Connected Firestore Instance</h2>
                <div className="text-xs space-y-1.5 font-mono bg-[#F5F8FF] dark:bg-slate-800/60 p-3.5 rounded-[12px] border border-[#E2E8F0] dark:border-slate-700">
                  <p><span className="text-[#64748B] dark:text-slate-400">Project ID:</span> <span className="font-bold text-[#0F172A] dark:text-white">{firebaseConfig.projectId}</span></p>
                  <p><span className="text-[#64748B] dark:text-slate-400">Database ID:</span> <span className="font-bold text-[#1A64F0] dark:text-[#60A5FA]">{(firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId || '(default)'}</span></p>
                  <p><span className="text-[#64748B] dark:text-slate-400">Auth Domain:</span> <span className="text-[#0F172A] dark:text-white">{firebaseConfig.authDomain}</span></p>
                </div>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed">
                  Non-destructive backfill copies missing public directory cards into <code className="font-mono">/publicProfiles</code> without altering existing user records. Schema & composite index changes are deployed via Firebase CLI / Console.
                </p>
                <motion.button
                  type="button"
                  whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.01 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.975 }}
                  onClick={handleSyncDirectory}
                  disabled={isRunningAction}
                  className="w-full py-3 rounded-[12px] gradient-btn text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <RefreshCw size={14} className={isRunningAction ? 'animate-spin' : ''} />
                  {isRunningAction ? 'Syncing Directory...' : 'Sync Legacy Directory Profiles'}
                </motion.button>
              </div>
            </motion.div>
          )}

          {activePanel === 'security' && (
            <motion.div
              key="security"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="clay-glass p-5 rounded-[20px] space-y-3"
            >
              <h2 className="text-sm font-extrabold text-[#0F172A] dark:text-white">Active Security & RBAC Posture</h2>
              <ul className="space-y-2 text-xs text-[#475569] dark:text-slate-300 leading-relaxed">
                <li className="p-3 rounded-[12px] bg-[#F5F8FF] dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700">
                  <strong className="text-[#0F172A] dark:text-white">Authoritative Roles:</strong> Checked via <code className="font-mono">/admins/{'{uid}'}</code> and <code className="font-mono">/roleGrants/{'{uid}'}</code> (plus verified bootstrap owner accounts). Lifetime root admins cannot be demoted in the UI.
                </li>
                <li className="p-3 rounded-[12px] bg-[#F5F8FF] dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700">
                  <strong className="text-[#0F172A] dark:text-white">Uniqueness &amp; PII Isolation:</strong> Student ID uniqueness enforced at write time via <code className="font-mono">/studentIds/{'{studentId}'}</code>; emails stay restricted to private <code className="font-mono">/users</code> while peer lookup reads <code className="font-mono">/publicProfiles</code> via cursor pagination.
                </li>
                <li className="p-3 rounded-[12px] bg-[#F5F8FF] dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700">
                  <strong className="text-[#0F172A] dark:text-white">Immutable Audit &amp; Scaling:</strong> <code className="font-mono">/auditLogs</code> are append-only for Admins, and rate limiters support shared Upstash Redis via server env vars.
                </li>
              </ul>
            </motion.div>
          )}

          {activePanel === 'audit' && (
            <motion.div
              key="audit"
              initial={prefersReduced ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="space-y-3"
            >
              <div className="flex items-center justify-between px-1">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  Recent Admin Events ({auditLogs.length})
                </p>
                <motion.button
                  type="button"
                  whileHover={prefersReduced ? undefined : { scale: 1.04 }}
                  whileTap={prefersReduced ? undefined : { scale: 0.95 }}
                  onClick={loadAuditLogs}
                  disabled={isLoadingData}
                  className="text-xs font-bold text-[#1A64F0] dark:text-[#60A5FA] flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw size={12} className={isLoadingData ? 'animate-spin' : ''} /> Refresh
                </motion.button>
              </div>

              {isLoadingData ? (
                <div className="clay-glass p-6 rounded-[20px] text-center text-xs text-[#64748B]">
                  Loading audit history...
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="clay-glass p-6 rounded-[20px] text-center text-xs text-[#64748B]">
                  No administrative audit entries recorded yet.
                </div>
              ) : (
                auditLogs.map((log, idx) => (
                  <motion.div
                    key={log.id}
                    initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    whileHover={prefersReduced ? undefined : { y: -2 }}
                    transition={{ delay: prefersReduced ? 0 : Math.min(idx * 0.03, 0.22) }}
                    className="clay-glass clay-hover p-4 rounded-[18px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#1A64F0]/15 text-[#1A64F0] dark:text-[#60A5FA] text-[10px] font-extrabold uppercase">
                        {log.action}
                      </span>
                      <span className="text-[10px] font-mono text-[#64748B]">
                        {log.createdAt?.toDate ? log.createdAt.toDate().toLocaleString() : 'Pending timestamp'}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-[#0F172A] dark:text-white">
                      {log.actorName || log.actorUid} → {log.targetType || 'target'}/{log.targetId || '-'}
                    </p>
                    {log.details && (
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400">{log.details}</p>
                    )}
                  </motion.div>
                ))
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
