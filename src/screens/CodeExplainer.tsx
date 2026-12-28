/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ChevronLeft, Code, Terminal, Trash2, Copy, Check, GitBranch } from 'lucide-react';
import { useState, useMemo, useRef, useEffect } from 'react';
import { CodeExplainerSkeleton } from '../components/SkeletonLoaders';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { showToast } from '../components/Toast';
import { SaveToDriveButton } from '../components/SaveToDriveButton';
import { buildGenericAcademicPDFBlob } from '../utils/pdfGenerator';
import { copyTextToClipboard } from '../utils/clipboard';

interface CodeExplainerProps {
  onBack: () => void;
}

const LANGUAGES = ['C', 'C++', 'Java', 'Python', 'JavaScript'];
const MAX_CODE_CHARS = 11500;

function splitExplanationAndFlowchart(markdown: string): {
  explanationBody: string;
  flowchartBody: string;
  flowSteps: string[];
} {
  const lines = markdown.split('\n');
  const headingIdx = lines.findIndex((line) =>
    /^\s*(?:#{1,4}\s*|\*\*\s*)(?:\d+[\.\)]\s*)?(?:flowchart(?:\s+steps)?|control\s*flow(?:\s*trace|\s*steps)?)/i.test(
      line.trim()
    )
  );

  let explanationBody = markdown;
  let flowchartBody = '';

  if (headingIdx >= 0) {
    const before = lines.slice(0, headingIdx).join('\n').trim();
    const after = lines.slice(headingIdx).join('\n').trim();
    explanationBody = before || markdown;
    flowchartBody = after;
  }

  const flowSteps = (flowchartBody || markdown)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^(\d+[\.\)]|[-*•])\s+/.test(l))
    .map((l) => l.replace(/^(\d+[\.\)]|[-*•])\s+/, '').trim())
    .filter(Boolean);

  return { explanationBody, flowchartBody, flowSteps };
}

