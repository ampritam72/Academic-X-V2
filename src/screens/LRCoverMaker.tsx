/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, Download, Plus, Trash2, FileText, CheckCircle2, Eye } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { jsPDF } from 'jspdf';
import { showToast } from '../components/Toast';
import { saveJsPdfDoc } from '../utils/fileDownloader';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';

export interface CoverMakerPrefill {
  courseCode: string;
  courseTitle: string;
  teacherName: string;
  teacherDesignation?: string;
  docCategory: 'Lab Report' | 'Assignment';
  semester?: string;
  section?: string;
}

interface LRCoverMakerProps {
  onBack: () => void;
  initialPrefill?: CoverMakerPrefill | null;
}

interface IndexExperiment {
  expNo: string;
  expName: string;
  date: string;
  remarks: string;
}

export function LRCoverMaker({ onBack, initialPrefill }: LRCoverMakerProps) {
  const { user } = useAuth();
  const prefersReduced = useReducedMotion();
  const [docType, setDocType] = useState<'cover' | 'index'>('cover');
  const [showPreview, setShowPreview] = useState(false);

  const [coverData, setCoverData] = useState(() => ({
    university: 'Varendra University',
    department: user?.department || 'Department of Computer Science and Engineering',
    docCategory: (initialPrefill?.docCategory || 'Lab Report') as string,
    courseCode: initialPrefill?.courseCode || 'CSE 312',
    courseTitle: initialPrefill?.courseTitle || 'Computer Networks Lab',
    experimentNo: initialPrefill ? '' : '01',
    experimentName: initialPrefill ? '' : 'Study of Network Devices and Topologies',
    submittedByName: user?.fullName || 'Student Name',
    submittedById: user?.studentId || '221311000',
    batch: user?.batch || '32nd',
    semester: initialPrefill?.semester || user?.semester || '6th',
    section: initialPrefill?.section || user?.section || 'B',
    submittedToName: initialPrefill?.teacherName || 'Md. Academic Teacher',
    submittedToDesignation: initialPrefill?.teacherDesignation || 'Lecturer, Dept. of CSE',
    submittedToUni: 'Varendra University',
    submissionDate: new Date().toISOString().split('T')[0],
    accentColor: '#0284c7',
  }));

  useEffect(() => {
    if (!initialPrefill) return;
    setDocType('cover');
    setShowPreview(false);
    setCoverData((prev) => ({
      ...prev,
      docCategory: initialPrefill.docCategory,
      courseCode: initialPrefill.courseCode,
      courseTitle: initialPrefill.courseTitle,
      submittedToName: initialPrefill.teacherName || prev.submittedToName,
      submittedToDesignation: initialPrefill.teacherDesignation || prev.submittedToDesignation,
      semester: initialPrefill.semester || prev.semester,
      section: initialPrefill.section || prev.section,
      experimentNo: '',
      experimentName: '',
    }));
  }, [initialPrefill]);

  const [experiments, setExperiments] = useState<IndexExperiment[]>([
    { expNo: '01', expName: 'Introduction to Basic Network Commands & Cabling', date: '2025-01-15', remarks: '' },
    { expNo: '02', expName: 'Configuring Local Area Network (LAN) in Cisco Packet Tracer', date: '2025-01-22', remarks: '' },
    { expNo: '03', expName: 'Static and Dynamic Routing Protocol Configuration', date: '2025-02-05', remarks: '' },
  ]);

  const addExperiment = () => {
    const nextNo = String(experiments.length + 1).padStart(2, '0');
    setExperiments([
      ...experiments,
      { expNo: nextNo, expName: '', date: new Date().toISOString().split('T')[0], remarks: '' },
    ]);
  };

  const removeExperiment = (idx: number) => {
    if (experiments.length <= 1) return;
    setExperiments(experiments.filter((_, i) => i !== idx));
  };

  const updateExperiment = (idx: number, field: keyof IndexExperiment, val: string) => {
    const next = [...experiments];
    next[idx] = { ...next[idx], [field]: val };
    setExperiments(next);
  };

  const buildLabPdfDoc = (): { pdf: jsPDF; fileName: string } | null => {
    if (!coverData.courseCode.trim() || !coverData.courseTitle.trim()) {
      showToast('Course Code and Course Title are required.', 'error');
      return null;
    }
    if (docType === 'cover' && !coverData.submittedByName.trim()) {
      showToast('Student Name is required on the cover page.', 'error');
      return null;
    }
    if (docType === 'index' && !experiments.some((exp) => exp.expName.trim())) {
      showToast('Add at least one experiment title to generate the Lab Index.', 'error');
      return null;
    }

    const combinedText = [
      coverData.university,
      coverData.department,
      coverData.courseCode,
      coverData.courseTitle,
      coverData.experimentName,
      coverData.submittedByName,
      coverData.submittedToName,
      ...experiments.map((e) => e.expName),
    ].join(' ');
    if (/[^\x00-\xFF]/.test(combinedText)) {
      showToast('Non-Latin scripts detected; built-in PDF Helvetica font renders standard English/ASCII characters best.', 'info');
    }

    try {
      const pdf = new jsPDF('p', 'mm', 'a4');
      const pageW = 210;
      const pageH = 297;

      const drawFrameAndHeader = (isContinuation = false) => {
        pdf.setDrawColor(14, 165, 233);
        pdf.setLineWidth(1.2);
        pdf.rect(12, 12, pageW - 24, pageH - 24);
        pdf.setDrawColor(30, 41, 59);
        pdf.setLineWidth(0.4);
        pdf.rect(14.5, 14.5, pageW - 29, pageH - 29);

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(isContinuation ? 15 : 22);
        pdf.setTextColor(15, 23, 42);
        pdf.text(coverData.university.toUpperCase(), pageW / 2, isContinuation ? 27 : 34, { align: 'center' });

        pdf.setFontSize(isContinuation ? 10 : 12);
        pdf.setTextColor(3, 105, 161);
        pdf.text(coverData.department, pageW / 2, isContinuation ? 34 : 43, { align: 'center' });

        pdf.setDrawColor(203, 213, 225);
        pdf.setLineWidth(0.5);
        pdf.line(35, isContinuation ? 39 : 49, pageW - 35, isContinuation ? 39 : 49);
      };

      const drawIndexTableHeader = (yPos: number) => {
        pdf.setFillColor(15, 23, 42);
        pdf.rect(20, yPos, pageW - 40, 10, 'F');
        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.text('Exp No.', 24, yPos + 6.5);
        pdf.text('Name of the Experiment', 45, yPos + 6.5);
        pdf.text('Date', 142, yPos + 6.5);
        pdf.text('Signature', 168, yPos + 6.5);
      };

      drawFrameAndHeader(false);

      if (docType === 'cover') {
        pdf.setFillColor(240, 249, 255);
        pdf.setDrawColor(14, 165, 233);
        pdf.roundedRect(pageW / 2 - 35, 58, 70, 13, 3, 3, 'FD');
        pdf.setFontSize(14);
        pdf.setTextColor(2, 132, 199);
        pdf.text(coverData.docCategory.toUpperCase(), pageW / 2, 66.5, { align: 'center' });

        pdf.setFontSize(12);
        pdf.setTextColor(51, 65, 85);
        pdf.text(`Course Code: ${coverData.courseCode}`, pageW / 2, 85, { align: 'center' });
        pdf.setFontSize(14);
        pdf.setTextColor(15, 23, 42);
        const courseTitleLines = pdf.splitTextToSize(`Course Title: ${coverData.courseTitle}`, pageW - 48);
        pdf.text(courseTitleLines.slice(0, 2), pageW / 2, 94, { align: 'center' });

        pdf.setFillColor(248, 250, 252);
        pdf.setDrawColor(226, 232, 240);
        pdf.roundedRect(24, 106, pageW - 48, 38, 3, 3, 'FD');

        pdf.setFontSize(11);
        pdf.setTextColor(2, 132, 199);
        pdf.text(`EXPERIMENT NO: ${coverData.experimentNo}`, pageW / 2, 117, { align: 'center' });

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(12);
        pdf.setTextColor(15, 23, 42);
        const splitExpName = pdf.splitTextToSize(coverData.experimentName || 'Untitled Experiment', pageW - 60);
        pdf.text(splitExpName.slice(0, 3), pageW / 2, 127, { align: 'center' });

        const boxTop = 160;
        const boxW = 76;
        const boxH = 74;

        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(148, 163, 184);
        pdf.roundedRect(24, boxTop, boxW, boxH, 3, 3, 'FD');
        pdf.setFillColor(15, 23, 42);
        pdf.roundedRect(24, boxTop, boxW, 10, 2, 2, 'F');
        pdf.setFontSize(10);
        pdf.setTextColor(255, 255, 255);
        pdf.text('SUBMITTED BY', 24 + boxW / 2, boxTop + 6.8, { align: 'center' });

        pdf.setTextColor(30, 41, 59);
        pdf.setFontSize(9.5);
        pdf.setFont('helvetica', 'bold');
        pdf.text('Name:', 28, boxTop + 20);
        pdf.setFont('helvetica', 'normal');
        const nameLines = pdf.splitTextToSize(coverData.submittedByName, boxW - 22);
        pdf.text(nameLines.slice(0, 2), 42, boxTop + 20);

        pdf.setFont('helvetica', 'bold');
        pdf.text('Student ID:', 28, boxTop + 32);
        pdf.setFont('helvetica', 'normal');
        pdf.text(coverData.submittedById || '-', 50, boxTop + 32);

        pdf.setFont('helvetica', 'bold');
        pdf.text('Batch:', 28, boxTop + 42);
        pdf.setFont('helvetica', 'normal');
        pdf.text(coverData.batch || '-', 43, boxTop + 42);

        pdf.setFont('helvetica', 'bold');
        pdf.text('Semester:', 28, boxTop + 52);
        pdf.setFont('helvetica', 'normal');
        pdf.text(coverData.semester || '-', 49, boxTop + 52);

        pdf.setFont('helvetica', 'bold');
        pdf.text('Section:', 28, boxTop + 62);
        pdf.setFont('helvetica', 'normal');
        pdf.text(coverData.section || '-', 46, boxTop + 62);

        const rightX = pageW - 24 - boxW;
        pdf.setFillColor(255, 255, 255);
        pdf.setDrawColor(148, 163, 184);
        pdf.roundedRect(rightX, boxTop, boxW, boxH, 3, 3, 'FD');
        pdf.setFillColor(2, 132, 199);
        pdf.roundedRect(rightX, boxTop, boxW, 10, 2, 2, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10);
        pdf.setTextColor(255, 255, 255);
        pdf.text('SUBMITTED TO', rightX + boxW / 2, boxTop + 6.8, { align: 'center' });

        pdf.setTextColor(15, 23, 42);
        pdf.setFontSize(11);
        const teacherLines = pdf.splitTextToSize(coverData.submittedToName || '-', boxW - 10);
        pdf.text(teacherLines.slice(0, 2), rightX + 5, boxTop + 22);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9.5);
        pdf.setTextColor(71, 85, 105);
        const desigLines = pdf.splitTextToSize(coverData.submittedToDesignation || '-', boxW - 10);
        pdf.text(desigLines.slice(0, 2), rightX + 5, boxTop + 34);
        pdf.text(coverData.submittedToUni || '-', rightX + 5, boxTop + 48);

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(10.5);
        pdf.setTextColor(15, 23, 42);
        pdf.text(`Date of Submission: ${coverData.submissionDate}`, 24, 260);

        pdf.setDrawColor(100, 116, 139);
        pdf.line(pageW - 76, 256, pageW - 24, 256);
        pdf.setFontSize(9.5);
        pdf.text("Teacher's Signature", pageW - 50, 262, { align: 'center' });

        return {
          pdf,
          fileName: `${coverData.courseCode.replace(/\s+/g, '_')}_Exp_${coverData.experimentNo}_Cover.pdf`,
        };
      } else {
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(15);
        pdf.setTextColor(2, 132, 199);
        pdf.text('LAB REPORT INDEX', pageW / 2, 60, { align: 'center' });

        pdf.setFontSize(10.5);
        pdf.setTextColor(30, 41, 59);
        pdf.text(`Course: ${coverData.courseCode} - ${coverData.courseTitle}`, 22, 72);
        pdf.text(`Student: ${coverData.submittedByName} (${coverData.submittedById || 'N/A'})  |  Batch: ${coverData.batch || '-'}  |  Sec: ${coverData.section || '-'}`, 22, 79);

        const startY = 88;
        drawIndexTableHeader(startY);

        let curY = startY + 10;
        pdf.setTextColor(30, 41, 59);
        pdf.setFont('helvetica', 'normal');

        experiments.forEach((exp, idx) => {
          const lines = pdf.splitTextToSize(exp.expName || '-', 92);
          const rowH = Math.max(14, lines.length * 5 + 6);
          if (curY + rowH > pageH - 22) {
            pdf.addPage();
            drawFrameAndHeader(true);
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(11);
            pdf.setTextColor(2, 132, 199);
            pdf.text(`LAB REPORT INDEX (Continued) — ${coverData.courseCode}`, pageW / 2, 47, { align: 'center' });
            drawIndexTableHeader(54);
            curY = 64;
            pdf.setTextColor(30, 41, 59);
          }

          if (idx % 2 === 1) {
            pdf.setFillColor(248, 250, 252);
            pdf.rect(20, curY, pageW - 40, rowH, 'F');
          }
          pdf.setDrawColor(203, 213, 225);
          pdf.rect(20, curY, pageW - 40, rowH);
          pdf.line(41, curY, 41, curY + rowH);
          pdf.line(138, curY, 138, curY + rowH);
          pdf.line(164, curY, 164, curY + rowH);

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(9.5);
          pdf.text(exp.expNo || String(idx + 1).padStart(2, '0'), 30.5, curY + 8, { align: 'center' });
          pdf.setFont('helvetica', 'normal');
          pdf.text(lines, 44, curY + 6.5);
          pdf.text(exp.date || '-', 151, curY + 8, { align: 'center' });
          curY += rowH;
        });

        return {
          pdf,
          fileName: `${coverData.courseCode.replace(/\s+/g, '_')}_Lab_Index.pdf`,
        };
      }
    } catch (err) {
      console.error('PDF generation failed:', err);
      showToast('Failed to generate PDF', 'error');
      return null;
    }
  };

  const handleDownloadPDF = () => {
    const built = buildLabPdfDoc();
    if (!built) return;
    void saveJsPdfDoc(built.pdf, built.fileName)
      .then((outcome) => {
        if (outcome === 'downloaded') {
          showToast(
            docType === 'cover' ? 'Lab Report Cover PDF downloaded!' : 'Lab Index Page PDF downloaded!',
            'success'
          );
        }
      })
      .catch(() => showToast('Could not save PDF file.', 'error'));
  };

  return (
    <div className="min-h-[100dvh] bg-transparent safe-bottom-scroll transition-colors">
      {/* Header */}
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
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">LR Cover & Index</h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">Auto-Filled Print Ready PDF</p>
          </div>
        </div>
        <button
          onClick={() => setShowPreview(!showPreview)}
          className="px-3.5 py-2 rounded-[12px] bg-white hover:bg-[#EBF3FF] text-[#1A64F0] text-xs font-extrabold shadow-sm flex items-center gap-1.5 active:scale-95 transition-all shrink-0 cursor-pointer"
        >
          <Eye size={14} />
          {showPreview ? 'Edit' : 'Preview'}
        </button>
      </header>

      <div className="p-5 space-y-4">
        {!showPreview && <PageFeatureBanner banner={PAGE_BANNERS.coverMaker} />}
        {/* Mode Switcher */}
        <div className="clay-glass p-1.5 rounded-[16px] grid grid-cols-2 gap-1.5">
          {(['cover', 'index'] as const).map((type) => {
            const active = docType === type;
            return (
              <motion.button
                key={type}
                type="button"
                whileTap={prefersReduced ? undefined : { scale: 0.97 }}
                onClick={() => setDocType(type)}
                className={`relative py-2.5 rounded-[11px] text-xs font-bold transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="lrDocTypePill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-[11px] clay-glass-blue"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{type === 'cover' ? 'Cover Page' : 'Index Page'}</span>
              </motion.button>
            );
          })}
        </div>

        {showPreview ? (
          /* Live Visual A4 Preview Card — strictly crisp white paper look */
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white text-slate-900 rounded-[16px] p-6 shadow-xl border-4 border-[#1A64F0]/80 space-y-5"
          >
            <div className="text-center border-b border-slate-200 pb-4">
              <h2 className="text-lg font-black uppercase tracking-wide text-slate-900">{coverData.university}</h2>
              <p className="text-xs font-bold text-[#1A64F0] mt-0.5">{coverData.department}</p>
              <span className="inline-block mt-3 px-4 py-1 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[11px] font-black uppercase tracking-widest">
                {docType === 'cover' ? coverData.docCategory : 'Lab Report Index'}
              </span>
            </div>

            {docType === 'cover' ? (
              <>
                <div className="text-center space-y-1">
                  <p className="text-xs font-bold text-slate-500">
                    Course Code: <span className="text-slate-900 font-black">{coverData.courseCode}</span>
                  </p>
                  <p className="text-sm font-black text-slate-900">{coverData.courseTitle}</p>
                </div>

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-center space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-widest text-[#1A64F0]">
                    Experiment No: {coverData.experimentNo}
                  </p>
                  <p className="text-xs font-bold text-slate-800">{coverData.experimentName}</p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-[11px]">
                  <div className="p-3.5 rounded-xl border border-slate-200 space-y-1">
                    <p className="font-black text-[10px] uppercase tracking-wider text-white bg-slate-900 -mx-3.5 -mt-3.5 mb-2 px-3 py-1.5 rounded-t-xl">
                      Submitted By
                    </p>
                    <p><strong>Name:</strong> {coverData.submittedByName}</p>
                    <p><strong>ID:</strong> {coverData.submittedById}</p>
                    <p><strong>Batch:</strong> {coverData.batch} ({coverData.semester})</p>
                    <p><strong>Section:</strong> {coverData.section}</p>
                  </div>
                  <div className="p-3.5 rounded-xl border border-slate-200 space-y-1">
                    <p className="font-black text-[10px] uppercase tracking-wider text-white bg-[#1A64F0] -mx-3.5 -mt-3.5 mb-2 px-3 py-1.5 rounded-t-xl">
                      Submitted To
                    </p>
                    <p className="font-bold text-slate-900">{coverData.submittedToName}</p>
                    <p className="text-slate-600 text-[10px]">{coverData.submittedToDesignation}</p>
                    <p className="text-slate-500 text-[10px]">{coverData.submittedToUni}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[10px] font-bold text-slate-500">
                  <span>Submission: {coverData.submissionDate}</span>
                  <span>Teacher&apos;s Signature</span>
                </div>
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-700">
                  {coverData.courseCode}: {coverData.courseTitle}
                </p>
                <div className="border border-slate-200 rounded-xl overflow-hidden text-[11px]">
                  <div className="grid grid-cols-12 bg-slate-900 text-white font-bold p-2">
                    <span className="col-span-2">No.</span>
                    <span className="col-span-7">Experiment Name</span>
                    <span className="col-span-3 text-right">Date</span>
                  </div>
                  {experiments.map((exp, idx) => (
                    <div key={idx} className="grid grid-cols-12 p-2 border-t border-slate-100 items-center">
                      <span className="col-span-2 font-mono font-bold">{exp.expNo}</span>
                      <span className="col-span-7 truncate">{exp.expName || 'Untitled'}</span>
                      <span className="col-span-3 text-right text-[10px] text-slate-500">{exp.date}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        ) : (
          /* Form Controls */
          <div className="space-y-4">
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              whileHover={prefersReduced ? undefined : { y: -2 }}
              transition={{ type: 'spring', stiffness: 330, damping: 27, delay: prefersReduced ? 0 : 0.04 }}
              className="clay-glass clay-hover p-5 rounded-[22px] space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[#1A64F0] clay-icon-well text-white flex items-center justify-center shrink-0">
                    <FileText size={14} />
                  </div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-slate-200">
                    Course Information
                  </h3>
                </div>
                {initialPrefill && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#60A5FA] text-[10px] font-bold">
                    <CheckCircle2 size={11} />
                    From Routine
                  </span>
                )}
              </div>

              {docType === 'cover' && (
                <div className="grid grid-cols-3 gap-2">
                  {['Lab Report', 'Assignment', 'Project Report'].map((cat) => (
                    <motion.button
                      key={cat}
                      type="button"
                      whileHover={prefersReduced ? undefined : { y: -1.5, scale: 1.02 }}
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      onClick={() => setCoverData({ ...coverData, docCategory: cat })}
                      className={`py-2.5 px-2 rounded-[12px] text-[10px] font-bold uppercase tracking-wider border transition-colors cursor-pointer ${
                        coverData.docCategory === cat
                          ? 'bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white border-transparent shadow-sm'
                          : 'bg-[#EDF3FC] dark:bg-slate-800 text-[#475569] dark:text-slate-400 border-[#DCE8FA] dark:border-slate-700'
                      }`}
                    >
                      {cat}
                    </motion.button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Course Code</label>
                  <input
                    value={coverData.courseCode}
                    onChange={(e) => setCoverData({ ...coverData, courseCode: e.target.value })}
                    className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Course Title</label>
                  <input
                    value={coverData.courseTitle}
                    onChange={(e) => setCoverData({ ...coverData, courseTitle: e.target.value })}
                    className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                  />
                </div>
              </div>

              {docType === 'cover' && (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-1">
                      <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Exp / Task No</label>
                      <input
                        value={coverData.experimentNo}
                        onChange={(e) => setCoverData({ ...coverData, experimentNo: e.target.value })}
                        placeholder="e.g. 01"
                        className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white placeholder:text-slate-400 outline-none focus:border-[#1A64F0]"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Submission Date</label>
                      <input
                        type="date"
                        value={coverData.submissionDate}
                        onChange={(e) => setCoverData({ ...coverData, submissionDate: e.target.value })}
                        className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                      Experiment / Assignment Topic
                    </label>
                    <input
                      value={coverData.experimentName}
                      placeholder="Enter experiment or assignment title"
                      onChange={(e) => setCoverData({ ...coverData, experimentName: e.target.value })}
                      className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>
                </>
              )}
            </motion.div>

            {docType === 'cover' ? (
              <>
                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={prefersReduced ? undefined : { y: -2 }}
                  transition={{ type: 'spring', stiffness: 330, damping: 27, delay: prefersReduced ? 0 : 0.09 }}
                  className="clay-glass clay-hover p-5 rounded-[22px] space-y-3.5"
                >
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-slate-200">
                    Submitted To (Faculty)
                  </h3>
                  <div>
                    <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Teacher Name</label>
                    <input
                      value={coverData.submittedToName}
                      onChange={(e) => setCoverData({ ...coverData, submittedToName: e.target.value })}
                      className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">
                      Designation & Department
                    </label>
                    <input
                      value={coverData.submittedToDesignation}
                      onChange={(e) => setCoverData({ ...coverData, submittedToDesignation: e.target.value })}
                      className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                    />
                  </div>
                </motion.div>

                <motion.div
                  initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  whileHover={prefersReduced ? undefined : { y: -2 }}
                  transition={{ type: 'spring', stiffness: 330, damping: 27, delay: prefersReduced ? 0 : 0.14 }}
                  className="clay-glass clay-hover p-5 rounded-[22px] space-y-3.5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-slate-200">
                      Submitted By (Student)
                    </h3>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30 flex items-center gap-1">
                      <CheckCircle2 size={11} /> Auto-Filled
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Full Name</label>
                      <input
                        value={coverData.submittedByName}
                        onChange={(e) => setCoverData({ ...coverData, submittedByName: e.target.value })}
                        className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Student ID</label>
                      <input
                        value={coverData.submittedById}
                        onChange={(e) => setCoverData({ ...coverData, submittedById: e.target.value })}
                        className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold font-mono text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Batch</label>
                      <input
                        value={coverData.batch}
                        onChange={(e) => setCoverData({ ...coverData, batch: e.target.value })}
                        className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Semester</label>
                      <input
                        value={coverData.semester}
                        onChange={(e) => setCoverData({ ...coverData, semester: e.target.value })}
                        className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-[#64748B] uppercase tracking-wider block mb-1">Section</label>
                      <input
                        value={coverData.section}
                        onChange={(e) => setCoverData({ ...coverData, section: e.target.value })}
                        className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] p-3 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                  </div>
                </motion.div>
              </>
            ) : (
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={prefersReduced ? undefined : { y: -2 }}
                transition={{ type: 'spring', stiffness: 330, damping: 27, delay: prefersReduced ? 0 : 0.08 }}
                className="clay-glass clay-hover p-5 rounded-[22px] space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A] dark:text-slate-200">
                    Experiment List ({experiments.length})
                  </h3>
                  <button
                    type="button"
                    onClick={addExperiment}
                    className="px-3.5 py-1.5 rounded-[10px] gradient-btn text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={12} /> Add Row
                  </button>
                </div>

                <div className="space-y-3">
                  {experiments.map((exp, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-[14px] bg-[#F5F8FF] dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          value={exp.expNo}
                          onChange={(e) => updateExperiment(idx, 'expNo', e.target.value)}
                          placeholder="01"
                          className="w-16 bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono font-bold text-[#0F172A] dark:text-white"
                        />
                        <input
                          type="date"
                          value={exp.date}
                          onChange={(e) => updateExperiment(idx, 'date', e.target.value)}
                          className="bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#475569] dark:text-slate-300"
                        />
                        <button
                          type="button"
                          onClick={() => removeExperiment(idx)}
                          className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <input
                        value={exp.expName}
                        onChange={(e) => updateExperiment(idx, 'expName', e.target.value)}
                        placeholder="Experiment Title..."
                        className="w-full bg-white dark:bg-[#111B33] border border-[#DCE8FA] dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-bold text-[#0F172A] dark:text-white outline-none"
                      />
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        )}

        <div className="space-y-2.5">
          <motion.button
            type="button"
            whileHover={prefersReduced ? undefined : { y: -2, scale: 1.01 }}
            whileTap={prefersReduced ? undefined : { scale: 0.975 }}
            onClick={handleDownloadPDF}
            className="w-full py-4 rounded-[16px] gradient-btn text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download size={17} />
            Download Print-Ready {docType === 'cover' ? 'Cover' : 'Index'} PDF
          </motion.button>
          <SaveToDriveButton
            className="w-full"
            label={`Save ${docType === 'cover' ? 'Lab Cover' : 'Lab Index'} PDF to Google Drive`}
            getPayload={() => {
              const built = buildLabPdfDoc();
              if (!built) return null;
              return {
                subfolder: 'Lab Reports',
                fileName: built.fileName,
                mimeType: 'application/pdf',
                data: built.pdf.output('blob'),
              };
            }}
          />
        </div>
      </div>
    </div>
  );
}
