/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, PenLine, Download, Plus, Trash2, Briefcase, GraduationCap, Code2, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { jsPDF } from 'jspdf';
import { showToast } from '../components/Toast';
import { saveJsPdfDoc } from '../utils/fileDownloader';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';

interface ResumeBuilderProps {
  onBack: () => void;
}

interface ResumeProject {
  title: string;
  tech: string;
  description: string;
}

interface ResumeProfileState {
  fullName: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  github: string;
  linkedin: string;
  university: string;
  degree: string;
  cgpa: string;
  batch: string;
  summary: string;
  skills: string;
}

interface SavedResumeDraft {
  profile: Partial<ResumeProfileState>;
  projects: ResumeProject[];
  updatedAt?: number;
}

export function ResumeBuilder({ onBack }: ResumeBuilderProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const storageKey = `academicx_resume_draft_v1_${user?.id || 'guest'}`;

  const buildDefaultProfile = useCallback((): ResumeProfileState => ({
    fullName: user?.fullName || '',
    title: 'Computer Science & Engineering Student',
    email: user?.email || '',
    phone: '',
    location: 'Rajshahi, Bangladesh',
    github: '',
    linkedin: '',
    university: 'Varendra University',
    degree: `B.Sc. in Computer Science & Engineering${user?.semester ? ` (${user.semester} Semester)` : ''}`,
    cgpa: user?.cgpa && user.cgpa > 0 ? String(user.cgpa) : '',
    batch: user?.batch || '',
    summary: '',
    skills: '',
  }), [user?.fullName, user?.email, user?.semester, user?.cgpa, user?.batch]);

  const readDraft = useCallback((key: string): SavedResumeDraft | null => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return parsed as SavedResumeDraft;
      }
    } catch {
      // ignore corrupted storage
    }
    return null;
  }, []);

  const [profile, setProfile] = useState<ResumeProfileState>(() => {
    const defaults = buildDefaultProfile();
    const saved = readDraft(storageKey);
    if (saved?.profile && typeof saved.profile === 'object') {
      return { ...defaults, ...saved.profile };
    }
    return defaults;
  });

  const [projects, setProjects] = useState<ResumeProject[]>(() => {
    const saved = readDraft(storageKey);
    if (Array.isArray(saved?.projects) && saved.projects.length > 0) {
      return saved.projects.map((p) => ({
        title: String(p?.title || ''),
        tech: String(p?.tech || ''),
        description: String(p?.description || ''),
      }));
    }
    return [{ title: '', tech: '', description: '' }];
  });

  // Re-hydrate ONLY if signed-in account changes (do not wipe unsaved edits on background user profile updates)
  useEffect(() => {
    const defaults = buildDefaultProfile();
    const saved = readDraft(storageKey);
    if (saved) {
      setProfile({ ...defaults, ...(saved.profile || {}) });
      if (Array.isArray(saved.projects) && saved.projects.length > 0) {
        setProjects(
          saved.projects.map((p) => ({
            title: String(p?.title || ''),
            tech: String(p?.tech || ''),
            description: String(p?.description || ''),
          }))
        );
      } else {
        setProjects([{ title: '', tech: '', description: '' }]);
      }
      setHasSavedDraft(true);
    } else {
      setProfile(defaults);
      setProjects([{ title: '', tech: '', description: '' }]);
      setHasSavedDraft(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  // Auto-save resume draft to localStorage on every edit
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const payload: SavedResumeDraft = {
          profile,
          projects,
          updatedAt: Date.now(),
        };
        localStorage.setItem(storageKey, JSON.stringify(payload));
        setHasSavedDraft(true);
      } catch {
        // ignore storage quota/privacy restrictions
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [profile, projects, storageKey]);

  const handleResetDraft = () => {
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
    setProfile(buildDefaultProfile());
    setProjects([{ title: '', tech: '', description: '' }]);
    setHasSavedDraft(false);
    showToast('Resume draft reset to defaults.', 'info');
  };

  const handleAISummary = async () => {
    if (isGeneratingAI) return;
    if (!profile.fullName.trim() && !profile.skills.trim() && !projects.some((p) => p.title.trim())) {
      showToast('Enter your name, skills, or at least one project before polishing with AI.', 'error');
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsGeneratingAI(true);
    try {
      const { generateContent } = await import('../services/geminiService');
      const projectTitles = projects.map((p) => p.title.trim()).filter(Boolean).join(', ') || 'academic coursework projects';
      const prompt = `Write a crisp, high-impact 2-sentence ATS-friendly professional resume summary for a Computer Science student named ${profile.fullName || 'a CSE undergraduate'} with skills in ${profile.skills || 'software development and problem solving'} and projects including ${projectTitles}. Do not invent metrics or employers not mentioned. Return ONLY the summary text without quotes or markdown.`;
      const res = await generateContent(prompt, undefined, undefined, 'general', controller.signal);
      if (controller.signal.aborted) return;
      if (res) {
        setProfile((prev) => ({ ...prev, summary: res.trim() }));
        showToast('AI polished your professional summary!', 'success');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      console.error(err);
      showToast('Could not generate AI summary right now', 'error');
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setIsGeneratingAI(false);
    }
  };

  const addProject = () => {
    setProjects([...projects, { title: '', tech: '', description: '' }]);
  };

  const removeProject = (idx: number) => {
    if (projects.length <= 1) return;
    setProjects(projects.filter((_, i) => i !== idx));
  };

  const buildResumePdfDoc = (): jsPDF | null => {
    if (!profile.fullName.trim() || !profile.email.trim()) {
      showToast('Full Name and Email are required to export your resume.', 'error');
      return null;
    }

    try {
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageW = 210;
      const pageH = 297;
      let y = 20;

      const ensureSpace = (needed: number) => {
        if (y + needed > pageH - 18) {
          pdf.addPage();
          y = 20;
        }
      };

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(20);
      pdf.setTextColor(15, 23, 42);
      pdf.text(profile.fullName.trim().toUpperCase(), 18, y);
      y += 6.5;

      if (profile.title.trim()) {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(2, 132, 199);
        pdf.text(profile.title.trim(), 18, y);
        y += 5.5;
      }

      const contactParts = [profile.email.trim(), profile.phone.trim(), profile.location.trim(), profile.github.trim()].filter(Boolean);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9);
      pdf.setTextColor(71, 85, 105);
      const contactLines = pdf.splitTextToSize(contactParts.join('  |  '), pageW - 36);
      pdf.text(contactLines, 18, y);
      y += contactLines.length * 4.5 + 2;

      pdf.setDrawColor(203, 213, 225);
      pdf.line(18, y, pageW - 18, y);
      y += 7;

      if (profile.summary.trim()) {
        ensureSpace(22);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(15, 23, 42);
        pdf.text('PROFESSIONAL SUMMARY', 18, y);
        y += 5;

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(51, 65, 85);
        const sumLines = pdf.splitTextToSize(profile.summary.trim(), pageW - 36);
        sumLines.forEach((line: string) => {
          ensureSpace(6);
          pdf.text(line, 18, y);
          y += 4.8;
        });
        y += 4;
      }

      ensureSpace(20);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text('EDUCATION', 18, y);
      y += 5.5;

      pdf.setFontSize(10);
      pdf.text(profile.university || 'University', 18, y);
      if (profile.cgpa.trim()) {
        pdf.setFont('helvetica', 'bold');
        pdf.text(`CGPA: ${profile.cgpa.trim()} / 4.00`, pageW - 18, y, { align: 'right' });
      }
      y += 4.8;

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(71, 85, 105);
      const eduMeta = [profile.degree.trim(), profile.batch.trim() ? `Batch ${profile.batch.trim()}` : ''].filter(Boolean).join(' • ');
      pdf.text(eduMeta || 'Undergraduate', 18, y);
      y += 8;

      if (profile.skills.trim()) {
        ensureSpace(18);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(15, 23, 42);
        pdf.text('TECHNICAL SKILLS', 18, y);
        y += 5;

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(51, 65, 85);
        const skillLines = pdf.splitTextToSize(profile.skills.trim(), pageW - 36);
        skillLines.forEach((line: string) => {
          ensureSpace(6);
          pdf.text(line, 18, y);
          y += 4.8;
        });
        y += 5;
      }

      const validProjects = projects.filter((p) => p.title.trim());
      if (validProjects.length > 0) {
        ensureSpace(18);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(15, 23, 42);
        pdf.text('KEY ACADEMIC & SOFTWARE PROJECTS', 18, y);
        y += 6;

        validProjects.forEach((proj) => {
          ensureSpace(18);
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(10);
          pdf.setTextColor(15, 23, 42);
          const titleLines = pdf.splitTextToSize(proj.title.trim(), pageW - 95);
          pdf.text(titleLines, 18, y);

          if (proj.tech.trim()) {
            pdf.setFont('helvetica', 'italic');
            pdf.setFontSize(8.5);
            pdf.setTextColor(2, 132, 199);
            pdf.text(proj.tech.trim().slice(0, 48), pageW - 18, y, { align: 'right' });
          }
          y += Math.max(1, titleLines.length) * 4.8;

          if (proj.description.trim()) {
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(9.2);
            pdf.setTextColor(51, 65, 85);
            const descLines = pdf.splitTextToSize(proj.description.trim(), pageW - 36);
            descLines.forEach((line: string) => {
              ensureSpace(6);
              pdf.text(line, 18, y);
              y += 4.6;
            });
          }
          y += 4;
        });
      }

      return pdf;
    } catch (e) {
      console.error(e);
      showToast('Failed to export Resume PDF', 'error');
      return null;
    }
  };

  const handleExportPDF = () => {
    const pdf = buildResumePdfDoc();
    if (!pdf) return;
    void saveJsPdfDoc(pdf, `${profile.fullName.trim().replace(/\s+/g, '_')}_Resume.pdf`)
      .then((outcome) => {
        if (outcome === 'downloaded') showToast('ATS-Ready Resume PDF downloaded!', 'success');
      })
      .catch(() => showToast('Could not save Resume PDF.', 'error'));
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBack}
            aria-label="Go back"
            className="w-10 h-10 rounded-[13px] bg-white/15 hover:bg-white/25 border border-white/25 flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
          >
            <ChevronLeft size={20} />
          </button>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">AI Resume Builder</h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">
              {hasSavedDraft ? 'ATS-Friendly CV · Draft saved locally' : 'ATS-Friendly CV Generator'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {hasSavedDraft && (
            <button
              type="button"
              onClick={handleResetDraft}
              title="Reset saved draft"
              aria-label="Reset saved draft"
              className="w-9 h-9 rounded-[11px] bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              <RotateCcw size={14} />
            </button>
          )}
          <button
            onClick={handleExportPDF}
            className="px-3.5 py-2 rounded-[12px] bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-xs font-extrabold shadow-sm flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
          >
            <Download size={14} /> PDF
          </button>
        </div>
      </header>

      <div className="p-5 space-y-4">
        <PageFeatureBanner banner={PAGE_BANNERS.resume} />
        {/* Personal & Contact Info */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={prefersReduced ? undefined : { y: -2 }}
          transition={{ type: 'spring', stiffness: 330, damping: 27, delay: prefersReduced ? 0 : 0.04 }}
          className="clay-glass clay-hover p-5 rounded-[22px] space-y-3"
        >
          <div className="flex items-center gap-2">
            <Briefcase size={16} className="text-[#1A64F0]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-slate-200">Personal Header</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              placeholder="Full Name"
              className="bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              value={profile.phone}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              placeholder="Phone"
              className="bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
          </div>
          <input
            value={profile.title}
            onChange={(e) => setProfile({ ...profile, title: e.target.value })}
            placeholder="Professional Headline"
            className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={profile.email}
              onChange={(e) => setProfile({ ...profile, email: e.target.value })}
              placeholder="Email"
              className="bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              value={profile.github}
              onChange={(e) => setProfile({ ...profile, github: e.target.value })}
              placeholder="GitHub / Portfolio URL"
              className="bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
          </div>
        </motion.div>

        {/* AI Summary Section */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={prefersReduced ? undefined : { y: -2 }}
          transition={{ type: 'spring', stiffness: 330, damping: 27, delay: prefersReduced ? 0 : 0.09 }}
          className="clay-glass clay-hover p-5 rounded-[22px] space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-slate-200">
              Executive Summary
            </h3>
            <motion.button
              type="button"
              whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.03 }}
              whileTap={prefersReduced ? undefined : { scale: 0.96 }}
              onClick={handleAISummary}
              disabled={isGeneratingAI}
              className="px-3.5 py-1.5 rounded-[10px] gradient-btn text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <PenLine size={12} /> {isGeneratingAI ? 'Writing...' : 'Polish Summary'}
            </motion.button>
          </div>
          <textarea
            rows={3}
            value={profile.summary}
            onChange={(e) => setProfile({ ...profile, summary: e.target.value })}
            className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-medium text-[#334155] dark:text-slate-200 outline-none leading-relaxed focus:border-[#1A64F0]"
          />
        </motion.div>

        {/* Academic & Skills */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={prefersReduced ? undefined : { y: -2 }}
          transition={{ type: 'spring', stiffness: 330, damping: 27, delay: prefersReduced ? 0 : 0.14 }}
          className="clay-glass clay-hover p-5 rounded-[22px] space-y-3"
        >
          <div className="flex items-center gap-2">
            <GraduationCap size={16} className="text-[#1A64F0]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-slate-200">Academic & Skills</h3>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <input
              value={profile.degree}
              onChange={(e) => setProfile({ ...profile, degree: e.target.value })}
              placeholder="Degree"
              className="col-span-2 bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
            />
            <input
              value={profile.cgpa}
              onChange={(e) => setProfile({ ...profile, cgpa: e.target.value })}
              placeholder="CGPA"
              className="col-span-1 bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-mono font-bold text-[#0F172A] dark:text-white outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
              Technical Skills (Comma separated)
            </label>
            <input
              value={profile.skills}
              onChange={(e) => setProfile({ ...profile, skills: e.target.value })}
              className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
            />
          </div>
        </motion.div>

        {/* Projects */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          whileHover={prefersReduced ? undefined : { y: -2 }}
          transition={{ type: 'spring', stiffness: 330, damping: 27, delay: prefersReduced ? 0 : 0.19 }}
          className="clay-glass clay-hover p-5 rounded-[22px] space-y-3.5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Code2 size={16} className="text-[#1A64F0] dark:text-[#60A5FA]" />
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-slate-200">
                Projects ({projects.length})
              </h3>
            </div>
            <motion.button
              type="button"
              whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.03 }}
              whileTap={prefersReduced ? undefined : { scale: 0.96 }}
              onClick={addProject}
              className="px-3.5 py-1.5 rounded-[10px] bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white shadow-sm text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus size={12} /> Add Project
            </motion.button>
          </div>

          <div className="space-y-3">
            {projects.map((proj, idx) => (
              <motion.div
                key={idx}
                initial={prefersReduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: prefersReduced ? 0 : Math.min(idx * 0.04, 0.2) }}
                className="p-3.5 rounded-[14px] bg-[#F5F8FF] dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <input
                    value={proj.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setProjects((prev) => prev.map((item, i) => (i === idx ? { ...item, title: val } : item)));
                    }}
                    placeholder="Project Title"
                    className="flex-1 bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeProject(idx)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <input
                  value={proj.tech}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProjects((prev) => prev.map((item, i) => (i === idx ? { ...item, tech: val } : item)));
                  }}
                  placeholder="Tech Stack (e.g. React, Node.js, Firebase)"
                  className="w-full bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold text-[#1A64F0] dark:text-[#60A5FA] outline-none"
                />
                <textarea
                  rows={2}
                  value={proj.description}
                  onChange={(e) => {
                    const val = e.target.value;
                    setProjects((prev) => prev.map((item, i) => (i === idx ? { ...item, description: val } : item)));
                  }}
                  placeholder="Key impact & features built..."
                  className="w-full bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-[#475569] dark:text-slate-300 outline-none"
                />
              </motion.div>
            ))}
          </div>
        </motion.div>

        <div className="space-y-2.5">
          <motion.button
            type="button"
            whileHover={prefersReduced ? undefined : { y: -2, scale: 1.01 }}
            whileTap={prefersReduced ? undefined : { scale: 0.975 }}
            onClick={handleExportPDF}
            className="w-full py-4 rounded-[16px] gradient-btn text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download size={17} />
            Download ATS Resume PDF
          </motion.button>
          <SaveToDriveButton
            className="w-full"
            label="Save Resume PDF to Google Drive"
            getPayload={() => {
              const pdf = buildResumePdfDoc();
              if (!pdf) return null;
              return {
                subfolder: 'Resumes',
                fileName: `${profile.fullName.trim().replace(/\s+/g, '_')}_Resume.pdf`,
                mimeType: 'application/pdf',
                data: pdf.output('blob'),
              };
            }}
          />
        </div>
      </div>
    </div>
  );
}
