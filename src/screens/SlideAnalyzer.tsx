/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion } from 'motion/react';
import { ChevronLeft, Upload, File, FileText, ImageIcon, X, BookOpen, Download } from 'lucide-react';
import { useState, useRef, useEffect, ChangeEvent } from 'react';
import { generateStudyNotesPDF, buildStudyNotesPDFBlob } from '../utils/pdfGenerator';
import { downloadTextFile } from '../utils/fileDownloader';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import { extractDocumentContent, MAX_EXTRACTED_FILE_BYTES } from '../utils/fileExtractor';
import { compressImage, IMAGE_COMPRESSION_PRESETS } from '../utils/imageCompressor';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { SlideAnalyzerSkeleton } from '../components/SkeletonLoaders';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { showToast } from '../components/Toast';
import { awardStudyPoints } from '../services/gamificationService';

interface SlideAnalyzerProps {
  onBack: () => void;
}

export function SlideAnalyzer({ onBack }: SlideAnalyzerProps) {
  const { user } = useAuth();
  const [files, setFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const validateAndAddFiles = (incoming: File[]) => {
    const valid = incoming.filter((f: File) => {
      const okType =
        f.type.startsWith('image/') ||
        f.name.toLowerCase().endsWith('.pdf') ||
        f.type === 'application/pdf' ||
        f.type.startsWith('text/');
      if (!okType) {
        showToast(`Unsupported file type: ${f.name}`, 'error');
        return false;
      }
      if (f.size > MAX_EXTRACTED_FILE_BYTES) {
        showToast(`${f.name} exceeds 15 MB limit.`, 'error');
        return false;
      }
      return true;
    });
    if (valid.length > 0) {
      setFiles((prev) => [...prev, ...valid]);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    validateAndAddFiles(Array.from(e.target.files));
    e.target.value = '';
  };

  const handleAnalyze = async () => {
    if (files.length === 0 || isAnalyzing) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsAnalyzing(true);
    try {
      let slideContentsText = '';
      let base64Image: string | undefined = undefined;
      const warnings: string[] = [];

      for (const file of files) {
        if (file.type.startsWith('image/')) {
          if (!base64Image) {
            const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.aiAnalysis);
            base64Image = compressed.dataUrl;
          } else {
            warnings.push(`Additional image "${file.name}" skipped (1 image per request limit).`);
          }
        } else {
          const extracted = await extractDocumentContent(file);
          if (extracted.text && extracted.text.trim().length > 0) {
            slideContentsText += `\n--- START OF FILE: ${file.name} (${extracted.pageCount} pages) ---\n${extracted.text}\n--- END OF FILE: ${file.name} ---\n`;
          } else if (extracted.error) {
            warnings.push(extracted.error);
          }
        }
      }

      if (!slideContentsText.trim() && !base64Image) {
        showToast(warnings[0] || 'No readable text or image found in uploaded files.', 'error');
        setIsAnalyzing(false);
        return;
      }

      if (warnings.length > 0) {
        showToast(warnings[0], 'info');
      }

      const { generateContent } = await import('../services/geminiService');
      const prompt = `Act as an academic assistant. Analyze ONLY the actual slide material provided below.
${slideContentsText ? `Extracted slide content:\n${slideContentsText}` : 'An image of the slide is attached.'}

Generate a structured study summary, core concepts, and key learning points with clear headings and bullet points tailored to undergraduate study.`;

      const aiText = await generateContent(prompt, base64Image, undefined, 'general', controller.signal);
      if (controller.signal.aborted) return;
      setResult(aiText || 'No analysis generated.');

      if (aiText && user?.id) {
        try {
          await addDoc(collection(db, 'users', user.id, 'studyNotes'), {
            userId: user.id,
            title: (files[0]?.name || 'Slide Analysis').slice(0, 180),
            content: aiText.slice(0, 45000),
            type: 'Slide Analyzed',
            createdAt: serverTimestamp(),
          });
          void awardStudyPoints(user.id, 15, { incrementNotes: true });
        } catch (saveErr) {
          console.warn('Could not save study note to history:', saveErr);
        }
      }
    } catch (error: any) {
      if (error?.name === 'AbortError') return;
      console.error(error);
      showToast(error.message || 'Failed to analyze slides.', 'error');
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsAnalyzing(false);
    }
  };

  const handleExportMarkdown = () => {
    if (!result) return;
    const fileName = `Slide_Notes_${new Date().toISOString().split('T')[0]}.md`;
    void downloadTextFile(result, fileName, 'text/markdown;charset=utf-8')
      .then((outcome) => {
        if (outcome === 'downloaded') showToast('Markdown notes downloaded!', 'success');
      })
      .catch(() => showToast('Could not export Markdown file.', 'error'));
  };

  const handleExportPDF = () => {
    if (!result) return;
    const fileNames = files.map(f => f.name);
    const title = fileNames[0] || 'Slides Notes';
    void generateStudyNotesPDF(title, result, fileNames);
  };

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center gap-3">
        <button
          onClick={onBack}
          aria-label="Go back"
          className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
            <FileText size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">Slide Analyzer</h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">Structured notes from your lecture slides</p>
          </div>
        </div>
      </header>

      <div className="flex-1 flex flex-col gap-4 p-5 safe-bottom-scroll">
        <div className="clay-glass-blue rounded-[20px] p-4 text-white flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-blue-100/85">Smart Study Extractor</p>
            <h2 className="text-[15px] font-extrabold tracking-tight mt-0.5">Slides → Exam-Ready Notes</h2>
            <p className="text-[11px] text-blue-100/90 mt-0.5">Upload lecture PDFs or slide photos to summarize &amp; export.</p>
          </div>
          <div className="w-11 h-11 rounded-[14px] bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
            <BookOpen size={20} />
          </div>
        </div>

        <motion.div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files) {
              validateAndAddFiles(Array.from(e.dataTransfer.files));
            }
          }}
          className={`flex-1 clay-glass rounded-[24px] border-2 border-dashed transition-all duration-300 flex flex-col items-center justify-center p-7 text-center relative overflow-hidden ${
            isDragging
              ? '!border-[#1A64F0] !bg-[#EBF3FF]/85 dark:!bg-[#1A64F0]/20'
              : '!border-[#60A5FA] dark:!border-[#2563EB]'
          }`}
        >
          <div className="relative mb-5">
            <div className="w-20 h-20 bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] dark:border-slate-700 clay-icon-well rounded-full flex items-center justify-center">
              <Upload className="text-[#1A64F0] dark:text-[#60A5FA]" size={34} />
            </div>
            <div className="absolute -top-1.5 -right-1.5 bg-white dark:bg-slate-800 p-2 rounded-[10px] shadow-sm border border-[#DCE8FA] dark:border-slate-700">
              <ImageIcon className="text-[#1A64F0]" size={15} />
            </div>
          </div>

          <h3 className="text-[17px] font-extrabold text-[#0F172A] dark:text-slate-100 mb-1.5">Drop your slides here</h3>
          <p className="text-[#64748B] dark:text-slate-400 text-xs font-medium mb-7">Supports PDF, PNG, JPG</p>

          <label className="gradient-btn px-8 py-3.5 rounded-[14px] cursor-pointer text-xs uppercase tracking-wider">
            Browse Files
            <input type="file" className="hidden" multiple onChange={handleFileChange} accept=".pdf,.png,.jpg,.jpeg" />
          </label>

          {files.length > 0 && (
            <div className="absolute inset-0 bg-[#F5F8FF]/96 dark:bg-[#111B33]/96 backdrop-blur-xl p-5 overflow-y-auto transition-colors">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-extrabold text-[#0F172A] dark:text-slate-100 uppercase tracking-wider text-xs">
                  Selected Files ({files.length})
                </h3>
                <button
                  onClick={() => setFiles([])}
                  className="text-rose-500 text-[11px] font-bold uppercase tracking-wider hover:underline"
                >
                  Clear All
                </button>
              </div>

              <div className="space-y-2.5">
                {files.map((file, idx) => (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={idx}
                    className="bg-[#F5F8FF] dark:bg-slate-800/60 border border-[#E2E8F0] dark:border-slate-700 p-3.5 rounded-[14px] flex items-center gap-3 group transition-colors"
                  >
                    <div className="w-10 h-10 bg-gradient-to-br from-[#2B7BFF] to-[#1A64F0] rounded-[12px] flex items-center justify-center text-white border border-[#8BB8FE] dark:border-[#2563EB] shrink-0 clay-icon-well">
                      <File size={18} />
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <p className="font-bold text-[#0F172A] dark:text-slate-100 text-xs truncate">{file.name}</p>
                      <p className="text-[10px] text-[#64748B] font-medium font-mono">
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </p>
                    </div>
                    <button
                      onClick={() => setFiles(files.filter((_, i) => i !== idx))}
                      className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                    >
                      <X size={16} />
                    </button>
                  </motion.div>
                ))}
              </div>

              <div className="mt-6 space-y-4">
                <button
                  onClick={handleAnalyze}
                  disabled={isAnalyzing}
                  className="w-full gradient-btn py-4 rounded-[16px] flex items-center justify-center gap-2 text-xs uppercase tracking-wider disabled:opacity-50"
                >
                  {isAnalyzing ? (
                    <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  ) : (
                    <>
                      <BookOpen size={16} />
                      Analyze &amp; Generate Notes
                    </>
                  )}
                </button>

                {isAnalyzing ? (
                  <SlideAnalyzerSkeleton />
                ) : result ? (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-3"
                  >
                    <div className="p-5 bg-[#EBF3FF] dark:bg-[#1A64F0]/10 border border-[#DCE8FA] dark:border-[#1A64F0]/30 rounded-[18px] text-left">
                      <div className="flex items-center gap-2 mb-3">
                        <BookOpen className="text-[#1A64F0] dark:text-[#60A5FA]" size={16} />
                        <h4 className="text-[11px] font-extrabold text-[#0F172A] dark:text-slate-100 uppercase tracking-wider">
                          Study Notes Summary
                        </h4>
                      </div>
                      <div className="text-xs text-[#334155] dark:text-slate-200 leading-relaxed">
                        <SafeMarkdown content={result} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={handleExportPDF}
                        className="bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white py-3.5 rounded-[14px] flex items-center justify-center gap-2 font-bold text-xs shadow-md active:scale-95 transition-all"
                      >
                        <Download size={16} />
                        Download PDF
                      </button>
                      <button
                        onClick={handleExportMarkdown}
                        className="bg-[#EDF3FC] dark:bg-slate-800 hover:bg-[#EBF3FF] border border-[#DCE8FA] dark:border-slate-700 py-3.5 rounded-[14px] flex items-center justify-center gap-2 font-bold text-xs text-[#1A64F0] dark:text-[#60A5FA] active:scale-95 transition-all"
                      >
                        <FileText size={16} />
                        Markdown
                      </button>
                    </div>
                    <SaveToDriveButton
                      className="w-full"
                      label="Save Study Notes PDF to Google Drive"
                      getPayload={() => {
                        const fileNames = files.map((f) => f.name);
                        const title = fileNames[0] || 'Slides Notes';
                        const blob = buildStudyNotesPDFBlob(title, result, fileNames);
                        if (!blob) return null;
                        const safe = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32);
                        const dateStr = new Date().toISOString().split('T')[0];
                        return {
                          subfolder: 'Study Notes',
                          fileName: `StudyNotes_${safe || 'guide'}_${dateStr}.pdf`,
                          mimeType: 'application/pdf',
                          data: blob,
                        };
                      }}
                    />
                  </motion.div>
                ) : null}

                <button
                  onClick={() => setFiles([])}
                  className="w-full py-3 text-[#64748B] dark:text-slate-500 text-xs font-bold uppercase tracking-wider"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
