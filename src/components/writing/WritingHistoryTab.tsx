/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  HardDrive,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { WritingDocument, WritingToolId } from '../../types/writing';
import {
  buildWritingDocumentMarkdown,
  filterAndSortWritingDocs,
  formatWritingRelativeTime,
  generateWritingDocumentPdf,
  sanitizeDriveFileName,
  stripHtmlToText,
} from '../../utils/writingUtils';
import { triggerTextDownload } from '../../services/writing/writingStorage.service';
import { showToast } from '../Toast';

interface WritingHistoryTabProps {
  documents: WritingDocument[];
  onOpenDocument: (doc: WritingDocument) => void;
  onCreateDocument: (tool: WritingToolId) => void;
  onRenameDocument: (docId: string, newTitle: string) => void;
  onDuplicateDocument: (doc: WritingDocument) => void;
  onDeleteDocument: (doc: WritingDocument) => void;
}

const TOOL_LABELS: Record<'all' | WritingToolId, string> = {
  all: 'All',
  paraphraser: 'Paraphraser',
  grammar: 'Grammar',
  'ai-detector': 'AI Detector',
  plagiarism: 'Plagiarism',
};

export function WritingHistoryTab({
  documents,
  onOpenDocument,
  onCreateDocument,
  onRenameDocument,
  onDuplicateDocument,
  onDeleteDocument,
}: WritingHistoryTabProps) {
  const [search, setSearch] = useState('');
  const [toolFilter, setToolFilter] = useState<'all' | WritingToolId>('all');
  const [sortBy, setSortBy] = useState<'updated_desc' | 'updated_asc' | 'title_asc' | 'words_desc'>(
    'updated_desc'
  );
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const filteredDocs = useMemo(
    () => filterAndSortWritingDocs(documents, { search, tool: toolFilter, sortBy }),
    [documents, search, toolFilter, sortBy]
  );

  const commitRename = (docId: string) => {
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      showToast('Document title cannot be empty', 'error');
      return;
    }
    onRenameDocument(docId, trimmed);
    setEditingId(null);
    setDraftTitle('');
  };

  const handleExportPdf = (doc: WritingDocument) => {
    try {
      const pdf = generateWritingDocumentPdf(doc);
      pdf.save(sanitizeDriveFileName(doc.title, 'pdf'));
      showToast('PDF downloaded!', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Could not export PDF', 'error');
    }
  };

  const handleExportMd = (doc: WritingDocument) => {
    const md = buildWritingDocumentMarkdown(doc);
    triggerTextDownload(sanitizeDriveFileName(doc.title, 'md'), md, 'text/markdown');
    showToast('Markdown (.md) downloaded!', 'success');
  };

  const handleExportTxt = (doc: WritingDocument) => {
    const body =
      doc.tool === 'paraphraser' && doc.outputText?.trim()
        ? `Original Text:\n${doc.inputText.trim()}\n\nParaphrased Text:\n${doc.outputText.trim()}\n`
        : `${(doc.inputText || stripHtmlToText(doc.richHtml || '')).trim()}\n`;
    triggerTextDownload(sanitizeDriveFileName(doc.title, 'txt'), `${doc.title}\n\n${body}`, 'text/plain');
    showToast('Plain text (.txt) downloaded!', 'success');
  };

  return (
    <div className="space-y-3.5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
            Writing History
          </h3>
          <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
            {filteredDocs.length} of {documents.length} saved session{documents.length === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onCreateDocument('grammar')}
          className="h-9 px-3 rounded-[11px] bg-[#1A64F0] text-white text-[11.5px] font-extrabold inline-flex items-center gap-1 shadow-xs cursor-pointer"
        >
          <Plus size={14} />
          New Doc
        </button>
      </div>

      {/* Search, Filter & Sort Controls */}
      {documents.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#1A64F0]/70 pointer-events-none"
              />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title or text..."
                className="w-full h-9 pl-9 pr-8 rounded-[11px] bg-white dark:bg-[#0D1A38] border border-[#CFE0FC] dark:border-[#1E3A70] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                >
                  <X size={13} />
                </button>
              )}
            </div>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort history"
              className="h-9 px-2.5 rounded-[11px] bg-[#F0F6FF] dark:bg-[#111B33] border border-[#CFE0FC] dark:border-[#1E3A70] text-[11px] font-extrabold text-[#1E3A8A] dark:text-[#93C5FD] outline-none focus:border-[#1A64F0]"
            >
              <option value="updated_desc">Newest</option>
              <option value="updated_asc">Oldest</option>
              <option value="title_asc">Title A–Z</option>
              <option value="words_desc">Most Words</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(['all', 'paraphraser', 'grammar', 'ai-detector', 'plagiarism'] as const).map((tool) => (
              <button
                key={tool}
                type="button"
                onClick={() => setToolFilter(tool)}
                className={`shrink-0 px-2.5 py-1 rounded-[9px] text-[10.5px] font-extrabold border cursor-pointer transition-colors ${
                  toolFilter === tool
                    ? 'bg-[#1A64F0] text-white border-[#1A64F0]'
                    : 'bg-[#F0F6FF] dark:bg-[#111B33] text-[#1E3A8A] dark:text-slate-300 border-[#CFE0FC] dark:border-[#1E3A70]'
                }`}
              >
                {TOOL_LABELS[tool]}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Document Cards / Empty State */}
      {documents.length === 0 ? (
        <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[22px] p-7 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-[15px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center mx-auto">
            <History size={22} />
          </div>
          <h4 className="text-[14px] font-extrabold text-[#0F172A] dark:text-white">
            No writing history yet
          </h4>
          <p className="text-[11.5px] text-[#64748B] dark:text-slate-400 max-w-[280px] mx-auto leading-relaxed">
            Your saved Paraphraser sessions and Grammar Assistant drafts will appear here and sync automatically to Google Drive.
          </p>
          <button
            type="button"
            onClick={() => onCreateDocument('grammar')}
            className="h-9 px-4 rounded-[11px] bg-[#1A64F0] text-white text-[12px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={14} />
            Create First Draft
          </button>
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="ax-card rounded-[18px] p-5 text-center space-y-2 text-[12px] text-[#64748B] dark:text-slate-400">
          <p>No documents match your search or tool filter.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setToolFilter('all');
            }}
            className="px-3 py-1 rounded-[9px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold cursor-pointer"
          >
            Clear filter
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredDocs.map((doc) => {
            const isEditing = editingId === doc.id;
            return (
              <div
                key={doc.id}
                className="ax-card clay-hover border-t-[3px] border-t-[#1A64F0] rounded-[18px] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#C7DCFB] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[9.5px] font-extrabold uppercase">
                        {TOOL_LABELS[doc.tool]}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9.5px] font-bold capitalize">
                        {doc.status}
                      </span>
                      {doc.driveFileId && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-extrabold">
                          <HardDrive size={9} />
                          Drive
                        </span>
                      )}
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(doc.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 h-8 px-2.5 rounded-[9px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#1A64F0] text-[12px] font-bold text-[#0F172A] dark:text-white outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(doc.id)}
                          aria-label="Save title"
                          className="w-8 h-8 rounded-[9px] bg-[#1A64F0] text-white flex items-center justify-center cursor-pointer"
                        >
                          <Check size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel rename"
                          className="w-8 h-8 rounded-[9px] bg-slate-100 dark:bg-slate-800 text-[#64748B] flex items-center justify-center cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </div>
                    ) : (
                      <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white leading-snug truncate">
                        {doc.title}
                      </h4>
                    )}

                    <p className="text-[10.5px] font-semibold text-[#64748B] dark:text-slate-400">
                      {doc.wordCount} words · {doc.language} · {formatWritingRelativeTime(doc.updatedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E6EFFC] dark:border-[#1E2E52]">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="h-8 px-3 rounded-[10px] bg-[#1A64F0] text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText size={12} />
                    Open
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(doc.id);
                        setDraftTitle(doc.title);
                      }}
                      title="Rename"
                      className="w-7 h-7 rounded-[8px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateDocument(doc)}
                      title="Duplicate"
                      className="w-7 h-7 rounded-[8px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center cursor-pointer"
                    >
                      <Copy size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportPdf(doc)}
                      title="Export PDF"
                      className="w-7 h-7 rounded-[8px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center cursor-pointer"
                    >
                      <Download size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportMd(doc)}
                      title="Export Markdown"
                      className="h-7 px-2 rounded-[8px] bg-[#F0F6FF] dark:bg-[#111B33] border border-[#CFE0FC] dark:border-[#1E3A70] text-[#1A64F0] dark:text-[#93C5FD] text-[10px] font-extrabold cursor-pointer"
                    >
                      .md
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportTxt(doc)}
                      title="Export TXT"
                      className="h-7 px-2 rounded-[8px] bg-[#F0F6FF] dark:bg-[#111B33] border border-[#CFE0FC] dark:border-[#1E3A70] text-[#1A64F0] dark:text-[#93C5FD] text-[10px] font-extrabold cursor-pointer"
                    >
                      .txt
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDocument(doc)}
                      title="Delete"
                      className="w-7 h-7 rounded-[8px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
