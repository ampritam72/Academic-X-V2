/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ChevronLeft,
  History,
  FileText,
  Copy,
  Check,
  Download,
  Trash2,
  BookOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  deleteDoc,
  doc,
} from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import { RecentActivitiesSkeleton } from '../components/SkeletonLoaders';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { showToast } from '../components/Toast';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import { buildGenericAcademicPDFBlob } from '../utils/pdfGenerator';
import { copyTextToClipboard } from '../utils/clipboard';

interface RecentActivitiesProps {
  onBack: () => void;
}

interface SavedNoteItem {
  id: string;
  label: string;
  detail: string;
  content: string;
  time: string;
}

export function RecentActivities({ onBack }: RecentActivitiesProps) {
  const { user } = useAuth();
  const [liveActivities, setLiveActivities] = useState<SavedNoteItem[]>([]);
  const [selectedNote, setSelectedNote] = useState<SavedNoteItem | null>(null);
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState<boolean>(!!user?.id);

  useEffect(() => {
    if (!user?.id) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    const q = query(
      collection(db, 'users', user.id, 'studyNotes'),
      orderBy('createdAt', 'desc'),
      limit(25)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) => {
          const data = docSnap.data();
          return {
            id: docSnap.id,
            label: data.type || 'AI Study Note',
            detail: data.title || 'Generated Note',
            content: data.content || 'No full note content was stored for this entry.',
            time: data.createdAt?.toDate ? data.createdAt.toDate().toLocaleDateString() : 'Just now',
          };
        });
        setLiveActivities(items);
        setIsLoading(false);
      },
      () => {
        setIsLoading(false);
      }
    );
  }, [user?.id]);

  const handleCopyNote = async (note: SavedNoteItem) => {
    const ok = await copyTextToClipboard(`${note.detail}\n\n${note.content}`);
    if (ok) {
      setCopied(true);
      showToast('Study note copied!', 'success');
      setTimeout(() => setCopied(false), 1800);
    } else {
      showToast('Could not copy study note.', 'error');
    }
  };

  const handleExportPdf = (note: SavedNoteItem) => {
    try {
      const pdf = new jsPDF('p', 'mm', 'a4');
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(14);
      pdf.setTextColor(8, 102, 245);
      pdf.text('ACADEMIC X — SAVED STUDY NOTE', 15, 18);
      pdf.setFontSize(11);
      pdf.setTextColor(15, 23, 42);
      const titleLines = pdf.splitTextToSize(note.detail, 180);
      pdf.text(titleLines, 15, 27);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(51, 65, 85);
      const bodyLines = pdf.splitTextToSize(note.content, 180);
      let y = 36 + titleLines.length * 5;
      for (const line of bodyLines) {
        if (y > 280) {
          pdf.addPage();
          y = 18;
        }
        pdf.text(line, 15, y);
        y += 5;
      }
      pdf.save(`${note.detail.replace(/[^a-z0-9]/gi, '_').slice(0, 32)}.pdf`);
      showToast('PDF downloaded!', 'success');
    } catch {
      showToast('Failed to export PDF', 'error');
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!user?.id) return;
    try {
      await deleteDoc(doc(db, 'users', user.id, 'studyNotes', noteId));
      if (selectedNote?.id === noteId) {
        setSelectedNote(null);
      }
      showToast('Saved note deleted', 'info');
    } catch {
      showToast('Failed to delete note', 'error');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors safe-bottom-scroll">
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => (selectedNote ? setSelectedNote(null) : onBack())}
            className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
            aria-label="Go back"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
              {selectedNote ? <BookOpen size={19} /> : <History size={19} />}
            </div>
            <div className="min-w-0">
              <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
                {selectedNote ? 'Study Note Reader' : 'Study Vault & Activities'}
              </h1>
              <p className="text-[11px] text-blue-100/90 font-medium mt-0.5 truncate">
                {selectedNote ? `${selectedNote.label} · ${selectedNote.time}` : 'Recent academic & AI records'}
              </p>
            </div>
          </div>
        </div>

        {selectedNote && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleCopyNote(selectedNote)}
              className="w-9 h-9 rounded-[11px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-95 transition-all cursor-pointer"
              title="Copy Note"
            >
              {copied ? <Check size={15} className="text-emerald-300" /> : <Copy size={15} />}
            </button>
            <SaveToDriveButton
              compact
              className="!bg-white/15 hover:!bg-white/25 !border-white/25 !text-white !shadow-none"
              getPayload={() => ({
                subfolder: 'Study Notes',
                fileName: `${selectedNote.detail.replace(/[^a-z0-9]+/gi, '_').slice(0, 36) || 'Study_Note'}.pdf`,
                mimeType: 'application/pdf',
                data: buildGenericAcademicPDFBlob(
                  selectedNote.detail,
                  `${selectedNote.label} (${selectedNote.time})`,
                  selectedNote.content
                ),
              })}
            />
            <button
              type="button"
              onClick={() => handleExportPdf(selectedNote)}
              className="w-9 h-9 rounded-[11px] bg-white hover:bg-[#EBF3FF] text-[#1A64F0] shadow-sm flex items-center justify-center active:scale-95 transition-all cursor-pointer"
              title="Download PDF"
            >
              <Download size={15} />
            </button>
          </div>
        )}
      </header>

      <div className="flex-1 p-5 space-y-3 overflow-y-auto no-scrollbar">
        <AnimatePresence mode="wait">
          {selectedNote ? (
            <motion.div
              key={`reader-${selectedNote.id}`}
              initial={{ opacity: 0, x: 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 16 }}
              className="space-y-4"
            >
              <div className="clay-glass rounded-[22px] p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#DCE8FA] dark:border-[#1E2E52]">
                  <div>
                    <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#D4E4FC] dark:border-[#1A64F0]/30 text-[10px] font-bold text-[#1A64F0] dark:text-[#60A5FA] mb-1.5">
                      {selectedNote.label}
                    </span>
                    <h2 className="text-[16px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                      {selectedNote.detail}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(selectedNote.id)}
                    className="p-2 rounded-[10px] text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors shrink-0"
                    aria-label="Delete note"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <div className="text-[13px] leading-relaxed text-[#334155] dark:text-slate-200">
                  <SafeMarkdown content={selectedNote.content} />
                </div>
              </div>
              <SaveToDriveButton
                className="w-full"
                label="Save Note PDF to Google Drive"
                getPayload={() => ({
                  subfolder: 'Study Notes',
                  fileName: `${selectedNote.detail.replace(/[^a-z0-9]+/gi, '_').slice(0, 36) || 'Study_Note'}.pdf`,
                  mimeType: 'application/pdf',
                  data: buildGenericAcademicPDFBlob(
                    selectedNote.detail,
                    `${selectedNote.label} (${selectedNote.time})`,
                    selectedNote.content
                  ),
                })}
              />
            </motion.div>
          ) : isLoading ? (
            <RecentActivitiesSkeleton count={5} />
          ) : liveActivities.length === 0 ? (
            <div className="clay-glass p-8 rounded-[22px] text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-[#1A64F0] clay-icon-well text-white flex items-center justify-center mx-auto">
                <History size={22} />
              </div>
              <h3 className="text-sm font-extrabold text-[#0F172A] dark:text-white">No Recorded Activities Yet</h3>
              <p className="text-xs text-[#64748B] dark:text-slate-400">
                Analyze slides or generate smart study notes to read, export, and manage your saved notes here.
              </p>
            </div>
          ) : (
            <motion.div
              key="list"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-3"
            >
              <div className="clay-glass-blue rounded-[22px] p-4 text-white flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100/85">
                    Cloud Study Vault
                  </p>
                  <h2 className="text-lg font-extrabold tracking-tight mt-0.5">
                    {liveActivities.length} Saved Study {liveActivities.length === 1 ? 'Note' : 'Notes'}
                  </h2>
                  <p className="text-[11px] text-blue-100/90 mt-0.5">
                    Tap any entry to read Markdown, export PDF, or sync to Drive.
                  </p>
                </div>
                <div className="w-11 h-11 rounded-[14px] bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
                  <BookOpen size={20} />
                </div>
              </div>
              {liveActivities.map((activity, idx) => (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.03 }}
                  key={activity.id}
                  onClick={() => setSelectedNote(activity)}
                  className="w-full text-left clay-glass clay-hover p-4 rounded-[20px] flex items-center gap-3.5"
                >
                  <div className="w-11 h-11 border border-[#8BB8FE] dark:border-[#2563EB] bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] text-white clay-icon-well rounded-[14px] flex items-center justify-center shrink-0">
                    <FileText size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-extrabold text-[#0F172A] dark:text-slate-100 text-sm tracking-tight truncate">
                        {activity.label}
                      </h4>
                      <span className="text-[10px] font-bold text-[#64748B] shrink-0">{activity.time}</span>
                    </div>
                    <p className="text-[#475569] dark:text-slate-400 text-xs font-medium truncate mt-0.5">
                      {activity.detail}
                    </p>
                  </div>
                </motion.button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