export function CodeExplainer({ onBack }: CodeExplainerProps) {
  const prefersReduced = useReducedMotion();
  const [activeLang, setActiveLang] = useState('Python');
  const [activeTab, setActiveTab] = useState('Code');
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState(`def binary_search(arr, target):
    left, right = 0, len(arr) - 1
    while left <= right:
        mid = (left + right) // 2
        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1`);
  const [isExplaining, setIsExplaining] = useState(false);
  const [explanation, setExplanation] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleExplain = async () => {
    if (isExplaining) return;
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      showToast('Paste source code first before analyzing.', 'error');
      return;
    }
    if (trimmedCode.length > MAX_CODE_CHARS) {
      showToast(
        `Code exceeds ${MAX_CODE_CHARS.toLocaleString()} characters limit. Please split into smaller snippets.`,
        'error'
      );
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsExplaining(true);
    setExplanation(null);
    setActiveTab('Explanation');
    try {
      const { generateContent } = await import('../services/geminiService');
      const prompt = `Analyze the following ${activeLang} code via static code review (do not claim verified runtime execution).
1. Explain step-by-step logic in clear student-friendly headings and bullet points.
2. State estimated theoretical time/space complexity clearly as static analysis.
3. Include a clearly formatted "Flowchart Steps" section tracing control flow.

Code (${activeLang}):
\`\`\`${activeLang.toLowerCase()}
${trimmedCode}
\`\`\``;
      const result = await generateContent(prompt, undefined, undefined, 'code', controller.signal);
      if (controller.signal.aborted) return;
      setExplanation(result || 'Failed to generate explanation.');
    } catch (error: any) {
      if (error?.name === 'AbortError') return;
      console.error(error);
      showToast(error.message || 'Failed to explain code.', 'error');
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsExplaining(false);
    }
  };

  const parsedSections = useMemo(
    () => (explanation ? splitExplanationAndFlowchart(explanation) : null),
    [explanation]
  );

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1800);
    } else {
      showToast('Could not copy code to clipboard.', 'error');
    }
  };

  return (
    <div className="min-h-[100dvh] bg-transparent flex flex-col transition-colors">
      <header className="px-5 safe-top-header ax-brand-header text-white flex items-center gap-3.5 sticky top-0 z-30">
        <button
          type="button"
          onClick={onBack}
          aria-label="Go Back"
          className="w-10 h-10 bg-white/15 hover:bg-white/25 border border-white/25 rounded-[13px] flex items-center justify-center text-white active:scale-90 transition-all shrink-0 cursor-pointer"
        >
          <ChevronLeft size={20} />
        </button>
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 bg-white/15 border border-white/25 rounded-[13px] flex items-center justify-center text-white shrink-0">
            <Code size={19} />
          </div>
          <div className="min-w-0">
            <h1 className="text-[18px] font-extrabold text-white tracking-tight leading-tight truncate">Code Explainer</h1>
            <p className="text-[11px] font-medium text-blue-100/90 mt-0.5 truncate">Paste code → Get explanation + flowchart</p>
          </div>
        </div>
      </header>

      <div className="p-5 flex-1 flex flex-col safe-bottom-scroll">
        {/* Language Selector */}
        <div className="flex flex-wrap gap-2 mb-4">
          {LANGUAGES.map((lang) => (
            <motion.button
              key={lang}
              type="button"
              whileHover={prefersReduced ? undefined : { y: -2, scale: 1.03 }}
              whileTap={prefersReduced ? undefined : { scale: 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              onClick={() => setActiveLang(lang)}
              className={`px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${
                activeLang === lang
                  ? 'clay-glass-blue text-white'
                  : 'clay-glass clay-hover text-[#475569] dark:text-slate-400'
              }`}
            >
              {lang}
            </motion.button>
          ))}
        </div>

        <div className="flex-1 flex flex-col">
          {/* Segmented Tabs with Shared Spring Indicator */}
          <div className="clay-glass p-1.5 rounded-[16px] flex gap-1 mb-4 transition-colors">
            {['Code', 'Explanation', 'Flowchart'].map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`relative flex-1 py-2.5 px-2 rounded-[11px] text-[11px] font-bold transition-colors cursor-pointer ${
                  activeTab === tab
                    ? 'text-white'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#1A64F0] dark:hover:text-[#38BDF8]'
                }`}
              >
                {activeTab === tab && (
                  <motion.span
                    layoutId="codeExplainerTabPill"
                    transition={prefersReduced ? { duration: 0.08 } : { type: 'spring', stiffness: 440, damping: 32 }}
                    className="absolute inset-0 rounded-[11px] clay-glass-blue"
                  />
                )}
                <span className="relative z-10">{tab}</span>
              </button>
            ))}
          </div>

          {/* Container */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="flex-1 clay-glass rounded-[22px] p-4 flex flex-col relative overflow-hidden"
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="flex-1 flex flex-col"
              >
            {activeTab === 'Code' ? (
              <>
                <div className="flex items-center justify-between px-3.5 py-2.5 bg-gradient-to-r from-[#0B1641] via-[#0F246B] to-[#0B1641] rounded-t-[14px] border-b border-[#1E3B78]">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500/85" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400/85" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/85" />
                    <span className="ml-2 text-[10.5px] font-mono text-[#A5F3FC] font-bold">{activeLang}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-mono font-bold tabular-nums ${
                        code.trim().length > MAX_CODE_CHARS ? 'text-rose-300' : 'text-blue-200/80'
                      }`}
                    >
                      {code.trim().length.toLocaleString()}/{MAX_CODE_CHARS.toLocaleString()}
                    </span>
                    <button
                      onClick={handleCopy}
                      className="px-2.5 py-1 rounded-lg bg-[#1A64F0]/35 hover:bg-[#1A64F0]/55 border border-[#60A5FA]/40 text-white text-[10px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      {copied ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <textarea
                  className="flex-1 min-h-[260px] w-full font-mono text-xs text-slate-100 bg-[#070E28] border-x border-b border-[#1E3B78]/70 p-4 rounded-b-[14px] resize-none focus:outline-none leading-relaxed placeholder:text-slate-400"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Paste your source code here..."
                />

                <div className="mt-4 flex items-center gap-3">
                  <button
                    onClick={handleExplain}
                    disabled={isExplaining}
                    className="flex-1 gradient-btn py-3.5 rounded-[14px] flex items-center justify-center gap-2 text-xs uppercase tracking-wider disabled:opacity-50"
                  >
                    {isExplaining ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <Terminal size={16} />
                        Explain Logic
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCode('')}
                    aria-label="Clear code"
                    className="p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/40 text-rose-500 rounded-[14px] transition-colors active:scale-95"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </>
            ) : isExplaining ? (
              <CodeExplainerSkeleton mode={activeTab} />
            ) : explanation && parsedSections ? (
              activeTab === 'Flowchart' ? (
                <div className="flex-1 overflow-y-auto no-scrollbar text-left p-2">
                  <div className="flex items-center gap-2 mb-4">
                    <GitBranch className="text-[#1A64F0] dark:text-[#60A5FA]" size={16} />
                    <h4 className="text-[11px] font-extrabold text-[#0F172A] dark:text-slate-200 uppercase tracking-wider">
                      Execution Flowchart
                    </h4>
                  </div>

                  {parsedSections.flowSteps.length > 0 ? (
                    <div className="space-y-2 mb-4">
                      {parsedSections.flowSteps.map((step, idx) => (
                        <div key={idx} className="flex flex-col items-stretch">
                          <div className="p-3 rounded-[14px] bg-[#EBF3FF]/80 dark:bg-slate-800/70 border border-[#DCE8FA] dark:border-slate-700 flex items-start gap-2.5">
                            <span className="w-6 h-6 rounded-full bg-[#1A64F0] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                              {idx + 1}
                            </span>
                            <div className="text-xs leading-relaxed text-[#0F172A] dark:text-slate-200 flex-1">
                              <SafeMarkdown content={step} />
                            </div>
                          </div>
                          {idx < parsedSections.flowSteps.length - 1 && (
                            <div className="flex justify-center py-0.5 text-[#1A64F0] dark:text-[#60A5FA] text-xs font-extrabold select-none">
                              ↓
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm leading-relaxed text-[#334155] dark:text-slate-300 mb-4">
                      <SafeMarkdown content={parsedSections.flowchartBody || explanation} />
                    </div>
                  )}

                  <SaveToDriveButton
                    className="w-full"
                    label="Save Flowchart & Explanation PDF to Google Drive"
                    getPayload={() => ({
                      subfolder: 'Study Notes',
                      fileName: `${activeLang.replace(/[^a-z0-9]+/gi, '_')}_Code_Explanation_${new Date().toISOString().split('T')[0]}.pdf`,
                      mimeType: 'application/pdf',
                      data: buildGenericAcademicPDFBlob(
                        `${activeLang} Code Explanation & Flowchart`,
                        'Academic X Code Explainer',
                        `${explanation}\n\n## Source Code (${activeLang})\n\n\`\`\`\n${code}\n\`\`\``
                      ),
                    })}
                  />
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto no-scrollbar text-left p-2">
                  <div className="flex items-center gap-2 mb-4">
                    <Terminal className="text-[#1A64F0] dark:text-[#60A5FA]" size={16} />
                    <h4 className="text-[11px] font-extrabold text-[#0F172A] dark:text-slate-200 uppercase tracking-wider">
                      Logic Breakdown
                    </h4>
                  </div>
                  <div className="text-sm leading-relaxed text-[#334155] dark:text-slate-300 mb-4">
                    <SafeMarkdown content={parsedSections.explanationBody} />
                  </div>
                  <SaveToDriveButton
                    className="w-full"
                    label="Save Explanation PDF to Google Drive"
                    getPayload={() => ({
                      subfolder: 'Study Notes',
                      fileName: `${activeLang.replace(/[^a-z0-9]+/gi, '_')}_Code_Explanation_${new Date().toISOString().split('T')[0]}.pdf`,
                      mimeType: 'application/pdf',
                      data: buildGenericAcademicPDFBlob(
                        `${activeLang} Code Explanation & Flowchart`,
                        'Academic X Code Explainer',
                        `${explanation}\n\n## Source Code (${activeLang})\n\n\`\`\`\n${code}\n\`\`\``
                      ),
                    })}
                  />
                </div>
              )
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 min-h-[280px]">
                <div className="w-16 h-16 bg-[#EBF3FF] dark:bg-[#1A64F0]/15 border border-[#DCE8FA] dark:border-[#1A64F0]/30 rounded-[18px] flex items-center justify-center mb-5">
                  <Code className="text-[#1A64F0] dark:text-[#60A5FA]" size={30} />
                </div>
                <h3 className="text-base font-extrabold text-[#0F172A] dark:text-slate-100 mb-1.5">Code Breakdown</h3>
                <p className="text-[#64748B] dark:text-slate-400 text-xs font-medium max-w-xs">
                  {`Tap "Explain Logic" on the Code tab to generate your ${activeTab.toLowerCase()}.`}
                </p>
              </div>
            )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
