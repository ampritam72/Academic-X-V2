/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { extractDocumentContent, MAX_EXTRACTED_FILE_BYTES } from '../utils/fileExtractor';
import {
  ChevronLeft, ChevronRight, BookOpen, Calendar, Zap,
  FileText, Upload, FileUp, ClipboardList, PenTool,
  Clock, Target, CheckCircle2,
  Brain, Pen, FileQuestion, Send, Award, RotateCcw, Code, Presentation
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { showToast } from '../components/Toast';
import { AnimatedCounter, RadialGauge, TapRippleButton } from '../components/InteractivePrimitives';
import { SmartStudySkeleton } from '../components/SkeletonLoaders';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import { buildGenericAcademicPDFBlob } from '../utils/pdfGenerator';
import { useAcademicCalendar } from '../context/CalendarContext';
import { PageFeatureBanner } from '../components/PageFeatureBanner';
import { PAGE_BANNERS } from '../data/banners';
import { awardStudyPoints } from '../services/gamificationService';
import { CodeExplainer } from './CodeExplainer';
import { SlideAnalyzer } from './SlideAnalyzer';

interface SmartStudySuiteProps {
  onBack: () => void;
}

type SuiteFeature = 'notes' | 'planner' | 'viva' | 'quiz' | 'code' | 'slide' | null;

function validateStudyUpload(file: File | null, allowImages = false): File | null {
  if (!file) return null;
  const lowerName = file.name.toLowerCase();
  const isDoc =
    lowerName.endsWith('.pdf') ||
    lowerName.endsWith('.pptx') ||
    lowerName.endsWith('.txt') ||
    file.type === 'application/pdf' ||
    file.type.startsWith('text/') ||
    file.type.includes('presentation');
  const isImage = allowImages && file.type.startsWith('image/');
  if (!isDoc && !isImage) {
    showToast(
      allowImages
        ? 'Unsupported file. Choose PDF, PPTX, TXT, or an image.'
        : 'Unsupported file. Choose a PDF, PPTX, or TXT document.',
      'error'
    );
    return null;
  }
  if (file.size > MAX_EXTRACTED_FILE_BYTES) {
    showToast(`${file.name} exceeds 15 MB limit.`, 'error');
    return null;
  }
  return file;
}

export function SmartStudySuite({ onBack }: SmartStudySuiteProps) {
  const [activeFeature, setActiveFeature] = useState<SuiteFeature>(null);

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors overflow-hidden">
      <AnimatePresence mode="wait">
        {!activeFeature ? (
          <motion.div
            key="suite-home"
            initial={{ opacity: 0, x: -18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -18 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 flex flex-col"
          >
            <SuiteHome onBack={onBack} onSelect={setActiveFeature} />
          </motion.div>
        ) : activeFeature === 'code' ? (
          <motion.div
            key="suite-code"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 flex flex-col"
          >
            <CodeExplainer onBack={() => setActiveFeature(null)} />
          </motion.div>
        ) : activeFeature === 'slide' ? (
          <motion.div
            key="suite-slide"
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 flex flex-col"
          >
            <SlideAnalyzer onBack={() => setActiveFeature(null)} />
          </motion.div>
        ) : (
          <motion.div
            key={`suite-${activeFeature}`}
            initial={{ opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 24 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 flex flex-col"
          >
            <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center gap-3">
              <button
                onClick={() => setActiveFeature(null)}
                aria-label="Go back"
                className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
              >
                <ChevronLeft size={20} />
              </button>
              <div className="min-w-0">
                <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">
                  {activeFeature === 'notes' && 'PDF to Smart Notes'}
                  {activeFeature === 'planner' && 'AI Study Planner'}
                  {activeFeature === 'viva' && 'Interactive Mock Viva'}
                  {activeFeature === 'quiz' && 'AI MCQ Quiz Engine'}
                </h1>
                <p className="text-[11px] text-blue-100/90 font-medium mt-0.5 truncate">
                  {activeFeature === 'notes' && 'Intelligent summarization'}
                  {activeFeature === 'planner' && 'Custom schedule generator'}
                  {activeFeature === 'viva' && 'Answer grading & feedback'}
                  {activeFeature === 'quiz' && 'Instant self-assessment'}
                </p>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto no-scrollbar">
              {activeFeature === 'notes' && <PDBSmartNotes />}
              {activeFeature === 'planner' && <AIStudyPlanner />}
              {activeFeature === 'viva' && <AIVivaPrep />}
              {activeFeature === 'quiz' && <AIMCQQuiz />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function SuiteHome({ onBack, onSelect }: { onBack: () => void; onSelect: (f: SuiteFeature) => void }) {
  return (
    <div className="flex-1 safe-bottom-scroll flex flex-col">
      <header className="px-5 safe-top-header ax-brand-header text-white sticky top-0 z-30 flex items-center gap-3">
        <button
          onClick={onBack}
          aria-label="Go back"
          className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center justify-between flex-1 min-w-0 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
              <BookOpen size={19} />
            </div>
            <div className="min-w-0">
              <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">Smart Study Suite</h1>
              <p className="text-[11px] text-blue-100/90 font-medium mt-0.5 truncate">6 Tools · Powered by Xyra AI</p>
            </div>
          </div>
          <div className="w-9 h-9 rounded-xl overflow-hidden border border-white/30 shadow-xs shrink-0" title="Powered by Xyra AI">
            <img
              src="/assets/images/xyra-ai-logo.png"
              alt="Xyra AI"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </header>

      <div className="p-5 space-y-2.5">
        <div className="pb-1">
          <PageFeatureBanner banner={PAGE_BANNERS.smartStudy} />
        </div>

        <FeatureCard
          icon={<Presentation className="text-white" size={19} />}
          iconBg="bg-[#1A64F0]"
          barClass="bg-[#1A64F0]"
          title="Slide AI"
          tag="AI"
          desc="Summarize lecture slides into quick notes"
          onClick={() => onSelect('slide')}
        />
        <FeatureCard
          icon={<Code className="text-white" size={19} />}
          iconBg="bg-[#1555D4]"
          barClass="bg-[#6366F1]"
          title="Code Lab"
          tag="Lab"
          desc="Explain, debug & trace code snippets"
          onClick={() => onSelect('code')}
        />
        <FeatureCard
          icon={<FileText className="text-white" size={19} />}
          iconBg="bg-[#1D4ED8]"
          barClass="bg-[#0284C7]"
          title="PDF to Smart Notes"
          desc="Turn PDFs into concise exam notes"
          onClick={() => onSelect('notes')}
        />
        <FeatureCard
          icon={<Brain className="text-white" size={19} />}
          iconBg="bg-[#134AC0]"
          barClass="bg-[#10B981]"
          title="AI MCQ Quiz Mode"
          desc="5-question practice tests on any topic"
          onClick={() => onSelect('quiz')}
        />
        <FeatureCard
          icon={<Zap className="text-white" size={19} />}
          iconBg="bg-[#0F47BE]"
          barClass="bg-[#8B5CF6]"
          title="Interactive Mock Viva"
          desc="Oral questions with graded feedback"
          onClick={() => onSelect('viva')}
        />
        <FeatureCard
          icon={<Calendar className="text-white" size={19} />}
          iconBg="bg-[#0E3EA8]"
          barClass="bg-[#1A64F0]"
          title="AI Study Planner"
          desc="Custom daily routine for exams"
          onClick={() => onSelect('planner')}
        />
      </div>
    </div>
  );
}

function FeatureCard({
  icon,
  iconBg,
  barClass,
  title,
  tag,
  desc,
  onClick,
}: {
  icon: any;
  iconBg: string;
  barClass: string;
  title: string;
  tag?: string;
  desc: string;
  onClick: () => void;
}) {
  return (
    <TapRippleButton
      onClick={onClick}
      whileTapScale={0.985}
      className="w-full p-4 text-left rounded-[20px] ax-card clay-hover flex items-center gap-3.5 group"
    >
      {/* Left Vertical Color Bar matching Routine Card */}
      <div className={`w-1 self-stretch min-h-[42px] rounded-full shrink-0 ${barClass}`} />

      {/* Solid Brand-Blue Icon Well */}
      <div className={`w-10 h-10 rounded-[12px] clay-icon-well flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${iconBg}`}>
        {icon}
      </div>

      {/* Main Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="text-[15px] font-bold text-[#0F172A] dark:text-white tracking-tight truncate">
            {title}
          </h3>
          {tag && (
            <span className="px-1.5 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#192B52] text-[#1A64F0] dark:text-[#60A5FA] text-[10px] font-bold uppercase tracking-wide shrink-0">
              {tag}
            </span>
          )}
        </div>
        <p className="text-[12.5px] text-[#64748B] dark:text-slate-400 font-medium mt-0.5 truncate">
          {desc}
        </p>
      </div>

      <ChevronRight size={17} className="text-[#94A3B8] group-hover:text-[#1A64F0] group-hover:translate-x-0.5 transition-all shrink-0" />
    </TapRippleButton>
  );
}

/* Sub-Feature 1: Smart Notes */
function PDBSmartNotes() {
  const { user } = useAuth();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<'short' | 'suggestion'>('short');
  const [isGenerating, setIsGenerating] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [isHandwritten, setIsHandwritten] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleGenerate = async () => {
    if (!file || isGenerating) return;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsGenerating(true);
    try {
      const extracted = await extractDocumentContent(file);
      if (controller.signal.aborted) return;
      if (!extracted.text || extracted.text.trim().length === 0) {
        showToast(extracted.error || 'Could not extract readable text from this file.', 'error');
        return;
      }

      const { generateContent } = await import('../services/geminiService');
      const topic = mode === 'suggestion' ? 'exam suggestions' : 'short notes';

      const prompt = `Act as an academic expert. Based strictly on the extracted slide/file text below:
--- START OF MATERIAL: ${file.name} (${extracted.pageCount} pages) ---
${extracted.text}
--- END OF MATERIAL ---

Please generate ${topic}. Use clear bullet points and bold headings. Ensure the output is highly educational and academically accurate.`;

      const result = await generateContent(prompt, undefined, undefined, 'general', controller.signal);
      if (controller.signal.aborted) return;
      setOutput(result || 'Failed to generate notes.');

      if (result && user?.id) {
        try {
          await addDoc(collection(db, 'users', user.id, 'studyNotes'), {
            userId: user.id,
            title: `${file.name} (${mode === 'suggestion' ? 'Suggestions' : 'Short Notes'})`.slice(0, 180),
            content: result.slice(0, 45000),
            type: 'Smart Notes',
            createdAt: serverTimestamp(),
          });
          void awardStudyPoints(user.id, 15, { incrementNotes: true });
          showToast('Saved to your AI Study Notes! (+15 XP)', 'success');
        } catch (saveErr) {
          console.warn('Could not save smart note:', saveErr);
        }
      }
    } catch (error: any) {
      if (error?.name === 'AbortError') return;
      console.error(error);
      showToast(error.message || 'Failed to connect to AI service.', 'error');
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setIsGenerating(false);
    }
  };

  return (
    <div className="p-5 space-y-5 safe-bottom-scroll">
      <div
        className={`clay-glass p-7 border-2 border-dashed rounded-[22px] text-center transition-colors ${
          file
            ? '!border-[#1A64F0]/55 !bg-[#EBF3FF]/80 dark:!bg-[#1A64F0]/15'
            : '!border-[#B8D5FF] dark:!border-blue-500/30'
        }`}
      >
        <div className="w-14 h-14 bg-[#EBF3FF] dark:bg-slate-800 border border-[#D4E4FC] dark:border-slate-700 clay-icon-well rounded-[16px] flex items-center justify-center mx-auto mb-3.5">
          <FileUp className={file ? 'text-[#1A64F0]' : 'text-[#64748B]'} size={26} />
        </div>
        <p className="text-xs font-bold text-[#0F172A] dark:text-slate-200 truncate px-2">
          {file ? file.name : 'Upload PDF, PPTX, or TXT Slides'}
        </p>
        <input
          type="file"
          className="hidden"
          id="pdf-upload"
          accept=".pdf,.pptx,.txt"
          onChange={(e) => {
            const valid = validateStudyUpload(e.target.files?.[0] || null, false);
            if (!valid) {
              e.target.value = '';
              return;
            }
            setFile(valid);
          }}
        />
        <label
          htmlFor="pdf-upload"
          className="mt-4 inline-block px-6 py-2.5 gradient-btn rounded-[12px] text-[11px] uppercase tracking-wider cursor-pointer"
        >
          Select File
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {[
          { id: 'short', label: 'Short Notes', icon: <ClipboardList size={15} /> },
          { id: 'suggestion', label: 'Exam Suggestions', icon: <Pen size={15} /> },
        ].map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id as any)}
            className={`flex items-center justify-center gap-2 p-3.5 rounded-[16px] transition-all ${
              mode === m.id
                ? 'clay-glass-blue text-white'
                : 'clay-glass clay-hover text-[#475569] dark:text-slate-400'
            }`}
          >
            {m.icon}
            <span className="text-[11px] font-bold uppercase tracking-wider">{m.label}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between p-4 clay-glass rounded-[18px]">
        <div className="flex items-center gap-3">
          <PenTool size={17} className="text-[#1A64F0] dark:text-[#60A5FA]" />
          <span className="text-xs font-bold text-[#0F172A] dark:text-slate-200">Handwritten Paper Style</span>
        </div>
        <button
          onClick={() => setIsHandwritten(!isHandwritten)}
          className={`w-12 h-6 rounded-full transition-all flex items-center p-1 ${
            isHandwritten ? 'bg-[#10B981]' : 'bg-slate-200 dark:bg-slate-700'
          }`}
        >
          <div className={`w-4 h-4 bg-white rounded-full shadow-sm transition-all ${isHandwritten ? 'translate-x-6' : ''}`} />
        </button>
      </div>

      <button
        onClick={handleGenerate}
        disabled={!file || isGenerating}
        className="w-full py-4 gradient-btn rounded-[16px] text-xs uppercase tracking-wider disabled:opacity-50"
      >
        {isGenerating ? 'Analyzing Material...' : 'Generate Smart Notes'}
      </button>

      {isGenerating ? (
        <SmartStudySkeleton variant="notes" isHandwritten={isHandwritten} />
      ) : (
        output && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className={`p-5 rounded-[20px] ${
              isHandwritten
                ? 'bg-[#fcfaf0] border border-[#e8e4d8] text-slate-800 shadow-md'
                : 'clay-glass text-[#0F172A] dark:text-slate-200'
            }`}
          >
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-[11px] font-extrabold text-[#64748B] uppercase tracking-wider">Generated Study Notes</h4>
              <CheckCircle2 className="text-[#10B981]" size={16} />
            </div>
            <div className="text-sm leading-relaxed mb-4">
              <SafeMarkdown content={output} handwritten={isHandwritten} />
            </div>
            <SaveToDriveButton
              className="w-full"
              label="Save Notes PDF to Google Drive"
              getPayload={() => ({
                subfolder: 'Study Notes',
                fileName: `${(file?.name || 'Smart_Notes').replace(/\.[^/.]+$/, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 32)}_${mode}.pdf`,
                mimeType: 'application/pdf',
                data: buildGenericAcademicPDFBlob(
                  `${file?.name || 'Study Material'} (${mode === 'suggestion' ? 'Exam Suggestions' : 'Short Notes'})`,
                  'Academic X Smart Study Notes',
                  output
                ),
              })}
            />
          </motion.div>
        )
      )}
    </div>
  );
}

/* Sub-Feature 2: AI Study Planner */
function AIStudyPlanner() {
  const { openEventForm, todayStr } = useAcademicCalendar();
  const [plannerData, setPlannerData] = useState({
    subjects: '',
    examDate: '',
    weakTopics: '',
    availableTime: '4',
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleGeneratePlan = async () => {
    if (isGenerating) return;
    if (!plannerData.subjects.trim()) {
      showToast('Please enter at least one subject to plan.', 'error');
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsGenerating(true);
    try {
      const { generateContent } = await import('../services/geminiService');
      const context = `Subjects: ${plannerData.subjects.trim()}\nExam on: ${plannerData.examDate || 'Not specified'}\nWeak Topics: ${plannerData.weakTopics.trim() || 'None listed'}\nTime per day: ${plannerData.availableTime} hours.`;
      const prompt = `Create a structured student study routine based on: ${context}. Include daily time blocks, revision checkpoints, and active recall tips. Use bold headings.`;
      const result = await generateContent(prompt, undefined, undefined, 'general', controller.signal);
      if (controller.signal.aborted) return;
      setPlan(result || 'Failed to generate plan.');
    } catch (error: any) {
      if (error?.name === 'AbortError') return;
      console.error(error);
      showToast(error.message || 'Failed to generate study plan.', 'error');
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setIsGenerating(false);
    }
  };

  return (
    <div className="p-5 space-y-5 safe-bottom-scroll">
      <div className="clay-glass p-5 rounded-[20px] space-y-4">
        <InputGroup
          label="Subjects to Study"
          placeholder="e.g. Computer Networks, OS, AI"
          value={plannerData.subjects}
          onChange={(v) => setPlannerData({ ...plannerData, subjects: v })}
        />
        <InputGroup
          label="Target Exam Date"
          type="date"
          value={plannerData.examDate}
          onChange={(v) => setPlannerData({ ...plannerData, examDate: v })}
        />
        <InputGroup
          label="Weak Topics"
          placeholder="e.g. Subnetting, Deadlocks, A* Search"
          value={plannerData.weakTopics}
          onChange={(v) => setPlannerData({ ...plannerData, weakTopics: v })}
        />

        <div className="space-y-2">
          <label className="text-[11px] font-bold text-[#475569] dark:text-slate-400 uppercase tracking-wider">
            Study Hours / Day
          </label>
          <div className="flex items-center gap-3.5 bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3.5 rounded-[14px]">
            <Clock className="text-[#1A64F0] dark:text-[#60A5FA]" size={18} />
            <input
              type="range"
              min="1"
              max="12"
              step="1"
              className="flex-1 accent-[#1A64F0]"
              value={plannerData.availableTime}
              onChange={(e) => setPlannerData({ ...plannerData, availableTime: e.target.value })}
            />
            <span className="text-sm font-extrabold font-mono text-[#1A64F0] dark:text-[#60A5FA] w-8 text-right">
              {plannerData.availableTime}h
            </span>
          </div>
        </div>
      </div>

      <button
        onClick={handleGeneratePlan}
        disabled={isGenerating}
        className="w-full py-4 gradient-btn rounded-[14px] font-bold text-xs uppercase tracking-wider"
      >
        {isGenerating ? 'Personalizing Strategy...' : 'Construct My Study Plan'}
      </button>

      {isGenerating ? (
        <SmartStudySkeleton variant="planner" />
      ) : (
        plan && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            className="clay-glass p-5 rounded-[20px]"
          >
            <div className="flex items-center gap-2 mb-3.5">
              <Target className="text-[#1A64F0] dark:text-[#60A5FA]" size={17} />
              <h4 className="text-[11px] font-extrabold text-[#0F172A] dark:text-slate-200 uppercase tracking-wider">
                Tailored Study Protocol
              </h4>
            </div>
            <div className="text-sm text-[#334155] dark:text-slate-300 leading-relaxed mb-4">
              <SafeMarkdown content={plan} />
            </div>
            <div className="space-y-2.5">
              <TapRippleButton
                type="button"
                onClick={() =>
                  openEventForm(
                    plannerData.examDate ? 'exam' : 'study',
                    plannerData.examDate || todayStr,
                    null
                  )
                }
                className="w-full py-3 rounded-[13px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#D4E4FC] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-xs font-extrabold flex items-center justify-center gap-2"
              >
                <Calendar size={15} />
                <span>
                  {plannerData.examDate
                    ? `Add Target Exam (${plannerData.examDate}) to Calendar`
                    : 'Schedule Study Session on Calendar'}
                </span>
              </TapRippleButton>

              <SaveToDriveButton
                className="w-full"
                label="Save Study Plan PDF to Google Drive"
                getPayload={() => ({
                  subfolder: 'Study Notes',
                  fileName: `Study_Plan_${new Date().toISOString().split('T')[0]}.pdf`,
                  mimeType: 'application/pdf',
                  data: buildGenericAcademicPDFBlob(
                    `Study Plan: ${plannerData.subjects.trim() || 'Exam Prep'}`,
                    plannerData.examDate ? `Target Exam: ${plannerData.examDate}` : 'Academic X Study Planner',
                    plan
                  ),
                })}
              />
            </div>
          </motion.div>
        )
      )}
    </div>
  );
}

function InputGroup({
  label,
  type = 'text',
  placeholder,
  value,
  onChange,
}: {
  label: string;
  type?: string;
  placeholder?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-[11px] font-bold text-[#475569] dark:text-slate-400 uppercase tracking-wider">{label}</label>
      <input
        type={type}
        placeholder={placeholder}
        className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3.5 rounded-[14px] text-xs font-bold text-[#0F172A] dark:text-slate-100 outline-none focus:border-[#1A64F0] transition-all"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/* Sub-Feature 3: Interactive Mock Viva with AI Answer Grading */
function AIVivaPrep() {
  const [file, setFile] = useState<File | null>(null);
  const [topicInput, setTopicInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [evaluations, setEvaluations] = useState<Record<number, string>>({});
  const [evaluatingIdx, setEvaluatingIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleProcess = async () => {
    if (isGenerating) return;
    if (!file && !topicInput.trim()) {
      showToast('Enter a topic or attach a file first', 'error');
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsGenerating(true);
    try {
      let sourceContent = topicInput.trim();
      let base64Image: string | undefined = undefined;
      if (file) {
        if (file.type.startsWith('image/')) {
          const { compressImage, IMAGE_COMPRESSION_PRESETS } = await import('../utils/imageCompressor');
          const compressed = await compressImage(file, IMAGE_COMPRESSION_PRESETS.aiAnalysis);
          base64Image = compressed.dataUrl;
        } else {
          const extracted = await extractDocumentContent(file);
          if (extracted.text) {
            sourceContent = `${sourceContent}\n${extracted.text}`.trim();
          } else if (!sourceContent) {
            showToast(extracted.error || 'Could not extract readable text from attached file.', 'error');
            return;
          }
        }
      }
      if (controller.signal.aborted) return;

      const { generateContent } = await import('../services/geminiService');
      const prompt = `Based on this Computer Science / academic topic or attached study material:
---
${sourceContent || 'Analyze the attached academic slide/photo.'}
---
Generate 5 realistic university Viva (oral exam) questions.
Return ONLY the 5 questions, one per line, without numbering or extra commentary.`;

      const text = await generateContent(prompt, base64Image, undefined, 'general', controller.signal);
      if (controller.signal.aborted) return;
      const lines =
        text
          .split('\n')
          .map((l: string) => l.trim().replace(/^\d+[\.\)]\s*/, '').replace(/^-\s+/, '').trim())
          .filter((l: string) => l.length > 5)
          .slice(0, 5) || [];
      setQuestions(lines);
      setAnswers({});
      setEvaluations({});
    } catch (error: any) {
      if (error?.name === 'AbortError') return;
      console.error(error);
      showToast('Could not generate viva questions', 'error');
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setIsGenerating(false);
    }
  };

  const evaluateAnswer = async (idx: number) => {
    if (evaluatingIdx !== null) return;
    const userAns = (answers[idx] || '').trim();
    if (!userAns) {
      showToast('Type your answer first to get AI grading', 'error');
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setEvaluatingIdx(idx);
    try {
      const { generateContent } = await import('../services/geminiService');
      const prompt = `Viva Question: "${questions[idx]}"
Student's Answer: "${userAns}"
Act as a university professor. Give a score out of 10 (e.g. "Score: 8/10") and a concise 2-sentence feedback with the ideal key point. Plain text only.`;
      const res = await generateContent(prompt, undefined, undefined, 'general', controller.signal);
      if (controller.signal.aborted) return;
      setEvaluations((prev) => ({ ...prev, [idx]: res.trim() }));
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error(e);
      showToast('Failed to evaluate answer', 'error');
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setEvaluatingIdx(null);
    }
  };

  return (
    <div className="p-5 space-y-5 safe-bottom-scroll">
      {isGenerating ? (
        <SmartStudySkeleton variant="viva" />
      ) : !questions.length ? (
        <div className="clay-glass p-6 rounded-[20px] space-y-4">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 clay-icon-well rounded-[16px] flex items-center justify-center text-amber-600 dark:text-amber-400 mx-auto">
              <FileQuestion size={28} />
            </div>
            <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white">Interactive Mock Viva</h3>
            <p className="text-xs text-[#475569] dark:text-slate-400">
              Enter your lab/course topic or upload slides to practice viva questions with AI grading.
            </p>
          </div>

          <input
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            placeholder="e.g. OSI Model, TCP/IP, Binary Search Trees..."
            className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3.5 rounded-[14px] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
          />

          <input
            type="file"
            ref={fileInputRef}
            className="hidden"
            accept=".pdf,.pptx,.txt,image/*"
            onChange={(e) => {
              const valid = validateStudyUpload(e.target.files?.[0] || null, true);
              if (!valid) {
                e.target.value = '';
                return;
              }
              setFile(valid);
            }}
          />

          <button
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-3.5 bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] rounded-[14px] text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-2"
          >
            {file ? <CheckCircle2 size={14} className="text-emerald-500" /> : <Upload size={14} />}
            {file ? file.name : 'Or Attach Slide / PDF (Optional)'}
          </button>

          <button
            onClick={handleProcess}
            disabled={isGenerating}
            className="w-full py-4 gradient-btn rounded-[14px] font-bold text-xs uppercase tracking-wider"
          >
            {isGenerating ? 'Preparing Viva Board...' : 'Start Viva Session'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {questions.map((q, idx) => (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={idx}
              className="clay-glass p-5 rounded-[20px] space-y-3.5"
            >
              <div className="flex items-start gap-3">
                <div className="w-7 h-7 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] dark:border-[#1A64F0]/30 flex items-center justify-center text-[#1A64F0] dark:text-[#60A5FA] font-extrabold text-xs shrink-0">
                  Q{idx + 1}
                </div>
                <p className="text-xs font-bold text-[#0F172A] dark:text-slate-100 leading-relaxed">{q}</p>
              </div>

              <div className="flex gap-2">
                <input
                  value={answers[idx] || ''}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [idx]: e.target.value }))}
                  placeholder="Type your viva answer here..."
                  className="flex-1 bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 rounded-[12px] px-3.5 py-2.5 text-xs font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
                />
                <button
                  onClick={() => evaluateAnswer(idx)}
                  disabled={evaluatingIdx === idx}
                  className="px-3.5 py-2.5 rounded-[12px] bg-gradient-to-r from-[#2B7BFF] to-[#1A64F0] text-white text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
                >
                  <Send size={12} />
                  {evaluatingIdx === idx ? '...' : 'Grade'}
                </button>
              </div>

              {evaluations[idx] && (
                <div className="p-3.5 rounded-[14px] bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-xs text-[#0F172A] dark:text-slate-200 font-medium leading-relaxed space-y-1">
                  <p>{evaluations[idx]}</p>
                  <p className="text-[10px] text-[#64748B] font-semibold">
                    AI Practice Feedback (not an official university grade)
                  </p>
                </div>
              )}
            </motion.div>
          ))}
          <button
            onClick={() => setQuestions([])}
            className="w-full py-3.5 bg-[#EBF3FF] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 text-[#1A64F0] dark:text-[#60A5FA] rounded-[14px] text-xs font-bold uppercase tracking-wider"
          >
            Start New Viva Topic
          </button>
        </div>
      )}
    </div>
  );
}

/* Sub-Feature 4: AI MCQ Quiz Mode */
interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

function extractJsonArraySafe(raw: string): unknown[] | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const direct = JSON.parse(cleaned);
    if (Array.isArray(direct)) return direct;
  } catch {
    // scan for balanced JSON array substring
  }

  for (let start = cleaned.indexOf('['); start !== -1; start = cleaned.indexOf('[', start + 1)) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let i = start; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\' && inString) {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === '[') depth++;
        else if (ch === ']') {
          depth--;
          if (depth === 0) {
            try {
              const candidate = JSON.parse(cleaned.slice(start, i + 1));
              if (Array.isArray(candidate)) return candidate;
            } catch {
              break;
            }
          }
        }
      }
    }
  }
  return null;
}

function AIMCQQuiz() {
  const [topic, setTopic] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const generateQuiz = async () => {
    if (isLoading) return;
    if (!topic.trim()) {
      showToast('Enter a course or topic for the quiz', 'error');
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);
    try {
      const { generateContent } = await import('../services/geminiService');
      const prompt = `Generate a 5-question multiple choice quiz on "${topic}" for a university Computer Science student.
Return ONLY valid JSON array of 5 objects with exact keys:
[
  {
    "question": "...",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctIndex": 0,
    "explanation": "Brief 1-sentence reason"
  }
]`;
      const raw = await generateContent(prompt, undefined, undefined, 'general', controller.signal);
      if (controller.signal.aborted) return;
      const parsed = extractJsonArraySafe(raw);
      if (Array.isArray(parsed)) {
        const validQuestions: QuizQuestion[] = parsed
          .filter(
            (q: any) =>
              q &&
              typeof q.question === 'string' &&
              q.question.trim().length > 0 &&
              Array.isArray(q.options) &&
              q.options.length >= 2 &&
              q.options.every((opt: any) => typeof opt === 'string') &&
              typeof q.correctIndex === 'number' &&
              q.correctIndex >= 0 &&
              q.correctIndex < q.options.length
          )
          .slice(0, 5)
          .map((q: any) => ({
            question: q.question.trim(),
            options: q.options.slice(0, 4),
            correctIndex: q.correctIndex,
            explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
          }));

        if (validQuestions.length > 0) {
          setQuestions(validQuestions);
          setSelectedAnswers({});
          return;
        }
      }
      throw new Error('Could not parse valid quiz JSON');
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      console.error(e);
      showToast('Could not generate valid quiz questions. Try a clearer topic name.', 'error');
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setIsLoading(false);
    }
  };

  const answeredCount = Object.keys(selectedAnswers).length;
  const correctCount = questions.reduce((acc, q, idx) => {
    return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
  }, 0);

  return (
    <div className="p-5 space-y-5 safe-bottom-scroll">
      {isLoading ? (
        <SmartStudySkeleton variant="quiz" />
      ) : !questions.length ? (
        <div className="clay-glass p-6 rounded-[20px] space-y-4">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 rounded-[16px] bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 clay-icon-well text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
              <Brain size={28} />
            </div>
            <h3 className="text-base font-extrabold text-[#0F172A] dark:text-white">Instant AI MCQ Quiz</h3>
            <p className="text-xs text-[#475569] dark:text-slate-400">
              Test your preparation before Class Tests (CT) or Finals.
            </p>
          </div>
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Enter topic (e.g. SQL Joins, Deadlocks, Dijkstra's Algorithm)"
            className="w-full bg-[#EDF3FC] dark:bg-slate-800 border border-[#DCE8FA] dark:border-slate-700 p-3.5 rounded-[14px] text-xs font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
          />
          <button
            onClick={generateQuiz}
            disabled={isLoading}
            className="w-full py-4 rounded-[14px] gradient-btn font-bold text-xs uppercase tracking-wider"
          >
            {isLoading ? 'Generating 5 MCQs...' : 'Start 5-Question Quiz'}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {answeredCount === questions.length && (
            <div className="aurora-hero p-5 rounded-[18px] text-white flex items-center justify-between shadow-[0_14px_30px_-8px_rgba(26,100,240,0.38)] border border-[#22D3EE]/30">
              <div className="flex items-center gap-3.5 relative z-10">
                <RadialGauge
                  progress={Math.round((correctCount / Math.max(1, questions.length)) * 100)}
                  size={56}
                  strokeWidth={6}
                  trackClassName="text-white/20"
                >
                  <Award size={20} style={{ color: '#A5F3FC' }} />
                </RadialGauge>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A5F3FC]">
                    Quiz Completed
                  </p>
                  <h4 className="text-xl font-extrabold text-white">
                    Score: <AnimatedCounter value={correctCount} /> / {questions.length}
                  </h4>
                </div>
              </div>
              <TapRippleButton
                onClick={() => {
                  setQuestions([]);
                  setSelectedAnswers({});
                }}
                className="relative z-10 min-h-[38px] px-3.5 py-2 rounded-[12px] bg-white hover:bg-[#EBF3FF] text-[11px] font-extrabold text-[#1A64F0] shadow-sm flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={13} /> New Quiz
              </TapRippleButton>
            </div>
          )}

          {questions.map((q, qIdx) => {
            const picked = selectedAnswers[qIdx];
            const isAnswered = picked !== undefined;

            return (
              <div
                key={qIdx}
                className="clay-glass p-5 rounded-[20px] space-y-3"
              >
                <p className="text-xs font-extrabold text-[#0F172A] dark:text-white leading-relaxed">
                  {qIdx + 1}. {q.question}
                </p>
                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => {
                    let btnClass =
                      'bg-[#F5F8FF] dark:bg-slate-800 text-[#334155] dark:text-slate-200 border-[#E2E8F0] dark:border-slate-700 hover:border-[#1A64F0]/50';
                    if (isAnswered) {
                      if (oIdx === q.correctIndex) {
                        btnClass = 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-400';
                      } else if (oIdx === picked) {
                        btnClass = 'bg-rose-50 dark:bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-400';
                      }
                    }
                    return (
                      <button
                        key={oIdx}
                        disabled={isAnswered}
                        onClick={() => setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                        className={`w-full text-left p-3 rounded-[12px] border text-xs font-bold transition-all ${btnClass}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {isAnswered && q.explanation && (
                  <p className="text-[11px] text-[#475569] dark:text-slate-400 font-medium pt-1">
                    💡 {q.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
