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
        <strong key={tokenKey} className="font-extrabold text-[#0F172A] dark:text-[#60A5FA]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={tokenKey} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={tokenKey}
          className="px-1.5 py-0.5 rounded bg-[#EBF3FF] dark:bg-slate-800 text-[#1A64F0] dark:text-[#60A5FA] font-mono text-[11px]"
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
              className="text-[#1A64F0] dark:text-[#60A5FA] underline font-bold hover:opacity-80"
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
      setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];
  let bulletBuffer: string[] = [];
  let numberedBuffer: { num: string; body: string }[] = [];

  const flushBullets = (idxKey: number) => {
    if (bulletBuffer.length === 0) return;
    const items = bulletBuffer;
    bulletBuffer = [];
    blocks.push(
      <ul
        key={`ul-${idxKey}`}
        className={`list-disc list-inside ml-1.5 space-y-1 text-[#334155] dark:text-slate-300 ${
          compact ? 'my-1' : 'my-2'
        }`}
      >
        {items.map((item, i) => (
          <li key={`li-${idxKey}-${i}`} className="leading-relaxed">
            <span className="ml-0.5">{renderInlineTokens(item, `ul-${idxKey}-${i}`)}</span>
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
      <div key={`ol-${idxKey}`} className={`space-y-1.5 ml-1.5 ${compact ? 'my-1' : 'my-2'}`}>
        {items.map((item, i) => (
          <div key={`oli-${idxKey}-${i}`} className="flex gap-2 text-[#334155] dark:text-slate-300">
            <span className="font-extrabold text-[#1A64F0] dark:text-[#60A5FA] shrink-0">
              {item.num}.
            </span>
            <span className="leading-relaxed">{renderInlineTokens(item.body, `ol-${idxKey}-${i}`)}</span>
          </div>
        ))}
      </div>
    );
  };

  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();

    if (trimmed.startsWith('```')) {
      flushBullets(idx);
      flushNumbered(idx);
      if (inCodeBlock) {
        inCodeBlock = false;
        const fullCode = codeLines.join('\n');
        codeLines = [];
        const codeId = `code-${idx}`;
        blocks.push(
          <div
            key={codeId}
            className="my-2.5 bg-[#070D1F] border border-slate-800 text-sky-300 p-3 rounded-[12px] font-mono text-[11px] overflow-x-auto relative group"
          >
            <button
              onClick={() => handleCopyCode(fullCode, codeId)}
              className="absolute top-2 right-2 bg-slate-800 hover:bg-slate-700 text-slate-300 p-1.5 rounded-lg active:scale-95 transition-all opacity-90"
              title="Copy Code"
              type="button"
            >
              {copiedId === codeId ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
            </button>
            <pre className="whitespace-pre leading-relaxed pr-8">{fullCode}</pre>
          </div>
        );
      } else {
        inCodeBlock = true;
      }
      return;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      return;
    }

    if (!trimmed) {
      flushBullets(idx);
      flushNumbered(idx);
      if (!compact) {
        blocks.push(<div key={`sp-${idx}`} className="h-1.5" />);
      }
      return;
    }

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

    const headingMatch = trimmed.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2];
      blocks.push(
        <h4
          key={`h-${idx}`}
          className={`font-extrabold text-[#0F172A] dark:text-white tracking-tight ${
            level === 1 ? 'text-base mt-3 mb-1.5' : level === 2 ? 'text-sm mt-2.5 mb-1' : 'text-[13px] mt-2 mb-1'
          }`}
        >
          {renderInlineTokens(headingText, `h-${idx}`)}
        </h4>
      );
      return;
    }

    blocks.push(
      <p
        key={`p-${idx}`}
        className={`leading-relaxed text-[#334155] dark:text-slate-300 ${
          compact ? 'my-1' : 'my-1.5'
        }`}
      >
        {renderInlineTokens(rawLine, `p-${idx}`)}
      </p>
    );
  });

  flushBullets(lines.length);
  flushNumbered(lines.length);

  if (inCodeBlock && codeLines.length > 0) {
    const remainingCode = codeLines.join('\n');
    blocks.push(
      <pre
        key="unclosed-code"
        className="my-2 bg-[#070D1F] border border-slate-800 text-sky-300 p-3 rounded-[12px] font-mono text-[11px] overflow-x-auto whitespace-pre"
      >
        {remainingCode}
      </pre>
    );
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
