/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  Maximize2,
  Minimize2,
  Redo2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  SplitSquareVertical,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { ModalPortal } from '../ModalPortal';
import { showToast } from '../Toast';
import { FileImportExportBar } from './FileImportExportBar';
import {
  ContextualSelectionMenu,
  type ContextualActionKind,
} from './ContextualSelectionMenu';
import {
  PARAPHRASE_MODES,
  WRITING_LANGUAGE_LABELS,
  type ParaphraseMode,
  type SynonymStrength,
  type WritingDocument,
  type WritingLanguage,
  type WritingStudioDriveMeta,
} from '../../types/writing';
import {
  countWordsAndChars,
  detectCitationsInText,
  parseFreezeWordsInput,
  splitIntoSentences,
} from '../../utils/writingUtils';
import {
  computeParaphraseDiffChunks,
  extractWritingFile,
} from '../../utils/writingFileIO';
import {
  runParaphraseRequest,
  type ParaphraseSegment,
} from '../../services/writing/paraphrase.service';
import { uploadSourceToWritingDrive } from '../../services/writing/writingStorage.service';

interface ParaphraserTabProps {
  doc: WritingDocument;
  driveConnected: boolean;
  driveMeta: WritingStudioDriveMeta;
  onUpdateDoc: (next: WritingDocument) => void;
  onCreateNew: () => void;
  onDriveMetaUpdate: (nextMeta: WritingStudioDriveMeta) => void;
  onContextualAction?: (action: ContextualActionKind, text: string, mode?: ParaphraseMode) => void;
}

const STRENGTH_OPTIONS: ReadonlyArray<{ id: SynonymStrength; label: string; hint: string }> = [
  { id: 'low', label: 'Low', hint: 'Minimal word swaps' },
  { id: 'medium', label: 'Medium', hint: 'Balanced rephrasing' },
  { id: 'high', label: 'High', hint: 'Deep restructuring' },
];

const DIFF_CLASS_MAP = {
  changed: 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-500/15 rounded px-0.5',
  restructured: 'text-[#1A64F0] dark:text-[#93C5FD] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 rounded px-0.5',
  added: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 rounded px-0.5',
  unchanged: 'text-slate-600 dark:text-slate-400',
};

