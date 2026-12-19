/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Copy,
  Check,
  Download,
  ExternalLink,
  Plus,
  Search,
  Trash2,
  Quote,
  X,
  Loader2,
  Table2,
  Pencil,
  Lightbulb,
  Sparkles,
  FileCode2,
  Upload,
} from 'lucide-react';
import { ModalPortal } from '../ModalPortal';
import { TapRippleButton } from '../InteractivePrimitives';
import { showToast } from '../Toast';
import {
  CITATION_VERIFY_NOTICE,
  PAPER_STATUS_META,
  type CitationStyle,
  type PaperReadingStatus,
  type ResearchPaper,
  type ResearchWorkspace,
} from '../../types/research';
import {
  appendActivity,
  buildAllCitationsText,
  buildBibTeXExport,
  buildPaperMatrixCsv,
  buildPaperMatrixLatexTable,
  extractResearchGaps,
  findDuplicatePaper,
  formatCitation,
  lookupPaperByDoi,
  makeResearchId,
  parseBibTeXImport,
  parseRisImport,
} from '../../utils/researchUtils';
import { triggerDownloadText } from '../../services/researchHubService';

interface ResearchPapersTabProps {
  workspace: ResearchWorkspace;
  onUpdateWorkspace: (next: ResearchWorkspace, autoSyncDrive?: boolean) => void;
  onAskXyra?: (prompt: string) => void;
}

const CITATION_STYLES: CitationStyle[] = ['APA', 'IEEE', 'Harvard', 'BibTeX'];
const STATUS_ORDER: PaperReadingStatus[] = ['to_read', 'reading', 'read', 'cited'];

const EMPTY_FORM = {
  title: '',
  authors: '',
  year: '',
  venue: '',
  volume: '',
  pages: '',
  doi: '',
  url: '',
  problem: '',
  method: '',
  dataset: '',
  keyResult: '',
  limitation: '',
  status: 'to_read' as PaperReadingStatus,
};

function sanitizePaperUrl(raw?: string, doi?: string): string | null {
  const trimmed = (raw || '').trim();
  if (trimmed) {
    if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;
    return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  }
  const cleanDoi = (doi || '').trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/^doi:\s*/i, '');
  if (cleanDoi && cleanDoi.includes('/')) {
    return `https://doi.org/${encodeURI(cleanDoi)}`;
  }
  return null;
}

