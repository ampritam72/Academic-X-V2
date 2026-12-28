/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Sparkles,
  Send,
  Loader2,
  BookmarkPlus,
  Check,
  ShieldCheck,
  Copy,
  Trash2,
} from 'lucide-react';
import { SafeMarkdown } from '../SafeMarkdown';
import { TapRippleButton } from '../InteractivePrimitives';
import { showToast } from '../Toast';
import { generateContent } from '../../services/geminiService';
import {
  CITATION_VERIFY_NOTICE,
  type ResearchNote,
  type ResearchWorkspace,
  type ResearchXyraMessage,
} from '../../types/research';
import {
  appendActivity,
  computeRoadmapProgress,
  makeResearchId,
} from '../../utils/researchUtils';
import { getDhakaNowParts } from '../../utils/academicUtils';

interface ResearchXyraTabProps {
  workspace: ResearchWorkspace;
  onUpdateWorkspace: (next: ResearchWorkspace, autoSyncDrive?: boolean) => void;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
}

const QUICK_PROMPTS = [
  {
    label: 'Suggest Topics',
    prompt: 'Suggest 4 strong, novel undergraduate CSE research topics related to my workspace with dataset ideas.',
  },
  {
    label: 'Research Gap Finder',
    prompt: 'Analyze my saved papers and limitations (or general topic) and identify concrete research gaps worth addressing.',
  },
  {
    label: 'Methodology Outline',
    prompt: 'Draft a clear step-by-step methodology outline and architecture plan for this project/thesis.',
  },
  {
    label: 'Academic Tone Coach',
    prompt: 'Explain how to tighten and improve the academic tone of my abstract and objectives. Rewrite a stronger sample version.',
  },
  {
    label: 'Mock Defense Viva',
    prompt: 'Act as a strict thesis defense board member. Ask 6 challenging viva questions with brief guidance on how to answer each.',
  },
  {
    label: 'Summarize Findings',
    prompt: 'Summarize my current progress, experiment metrics, and next 3 priority actions before my supervisor meeting.',
  },
];

