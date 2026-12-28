/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Link from '@tiptap/extension-link';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import {
  AlertCircle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  FilePlus2,
  FolderPlus,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Quote,
  Redo2,
  Search,
  SlidersHorizontal,
  SpellCheck2,
  Table2,
  Underline as UnderlineIcon,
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
import { GrammarHighlightExtension } from './grammarHighlightExtension';
import {
  DEFAULT_WRITING_GOALS,
  EMPTY_WRITING_SCORE,
  GRAMMAR_CATEGORY_META,
  WRITING_LANGUAGE_LABELS,
  type GrammarCategory,
  type GrammarSuggestion,
  type ParaphraseMode,
  type WritingAudience,
  type WritingDocument,
  type WritingDomain,
  type WritingFormality,
  type WritingGoals,
  type WritingIntent,
  type WritingLanguage,
  type WritingStudioDriveMeta,
} from '../../types/writing';
import { countWordsAndChars, escapeHtmlBasic, stripHtmlToText } from '../../utils/writingUtils';
import {
  applySuggestionStatus,
  extractWritingFile,
  replaceFirstOccurrence,
} from '../../utils/writingFileIO';
import {
  buildPlainTextPositionMap,
  reanchorSuggestionsToDoc,
  resolveRangeInPositionMap,
  shiftSuggestionsAfterEdit,
} from '../../utils/grammarOffsetUtils';
import { runGrammarCheckRequest } from '../../services/writing/grammar.service';
import { uploadSourceToWritingDrive } from '../../services/writing/writingStorage.service';
import { loadLocalWorkspaces, saveLocalWorkspaces } from '../../services/researchHubService';
import { makeResearchId } from '../../utils/researchUtils';

interface GrammarAssistantTabProps {
  uid: string;
  doc: WritingDocument;
  driveConnected: boolean;
  driveMeta: WritingStudioDriveMeta;
  onUpdateDoc: (next: WritingDocument) => void;
  onCreateNew: () => void;
  onDriveMetaUpdate: (nextMeta: WritingStudioDriveMeta) => void;
  onContextualAction?: (action: ContextualActionKind, text: string, mode?: ParaphraseMode) => void;
}

const ALL_CATEGORIES = Object.keys(GRAMMAR_CATEGORY_META) as GrammarCategory[];

const SCORE_FIELDS: ReadonlyArray<{
  key: keyof typeof EMPTY_WRITING_SCORE;
  label: string;
}> = [
  { key: 'overall', label: 'Overall' },
  { key: 'grammar', label: 'Grammar' },
  { key: 'clarity', label: 'Clarity' },
  { key: 'vocabulary', label: 'Vocabulary' },
  { key: 'readability', label: 'Readability' },
  { key: 'academicStyle', label: 'Academic' },
];

export function GrammarAssistantTab({
  uid,
  doc,
  driveConnected,
  driveMeta,
  onUpdateDoc,
  onCreateNew,
  onDriveMetaUpdate,
  onContextualAction,
}: GrammarAssistantTabProps) {
  const [titleDraft, setTitleDraft] = useState(doc.title);
  const [showGoals, setShowGoals] = useState(false);
  const [showFindReplace, setShowFindReplace] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [showLinkModal, setShowLinkModal] = useState(false);
  const [linkUrlDraft, setLinkUrlDraft] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isSendingToHub, setIsSendingToHub] = useState(false);
  const [previewMessage, setPreviewMessage] = useState<string | null>(null);
  const [selectedSnippet, setSelectedSnippet] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GrammarCategory>('all');
  const [activeSuggestionId, setActiveSuggestionId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastLoadedDocIdRef = useRef<string>(doc.id);
  const docRef = useRef(doc);
  docRef.current = doc;
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const goals: WritingGoals = doc.goals || { ...DEFAULT_WRITING_GOALS, language: doc.language };
  const suggestions: GrammarSuggestion[] = doc.suggestions || [];
  const score = doc.score || EMPTY_WRITING_SCORE;

  const initialHtml = useMemo(
    () => doc.richHtml || (doc.inputText ? `<p>${escapeHtmlBasic(doc.inputText)}</p>` : ''),
    [doc.id]
  );

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        underline: false,
        link: false,
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' },
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      GrammarHighlightExtension.configure({
        suggestions,
        activeSuggestionId,
        onSelectSuggestion: (id) => setActiveSuggestionId(id),
      }),
    ],
    content: initialHtml,
    editorProps: {
      attributes: {
        'aria-label': 'Xyra Grammar Assistant rich text editor',
        'data-placeholder': 'Start writing or upload a PDF, DOCX, or TXT draft...',
      },
    },
    onUpdate({ editor: ed }) {
      const current = docRef.current;
      const html = ed.getHTML();
      const text = ed.getText({ blockSeparator: '\n' });
      const stats = countWordsAndChars(text);
      onUpdateDoc({
        ...current,
        richHtml: html,
        inputText: text,
        wordCount: stats.words,
        charCount: stats.chars,
        updatedAt: Date.now(),
      });
    },
    onSelectionUpdate({ editor: ed }) {
      const { from, to } = ed.state.selection;
      if (to <= from) {
        setSelectedSnippet('');
        return;
      }
      const slice = ed.state.doc.textBetween(from, to, ' ').trim();
      setSelectedSnippet(slice.length >= 2 ? slice : '');
    },
  });

  // Sync editor content only when switching between documents
  useEffect(() => {
    setTitleDraft(doc.title);
    if (!editor || lastLoadedDocIdRef.current === doc.id) return;
    lastLoadedDocIdRef.current = doc.id;
    const nextHtml = doc.richHtml || (doc.inputText ? `<p>${escapeHtmlBasic(doc.inputText)}</p>` : '');
    editor.commands.setContent(nextHtml, { emitUpdate: false });
    setPreviewMessage(null);
    setActiveSuggestionId(null);
  }, [doc.id, doc.title, doc.richHtml, doc.inputText, editor]);

  // Refresh ProseMirror underline decorations when suggestions/selection change
  useEffect(() => {
    if (!editor) return;
    const ext = editor.extensionManager.extensions.find((e) => e.name === 'grammarHighlights');
    if (ext) {
      ext.options.suggestions =
        categoryFilter === 'all'
          ? suggestions
          : suggestions.filter((s) => s.category === categoryFilter);
      ext.options.activeSuggestionId = activeSuggestionId;
      ext.options.onSelectSuggestion = (id: string) => setActiveSuggestionId(id);
      editor.view.dispatch(editor.state.tr.setMeta('xyraRefreshHighlights', true));
    }
  }, [editor, suggestions, activeSuggestionId, categoryFilter]);

  const liveStats = useMemo(
    () => countWordsAndChars(doc.inputText || stripHtmlToText(doc.richHtml || '')),
    [doc.inputText, doc.richHtml]
  );

  const openSuggestions = useMemo(
    () => suggestions.filter((s) => s.status === 'open'),
    [suggestions]
  );
  const filteredSuggestions = useMemo(() => {
    if (categoryFilter === 'all') return openSuggestions;
    return openSuggestions.filter((s) => s.category === categoryFilter);
  }, [openSuggestions, categoryFilter]);

  const commitMetaPatch = (patch: Partial<WritingDocument>) => {
    onUpdateDoc({
      ...doc,
      ...patch,
      updatedAt: Date.now(),
    });
  };

  const handleTitleBlur = () => {
    const clean = titleDraft.trim() || 'Untitled Document';
    setTitleDraft(clean);
    if (clean !== doc.title) commitMetaPatch({ title: clean });
  };

  const updateGoal = <K extends keyof WritingGoals>(key: K, value: WritingGoals[K]) => {
    const nextGoals = { ...goals, [key]: value };
    commitMetaPatch({
      goals: nextGoals,
      ...(key === 'language' ? { language: value as WritingLanguage } : {}),
    });
  };

  const handleOpenLinkModal = () => {
    if (!editor) return;
    const existing = editor.getAttributes('link')?.href || '';
    setLinkUrlDraft(existing);
    setShowLinkModal(true);
  };

  const handleApplyLink = () => {
    if (!editor) return;
    const raw = linkUrlDraft.trim();
    if (!raw) {
      editor.chain().focus().unsetLink().run();
      setShowLinkModal(false);
      return;
    }
    const safeUrl = /^https?:\/\//i.test(raw) || raw.startsWith('mailto:') ? raw : `https://${raw}`;
    editor.chain().focus().extendMarkRange('link').setLink({ href: safeUrl }).run();
    setShowLinkModal(false);
  };

  const handleFindReplaceOnce = () => {
    if (!editor || !findQuery) return;
    const plain = editor.getText({ blockSeparator: '\n' });
    const { result, count } = replaceFirstOccurrence(plain, findQuery, replaceText);
    if (count === 0) {
      showToast(`"${findQuery}" not found.`, 'info');
      return;
    }
    const html = result
      .split(/\n{2,}/)
      .map((p) => `<p>${escapeHtmlBasic(p)}</p>`)
      .join('');
    editor.commands.setContent(html, { emitUpdate: true });
    showToast('Replaced first match.', 'success');
  };

  const handleFindReplaceAll = () => {
    if (!editor || !findQuery) return;
    const plain = editor.getText({ blockSeparator: '\n' });
    const occurrences = plain.split(findQuery).length - 1;
    if (occurrences <= 0) {
      showToast(`"${findQuery}" not found.`, 'info');
      return;
    }
    const replaced = plain.split(findQuery).join(replaceText);
    const html = replaced
      .split(/\n{2,}/)
      .map((p) => `<p>${escapeHtmlBasic(p)}</p>`)
      .join('');
    editor.commands.setContent(html, { emitUpdate: true });
    showToast(`Replaced ${occurrences} match${occurrences > 1 ? 'es' : ''}.`, 'success');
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
      if (editor) {
        editor.commands.setContent(res.richHtml, { emitUpdate: false });
      }
      const stats = countWordsAndChars(res.plainText);
      onUpdateDoc({
        ...doc,
        title: doc.title === 'Untitled Document' ? res.title : doc.title,
        inputText: res.plainText,
        richHtml: res.richHtml,
        wordCount: stats.words,
        charCount: stats.chars,
        updatedAt: Date.now(),
      });
      if (driveConnected) {
        try {
          const { nextMeta } = await uploadSourceToWritingDrive(driveMeta, file);
          onDriveMetaUpdate(nextMeta);
          showToast(`Imported "${file.name}" & saved source to Drive (05)!`, 'success');
        } catch {
          showToast(`Imported "${file.name}" into editor!`, 'success');
        }
      } else {
        showToast(`Imported "${file.name}" (${res.format.toUpperCase()})!`, 'success');
      }
      if (res.error) showToast(res.error, 'info');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRunGrammarCheck = async () => {
    if (isChecking) return;
    const plainFromEditor = editor ? buildPlainTextPositionMap(editor.state.doc) : null;
    const plain = (plainFromEditor?.text ?? doc.inputText).trim();
    if (!plain) {
      showToast('Write or upload a document first.', 'info');
      return;
    }
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsChecking(true);
    setPreviewMessage(null);
    try {
      const res = await runGrammarCheckRequest(
        {
          text: plain,
          html: editor?.getHTML() || doc.richHtml,
          goals,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      if (res.status === 'ok') {
        const anchoredSuggestions = editor
          ? reanchorSuggestionsToDoc(res.suggestions, editor.state.doc)
          : res.suggestions;
        commitMetaPatch({
          suggestions: anchoredSuggestions,
          score: res.score,
          status: 'saved',
        });
        if (res.truncated) {
          showToast(
            `Draft exceeds 9,000 characters — analyzed the first ${(res.analyzedChars ?? 9000).toLocaleString()} characters.`,
            'info'
          );
          setPreviewMessage(
            `This draft is longer than 9,000 characters. Only the first ${(res.analyzedChars ?? 9000).toLocaleString()} characters were analyzed.`
          );
        } else {
          showToast(
            anchoredSuggestions.length > 0
              ? `Found ${anchoredSuggestions.length} suggestion${anchoredSuggestions.length > 1 ? 's' : ''}!`
              : 'Great writing — no issues found!',
            'success'
          );
        }
      } else {
        setPreviewMessage(res.message || 'Could not complete grammar analysis.');
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      const msg = err?.message || 'Failed to analyze grammar. Please try again.';
      setPreviewMessage(msg);
      showToast(msg, 'error');
    } finally {
      if (abortControllerRef.current === controller) abortControllerRef.current = null;
      setIsChecking(false);
    }
  };

  const handleAcceptSuggestion = (item: GrammarSuggestion) => {
    let nextSuggestions: GrammarSuggestion[] | null = null;
    if (editor) {
      const docNode = editor.state.doc;
      const docSize = docNode.content.size;
      let from = Math.max(1, Math.min(item.from, docSize));
      let to = Math.max(from, Math.min(item.to, docSize));
      const sliceMatches = to > from && docNode.textBetween(from, to, '\n', '\n') === item.original;

      if (!sliceMatches) {
        const plainMap = buildPlainTextPositionMap(docNode);
        const resolved = resolveRangeInPositionMap(plainMap, item.original, 0);
        if (!resolved) {
          commitMetaPatch({ suggestions: applySuggestionStatus(suggestions, item.id, 'dismissed') });
          if (activeSuggestionId === item.id) setActiveSuggestionId(null);
          showToast('Text changed — suggestion dismissed to avoid corrupting your draft.', 'info');
          return;
        }
        from = resolved.from;
        to = resolved.to;
      }

      editor.chain().focus().insertContentAt({ from, to }, item.suggested).run();
      nextSuggestions = shiftSuggestionsAfterEdit(
        suggestions,
        item.id,
        from,
        to,
        item.suggested.length
      );
    }

    commitMetaPatch({
      suggestions: nextSuggestions ?? applySuggestionStatus(suggestions, item.id, 'accepted'),
    });
    if (activeSuggestionId === item.id) setActiveSuggestionId(null);
    showToast('Suggestion applied.', 'success');
  };

  const handleDismissSuggestion = (id: string) => {
    commitMetaPatch({ suggestions: applySuggestionStatus(suggestions, id, 'dismissed') });
    if (activeSuggestionId === id) setActiveSuggestionId(null);
  };

  const handleAcceptAll = () => {
    if (openSuggestions.length === 0) return;
    let appliedIds = new Set<string>();
    if (editor) {
      const docNode = editor.state.doc;
      const anchored = reanchorSuggestionsToDoc(openSuggestions, docNode)
        .filter((s) => s.status === 'open')
        .sort((a, b) => b.from - a.from);

      const nonOverlapping: GrammarSuggestion[] = [];
      let lastFrom = Infinity;
      for (const item of anchored) {
        if (item.to > lastFrom) continue;
        const docSize = docNode.content.size;
        const from = Math.max(1, Math.min(item.from, docSize));
        const to = Math.max(from, Math.min(item.to, docSize));
        if (to <= from) continue;
        if (docNode.textBetween(from, to, '\n', '\n') !== item.original) continue;
        nonOverlapping.push({ ...item, from, to });
        lastFrom = from;
      }

      if (nonOverlapping.length === 0) {
        showToast('Could not match open suggestions to the current draft. Please re-check.', 'info');
        return;
      }

      let chain = editor.chain().focus();
      for (const item of nonOverlapping) {
        chain = chain.insertContentAt({ from: item.from, to: item.to }, item.suggested);
        appliedIds.add(item.id);
      }
      chain.run();
    } else {
      appliedIds = new Set(openSuggestions.map((s) => s.id));
    }

    commitMetaPatch({
      suggestions: suggestions.map((s) => {
        if (s.status !== 'open') return s;
        return appliedIds.has(s.id)
          ? { ...s, status: 'accepted' as const }
          : { ...s, status: 'dismissed' as const };
      }),
    });
    setActiveSuggestionId(null);
    showToast(
      `Applied ${appliedIds.size} suggestion${appliedIds.size === 1 ? '' : 's'}!`,
      'success'
    );
  };

  const handleSendToResearchHub = async () => {
    if (!uid) {
      showToast('Please sign in first to link with Research Hub.', 'info');
      return;
    }
    const content = (doc.inputText || stripHtmlToText(doc.richHtml || '')).trim();
    if (!content) {
      showToast('Add some text before sending to Research Hub.', 'info');
      return;
    }
    setIsSendingToHub(true);
    try {
      const workspaces = await loadLocalWorkspaces(uid);
      if (workspaces.length === 0) {
        showToast('Create a project inside Research Hub first.', 'info');
        return;
      }
      const target = workspaces[0];
      const now = Date.now();
      const note = {
        id: makeResearchId('rnote'),
        kind: 'journal' as const,
        title: `Draft: ${doc.title}`,
        content,
        dateStr: new Date(now).toISOString().slice(0, 10),
        createdAt: now,
        updatedAt: now,
      };
      const updated = workspaces.map((ws) =>
        ws.id === target.id
          ? { ...ws, notes: [note, ...(ws.notes || [])], updatedAt: now }
          : ws
      );
      await saveLocalWorkspaces(uid, updated);
      showToast(`Saved draft note to "${target.title}" in Research Hub (IndexedDB)!`, 'success');
    } catch {
      showToast('Could not save draft to Research Hub.', 'error');
    } finally {
      setIsSendingToHub(false);
    }
  };

  const toolBtnCls = (active: boolean) =>
    `h-8 w-8 rounded-[9px] flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
      active
        ? 'bg-[#1A64F0] text-white shadow-sm'
        : 'bg-[#F4F7FF] dark:bg-[#101F42] text-[#334155] dark:text-slate-200 hover:bg-[#E6EEFF] dark:hover:bg-[#162954]'
    }`;

  const renderWorkspace = (wide: boolean) => (
    <div className="space-y-3.5">
      {/* Top Document & Controls Bar */}
      <div className="ax-card rounded-[20px] p-3.5 space-y-2.5">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={handleTitleBlur}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            aria-label="Document title"
            className="ax-input flex-1 min-w-0 h-9 px-3 rounded-[11px] text-[13.5px] font-bold"
            placeholder="Untitled Document"
          />
          <button
            type="button"
            onClick={onCreateNew}
            title="New document"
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
          <span className="tabular-nums">
            {liveStats.words} words <span aria-hidden="true">·</span> {liveStats.chars} chars{' '}
            <span aria-hidden="true">·</span> Live AI
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="h-7 px-2.5 rounded-[9px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
            >
              <Upload size={11} />
              {isUploading ? 'Reading…' : 'Import'}
            </button>
            <button
              type="button"
              onClick={() => setShowGoals((v) => !v)}
              className={`h-7 px-2.5 rounded-[9px] border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                showGoals
                  ? 'bg-[#1A64F0] border-[#1A64F0] text-white'
                  : 'bg-[#EFF5FF] dark:bg-[#13244A] border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD]'
              }`}
            >
              <SlidersHorizontal size={11} />
              Goals
              {showGoals ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
          </div>
        </div>

        {/* Collapsible Writing Goals Drawer (Academic Default) */}
        {showGoals && (
          <div className="pt-2.5 border-t border-[#E6EEFC] dark:border-[#1A2D58] grid grid-cols-2 sm:grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold text-[#475569] dark:text-slate-300">Domain</span>
              <select
                value={goals.domain}
                onChange={(e) => updateGoal('domain', e.target.value as WritingDomain)}
                className="ax-input w-full h-8 px-2 rounded-[9px] text-[11.5px] font-semibold"
              >
                <option value="academic">Academic</option>
                <option value="technical">Technical</option>
                <option value="business">Business</option>
                <option value="general">General</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold text-[#475569] dark:text-slate-300">Audience</span>
              <select
                value={goals.audience}
                onChange={(e) => updateGoal('audience', e.target.value as WritingAudience)}
                className="ax-input w-full h-8 px-2 rounded-[9px] text-[11.5px] font-semibold"
              >
                <option value="general">General</option>
                <option value="knowledgeable">Knowledgeable</option>
                <option value="expert">Expert</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold text-[#475569] dark:text-slate-300">Formality</span>
              <select
                value={goals.formality}
                onChange={(e) => updateGoal('formality', e.target.value as WritingFormality)}
                className="ax-input w-full h-8 px-2 rounded-[9px] text-[11.5px] font-semibold"
              >
                <option value="informal">Informal</option>
                <option value="neutral">Neutral</option>
                <option value="formal">Formal</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10.5px] font-bold text-[#475569] dark:text-slate-300">Intent</span>
              <select
                value={goals.intent}
                onChange={(e) => updateGoal('intent', e.target.value as WritingIntent)}
                className="ax-input w-full h-8 px-2 rounded-[9px] text-[11.5px] font-semibold"
              >
                <option value="inform">Inform</option>
                <option value="describe">Describe</option>
                <option value="explain">Explain</option>
                <option value="convince">Convince</option>
              </select>
            </label>
            <label className="space-y-1 col-span-2 sm:col-span-2">
              <span className="text-[10.5px] font-bold text-[#475569] dark:text-slate-300">Language</span>
              <select
                value={goals.language}
                onChange={(e) => updateGoal('language', e.target.value as WritingLanguage)}
                className="ax-input w-full h-8 px-2 rounded-[9px] text-[11.5px] font-semibold"
              >
                {(Object.keys(WRITING_LANGUAGE_LABELS) as WritingLanguage[]).map((lang) => (
                  <option key={lang} value={lang}>
                    {WRITING_LANGUAGE_LABELS[lang]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
      </div>

      {/* Main Split (Desktop Fullscreen: Editor 2 cols + Assistant Panel 1 col) */}
      <div className={wide ? 'grid grid-cols-1 lg:grid-cols-3 gap-3.5 items-start' : 'space-y-3.5'}>
        {/* TipTap Rich Editor Card */}
        <section
          className={`ax-card rounded-[20px] p-3.5 space-y-2.5 ${
            wide ? 'lg:col-span-2' : ''
          }`}
        >
          {/* Formatting Toolbar */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-1.5 border-b border-[#E6EEFC] dark:border-[#1A2D58]">
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleBold().run()}
              className={toolBtnCls(Boolean(editor?.isActive('bold')))}
              title="Bold"
            >
              <Bold size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleItalic().run()}
              className={toolBtnCls(Boolean(editor?.isActive('italic')))}
              title="Italic"
            >
              <Italic size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleUnderline().run()}
              className={toolBtnCls(Boolean(editor?.isActive('underline')))}
              title="Underline"
            >
              <UnderlineIcon size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleHeading({ level: 1 }).run()}
              className={toolBtnCls(Boolean(editor?.isActive('heading', { level: 1 })))}
              title="Heading 1"
            >
              <Heading1 size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
              className={toolBtnCls(Boolean(editor?.isActive('heading', { level: 2 })))}
              title="Heading 2"
            >
              <Heading2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
              className={toolBtnCls(Boolean(editor?.isActive('heading', { level: 3 })))}
              title="Heading 3"
            >
              <Heading3 size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleBulletList().run()}
              className={toolBtnCls(Boolean(editor?.isActive('bulletList')))}
              title="Bullet list"
            >
              <List size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              className={toolBtnCls(Boolean(editor?.isActive('orderedList')))}
              title="Numbered list"
            >
              <ListOrdered size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setTextAlign('left').run()}
              className={toolBtnCls(Boolean(editor?.isActive({ textAlign: 'left' })))}
              title="Align left"
            >
              <AlignLeft size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setTextAlign('center').run()}
              className={toolBtnCls(Boolean(editor?.isActive({ textAlign: 'center' })))}
              title="Align center"
            >
              <AlignCenter size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setTextAlign('right').run()}
              className={toolBtnCls(Boolean(editor?.isActive({ textAlign: 'right' })))}
              title="Align right"
            >
              <AlignRight size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
              className={toolBtnCls(Boolean(editor?.isActive({ textAlign: 'justify' })))}
              title="Justify"
            >
              <AlignJustify size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().toggleBlockquote().run()}
              className={toolBtnCls(Boolean(editor?.isActive('blockquote')))}
              title="Blockquote"
            >
              <Quote size={14} />
            </button>
            <button
              type="button"
              onClick={handleOpenLinkModal}
              className={toolBtnCls(Boolean(editor?.isActive('link')))}
              title="Insert link"
            >
              <Link2 size={14} />
            </button>
            <button
              type="button"
              onClick={() =>
                editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
              }
              className={toolBtnCls(Boolean(editor?.isActive('table')))}
              title="Insert 3x3 table"
            >
              <Table2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => setShowFindReplace((v) => !v)}
              className={toolBtnCls(showFindReplace)}
              title="Find & Replace"
            >
              <Search size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().undo().run()}
              disabled={!editor?.can().undo()}
              className="h-8 w-8 rounded-[9px] bg-[#F4F7FF] dark:bg-[#101F42] text-[#334155] dark:text-slate-200 flex items-center justify-center shrink-0 disabled:opacity-35 cursor-pointer"
              title="Undo"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => editor?.chain().focus().redo().run()}
              disabled={!editor?.can().redo()}
              className="h-8 w-8 rounded-[9px] bg-[#F4F7FF] dark:bg-[#101F42] text-[#334155] dark:text-slate-200 flex items-center justify-center shrink-0 disabled:opacity-35 cursor-pointer"
              title="Redo"
            >
              <Redo2 size={14} />
            </button>
          </div>

          {/* Contextual Table Row/Col Controls */}
          {editor?.isActive('table') && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
              <button
                type="button"
                onClick={() => editor.chain().focus().addRowAfter().run()}
                className="h-7 px-2 rounded-[8px] bg-[#EFF5FF] dark:bg-[#13244A] text-[#1A64F0] dark:text-[#93C5FD] cursor-pointer"
              >
                + Row
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().addColumnAfter().run()}
                className="h-7 px-2 rounded-[8px] bg-[#EFF5FF] dark:bg-[#13244A] text-[#1A64F0] dark:text-[#93C5FD] cursor-pointer"
              >
                + Column
              </button>
              <button
                type="button"
                onClick={() => editor.chain().focus().deleteTable().run()}
                className="h-7 px-2 rounded-[8px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                Delete Table
              </button>
            </div>
          )}

          {/* Find & Replace Drawer */}
          {showFindReplace && (
            <div className="rounded-[12px] border border-[#CFE0FC] dark:border-[#243E78] bg-[#F4F8FF] dark:bg-[#0E1B3B] p-2.5 flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={findQuery}
                onChange={(e) => setFindQuery(e.target.value)}
                placeholder="Find..."
                className="ax-input flex-1 min-w-[110px] h-8 px-2.5 rounded-[9px] text-[12px]"
              />
              <input
                type="text"
                value={replaceText}
                onChange={(e) => setReplaceText(e.target.value)}
                placeholder="Replace with..."
                className="ax-input flex-1 min-w-[110px] h-8 px-2.5 rounded-[9px] text-[12px]"
              />
              <button
                type="button"
                onClick={handleFindReplaceOnce}
                className="h-8 px-2.5 rounded-[9px] bg-[#EFF5FF] dark:bg-[#162954] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold cursor-pointer"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={handleFindReplaceAll}
                className="h-8 px-2.5 rounded-[9px] bg-[#1A64F0] text-white text-[11px] font-bold cursor-pointer"
              >
                All
              </button>
            </div>
          )}

          {/* TipTap Rich Document Surface */}
          <div className="xyra-tiptap-editor rounded-[14px] border border-[#DCE8FA] dark:border-[#1E3A70] bg-white dark:bg-[#0B1530] px-3.5 py-3 min-h-[240px]">
            <EditorContent editor={editor} />
          </div>

          {selectedSnippet && (
            <ContextualSelectionMenu
              selectedText={selectedSnippet}
              onDismiss={() => setSelectedSnippet('')}
              onAction={(action, text, targetMode) => {
                setSelectedSnippet('');
                if (onContextualAction) {
                  onContextualAction(action, text, targetMode);
                } else {
                  showToast('Select Paraphraser to rewrite this excerpt.', 'info');
                }
              }}
            />
          )}

          {previewMessage && (
            <div className="rounded-[12px] border border-[#CFE0FC] dark:border-[#243E78] bg-[#EFF5FF] dark:bg-[#0F1E42] px-3 py-2 flex items-start gap-2 text-[11px] text-[#1E3A8A] dark:text-blue-200">
              <AlertCircle size={14} className="shrink-0 mt-0.5 text-[#1A64F0] dark:text-[#60A5FA]" />
              <span>{previewMessage}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <FileImportExportBar
              doc={doc}
              driveConnected={driveConnected}
              driveMeta={driveMeta}
              onDriveMetaUpdate={onDriveMetaUpdate}
              compact
            />
            <button
              type="button"
              onClick={() => void handleSendToResearchHub()}
              disabled={isSendingToHub}
              className="h-8 px-2.5 rounded-[10px] bg-[#EFF5FF] dark:bg-[#13244A] border border-[#CFE0FC] dark:border-[#243E78] text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <FolderPlus size={12} />
              {isSendingToHub ? 'Saving…' : 'Send to Research Hub'}
            </button>
          </div>
        </section>

        {/* Assistant & Performance Sidebar */}
        <aside className="space-y-3.5">
          <button
            type="button"
            onClick={() => void handleRunGrammarCheck()}
            disabled={isChecking}
            className="gradient-btn w-full h-11 rounded-[14px] text-[13px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
          >
            <SpellCheck2 size={16} />
            {isChecking ? 'Checking…' : 'Check with Xyra'}
          </button>

          {/* Honest Performance Score Card */}
          <section className="ax-card rounded-[20px] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[12.5px] font-extrabold text-[#0B1228] dark:text-white">
                Writing Performance
              </h3>
              <span className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
                {score.overall === null ? 'Not analyzed' : `${score.overall}/100`}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SCORE_FIELDS.map((field) => {
                const val = score[field.key];
                return (
                  <div
                    key={field.key}
                    className="rounded-[12px] bg-[#F5F8FF] dark:bg-[#0E1B3B] border border-[#E2EAF9] dark:border-[#1E3466] px-2 py-2 text-center"
                  >
                    <p className="text-[14px] font-extrabold text-[#0B1228] dark:text-white tabular-nums">
                      {val === null ? '—' : `${val}`}
                    </p>
                    <p className="text-[10px] font-semibold text-[#64748B] dark:text-slate-400 truncate">
                      {field.label}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Categories & Suggestions Panel */}
          <section className="ax-card rounded-[20px] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[12.5px] font-extrabold text-[#0B1228] dark:text-white">
                Suggestions ({filteredSuggestions.length})
              </h3>
              {openSuggestions.length > 0 && (
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] inline-flex items-center gap-1 cursor-pointer"
                >
                  <CheckCheck size={13} />
                  Accept All
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`h-7 px-2 rounded-[8px] text-[10.5px] font-bold cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#1A64F0] text-white'
                    : 'bg-[#F0F5FF] dark:bg-[#0F1E42] text-[#475569] dark:text-slate-300'
                }`}
              >
                All
              </button>
              {ALL_CATEGORIES.map((cat) => {
                const meta = GRAMMAR_CATEGORY_META[cat];
                const active = categoryFilter === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`h-7 px-2 rounded-[8px] text-[10.5px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1A64F0] border-[#1A64F0] text-white'
                        : meta.chipClass
                    }`}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>

            {filteredSuggestions.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[#CFE0FC] dark:border-[#243E78] bg-[#F8FAFF] dark:bg-[#0B1530] p-3.5 text-center space-y-1">
                <p className="text-[12px] font-bold text-[#0B1228] dark:text-white">
                  No suggestions yet
                </p>
                <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-relaxed">
                  Tap Check with Xyra above to scan for grammar, clarity, tone, and academic style improvements.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredSuggestions.map((item) => {
                  const meta = GRAMMAR_CATEGORY_META[item.category];
                  const isActive = activeSuggestionId === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => setActiveSuggestionId(item.id)}
                      className={`rounded-[13px] border p-2.5 space-y-1.5 cursor-pointer transition-colors ${
                        isActive
                          ? 'border-[#1A64F0] bg-[#F0F6FF] dark:bg-[#10224A]'
                          : 'border-[#DCE8FA] dark:border-[#1E3466] bg-white dark:bg-[#0B1530]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold">
                        <span className={meta.colorClass}>{meta.label}</span>
                        <span className="text-slate-500 dark:text-slate-400 truncate">{item.issue}</span>
                      </div>
                      <p className="text-[12px] text-[#0B1228] dark:text-slate-100">
                        <span className="line-through text-rose-500 mr-1.5">{item.original}</span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-300">
                          {item.suggested}
                        </span>
                      </p>
                      <p className="text-[11px] text-[#64748B] dark:text-slate-400 leading-snug">
                        {item.explanation}
                      </p>
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAcceptSuggestion(item);
                          }}
                          className="h-7 px-2.5 rounded-[8px] bg-[#1A64F0] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check size={11} />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDismissSuggestion(item.id);
                          }}
                          className="h-7 px-2.5 rounded-[8px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>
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
                  Xyra Grammar Assistant · TipTap Fullscreen Focus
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
            <div className="max-w-6xl mx-auto p-4 pb-10">{renderWorkspace(true)}</div>
          </div>
        </ModalPortal>
      )}

      {showLinkModal && (
        <ModalPortal>
          <div
            className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowLinkModal(false)}
          >
            <div
              className="ax-modal-card w-full max-w-[340px] rounded-[20px] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 ax-brand-header text-white flex items-center justify-between">
                <h3 className="text-[14px] font-extrabold">Insert Link</h3>
                <button
                  type="button"
                  onClick={() => setShowLinkModal(false)}
                  className="w-7 h-7 rounded-[9px] bg-white/15 flex items-center justify-center cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <input
                  type="url"
                  value={linkUrlDraft}
                  onChange={(e) => setLinkUrlDraft(e.target.value)}
                  placeholder="https://example.org/paper"
                  className="ax-input w-full h-9 px-3 rounded-[11px] text-[12.5px]"
                  autoFocus
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleApplyLink}
                    className="flex-1 h-9 rounded-[11px] bg-[#1A64F0] text-white text-[12px] font-extrabold cursor-pointer"
                  >
                    Apply
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowLinkModal(false)}
                    className="px-3.5 h-9 rounded-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[12px] font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </>
  );
}
