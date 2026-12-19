/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BookOpen,
  Expand,
  Lightbulb,
  MessageSquareText,
  Sparkles,
  SpellCheck2,
  Wand2,
  X,
} from 'lucide-react';
import type { ParaphraseMode } from '../../types/writing';

export type ContextualActionKind =
  | 'ask'
  | 'paraphrase'
  | 'grammar'
  | 'simplify'
  | 'academic'
  | 'expand'
  | 'explain';

interface ContextualSelectionMenuProps {
  selectedText: string;
  onAction: (action: ContextualActionKind, text: string, mode?: ParaphraseMode) => void;
  onDismiss: () => void;
}

const ACTIONS: ReadonlyArray<{
  id: ContextualActionKind;
  label: string;
  mode?: ParaphraseMode;
  icon: typeof Sparkles;
}> = [
  { id: 'paraphrase', label: 'Paraphrase', mode: 'standard', icon: Sparkles },
  { id: 'grammar', label: 'Fix Grammar', icon: SpellCheck2 },
  { id: 'simplify', label: 'Simplify', mode: 'simplify', icon: Wand2 },
  { id: 'academic', label: 'Academic', mode: 'academic', icon: BookOpen },
  { id: 'expand', label: 'Expand', mode: 'expand', icon: Expand },
  { id: 'explain', label: 'Explain', icon: Lightbulb },
  { id: 'ask', label: 'Ask Xyra', icon: MessageSquareText },
];

/**
 * Floating action bar shown when a user selects text inside Paraphraser or Grammar Assistant.
 * Routes rewrite actions directly to the target editor tab; marks AI-only actions honestly as Preview UI.
 */
export function ContextualSelectionMenu({
  selectedText,
  onAction,
  onDismiss,
}: ContextualSelectionMenuProps) {
  const trimmed = selectedText.trim();
  if (!trimmed) return null;

  const preview = trimmed.length > 52 ? `${trimmed.slice(0, 52)}…` : trimmed;

  return (
    <div
      role="toolbar"
      aria-label="Selected text actions"
      className="rounded-[16px] border border-[#9EC2FA] dark:border-[#2C529E] bg-gradient-to-r from-[#0D2167] via-[#1A5DF0] to-[#3B38CE] p-2.5 text-white shadow-[0_12px_28px_-8px_rgba(26,100,240,0.48)] space-y-2"
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <p className="text-[11px] font-semibold text-blue-100 truncate">
          Selected: <span className="font-bold text-white">“{preview}”</span>
        </p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss selection menu"
          className="w-6 h-6 rounded-[7px] bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X size={12} />
        </button>
      </div>
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {ACTIONS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onAction(item.id, trimmed, item.mode)}
              className="shrink-0 h-8 px-2.5 rounded-[10px] bg-white/18 hover:bg-white text-white hover:text-[#1A64F0] border border-white/25 text-[11px] font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Icon size={12} />
              {item.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