function buildWorkspaceContext(ws: ResearchWorkspace): string {
  const prog = computeRoadmapProgress(ws.roadmap);
  const paperLines = ws.papers.slice(0, 10).map((p, i) => {
    return `${i + 1}. "${p.title}" (${p.year || 'n.d.'}) | Method: ${p.method || '-'} | Dataset: ${p.dataset || '-'} | Result: ${p.keyResult || '-'} | Gap: ${p.limitation || '-'}`;
  });
  const expLines = ws.experiments.slice(0, 8).map((e) => {
    return `- ${e.name} on ${e.dataset}: Acc=${e.accuracy ?? '-'}%, Prec=${e.precision ?? '-'}%, Rec=${e.recall ?? '-'}%, F1=${e.f1Score ?? '-'}%`;
  });
  const currentSteps = ws.roadmap
    .filter((s) => s.status === 'in_progress')
    .map((s) => s.title)
    .join(', ');

  const urgentTasks = ws.tasks
    .filter((t) => !t.completed && t.priority === 'high')
    .slice(0, 5)
    .map((t) => `- ${t.title}${t.dueDate ? ` (due ${t.dueDate})` : ''}`);

  return [
    `[Research Workspace Context — opt-in by student]`,
    `Title: ${ws.title}`,
    `Type: ${ws.type} (${ws.year})`,
    `Supervisor: ${ws.supervisor}`,
    `Progress: ${prog.pct}% (${prog.completed}/${prog.total} done). In progress: ${currentSteps || 'None'}.`,
    ws.upcomingDeadlineDate
      ? `Upcoming Deadline: ${ws.upcomingDeadlineTitle || 'Milestone'} on ${ws.upcomingDeadlineDate}`
      : '',
    ws.abstract ? `Abstract: ${ws.abstract}` : '',
    ws.objectives ? `Objectives: ${ws.objectives}` : '',
    paperLines.length > 0 ? `Saved Papers:\n${paperLines.join('\n')}` : 'Saved Papers: none yet.',
    expLines.length > 0 ? `Experiments:\n${expLines.join('\n')}` : 'Experiments: none yet.',
    urgentTasks.length > 0 ? `High-Priority Pending Tasks:\n${urgentTasks.join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function ResearchXyraTab({
  workspace,
  onUpdateWorkspace,
  initialPrompt,
  onConsumeInitialPrompt,
}: ResearchXyraTabProps) {
  const [shareContext, setShareContext] = useState(true);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isPrefilled, setIsPrefilled] = useState(false);
  const consumedPromptRef = useRef<string | null>(null);
  const workspaceRef = useRef(workspace);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const messages = workspace.xyraHistory || [];

  const persistMessages = (nextMsgs: ResearchXyraMessage[], baseWs?: ResearchWorkspace) => {
    const target = baseWs || workspaceRef.current;
    onUpdateWorkspace(
      {
        ...target,
        xyraHistory: nextMsgs.slice(-20),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const sendPrompt = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ResearchXyraMessage = {
      id: makeResearchId('xu'),
      role: 'user',
      text: trimmed,
      createdAt: Date.now(),
    };
    const updatedHistory = [...messages, userMsg].slice(-20);
    persistMessages(updatedHistory);
    setInput('');
    setIsPrefilled(false);
    setIsLoading(true);

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const ctxBlock = shareContext ? `${buildWorkspaceContext(workspace)}\n\n` : '';
      const systemHint =
        'You are Xyra, an academic research companion. Never fabricate DOIs, journal volumes, or fake citations—if referencing a paper concept without a verified DOI, explicitly state "[Verify original source manually]". Give structured, practical, concise markdown guidance.\n\n';
      const finalPrompt = `${systemHint}${ctxBlock}Student question: ${trimmed}`;

      const historyPayload = updatedHistory
        .slice(-6, -1)
        .map((m) => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.text }],
        }));

      const reply = await generateContent(finalPrompt, undefined, historyPayload, 'general', controller.signal);
      if (controller.signal.aborted) return;
      const assistantMsg: ResearchXyraMessage = {
        id: makeResearchId('xa'),
        role: 'assistant',
        text: reply || 'No response received. Please try rephrasing your prompt.',
        createdAt: Date.now(),
      };
      persistMessages([...updatedHistory, assistantMsg]);
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      showToast(err?.message || 'Xyra could not respond right now', 'error');
      const errMsg: ResearchXyraMessage = {
        id: makeResearchId('xe'),
        role: 'assistant',
        text: `Could not complete request: ${err?.message || 'Please check your connection and try again.'}`,
        createdAt: Date.now(),
      };
      persistMessages([...updatedHistory, errMsg]);
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setIsLoading(false);
    }
  };

  // Pre-fill prompt coming from Gap Finder or Overview quick button
  useEffect(() => {
    if (initialPrompt && initialPrompt !== consumedPromptRef.current) {
      consumedPromptRef.current = initialPrompt;
      setInput(initialPrompt);
      setIsPrefilled(true);
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  const handleSaveToNotes = (msg: ResearchXyraMessage) => {
    if (msg.savedToNotes) return;
    const now = Date.now();
    const note: ResearchNote = {
      id: makeResearchId('note'),
      kind: 'observation',
      title: `Xyra Insight · ${getDhakaNowParts().dateStr}`,
      content: `${msg.text}\n\n[Reminder: Verify any AI-suggested references manually against original published sources.]`,
      dateStr: getDhakaNowParts().dateStr,
      createdAt: now,
      updatedAt: now,
    };
    onUpdateWorkspace(
      {
        ...workspace,
        notes: [note, ...workspace.notes],
        xyraHistory: messages.map((m) => (m.id === msg.id ? { ...m, savedToNotes: true } : m)),
        activity: appendActivity(workspace, 'Xyra note saved', note.title),
        updatedAt: now,
      },
      true
    );
    showToast('Saved to Research Notes!', 'success');
  };

  const handleCopy = async (msg: ResearchXyraMessage) => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1500);
      showToast('Copied response!', 'success');
    } catch {
      showToast('Could not copy text', 'error');
    }
  };

  const handleClearHistory = () => {
    onUpdateWorkspace(
      {
        ...workspace,
        xyraHistory: [],
        updatedAt: Date.now(),
      },
      true
    );
    showToast('Xyra chat history cleared', 'info');
  };

  return (
    <div className="space-y-3.5">
      {/* Mandatory AI Citation Hallucination Warning */}
      <div className="px-3.5 py-3 rounded-[16px] bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-500/30 flex items-start gap-2.5 text-amber-800 dark:text-amber-200">
        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
        <p className="text-[11px] font-semibold leading-relaxed">
          AI-generated citations or references may be inaccurate. {CITATION_VERIFY_NOTICE}
        </p>
      </div>

      {/* Opt-in Context Toggle */}
      <div className="ax-card rounded-[16px] px-3.5 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[10px] bg-[#1A64F0] text-white shadow-sm flex items-center justify-center shrink-0">
            <ShieldCheck size={16} />
          </div>
          <div className="min-w-0">
            <p className="text-[12px] font-extrabold text-[#0F172A] dark:text-white leading-tight">
              Share workspace context with Xyra
            </p>
            <p className="text-[10.5px] font-medium text-[#64748B] dark:text-slate-400 truncate">
              Chat history saves locally & in Drive workspace.json
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={shareContext}
          onClick={() => setShareContext((s) => !s)}
          className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
            shareContext ? 'bg-[#1A64F0]' : 'bg-slate-300 dark:bg-slate-700'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
              shareContext ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {/* Quick Prompt Chips + Clear History */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp.label}
            type="button"
            disabled={isLoading}
            onClick={() => sendPrompt(qp.prompt)}
            className="shrink-0 px-3 py-1.5 rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/18 border border-[#D4E4FC] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform disabled:opacity-60"
          >
            <Sparkles size={11} />
            {qp.label}
          </button>
        ))}
        {messages.length > 0 && (
          <button
            type="button"
            onClick={handleClearHistory}
            className="shrink-0 px-2.5 py-1.5 rounded-[11px] bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-300 text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 size={11} />
            Clear
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="space-y-2.5 min-h-[120px]">
        {messages.length === 0 ? (
          <div className="ax-card rounded-[20px] p-6 text-center space-y-1.5">
            <Sparkles size={22} className="mx-auto text-[#1A64F0]" />
            <p className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
              Xyra Research Assistant
            </p>
            <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
              Tap a quick action above or ask about research gaps, methodology, academic writing, or defense viva prep. Conversations persist with your workspace.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={
                msg.role === 'user'
                  ? 'ml-8 rounded-[16px] rounded-br-[4px] bg-[#1A64F0] text-white px-3.5 py-2.5 text-[12.5px] font-semibold'
                  : 'ax-card rounded-[18px] rounded-bl-[4px] p-3.5 space-y-2.5'
              }
            >
              {msg.role === 'user' ? (
                <p>{msg.text}</p>
              ) : (
                <>
                  <SafeMarkdown content={msg.text} compact className="text-[12.5px]" />
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#EEF3FB] dark:border-[#1E2E52]">
                    <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                      Verify references manually
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg)}
                        className="h-7 px-2 rounded-[9px] bg-[#F1F5FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === msg.id ? <Check size={11} /> : <Copy size={11} />}
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveToNotes(msg)}
                        disabled={msg.savedToNotes}
                        className={`h-7 px-2.5 rounded-[9px] text-[10.5px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
                          msg.savedToNotes
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD]'
                        }`}
                      >
                        {msg.savedToNotes ? <Check size={12} /> : <BookmarkPlus size={12} />}
                        {msg.savedToNotes ? 'Saved' : 'Save to Notes'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          ))
        )}

        {isLoading && (
          <div className="ax-card rounded-[16px] px-4 py-3 flex items-center gap-2 text-[#1A64F0] dark:text-[#93C5FD] text-[12px] font-bold">
            <Loader2 size={15} className="animate-spin" />
            Xyra is thinking about your research...
          </div>
        )}
      </div>

      {/* Prompt Input Bar */}
      <div className="space-y-1.5 pt-1">
        {isPrefilled && input.trim() && (
          <div className="px-3 py-1.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 flex items-center justify-between text-[11px] font-bold text-[#1A64F0] dark:text-[#93C5FD]">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles size={12} />
              Prompt ready — tap Send to ask Xyra
            </span>
            <button
              type="button"
              onClick={() => {
                setInput('');
                setIsPrefilled(false);
              }}
              className="text-[10.5px] font-extrabold underline cursor-pointer"
            >
              Clear
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="flex items-center gap-2"
        >
          <input
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              if (isPrefilled && !e.target.value.trim()) setIsPrefilled(false);
            }}
            placeholder="Ask Xyra about your research..."
            className={`flex-1 h-11 px-3.5 rounded-[14px] bg-white dark:bg-[#0D1A38] border text-[12.5px] font-semibold text-[#0F172A] dark:text-white placeholder:text-[#64748B] outline-none focus:border-[#1A64F0] ${
              isPrefilled
                ? 'border-[#1A64F0] ring-2 ring-[#1A64F0]/15'
                : 'border-[#DCE8FA] dark:border-[#1E2E52]'
            }`}
          />
          <TapRippleButton
            type="submit"
            disabled={isLoading || !input.trim()}
            className="w-11 h-11 rounded-[14px] gradient-btn flex items-center justify-center shrink-0 disabled:opacity-50"
            aria-label="Send to Xyra"
          >
            {isLoading ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
          </TapRippleButton>
        </form>
      </div>
    </div>
  );
}
