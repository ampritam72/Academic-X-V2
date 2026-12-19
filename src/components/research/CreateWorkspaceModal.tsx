/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useState } from 'react';
import { motion } from 'motion/react';
import { X, FolderPlus, Sparkles, Check } from 'lucide-react';
import { ModalPortal } from '../ModalPortal';
import { TapRippleButton } from '../InteractivePrimitives';
import {
  RESEARCH_PROJECT_TYPE_LABELS,
  RESEARCH_TEMPLATES,
  type ResearchProjectType,
  type ResearchTemplateId,
} from '../../types/research';

interface CreateWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (payload: {
    title: string;
    type: ResearchProjectType;
    template: ResearchTemplateId;
    supervisor: string;
    year: string;
    abstract: string;
    objectives: string;
  }) => void;
}

const SUPERVISOR_SUGGESTIONS = [
  'Prof. Dr. Md. Khademul Islam Molla',
  'Dr. Md. Rashedul Islam',
  'Md. Repon Islam',
  'Mst. Jannatul Ferdous',
  'Md. Sabbir Hossain',
];

export function CreateWorkspaceModal({
  isOpen,
  onClose,
  onCreate,
}: CreateWorkspaceModalProps) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState<ResearchProjectType>('thesis');
  const [template, setTemplate] = useState<ResearchTemplateId>('ml_ai');
  const [supervisor, setSupervisor] = useState('');
  const [year, setYear] = useState(() => String(new Date().getFullYear()));
  const [abstract, setAbstract] = useState('');
  const [objectives, setObjectives] = useState('');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a project or thesis title.');
      return;
    }
    setError('');
    onCreate({
      title: title.trim(),
      type,
      template,
      supervisor: supervisor.trim(),
      year: year.trim() || String(new Date().getFullYear()),
      abstract: abstract.trim(),
      objectives: objectives.trim(),
    });
    setTitle('');
    setSupervisor('');
    setAbstract('');
    setObjectives('');
    onClose();
  };

  return (
    <ModalPortal>
      <div
        className="fixed inset-0 z-[80] bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-[440px] max-h-[90dvh] bg-white dark:bg-[#0D162E] rounded-t-[26px] sm:rounded-[26px] border border-[#DCE8FA] dark:border-[#1E2E52] shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Brand Header */}
          <div className="px-5 py-4 ax-brand-header text-white flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-[11px] bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                <FolderPlus size={18} />
              </div>
              <div className="min-w-0">
                <h2 className="text-[16px] font-extrabold leading-tight truncate">
                  New Research Workspace
                </h2>
                <p className="text-[11px] font-medium text-blue-100/90 truncate">
                  Auto-creates 9 organized Google Drive folders
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-9 h-9 rounded-[11px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white cursor-pointer shrink-0"
            >
              <X size={17} />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto no-scrollbar p-5 space-y-4">
            {error && (
              <div className="px-3.5 py-2.5 rounded-[12px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                {error}
              </div>
            )}

            {/* Template Selector */}
            <div className="space-y-2">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Workspace Template
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(Object.keys(RESEARCH_TEMPLATES) as ResearchTemplateId[]).map((tplId) => {
                  const tpl = RESEARCH_TEMPLATES[tplId];
                  const selected = template === tplId;
                  return (
                    <button
                      key={tplId}
                      type="button"
                      onClick={() => setTemplate(tplId)}
                      className={`p-3 rounded-[14px] border text-left flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        selected
                          ? 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border-[#1A64F0] text-[#0F172A] dark:text-white'
                          : 'bg-[#F8FAFF] dark:bg-[#111B33] border-[#DCE8FA] dark:border-[#1E2E52] text-[#334155] dark:text-slate-300'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-extrabold truncate">{tpl.label}</p>
                        <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 truncate mt-0.5">
                          {tpl.shortDesc}
                        </p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                          selected
                            ? 'bg-[#1A64F0] border-[#1A64F0] text-white'
                            : 'border-[#CBD5E1] dark:border-slate-600'
                        }`}
                      >
                        {selected && <Check size={12} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Type & Year */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2 space-y-1.5">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Project Type
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as ResearchProjectType)}
                  className="w-full h-11 px-3 rounded-[12px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[13px] font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                >
                  {(Object.keys(RESEARCH_PROJECT_TYPE_LABELS) as ResearchProjectType[]).map((k) => (
                    <option key={k} value={k}>
                      {RESEARCH_PROJECT_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                  Year
                </label>
                <input
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  maxLength={4}
                  placeholder="2026"
                  className="w-full h-11 px-3 rounded-[12px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[13px] font-bold font-mono text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                />
              </div>
            </div>

            {/* Title */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Project / Thesis Title *
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Machine Learning Based Disease Prediction"
                className="w-full h-11 px-3.5 rounded-[12px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[13px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
            </div>

            {/* Supervisor */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Supervisor Name
              </label>
              <input
                value={supervisor}
                onChange={(e) => setSupervisor(e.target.value)}
                placeholder="Select below or type faculty name"
                className="w-full h-11 px-3.5 rounded-[12px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[13px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
                {SUPERVISOR_SUGGESTIONS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setSupervisor(name)}
                    className="px-2.5 py-1 rounded-full bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border border-[#D4E4FC] dark:border-[#3B82F6]/30 text-[10.5px] font-bold text-[#1A64F0] dark:text-[#93C5FD] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {name.replace(/^Prof\.\s*|^Dr\.\s*/g, '')}
                  </button>
                ))}
              </div>
            </div>

            {/* Abstract & Objectives */}
            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Short Abstract (Optional)
              </label>
              <textarea
                rows={2}
                value={abstract}
                onChange={(e) => setAbstract(e.target.value)}
                placeholder="Brief problem statement & goal..."
                className="w-full p-3 rounded-[12px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] resize-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Key Objectives (Optional)
              </label>
              <textarea
                rows={2}
                value={objectives}
                onChange={(e) => setObjectives(e.target.value)}
                placeholder="1. Build dataset  2. Compare models..."
                className="w-full p-3 rounded-[12px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0] resize-none"
              />
            </div>

            <div className="pt-1 pb-[env(safe-area-inset-bottom,0px)]">
              <TapRippleButton
                type="submit"
                className="w-full h-12 rounded-[14px] gradient-btn text-[13.5px] font-extrabold flex items-center justify-center gap-2"
              >
                <Sparkles size={16} />
                Create Workspace
              </TapRippleButton>
            </div>
          </form>
        </motion.div>
      </div>
    </ModalPortal>
  );
}
