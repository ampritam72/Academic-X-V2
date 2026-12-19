/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Briefcase, Send, Trash2, UserCheck, X } from 'lucide-react';
import type { Club, ClubApplication, UserProfile } from '../../types';
import { CLUB_APPLICATION_ROLES, validateClubApplicationInput } from '../../utils/clubUtils';
import { ModalPortal } from '../ModalPortal';
import { showToast } from '../Toast';

interface ClubApplicationModalProps {
  open: boolean;
  club: Club;
  user: UserProfile | null;
  existingApplication?: ClubApplication | null;
  onClose: () => void;
  onSubmit: (input: {
    preferredRole: string;
    skills: string;
    motivation: string;
    portfolioUrl: string;
  }) => Promise<void>;
  onWithdraw?: () => Promise<void>;
}

export function ClubApplicationModal({
  open,
  club,
  user,
  existingApplication,
  onClose,
  onSubmit,
  onWithdraw,
}: ClubApplicationModalProps) {
  const [preferredRole, setPreferredRole] = useState<string>(CLUB_APPLICATION_ROLES[0]);
  const [skills, setSkills] = useState('');
  const [motivation, setMotivation] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  const isEditing = Boolean(existingApplication && existingApplication.status === 'pending');

  useEffect(() => {
    if (!open) return;
    setConfirmWithdraw(false);
    if (existingApplication) {
      setPreferredRole(existingApplication.preferredRole || CLUB_APPLICATION_ROLES[0]);
      setSkills(existingApplication.skills || '');
      setMotivation(existingApplication.motivation || '');
      setPortfolioUrl(existingApplication.portfolioUrl || '');
    } else {
      setPreferredRole(CLUB_APPLICATION_ROLES[0]);
      setSkills('');
      setMotivation('');
      setPortfolioUrl('');
    }
  }, [open, existingApplication]);

  const handleSave = async () => {
    const err = validateClubApplicationInput({ preferredRole, motivation, portfolioUrl });
    if (err) {
      showToast(err, 'error');
      return;
    }
    setSaving(true);
    try {
      await onSubmit({
        preferredRole,
        skills,
        motivation,
        portfolioUrl,
      });
      onClose();
    } catch (e: any) {
      showToast(e?.message || 'Could not submit your application.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleWithdraw = async () => {
    if (!onWithdraw) return;
    if (!confirmWithdraw) {
      setConfirmWithdraw(true);
      setTimeout(() => setConfirmWithdraw(false), 4000);
      return;
    }
    setSaving(true);
    try {
      await onWithdraw();
      onClose();
    } catch (e: any) {
      showToast(e?.message || 'Could not withdraw application.', 'error');
    } finally {
      setSaving(false);
      setConfirmWithdraw(false);
    }
  };

  return (
    <ModalPortal>
      <AnimatePresence>
        {open && (
          <div
            onClick={() => !saving && onClose()}
            className="fixed inset-0 z-[115] flex items-center justify-center px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] bg-slate-950/65 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="ax-modal-card w-full max-w-md rounded-[24px] overflow-hidden flex flex-col max-h-[90dvh]"
            >
              {/* Header */}
              <div className="ax-brand-header px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Briefcase size={17} />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-extrabold tracking-tight leading-tight truncate">
                      {isEditing ? 'Update Club Application' : 'Apply to Join Team'}
                    </h2>
                    <p className="text-[11px] text-blue-100 truncate">{club.name}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white cursor-pointer"
                  aria-label="Close"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Body */}
              <div className="p-5 space-y-4 overflow-y-auto no-scrollbar">
                {/* Auto-filled Student Profile Strip */}
                {user && (
                  <div className="p-3 rounded-2xl bg-[#F5F8FF] dark:bg-[#0D162D] border border-[#DCE8FA] dark:border-[#1D3158] flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#1A64F0] text-white flex items-center justify-center font-extrabold text-xs shrink-0 overflow-hidden clay-icon-well">
                      {user.avatarUrl ? (
                        <img src={user.avatarUrl} alt={user.fullName} className="w-full h-full object-cover" />
                      ) : (
                        <UserCheck size={17} />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                        {user.fullName || 'Student'}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                        {[
                          user.studentId ? `ID ${user.studentId}` : '',
                          user.batch ? `Batch ${user.batch}` : '',
                          user.semester ? `Sem ${user.semester}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Varendra University Student'}
                      </p>
                    </div>
                  </div>
                )}

                {/* Preferred Role / Track */}
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Preferred Role / Track *
                  </label>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {CLUB_APPLICATION_ROLES.map((role) => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setPreferredRole(role)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                          preferredRole === role
                            ? 'bg-[#1A64F0] text-white shadow-sm'
                            : 'bg-[#EBF3FF] dark:bg-[#17264A] text-[#1A64F0] dark:text-[#60A5FA]'
                        }`}
                      >
                        {role}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Skills / Experience */}
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Skills / Tools (Optional)
                  </label>
                  <input
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                    placeholder="e.g. React, C++, Figma, Event Management, Public Speaking"
                    className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                  />
                </div>

                {/* Motivation */}
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    Why do you want to join? *
                  </label>
                  <textarea
                    value={motivation}
                    onChange={(e) => setMotivation(e.target.value)}
                    placeholder="Share your interest, goals, or how you'd like to contribute to the club..."
                    className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1 h-24"
                  />
                </div>

                {/* Portfolio / GitHub URL */}
                <div>
                  <label className="text-[10.5px] font-bold uppercase tracking-wider text-[#64748B] ml-1">
                    GitHub / Portfolio / LinkedIn (Optional)
                  </label>
                  <input
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://github.com/username"
                    className="w-full ax-input p-3 rounded-xl text-xs font-medium mt-1"
                  />
                </div>

                {isEditing && onWithdraw && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleWithdraw()}
                    className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      confirmWithdraw
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    <Trash2 size={13} />
                    <span>{confirmWithdraw ? 'Tap again to withdraw application' : 'Withdraw Application'}</span>
                  </button>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 border-t border-[#E6EEF9] dark:border-[#1D3158] flex gap-2.5 shrink-0 bg-white dark:bg-[#0F1B33]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={onClose}
                  className="flex-1 py-3 bg-[#EDF3FC] dark:bg-[#17264A] text-[#475569] dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSave()}
                  className="flex-1 py-3 gradient-btn rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Send size={13} />
                  <span>{saving ? 'Submitting...' : isEditing ? 'Save Changes' : 'Submit Application'}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </ModalPortal>
  );
}