export function ResearchPapersTab({
  workspace,
  onUpdateWorkspace,
  onAskXyra,
}: ResearchPapersTabProps) {
  const [subView, setSubView] = useState<'library' | 'matrix' | 'gaps'>('library');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingPaperId, setEditingPaperId] = useState<string | null>(null);
  const [doiQuery, setDoiQuery] = useState('');
  const [isLookingUp, setIsLookingUp] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | PaperReadingStatus | 'unverified'>('all');

  const [form, setForm] = useState(EMPTY_FORM);

  const [citePaper, setCitePaper] = useState<{ paper: ResearchPaper; index: number } | null>(null);
  const [citeStyle, setCiteStyle] = useState<CitationStyle>('IEEE');
  const [showBulkCite, setShowBulkCite] = useState(false);
  const [bulkStyle, setBulkStyle] = useState<CitationStyle>('IEEE');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const bibImportRef = useRef<HTMLInputElement>(null);

  const duplicateMatch = useMemo(() => {
    if (!showAddForm) return null;
    if (!form.title.trim() && !form.doi.trim()) return null;
    return findDuplicatePaper(workspace.papers, { title: form.title, doi: form.doi }, editingPaperId);
  }, [showAddForm, workspace.papers, form.title, form.doi, editingPaperId]);

  const gaps = useMemo(() => extractResearchGaps(workspace.papers), [workspace.papers]);
  const unverifiedCount = useMemo(
    () => workspace.papers.filter((p) => !p.verifiedManually).length,
    [workspace.papers]
  );

  const filteredPapers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return workspace.papers.filter((p) => {
      if (statusFilter === 'unverified' && p.verifiedManually) return false;
      if (statusFilter !== 'all' && statusFilter !== 'unverified' && p.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.authors.toLowerCase().includes(q) ||
        p.venue.toLowerCase().includes(q) ||
        (p.method || '').toLowerCase().includes(q) ||
        (p.dataset || '').toLowerCase().includes(q) ||
        (p.limitation || '').toLowerCase().includes(q)
      );
    });
  }, [workspace.papers, searchQuery, statusFilter]);

  const handleDoiLookup = async () => {
    if (!doiQuery.trim()) return;
    setIsLookingUp(true);
    try {
      const found = await lookupPaperByDoi(doiQuery);
      setForm((prev) => ({
        ...prev,
        title: found.title || prev.title,
        authors: found.authors || prev.authors,
        year: found.year || prev.year,
        venue: found.venue || prev.venue,
        volume: found.volume || prev.volume,
        pages: found.pages || prev.pages,
        doi: found.doi || prev.doi,
        url: found.url || prev.url,
      }));
      showToast('Fetched from CrossRef — please verify details manually!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'DOI lookup failed. Enter details manually.', 'error');
    } finally {
      setIsLookingUp(false);
    }
  };

  const openEditPaper = (paper: ResearchPaper) => {
    setEditingPaperId(paper.id);
    setForm({
      title: paper.title,
      authors: paper.authors,
      year: paper.year,
      venue: paper.venue,
      volume: paper.volume || '',
      pages: paper.pages || '',
      doi: paper.doi || '',
      url: paper.url || '',
      problem: paper.problem || '',
      method: paper.method || '',
      dataset: paper.dataset || '',
      keyResult: paper.keyResult || '',
      limitation: paper.limitation || '',
      status: paper.status,
    });
    setShowAddForm(true);
  };

  const handleSavePaper = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Please enter the paper title', 'error');
      return;
    }
    if (duplicateMatch && !allowDuplicate) {
      showToast(
        `Possible duplicate (${duplicateMatch.reason.toUpperCase()} match). Check "Add anyway" below if intentional.`,
        'error'
      );
      return;
    }

    if (editingPaperId) {
      const nextPapers = workspace.papers.map((p) =>
        p.id === editingPaperId
          ? {
              ...p,
              title: form.title.trim(),
              authors: form.authors.trim(),
              year: form.year.trim(),
              venue: form.venue.trim(),
              volume: form.volume.trim(),
              pages: form.pages.trim(),
              doi: form.doi.trim(),
              url: form.url.trim(),
              problem: form.problem.trim(),
              method: form.method.trim(),
              dataset: form.dataset.trim(),
              keyResult: form.keyResult.trim(),
              limitation: form.limitation.trim(),
              status: form.status,
            }
          : p
      );
      onUpdateWorkspace(
        {
          ...workspace,
          papers: nextPapers,
          activity: appendActivity(workspace, 'Paper updated', form.title.trim()),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Paper updated!', 'success');
    } else {
      const paper: ResearchPaper = {
        id: makeResearchId('pap'),
        title: form.title.trim(),
        authors: form.authors.trim(),
        year: form.year.trim(),
        venue: form.venue.trim(),
        volume: form.volume.trim(),
        pages: form.pages.trim(),
        doi: form.doi.trim(),
        url: form.url.trim(),
        problem: form.problem.trim(),
        method: form.method.trim(),
        dataset: form.dataset.trim(),
        keyResult: form.keyResult.trim(),
        limitation: form.limitation.trim(),
        status: form.status,
        verifiedManually: false,
        createdAt: Date.now(),
      };
      onUpdateWorkspace(
        {
          ...workspace,
          papers: [paper, ...workspace.papers],
          activity: appendActivity(workspace, 'Paper added', paper.title),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Paper saved to library!', 'success');
    }

    setForm(EMPTY_FORM);
    setDoiQuery('');
    setAllowDuplicate(false);
    setEditingPaperId(null);
    setShowAddForm(false);
  };

  const cycleStatus = (paper: ResearchPaper) => {
    const idx = STATUS_ORDER.indexOf(paper.status);
    const nextStatus = STATUS_ORDER[(idx + 1) % STATUS_ORDER.length];
    onUpdateWorkspace(
      {
        ...workspace,
        papers: workspace.papers.map((p) => (p.id === paper.id ? { ...p, status: nextStatus } : p)),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const toggleVerified = (paper: ResearchPaper) => {
    onUpdateWorkspace(
      {
        ...workspace,
        papers: workspace.papers.map((p) =>
          p.id === paper.id ? { ...p, verifiedManually: !p.verifiedManually } : p
        ),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleDeletePaper = (paper: ResearchPaper) => {
    if (editingPaperId === paper.id) {
      setEditingPaperId(null);
      setForm(EMPTY_FORM);
      setDoiQuery('');
      setShowAddForm(false);
    }
    if (citePaper?.paper.id === paper.id) setCitePaper(null);
    onUpdateWorkspace(
      {
        ...workspace,
        papers: workspace.papers.filter((p) => p.id !== paper.id),
        activity: appendActivity(workspace, 'Paper removed', paper.title),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleCopy = async (text: string, id: string, label = 'Citation copied!') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
      showToast(label, 'success');
    } catch {
      showToast('Could not copy to clipboard', 'error');
    }
  };

  const handleDownloadBib = () => {
    if (workspace.papers.length === 0) return;
    const bib = buildBibTeXExport(workspace.papers);
    const safeName = workspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'references';
    triggerDownloadText(`${safeName}.bib`, bib, 'application/x-bibtex');
    showToast('BibTeX (.bib) exported!', 'success');
  };

  const handleDownloadMatrixCsv = () => {
    if (workspace.papers.length === 0) return;
    const csv = buildPaperMatrixCsv(workspace.papers);
    const safeName = workspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'matrix';
    triggerDownloadText(`${safeName}_literature_matrix.csv`, csv, 'text/csv');
    showToast('Literature Matrix CSV downloaded!', 'success');
  };

  const handleCopyMatrixLatex = () => {
    if (workspace.papers.length === 0) return;
    void handleCopy(
      buildPaperMatrixLatexTable(workspace.papers),
      'matrix-latex',
      'LaTeX table copied! Paste into Overleaf.'
    );
  };

  const handleImportBibOrRis = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const lower = file.name.toLowerCase();
      const parsed =
        lower.endsWith('.ris') || /^TY\s{1,3}-/m.test(text)
          ? parseRisImport(text)
          : parseBibTeXImport(text);

      if (parsed.length === 0) {
        showToast('No valid paper entries found in this .bib / .ris file.', 'error');
        return;
      }

      const pool: ResearchPaper[] = [...workspace.papers];
      const added: ResearchPaper[] = [];
      let skipped = 0;

      for (const item of parsed) {
        const title = (item.title || '').trim();
        if (!title) continue;
        if (findDuplicatePaper(pool, { title, doi: item.doi })) {
          skipped++;
          continue;
        }
        const paper: ResearchPaper = {
          id: makeResearchId('pap'),
          title,
          authors: (item.authors || '').trim(),
          year: (item.year || '').trim(),
          venue: (item.venue || '').trim(),
          volume: (item.volume || '').trim(),
          pages: (item.pages || '').trim(),
          doi: (item.doi || '').trim(),
          url: (item.url || '').trim(),
          status: 'to_read',
          verifiedManually: false,
          createdAt: Date.now(),
        };
        added.push(paper);
        pool.unshift(paper);
      }

      if (added.length === 0) {
        showToast(`All ${skipped} paper(s) already exist in your library.`, 'info');
        return;
      }

      onUpdateWorkspace(
        {
          ...workspace,
          papers: [...added, ...workspace.papers],
          activity: appendActivity(
            workspace,
            'References imported',
            `Imported ${added.length} from ${file.name}${skipped > 0 ? ` (${skipped} dupes skipped)` : ''}`
          ),
          updatedAt: Date.now(),
        },
        true
      );
      showToast(
        `Imported ${added.length} paper${added.length > 1 ? 's' : ''}${
          skipped > 0 ? ` (${skipped} duplicate${skipped > 1 ? 's' : ''} skipped)` : ''
        } — verify citations manually!`,
        'success'
      );
    } catch (err: any) {
      showToast(err?.message || 'Could not import .bib / .ris file', 'error');
    }
  };

  return (
    <div className="space-y-3.5">
      <input
        ref={bibImportRef}
        type="file"
        accept=".bib,.ris,.txt,text/plain"
        className="hidden"
        onChange={handleImportBibOrRis}
      />
      {/* Persistent Manual Verification Warning */}
      <div className="px-3.5 py-3 rounded-[16px] bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-500/30 flex items-start gap-2.5 text-amber-800 dark:text-amber-200">
        <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
        <p className="text-[11px] font-semibold leading-relaxed">
          {CITATION_VERIFY_NOTICE}
        </p>
      </div>

      {/* Sub-view Switcher & Add Action */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex bg-[#EBF3FF] dark:bg-[#111B33] border border-[#D4E4FC] dark:border-[#1E2E52] p-1 rounded-[12px] gap-1">
          <button
            type="button"
            onClick={() => setSubView('library')}
            className={`px-2.5 py-1.5 rounded-[9px] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
              subView === 'library'
                ? 'bg-[#1A64F0] text-white shadow-xs'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            <BookOpen size={12} />
            Library
          </button>
          <button
            type="button"
            onClick={() => setSubView('matrix')}
            className={`px-2.5 py-1.5 rounded-[9px] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
              subView === 'matrix'
                ? 'bg-[#1A64F0] text-white shadow-xs'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            <Table2 size={12} />
            Matrix
          </button>
          <button
            type="button"
            onClick={() => setSubView('gaps')}
            className={`px-2.5 py-1.5 rounded-[9px] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer ${
              subView === 'gaps'
                ? 'bg-[#1A64F0] text-white shadow-xs'
                : 'text-[#475569] dark:text-slate-300'
            }`}
          >
            <Lightbulb size={12} />
            Gaps ({gaps.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => bibImportRef.current?.click()}
            title="Import .bib or .ris references"
            className="h-9 px-2.5 rounded-[11px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <Upload size={13} />
            <span className="hidden sm:inline">.bib/.ris</span>
          </button>
          <TapRippleButton
            onClick={() => {
              setDoiQuery('');
              setAllowDuplicate(false);
              if (showAddForm && editingPaperId) {
                setEditingPaperId(null);
                setForm(EMPTY_FORM);
              } else {
                setEditingPaperId(null);
                setForm(EMPTY_FORM);
                setShowAddForm((s) => !s);
              }
            }}
            className="h-9 px-3 rounded-[11px] gradient-btn text-[11.5px] font-extrabold inline-flex items-center gap-1 shrink-0"
          >
            <Plus size={14} />
            Paper
          </TapRippleButton>
        </div>
      </div>

      {/* Add / Edit Paper Form */}
      {showAddForm && (
        <form onSubmit={handleSavePaper} className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
              {editingPaperId ? 'Edit Paper Details' : 'Add Research Paper'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setEditingPaperId(null);
                setDoiQuery('');
                setAllowDuplicate(false);
                setForm(EMPTY_FORM);
              }}
              className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#64748B] flex items-center justify-center cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>

          {!editingPaperId && (
            <div className="flex items-center gap-2">
              <input
                value={doiQuery}
                onChange={(e) => setDoiQuery(e.target.value)}
                placeholder="Paste DOI (e.g. 10.1145/...) to auto-fill"
                className="flex-1 h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              <button
                type="button"
                onClick={handleDoiLookup}
                disabled={isLookingUp}
                className="h-10 px-3 rounded-[11px] bg-[#1A64F0] text-white text-[11.5px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {isLookingUp ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                Lookup
              </button>
            </div>
          )}

          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Paper title *"
            className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
          />
          <input
            value={form.authors}
            onChange={(e) => setForm({ ...form, authors: e.target.value })}
            placeholder="Authors (comma-separated)"
            className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })}
              placeholder="Year"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              value={form.venue}
              onChange={(e) => setForm({ ...form, venue: e.target.value })}
              placeholder="Journal / Conf"
              className="col-span-2 h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              value={form.volume}
              onChange={(e) => setForm({ ...form, volume: e.target.value })}
              placeholder="Vol / Issue"
              className="h-9 px-3 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              value={form.pages}
              onChange={(e) => setForm({ ...form, pages: e.target.value })}
              placeholder="Pages (e.g. 12-24)"
              className="h-9 px-3 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value as PaperReadingStatus })}
              aria-label="Reading status"
              className="h-9 px-2 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            >
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {PAPER_STATUS_META[s].label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={form.doi}
              onChange={(e) => setForm({ ...form, doi: e.target.value })}
              placeholder="DOI (optional)"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="PDF / Drive URL"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
          </div>

          <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400 pt-1">
            Literature Review Comparison Fields
          </p>
          <div className="grid grid-cols-2 gap-2">
            <input
              value={form.problem}
              onChange={(e) => setForm({ ...form, problem: e.target.value })}
              placeholder="Problem / Topic"
              className="h-9 px-3 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-medium text-[#0F172A] dark:text-white outline-none"
            />
            <input
              value={form.method}
              onChange={(e) => setForm({ ...form, method: e.target.value })}
              placeholder="Method / Model"
              className="h-9 px-3 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-medium text-[#0F172A] dark:text-white outline-none"
            />
            <input
              value={form.dataset}
              onChange={(e) => setForm({ ...form, dataset: e.target.value })}
              placeholder="Dataset used"
              className="h-9 px-3 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-medium text-[#0F172A] dark:text-white outline-none"
            />
            <input
              value={form.keyResult}
              onChange={(e) => setForm({ ...form, keyResult: e.target.value })}
              placeholder="Key result (e.g., 94%)"
              className="h-9 px-3 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-medium text-[#0F172A] dark:text-white outline-none"
            />
          </div>
          <input
            value={form.limitation}
            onChange={(e) => setForm({ ...form, limitation: e.target.value })}
            placeholder="Limitation / Research gap noted"
            className="w-full h-9 px-3 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-medium text-[#0F172A] dark:text-white outline-none"
          />

          {duplicateMatch && (
            <div className="px-3 py-2.5 rounded-[12px] bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-amber-800 dark:text-amber-200 space-y-1.5">
              <div className="flex items-start gap-2 text-[11px] font-bold">
                <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
                <span>
                  Possible duplicate ({duplicateMatch.reason === 'doi' ? 'same DOI' : 'matching title'}):{' '}
                  <strong className="underline">{duplicateMatch.paper.title}</strong>
                </span>
              </div>
              <label className="inline-flex items-center gap-2 text-[11px] font-extrabold cursor-pointer pl-5">
                <input
                  type="checkbox"
                  checked={allowDuplicate}
                  onChange={(e) => setAllowDuplicate(e.target.checked)}
                  className="accent-[#1A64F0]"
                />
                Add anyway (keep as separate entry)
              </label>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 h-10 rounded-[12px] gradient-btn text-[12.5px] font-extrabold cursor-pointer"
            >
              {editingPaperId ? 'Save Changes' : 'Save Paper'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setEditingPaperId(null);
                setDoiQuery('');
                setAllowDuplicate(false);
                setForm(EMPTY_FORM);
              }}
              className="px-4 h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[12px] font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Export Toolbar & Manual Verification Progress */}
      {workspace.papers.length > 0 && (
        <div className="space-y-2.5">
          {(() => {
            const total = workspace.papers.length;
            const verified = total - unverifiedCount;
            const pct = Math.round((verified / total) * 100);
            return (
              <div className="ax-card rounded-[16px] px-3.5 py-2.5 border border-[#CFE0FC] dark:border-[#1E3A70] bg-[#F4F8FF]/90 dark:bg-[#0E1B3B]/90 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-extrabold">
                  <span className="text-[#1A64F0] dark:text-[#7CB2FF]">
                    Manual Citation Check
                  </span>
                  <span className="tabular-nums text-[#0F172A] dark:text-white">
                    {verified}/{total} verified ({pct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#DCE8FA] dark:bg-[#16274E] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#1A64F0] to-[#3B82F6] transition-all duration-500"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })()}

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setShowBulkCite(true)}
              className="shrink-0 h-8 px-2.5 rounded-[10px] bg-[#1A64F0] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-xs"
            >
              <Quote size={12} />
              Copy All Refs
            </button>
            <button
              type="button"
              onClick={handleDownloadBib}
              className="shrink-0 h-8 px-2.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download size={12} />
              .bib
            </button>
            <button
              type="button"
              onClick={handleDownloadMatrixCsv}
              className="shrink-0 h-8 px-2.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <Download size={12} />
              Matrix .csv
            </button>
            <button
              type="button"
              onClick={handleCopyMatrixLatex}
              className="shrink-0 h-8 px-2.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedId === 'matrix-latex' ? <Check size={12} /> : <FileCode2 size={12} />}
              Copy LaTeX
            </button>
          </div>
        </div>
      )}

      {workspace.papers.length === 0 ? (
        <div className="ax-card rounded-[20px] p-7 text-center space-y-2">
          <BookOpen size={24} className="mx-auto text-[#1A64F0]/70" />
          <p className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
            No papers saved yet
          </p>
          <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
            Add papers manually or paste a DOI to pull real metadata from CrossRef & generate APA / IEEE / Harvard / BibTeX citations.
          </p>
        </div>
      ) : subView === 'gaps' ? (
        /* Research Gap Finder Synthesis */
        <div className="space-y-3">
          <div className="ax-card rounded-[20px] p-4 space-y-2.5 border border-[#DCE8FA] dark:border-[#1E2E52]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
                  Research Gap Synthesis
                </h4>
                <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  Aggregated automatically from limitations noted in your saved papers.
                </p>
              </div>
              {onAskXyra && (
                <button
                  type="button"
                  onClick={() =>
                    onAskXyra(
                      'Based on the limitations noted across my saved papers, synthesize the top 3 concrete research gaps and propose how my thesis/project can address each one clearly.'
                    )
                  }
                  className="shrink-0 h-8 px-2.5 rounded-[10px] gradient-btn text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles size={12} />
                  Ask Xyra
                </button>
              )}
            </div>

            {gaps.length === 0 ? (
              <p className="text-[12px] text-[#64748B] dark:text-slate-400 py-3 text-center">
                No limitations noted yet. Tap the edit icon on any paper to record its limitation or research gap!
              </p>
            ) : (
              <div className="space-y-2">
                {gaps.map((g, i) => (
                  <div
                    key={g.paperId}
                    className="rounded-[14px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#E0EBFC] dark:border-[#1E2E52] p-3 space-y-1"
                  >
                    <p className="text-[10.5px] font-extrabold text-[#1A64F0] dark:text-[#60A5FA]">
                      Gap #{i + 1} · {g.paperTitle} ({g.year})
                    </p>
                    <p className="text-[12px] font-semibold text-[#1E293B] dark:text-slate-200 leading-relaxed">
                      {g.limitation}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : subView === 'matrix' ? (
        /* Paper Comparison Matrix */
        <div className="ax-card rounded-[18px] p-3 overflow-x-auto">
          <table className="w-full min-w-[580px] text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6EEF9] dark:border-[#1E2E52] text-[10.5px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                <th className="py-2 pr-3">Paper</th>
                <th className="py-2 px-2">Method</th>
                <th className="py-2 px-2">Dataset</th>
                <th className="py-2 px-2">Key Result</th>
                <th className="py-2 pl-2">Gap / Limit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF3FB] dark:divide-[#1E2E52] text-[11.5px]">
              {workspace.papers.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 pr-3 font-extrabold text-[#0F172A] dark:text-white max-w-[160px]">
                    <p className="line-clamp-2">{p.title}</p>
                    <p className="text-[10px] font-medium text-[#64748B] mt-0.5">{p.year || 'n.d.'}</p>
                  </td>
                  <td className="py-2.5 px-2 text-[#334155] dark:text-slate-300">{p.method || '—'}</td>
                  <td className="py-2.5 px-2 text-[#334155] dark:text-slate-300">{p.dataset || '—'}</td>
                  <td className="py-2.5 px-2 font-bold text-[#1A64F0] dark:text-[#93C5FD]">{p.keyResult || '—'}</td>
                  <td className="py-2.5 pl-2 text-[#475569] dark:text-slate-400">{p.limitation || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        /* Paper Library List with Search & Filter Chips */
        <div className="space-y-2.5">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B] pointer-events-none"
            />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, author, method, dataset..."
              className="w-full h-9 pl-9 pr-8 rounded-[11px] bg-white dark:bg-[#0D1A38] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { id: 'all', label: `All (${workspace.papers.length})` },
              { id: 'to_read', label: 'To Read' },
              { id: 'reading', label: 'Reading' },
              { id: 'read', label: 'Read' },
              { id: 'cited', label: 'Cited' },
              { id: 'unverified', label: `Unverified (${unverifiedCount})` },
            ].map((chip) => {
              const active = statusFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() =>
                    setStatusFilter(chip.id as 'all' | PaperReadingStatus | 'unverified')
                  }
                  className={`shrink-0 px-2.5 py-1 rounded-[9px] text-[10.5px] font-extrabold border cursor-pointer ${
                    active
                      ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                      : 'bg-white dark:bg-[#0D1A38] text-[#475569] dark:text-slate-300 border-[#DCE8FA] dark:border-[#1E2E52]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          {filteredPapers.length === 0 ? (
            <div className="ax-card rounded-[16px] p-5 text-center text-[12px] text-[#64748B]">
              No papers match the current filter.
            </div>
          ) : (
            filteredPapers.map((paper) => {
              const st = PAPER_STATUS_META[paper.status] || PAPER_STATUS_META.to_read;
              const trueIndex = workspace.papers.findIndex((p) => p.id === paper.id) + 1;
              const safeHref = sanitizePaperUrl(paper.url, paper.doi);
              return (
                <div key={paper.id} className="ax-card clay-hover rounded-[18px] p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-1.5 mb-1">
                        <button
                          type="button"
                          onClick={() => cycleStatus(paper)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border cursor-pointer ${st.className}`}
                          title="Tap to change reading status"
                        >
                          {st.label}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleVerified(paper)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer ${
                            paper.verifiedManually
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                              : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                          }`}
                        >
                          {paper.verifiedManually ? '✓ Verified' : 'Verify Manually'}
                        </button>
                      </div>
                      <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug">
                        {paper.title}
                      </h4>
                      <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400 mt-0.5">
                        {[paper.authors, paper.venue, paper.year].filter(Boolean).join(' · ')}
                      </p>
                      {(paper.method || paper.keyResult) && (
                        <p className="text-[11px] font-semibold text-[#1E3A8A] dark:text-[#93C5FD] mt-1">
                          {[paper.method, paper.keyResult].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#EEF3FB] dark:border-[#1E2E52]">
                    <button
                      type="button"
                      onClick={() => setCitePaper({ paper, index: trueIndex || 1 })}
                      className="h-8 px-3 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Quote size={12} />
                      Cite (APA / IEEE / Bib)
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditPaper(paper)}
                        className="w-8 h-8 rounded-[10px] bg-[#F1F5FF] dark:bg-slate-800 text-[#475569] dark:text-slate-300 flex items-center justify-center cursor-pointer"
                        title="Edit paper & comparison fields"
                      >
                        <Pencil size={13} />
                      </button>
                      {safeHref && (
                        <a
                          href={safeHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-8 h-8 rounded-[10px] bg-[#F1F5FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] flex items-center justify-center"
                          title="Open paper"
                        >
                          <ExternalLink size={13} />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeletePaper(paper)}
                        className="w-8 h-8 rounded-[10px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                        title="Delete paper"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Citation Modal */}
      {citePaper && (
        <ModalPortal>
          <div className="fixed inset-0 z-[85] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-[400px] bg-white dark:bg-[#0D162E] rounded-[24px] border border-[#DCE8FA] dark:border-[#1E2E52] overflow-hidden shadow-2xl">
              <div className="px-4 py-3.5 ax-brand-header text-white flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-extrabold">Citation Formatter</h3>
                <button
                  type="button"
                  onClick={() => setCitePaper(null)}
                  className="w-8 h-8 rounded-[10px] bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-4 gap-1 bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[12px]">
                  {CITATION_STYLES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCiteStyle(st)}
                      className={`py-1.5 rounded-[9px] text-[11px] font-extrabold cursor-pointer ${
                        citeStyle === st ? 'bg-[#1A64F0] text-white' : 'text-[#475569] dark:text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>

                <pre className="p-3.5 rounded-[14px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[11.5px] font-mono text-[#0F172A] dark:text-slate-100 whitespace-pre-wrap break-words">
                  {formatCitation(citePaper.paper, citeStyle, citePaper.index)}
                </pre>

                <p className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                  <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                  <span>Please manually verify this citation against the original source paper.</span>
                </p>

                <TapRippleButton
                  onClick={() =>
                    handleCopy(
                      formatCitation(citePaper.paper, citeStyle, citePaper.index),
                      citePaper.paper.id
                    )
                  }
                  className="w-full h-10 rounded-[12px] gradient-btn text-[12.5px] font-extrabold flex items-center justify-center gap-1.5"
                >
                  {copiedId === citePaper.paper.id ? <Check size={14} /> : <Copy size={14} />}
                  {copiedId === citePaper.paper.id ? 'Copied!' : `Copy ${citeStyle}`}
                </TapRippleButton>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Bulk Citation Export Modal */}
      {showBulkCite && (
        <ModalPortal>
          <div className="fixed inset-0 z-[86] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-[440px] max-h-[85dvh] bg-white dark:bg-[#0D162E] rounded-[24px] border border-[#CFE0FC] dark:border-[#1E3A70] overflow-hidden shadow-2xl flex flex-col">
              <div className="px-4 py-3.5 ax-brand-header text-white flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-[15px] font-extrabold">All References ({workspace.papers.length})</h3>
                  <p className="text-[10.5px] text-blue-100/90">Copy formatted bibliography in one tap</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBulkCite(false)}
                  className="w-8 h-8 rounded-[10px] bg-white/15 border border-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="p-4 overflow-y-auto space-y-3">
                <div className="grid grid-cols-4 gap-1 bg-[#EBF3FF] dark:bg-[#111B33] p-1 rounded-[12px]">
                  {CITATION_STYLES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setBulkStyle(st)}
                      className={`py-1.5 rounded-[9px] text-[11px] font-extrabold cursor-pointer ${
                        bulkStyle === st ? 'bg-[#1A64F0] text-white' : 'text-[#475569] dark:text-slate-300'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
                <pre className="p-3.5 rounded-[14px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#CFE0FC] dark:border-[#1E3A70] text-[11px] font-mono text-[#0F172A] dark:text-slate-100 whitespace-pre-wrap break-words max-h-[260px] overflow-y-auto">
                  {buildAllCitationsText(workspace.papers, bulkStyle)}
                </pre>
                <p className="text-[10.5px] font-semibold text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
                  <AlertTriangle size={13} className="shrink-0 mt-0.5" />
                  <span>{CITATION_VERIFY_NOTICE}</span>
                </p>
                <TapRippleButton
                  onClick={() =>
                    handleCopy(
                      buildAllCitationsText(workspace.papers, bulkStyle),
                      'bulk-cite',
                      `All ${workspace.papers.length} ${bulkStyle} references copied!`
                    )
                  }
                  className="w-full h-10 rounded-[12px] gradient-btn text-[12.5px] font-extrabold flex items-center justify-center gap-1.5"
                >
                  {copiedId === 'bulk-cite' ? <Check size={14} /> : <Copy size={14} />}
                  {copiedId === 'bulk-cite' ? 'Copied All!' : `Copy All (${bulkStyle})`}
                </TapRippleButton>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
