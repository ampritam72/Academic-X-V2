/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';

interface SafeMarkdownProps {
  content: string;
  className?: string;
  compact?: boolean;
  handwritten?: boolean;
}

const ALLOWED_LINK_PROTOCOLS = new Set(['https:', 'http:', 'mailto:']);

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return ALLOWED_LINK_PROTOCOLS.has(parsed.protocol.toLowerCase());
  } catch {
    return false;
  }
}

function renderInlineTokens(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches **bold**, *italic*, `code`, or [label](url) sequentially without HTML parsing.
  const tokenRegex = /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    const tokenKey = `${keyPrefix}-${partIdx++}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={tokenKey} className="font-bold text-[#0F172A] dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={tokenKey} className="italic text-[#1E293B] dark:text-slate-200">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={tokenKey}
          className="px-1.5 py-0.5 rounded-md bg-[#EEF4FF] dark:bg-[#172544] text-[#1A64F0] dark:text-[#7CB2FF] font-mono text-[0.86em] border border-[#DCE8FC] dark:border-[#243763]"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[')) {
      const linkMatch = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const [, label, href] = linkMatch;
        if (isSafeHttpUrl(href)) {
          nodes.push(
            <a
              key={tokenKey}
              href={href.trim()}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="text-[#1A64F0] dark:text-[#60A5FA] underline decoration-[#1A64F0]/40 underline-offset-2 font-semibold hover:opacity-80"
            >
              {label}
            </a>
          );
        } else {
          nodes.push(
            <span key={tokenKey} className="font-semibold">
              {label}
            </span>
          );
        }
      } else {
        nodes.push(token);
      }
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [text];
}

function parseTableRow(line: string): string[] {
  const cleaned = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return cleaned.split('|').map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('-')) return false;
  const cells = parseTableRow(trimmed);
  return cells.length > 0 && cells.every((c) => /^:?-{3,}:?$/.test(c));
}

export function SafeMarkdown({
  content,
  className = '',
  compact = false,
  handwritten = false,
}: SafeMarkdownProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopyCode = async (codeText: string, id: string) => {
    const ok = await copyTextToClipboard(codeText);
    if (ok) {
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    }
  };

  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLang = '';
  let codeLines: string[] = [];
  let bulletBuffer: string[] = [];
  let numberedBuffer: { num: string; body: string }[] = [];
  let quoteBuffer: string[] = [];
  let tableBuffer: string[] = [];

  const renderCodeBlockCard = (fullCode: string, lang: string, codeId: string) => {
    const label = (lang || 'code').trim().slice(0, 24);
    const isCopied = copiedId === codeId;
    return (
      <div
        key={codeId}
        className="my-3 rounded-[14px] overflow-hidden border border-[#1E2C4F] bg-[#0B1224] shadow-[0_6px_18px_rgba(7,13,31,0.16)]"
      >
        <div className="flex items-center justify-between px-3.5 py-2 bg-[#111B33] border-b border-[#1E2C4F]">
          <span className="font-mono text-[11px] font-semibold text-slate-300 lowercase tracking-wide">
            {label}
          </span>
          <button
            onClick={() => handleCopyCode(fullCode, codeId)}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer"
            title="Copy code"
            type="button"
          >
            {isCopied ? (
              <>
                <Check size={12} className="text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy size={12} />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
        <div className="overflow-x-auto p-3.5">
          <pre className="font-mono text-[12px] leading-[1.65] text-sky-100 whitespace-pre">
            {fullCode}
          </pre>
        </div>
      </div>
    );
  };

  const flushBullets = (idxKey: number) => {
    if (bulletBuffer.length === 0) return;
    const items = bulletBuffer;
    bulletBuffer = [];
    blocks.push(
      <ul
        key={`ul-${idxKey}`}
        className={`list-disc pl-5 space-y-1.5 text-[#1E293B] dark:text-slate-200 ${
          compact ? 'my-1.5' : 'my-2.5'
        }`}
      >
        {items.map((item, i) => (
          <li key={`li-${idxKey}-${i}`} className="leading-[1.68] pl-0.5 marker:text-[#1A64F0] dark:marker:text-[#60A5FA]">
            {renderInlineTokens(item, `ul-${idxKey}-${i}`)}
          </li>
        ))}
      </ul>
    );
  };

  const flushNumbered = (idxKey: number) => {
    if (numberedBuffer.length === 0) return;
    const items = numberedBuffer;
    numberedBuffer = [];
    blocks.push(
      <div key={`ol-${idxKey}`} className={`space-y-2 ml-0.5 ${compact ? 'my-1.5' : 'my-2.5'}`}>
        {items.map((item, i) => (
          <div key={`oli-${idxKey}-${i}`} className="flex gap-2.5 text-[#1E293B] dark:text-slate-200">
            <span className="font-bold tabular-nums text-[#1A64F0] dark:text-[#60A5FA] shrink-0 min-w-[1.25rem]">
              {item.num}.
            </span>
            <span className="leading-[1.68] flex-1">
              {renderInlineTokens(item.body, `ol-${idxKey}-${i}`)}
            </span>
          </div>
        ))}
      </div>
    );
  };

  const flushQuotes = (idxKey: number) => {
    if (quoteBuffer.length === 0) return;
    const items = quoteBuffer;
    quoteBuffer = [];
    blocks.push(
      <div
        key={`bq-${idxKey}`}
        className="my-2.5 rounded-[12px] px-3.5 py-2.5 bg-[#F4F8FF] dark:bg-[#121F3E] border border-[#DCE8FC] dark:border-[#20335D] text-[#1E293B] dark:text-slate-200 space-y-1"
      >
        {items.map((line, i) => (
          <p key={`bql-${idxKey}-${i}`} className="leading-[1.65] text-[0.95em]">
            {renderInlineTokens(line, `bq-${idxKey}-${i}`)}
          </p>
        ))}
      </div>
    );
  };

  const flushTable = (idxKey: number) => {
    if (tableBuffer.length === 0) return;
    const rawRows = tableBuffer;
    tableBuffer = [];

    if (rawRows.length >= 2 && isTableSeparatorLine(rawRows[1])) {
      const headers = parseTableRow(rawRows[0]);
      const bodyRows = rawRows.slice(2).map(parseTableRow);

      blocks.push(
        <div
          key={`tbl-${idxKey}`}
          className="my-3 overflow-x-auto rounded-[12px] border border-[#DCE6F8] dark:border-[#21335C]"
        >
          <table className="w-full text-left border-collapse text-[12.5px]">
            <thead>
              <tr className="bg-[#EEF4FF] dark:bg-[#142244] border-b border-[#DCE6F8] dark:border-[#21335C]">
                {headers.map((header, hi) => (
                  <th
                    key={`th-${idxKey}-${hi}`}
                    className="px-3 py-2 font-bold text-[#0F172A] dark:text-white whitespace-nowrap"
                  >
                    {renderInlineTokens(header, `th-${idxKey}-${hi}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bodyRows.map((row, ri) => (
                <tr
                  key={`tr-${idxKey}-${ri}`}
                  className={
                    ri % 2 === 1
                      ? 'bg-[#F8FAFF] dark:bg-[#0D162C] border-t border-[#E6EEF9] dark:border-[#1B2B4E]'
                      : 'bg-white dark:bg-[#0E172E] border-t border-[#E6EEF9] dark:border-[#1B2B4E]'
                  }
                >
                  {headers.map((_, ci) => (
                    <td
                      key={`td-${idxKey}-${ri}-${ci}`}
                      className="px-3 py-2 text-[#1E293B] dark:text-slate-200 align-top leading-relaxed"
                    >
                      {renderInlineTokens(row[ci] || '', `td-${idxKey}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      return;
    }

    // Not a valid markdown table: render buffered lines as normal text
    rawRows.forEach((line, i) => {
      blocks.push(
        <p
          key={`tbl-fallback-${idxKey}-${i}`}
          className="leading-[1.68] text-[#1E293B] dark:text-slate-200 my-1.5"
        >
          {renderInlineTokens(line, `tbl-fb-${idxKey}-${i}`)}
        </p>
      );
    });
  };

  const flushAll = (idxKey: number) => {
    flushBullets(idxKey);
    flushNumbered(idxKey);
    flushQuotes(idxKey);
    flushTable(idxKey);
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      flushAll(idx);
      if (inCodeBlock) {
        inCodeBlock = false;
        const fullCode = codeLines.join('\n');
        const lang = codeLang;
        codeLines = [];
        codeLang = '';
        blocks.push(renderCodeBlockCard(fullCode, lang, `code-${idx}`));
      } else {
        inCodeBlock = true;
        codeLang = trimmed.slice(3).trim();
      }
      return;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      return;
    }

    if (!trimmed) {
      flushAll(idx);
      if (!compact) {
        blocks.push(<div key={`sp-${idx}`} className="h-1.5" />);
      }
      return;
    }

    // Markdown table line detection
    if (trimmed.includes('|') && (trimmed.startsWith('|') || trimmed.endsWith('|') || trimmed.split('|').length >= 3)) {
      flushBullets(idx);
      flushNumbered(idx);
      flushQuotes(idx);
      tableBuffer.push(trimmed);
      return;
    }

    flushTable(idx);

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      flushAll(idx);
      blocks.push(
        <hr
          key={`hr-${idx}`}
          className="my-3 border-0 border-t border-[#E4ECFA] dark:border-[#1E2E52]"
        />
      );
      return;
    }

    const quoteMatch = trimmed.match(/^>\s?(.*)$/);
    if (quoteMatch) {
      flushBullets(idx);
      flushNumbered(idx);
      quoteBuffer.push(quoteMatch[1]);
      return;
    }

    flushQuotes(idx);

    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      flushNumbered(idx);
      bulletBuffer.push(bulletMatch[1]);
      return;
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      flushBullets(idx);
      numberedBuffer.push({ num: numMatch[1], body: numMatch[2] });
      return;
    }

    flushBullets(idx);
    flushNumbered(idx);

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      const sizeClass =
        level === 1
          ? 'text-[16px] mt-4 mb-2'
          : level === 2
          ? 'text-[14.5px] mt-3.5 mb-1.5'
          : 'text-[13.5px] mt-2.5 mb-1';
      blocks.push(
        <h4
          key={`h-${idx}`}
          className={`font-extrabold text-[#0F172A] dark:text-white tracking-tight ${sizeClass}`}
        >
          {renderInlineTokens(headingText, `h-${idx}`)}
        </h4>
      );
      return;
    }

    blocks.push(
      <p
        key={`p-${idx}`}
        className={`leading-[1.7] text-[#1E293B] dark:text-slate-200 ${
          compact ? 'my-1' : 'my-1.5'
        }`}
      >
        {renderInlineTokens(rawLine, `p-${idx}`)}
      </p>
    );
  });

  flushAll(lines.length);

  if (inCodeBlock && codeLines.length > 0) {
    blocks.push(renderCodeBlockCard(codeLines.join('\n'), codeLang, 'unclosed-code'));
  }

  return (
    <div
      className={`break-words [word-break:break-word] ${
        handwritten ? 'font-serif italic' : 'font-sans'
      } ${className}`}
    >
      {blocks}
    </div>
  );
}