export function ParaphraserTab({
  doc,
  driveConnected,
  driveMeta,
  onUpdateDoc,
  onCreateNew,
  onDriveMetaUpdate,
  onContextualAction,
}: ParaphraserTabProps) {
  const [titleDraft, setTitleDraft] = useState(doc.title);
  const [freezeInput, setFreezeInput] = useState('');
  const [showHighlights, setShowHighlights] = useState(true);
  const [showSentenceCompare, setShowSentenceCompare] = useState(false);
  const [selectedSnippet, setSelectedSnippet] = useState('');
  const [showAllModes, setShowAllModes] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [previewMessage, setPreviewMessage] = useState<string | null>(null);
  const [segments, setSegments] = useState<ParaphraseSegment[]>([]);
  const [activeSynonymWord, setActiveSynonymWord] = useState<{
    index: number;
    word: string;
    alternatives: string[];
  } | null>(null);
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    setTitleDraft(doc.title);
    setUndoStack([]);
    setRedoStack([]);
    setPreviewMessage(null);
    setSegments([]);
    setActiveSynonymWord(null);
  }, [doc.id]);

  const inputStats = useMemo(() => countWordsAndChars(doc.inputText || ''), [doc.inputText]);
  const outputStats = useMemo(() => countWordsAndChars(doc.outputText || ''), [doc.outputText]);
  const detectedCitations = useMemo(() => detectCitationsInText(doc.inputText || ''), [doc.inputText]);
  const originalSentences = useMemo(() => splitIntoSentences(doc.inputText || ''), [doc.inputText]);
  const outputSentences = useMemo(() => splitIntoSentences(doc.outputText || ''), [doc.outputText]);
  const freezeWords = doc.freezeWords || [];
  const mode: ParaphraseMode = doc.paraphraseMode || 'academic';
  const strength: SynonymStrength = doc.synonymStrength || 'medium';
  const preserveCitations = doc.preserveCitations !== false;

  const diffChunks = useMemo(() => {
    if (!doc.outputText?.trim()) return [];
    return computeParaphraseDiffChunks(doc.inputText || '', doc.outputText || '');
  }, [doc.inputText, doc.outputText]);

  const commitDocPatch = (patch: Partial<WritingDocument>, pushUndo = false) => {
    if (pushUndo && typeof patch.inputText === 'string' && patch.inputText !== doc.inputText) {
      setUndoStack((prev) => [...prev.slice(-24), doc.inputText]);
      setRedoStack([]);
    }
    const nextInput = patch.inputText ?? doc.inputText;
    const stats = countWordsAndChars(nextInput);
    onUpdateDoc({
      ...doc,
      ...patch,
      wordCount: stats.words,
      charCount: stats.chars,
      updatedAt: Date.now(),
    });
  };

  const handleTitleBlur = () => {
    const clean = titleDraft.trim() || 'Untitled Paraphrase';
    setTitleDraft(clean);
    if (clean !== doc.title) commitDocPatch({ title: clean });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, doc.inputText]);
    commitDocPatch({ inputText: prev });
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, doc.inputText]);
    commitDocPatch({ inputText: next });
  };

  const handlePaste = async () => {
    try {
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        showToast('Long-press inside the text box and tap Paste.', 'info');
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        showToast('Clipboard is empty.', 'info');
        return;
      }
      commitDocPatch({ inputText: text }, true);
      showToast('Pasted from clipboard!', 'success');
    } catch {
      showToast('Clipboard blocked — long-press inside the text box and tap Paste (or Ctrl/Cmd+V).', 'info');
    }
  };

  const handleClear = () => {
    if (!doc.inputText && !doc.outputText) return;
    commitDocPatch({ inputText: '', outputText: '' }, true);
    setSegments([]);
    setPreviewMessage(null);
    showToast('Cleared editor text.', 'info');
  };

  const handleCopyOutput = async () => {
    if (!doc.outputText?.trim()) {
      showToast('No paraphrased output yet.', 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(doc.outputText);
      showToast('Copied paraphrased text!', 'success');
    } catch {
      showToast('Could not access clipboard.', 'error');
    }
  };

  const handleAddFreezeWords = () => {
    if (!freezeInput.trim()) return;
    const merged = parseFreezeWordsInput([...freezeWords, freezeInput].join(', '));
    commitDocPatch({ freezeWords: merged });
    setFreezeInput('');
  };

  const handleRemoveFreezeWord = (word: string) => {
    commitDocPatch({ freezeWords: freezeWords.filter((w) => w !== word) });
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setIsUploading(true);
    try {
      const res = await extractWritingFile(file);
      if (res.error && !res.plainText) {
        showToast(res.error, 'error');
        return;
      }
      commitDocPatch(
        {
          title: doc.title === 'Untitled Paraphrase' ? res.title : doc.title,
          inputText: res.plainText,
        },
        true
      );
      if (driveConnected) {
        try {
          const { nextMeta } = await uploadSourceToWritingDrive(driveMeta, file);
          onDriveMetaUpdate(nextMeta);
          showToast(`Imported "${file.name}" & saved source to Drive (05)!`, 'success');
        } catch {
          showToast(`Imported "${file.name}" locally!`, 'success');
        }
      } else {
        showToast(`Imported "${file.name}" (${res.format.toUpperCase()})!`, 'success');
      }
      if (res.error) showToast(res.error, 'info');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRunParaphrase = async () => {
    if (isRunning) return;
    if (!doc.inputText.trim()) {
      showToast('Paste or type some text first.', 'info');
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsRunning(true);
    setPreviewMessage(null);
    try {
      const response = await runParaphraseRequest(
        {
          text: doc.inputText,
          language: doc.language,
          mode,
          strength,
          customInstruction: doc.customInstruction,
          freezeWords,
          preserveCitations,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      if (response.status === 'ok' && response.outputText) {
        setSegments(response.segments || []);
        commitDocPatch({ outputText: response.outputText, status: 'saved' });
        showToast('Paraphrased text updated!', 'success');
      } else {
        setPreviewMessage(
          response.message || 'Could not generate paraphrased text. Please try again.'
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      const msg = err?.message || 'Failed to paraphrase text. Please try again.';
      setPreviewMessage(msg);
      showToast(msg, 'error');
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setIsRunning(false);
    }
  };

  const handleReplaceSegmentWord = (segIndex: number, replacement: string) => {
    const nextSegs = segments.map((s, idx) =>
      idx === segIndex ? { ...s, text: replacement, kind: 'changed' as const } : s
    );
    setSegments(nextSegs);
    const nextText = nextSegs.map((s) => s.text).join('');
    commitDocPatch({ outputText: nextText });
    setActiveSynonymWord(null);
  };

  const visibleModes = showAllModes ? PARAPHRASE_MODES : PARAPHRASE_MODES.slice(0, 5);
  const strengthIndex = Math.max(0, STRENGTH_OPTIONS.findIndex((o) => o.id === strength));

  const renderWorkspace = (wide: boolean) => (
    <div className="space-y-3.5">
      {/* Document Bar */}
      <div className="ax-card rounded-[20px] p-3.5 space-y-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={handleTitleBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            aria-label="Paraphrase document title"
            className="ax-input flex-1 min-w-0 h-9 px-3 rounded-[11px] text-[13.5px] font-bold"
            placeholder="Untitled Paraphrase"
          />
          <button
            type="button"
            onClick={onCreateNew}
            title="New paraphrase draft"
            className="h-9 px-2.5 rounded-[11px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <FilePlus2 size={14} />
            <span className="hidden sm:inline">New</span>
          </button>
          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Open fullscreen editor'}
            className="h-9 w-9 rounded-[11px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center shrink-0 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#64748B] dark:text-slate-400">
          <span>
            Xyra Paraphraser <span aria-hidden="true">·</span> Live AI <span aria-hidden="true">·</span> 02 - Paraphraser Sessions
          </span>
          <select
            value={doc.language}
            onChange={(e) => commitDocPatch({ language: e.target.value as WritingLanguage })}
            aria-label="Writing language"
            className="ax-input h-8 px-2.5 rounded-[10px] text-[11.5px] font-semibold cursor-pointer"
          >
            {(Object.keys(WRITING_LANGUAGE_LABELS) as WritingLanguage[]).map((lang) => (
              <option key={lang} value={lang}>
                {WRITING_LANGUAGE_LABELS[lang]}
              </option>
            ))}
          </select>
        </div>

        {/* Mode Selector */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleModes.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => commitDocPatch({ paraphraseMode: m.id })}
                  title={m.desc}
                  className={`h-8 px-2.5 rounded-[10px] text-[11.5px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#1A64F0] text-white shadow-sm'
                      : 'bg-[#F0F5FF] dark:bg-[#0F1E42] text-[#334155] dark:text-slate-300 border border-[#D7E3FC] dark:border-[#1E3A70] hover:border-[#1A64F0]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowAllModes((v) => !v)}
              className="h-8 px-2.5 rounded-[10px] text-[11px] font-semibold text-[#1A64F0] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showAllModes ? 'Less modes' : `+${PARAPHRASE_MODES.length - 5} more`}
            </button>
          </div>
          {mode === 'custom' && (
            <textarea
              rows={2}
              value={doc.customInstruction || ''}
              onChange={(e) => commitDocPatch({ customInstruction: e.target.value })}
              placeholder="e.g., Rewrite this paragraph using easy English suitable for a university assignment."
              className="ax-input w-full px-3 py-2 rounded-[12px] text-[12px] leading-relaxed resize-none"
            />
          )}
        </div>

        {/* Synonym Strength Slider */}
        <div className="flex items-center gap-3 pt-1 border-t border-[#E6EEFC] dark:border-[#1A2D58]">
          <span className="text-[11px] font-bold text-[#334155] dark:text-slate-300 whitespace-nowrap shrink-0">
            Synonym Strength
          </span>
          <input
            type="range"
            min={0}
            max={2}
            step={1}
            value={strengthIndex}
            aria-label="Synonym strength"
            onChange={(e) => {
              const next = STRENGTH_OPTIONS[Number(e.target.value)]?.id || 'medium';
              commitDocPatch({ synonymStrength: next });
            }}
            className="flex-1 accent-[#1A64F0] cursor-pointer"
          />
          <span className="text-[11px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA] whitespace-nowrap shrink-0 w-14 text-right tabular-nums">
            {STRENGTH_OPTIONS[strengthIndex]?.label}
          </span>
        </div>
      </div>

      {/* Editor Panes (Stacked on Mobile 440px, Side-by-Side on Wide Fullscreen) */}
      <div className={wide ? 'grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-stretch' : 'space-y-3.5'}>
        {/* Original Text Pane */}
        <section className="ax-card rounded-[20px] p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12.5px] font-extrabold text-[#0B1228] dark:text-white tracking-tight">
              Original Text
            </h3>
            <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
              {inputStats.words} words · {inputStats.chars} chars
            </span>
          </div>

          <textarea
            value={doc.inputText}
            onChange={(e) => commitDocPatch({ inputText: e.target.value }, true)}
            onSelect={(e) => {
              const el = e.currentTarget;
              const start = el.selectionStart ?? 0;
              const end = el.selectionEnd ?? 0;
              const slice = el.value.slice(start, end).trim();
              setSelectedSnippet(slice.length >= 2 ? slice : '');
            }}
            placeholder="Paste or type your academic text here (English or বাংলা)..."
            rows={wide ? 12 : 7}
            className="ax-input w-full flex-1 px-3 py-2.5 rounded-[14px] text-[13px] leading-relaxed resize-y min-h-[150px]"
          />

          {selectedSnippet && (
            <ContextualSelectionMenu
              selectedText={selectedSnippet}
              onDismiss={() => setSelectedSnippet('')}
              onAction={(action, text, targetMode) => {
                setSelectedSnippet('');
                if (action === 'simplify' || action === 'academic' || action === 'expand' || action === 'paraphrase') {
                  if (targetMode) commitDocPatch({ paraphraseMode: targetMode });
                  showToast(`Switched mode to ${targetMode || 'standard'} for your selection.`, 'info');
                  return;
                }
                if (onContextualAction) {
                  onContextualAction(action, text, targetMode);
                } else {
                  showToast('Select text inside Writing Studio to run Xyra AI actions.', 'info');
                }
              }}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isUploading}
                className="h-8 px-2.5 rounded-[10px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <Upload size={12} />
                {isUploading ? 'Reading…' : 'Upload'}
              </button>
              <button
                type="button"
                onClick={() => void handlePaste()}
                className="h-8 px-2.5 rounded-[10px] bg-[#F8FAFC] dark:bg-[#111E3D] border border-[#E2E8F0] dark:border-[#233966] text-[#334155] dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <ClipboardPaste size={12} />
                Paste
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="h-8 px-2.5 rounded-[10px] bg-[#F8FAFC] dark:bg-[#111E3D] border border-[#E2E8F0] dark:border-[#233966] text-rose-600 dark:text-rose-400 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Trash2 size={12} />
                Clear
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                aria-label="Undo"
                className="h-8 w-8 rounded-[10px] bg-[#F8FAFC] dark:bg-[#111E3D] border border-[#E2E8F0] dark:border-[#233966] flex items-center justify-center text-[#334155] dark:text-slate-200 disabled:opacity-35 cursor-pointer"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                aria-label="Redo"
                className="h-8 w-8 rounded-[10px] bg-[#F8FAFC] dark:bg-[#111E3D] border border-[#E2E8F0] dark:border-[#233966] flex items-center justify-center text-[#334155] dark:text-slate-200 disabled:opacity-35 cursor-pointer"
              >
                <Redo2 size={13} />
              </button>
            </div>
          </div>
        </section>

        {/* Paraphrased Output Pane */}
        <section className="ax-card rounded-[20px] p-3.5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12.5px] font-extrabold text-[#0B1228] dark:text-white tracking-tight">
              Paraphrased Output
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowSentenceCompare((v) => !v)}
                className={`text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                  showSentenceCompare
                    ? 'text-[#1A64F0] dark:text-[#60A5FA] underline'
                    : 'text-[#64748B] dark:text-slate-400 hover:text-[#1A64F0]'
                }`}
                title="Compare original & output sentence by sentence"
              >
                <SplitSquareVertical size={12} />
                Compare
              </button>
              <button
                type="button"
                onClick={() => setShowHighlights((v) => !v)}
                className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                {showHighlights ? <Eye size={12} /> : <EyeOff size={12} />}
                Highlights
              </button>
              <span className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 tabular-nums">
                {outputStats.words}w
              </span>
            </div>
          </div>

          {showHighlights && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] font-semibold text-[#475569] dark:text-slate-400">
              <span className="text-orange-700 dark:text-orange-300">Changed words</span>
              <span className="text-[#1A64F0] dark:text-[#93C5FD]">Restructured</span>
              <span className="text-emerald-700 dark:text-emerald-300">Added words</span>
              <span className="text-slate-500 dark:text-slate-400">Unchanged</span>
            </div>
          )}

          <div className="flex-1 min-h-[150px] rounded-[14px] border border-[#DCE8FA] dark:border-[#1E3A70] bg-[#F8FAFF] dark:bg-[#0B1530] p-3 text-[13px] leading-relaxed">
            {doc.outputText?.trim() ? (
              segments.length > 0 ? (
                <div className="space-y-2">
                  <p className="whitespace-pre-wrap">
                    {segments.map((seg, idx) => {
                      const hasAlts = Array.isArray(seg.alternatives) && seg.alternatives.length > 0;
                      return (
                        <span
                          key={idx}
                          onClick={() => {
                            if (hasAlts) {
                              setActiveSynonymWord({
                                index: idx,
                                word: seg.text.trim(),
                                alternatives: seg.alternatives || [],
                              });
                            }
                          }}
                          className={`${
                            showHighlights && seg.kind !== 'unchanged'
                              ? DIFF_CLASS_MAP[seg.kind]
                              : ''
                          } ${hasAlts ? 'underline decoration-dotted cursor-pointer' : ''}`}
                        >
                          {seg.text}
                        </span>
                      );
                    })}
                  </p>
                  {activeSynonymWord && (
                    <div className="rounded-[12px] border border-[#CFE0FC] dark:border-[#243E78] bg-white dark:bg-[#0F1E42] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-[#0B1228] dark:text-white">
                          Alternatives for “{activeSynonymWord.word}”
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveSynonymWord(null)}
                          className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {activeSynonymWord.alternatives.map((alt) => (
                          <button
                            key={alt}
                            type="button"
                            onClick={() => handleReplaceSegmentWord(activeSynonymWord.index, alt)}
                            className="h-7 px-2.5 rounded-[8px] bg-[#EFF5FF] dark:bg-[#162954] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold cursor-pointer"
                          >
                            {alt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : showHighlights ? (
                <p className="whitespace-pre-wrap">
                  {diffChunks.map((chunk, i) => (
                    <span key={i} className={DIFF_CLASS_MAP[chunk.kind]}>
                      {chunk.text}
                    </span>
                  ))}
                </p>
              ) : (
                <p className="whitespace-pre-wrap text-[#0B1228] dark:text-slate-100">
                  {doc.outputText}
                </p>
              )
            ) : (
              <div className="h-full min-h-[124px] flex flex-col items-center justify-center text-center gap-1.5 px-3">
                <Sparkles size={20} className="text-[#1A64F0] dark:text-[#60A5FA]" />
                <p className="text-[12.5px] font-bold text-[#0B1228] dark:text-white">
                  Ready to Rewrite with Xyra
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed max-w-[280px]">
                  Select a rewrite mode, add any freeze words, and tap Paraphrase with Xyra below.
                </p>
              </div>
            )}
          </div>

          {previewMessage && (
            <div className="rounded-[12px] border border-[#CFE0FC] dark:border-[#243E78] bg-[#EFF5FF] dark:bg-[#0F1E42] px-3 py-2 flex items-start gap-2 text-[11px] text-[#1E3A8A] dark:text-blue-200">
              <AlertCircle size={14} className="shrink-0 mt-0.5 text-[#1A64F0] dark:text-[#60A5FA]" />
              <span>{previewMessage}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyOutput()}
                className="h-8 px-2.5 rounded-[10px] bg-[#F8FAFC] dark:bg-[#111E3D] border border-[#E2E8F0] dark:border-[#233966] text-[#334155] dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Copy size={12} />
                Copy
              </button>
              <button
                type="button"
                onClick={() => void handleRunParaphrase()}
                disabled={isRunning}
                className="h-8 px-2.5 rounded-[10px] bg-[#F8FAFC] dark:bg-[#111E3D] border border-[#E2E8F0] dark:border-[#233966] text-[#334155] dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                <RotateCcw size={12} />
                Regenerate
              </button>
            </div>
            <FileImportExportBar
              doc={doc}
              driveConnected={driveConnected}
              driveMeta={driveMeta}
              onDriveMetaUpdate={onDriveMetaUpdate}
              compact
            />
          </div>
        </section>
      </div>

      {/* Sentence Comparison View (Row-by-row Original vs Rewritten) */}
      {showSentenceCompare && (
        <section className="ax-card rounded-[20px] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[12.5px] font-extrabold text-[#0B1228] dark:text-white">
              Sentence Comparison ({Math.max(originalSentences.length, outputSentences.length)})
            </h3>
            <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
              Original vs Output
            </span>
          </div>
          {originalSentences.length === 0 && outputSentences.length === 0 ? (
            <p className="text-[11.5px] text-[#64748B] dark:text-slate-400 text-center py-3">
              Enter or paste sentences above to compare them side by side.
            </p>
          ) : (
            <div className="space-y-2">
              {Array.from({
                length: Math.max(originalSentences.length, outputSentences.length),
              }).map((_, i) => (
                <div
                  key={i}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-2.5 rounded-[12px] bg-[#F5F8FF] dark:bg-[#0E1B3B] border border-[#DCE8FA] dark:border-[#1E3466] text-[11.5px]"
                >
                  <div className="space-y-0.5">
                    <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                      Original #{i + 1}
                    </span>
                    <p className="text-[#0B1228] dark:text-slate-100 leading-relaxed">
                      {originalSentences[i] || '—'}
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                      Paraphrased #{i + 1}
                    </span>
                    <p className="text-[#0B1228] dark:text-slate-100 leading-relaxed">
                      {outputSentences[i] || 'Run Paraphrase to compare'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Freeze Words & Preserve Citations Controls */}
      <section className="ax-card rounded-[20px] p-3.5 space-y-3">
        <div className="space-y-1.5">
          <label className="text-[12px] font-extrabold text-[#0B1228] dark:text-white block">
            Freeze Technical Terms & Names
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={freezeInput}
              onChange={(e) => setFreezeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddFreezeWords();
                }
              }}
              placeholder="e.g., Transformer, RMSE, Bangladesh (comma separated)"
              className="ax-input flex-1 min-w-0 h-9 px-3 rounded-[11px] text-[12px]"
            />
            <button
              type="button"
              onClick={handleAddFreezeWords}
              className="h-9 px-3 rounded-[11px] bg-[#1A64F0] hover:bg-[#1555D4] text-white text-[11.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Add
            </button>
          </div>
          {freezeWords.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {freezeWords.map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => handleRemoveFreezeWord(word)}
                  className="h-7 px-2.5 rounded-[9px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="Click to remove frozen word"
                >
                  {word}
                  <X size={11} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2.5 border-t border-[#E6EEFC] dark:border-[#1A2D58] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <BookOpenCheck size={15} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
              <span className="text-[12px] font-extrabold text-[#0B1228] dark:text-white truncate">
                Preserve Citations ({detectedCitations.length} detected)
              </span>
            </div>
            <button
              type="button"
              onClick={() => commitDocPatch({ preserveCitations: !preserveCitations })}
              className={`h-7 px-2.5 rounded-[9px] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                preserveCitations
                  ? 'bg-[#1A64F0] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {preserveCitations && <Check size={11} />}
              {preserveCitations ? 'Protected' : 'Off'}
            </button>
          </div>
          {detectedCitations.length > 0 && (
            <p className="text-[11px] text-[#475569] dark:text-slate-300 leading-relaxed">
              {detectedCitations.slice(0, 8).join('  ·  ')}
              {detectedCitations.length > 8 ? `  ·  +${detectedCitations.length - 8} more` : ''}
            </p>
          )}
          <p className="text-[10.5px] text-[#64748B] dark:text-slate-400 flex items-start gap-1.5 leading-relaxed">
            <ShieldAlert size={13} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span>
              Always manually verify paper titles, authors, years, and DOIs before submitting assignments or thesis drafts.
            </span>
          </p>
        </div>
      </section>

      {/* Primary Action CTA */}
      <button
        type="button"
        onClick={() => void handleRunParaphrase()}
        disabled={isRunning}
        className="gradient-btn w-full h-12 rounded-[14px] text-[13.5px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
      >
        <Sparkles size={16} />
        {isRunning ? 'Preparing request…' : 'Paraphrase with Xyra'}
      </button>
    </div>
  );

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.pdf,.docx"
        className="hidden"
        onChange={handleFileImport}
      />

      {!isFullscreen && renderWorkspace(false)}

      {isFullscreen && (
        <ModalPortal>
          <div className="fixed inset-0 z-[85] bg-[#F4F7FC] dark:bg-[#05091B] overflow-y-auto">
            <div className="sticky top-0 z-10 px-4 py-3 ax-brand-header text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[15px] font-extrabold truncate">{doc.title}</h2>
                <p className="text-[11px] text-blue-100/90 truncate">
                  Xyra Paraphraser · Fullscreen Focus Workspace
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFullscreen(false)}
                className="h-9 px-3 rounded-[11px] bg-white/18 hover:bg-white/28 border border-white/25 text-white text-[12px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Minimize2 size={14} />
                Exit
              </button>
            </div>
            <div className="max-w-5xl mx-auto p-4 pb-10">{renderWorkspace(true)}</div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
