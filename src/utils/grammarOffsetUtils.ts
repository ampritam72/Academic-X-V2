/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GrammarSuggestion } from '../types/writing';

export interface PlainTextWithPositions {
  text: string;
  /**
   * Maps each character index `i` in `text` to its exact ProseMirror document position.
   * For synthetic block separator `\n` characters inserted between blocks, the value is `-1`.
   */
  posMap: number[];
}

export interface MinimalProseMirrorNode {
  isText?: boolean;
  isBlock?: boolean;
  text?: string;
  type?: { name?: string };
  descendants?: (cb: (node: MinimalProseMirrorNode, pos: number) => boolean | void) => void;
}

/**
 * Extracts plain text from a ProseMirror document along with an exact per-character
 * map back to real ProseMirror document positions (handles paragraphs, headings,
 * lists, blockquotes, tables, and hard breaks accurately).
 */
export function buildPlainTextPositionMap(doc: MinimalProseMirrorNode | null | undefined): PlainTextWithPositions {
  if (!doc || typeof doc.descendants !== 'function') {
    return { text: '', posMap: [] };
  }

  let text = '';
  const posMap: number[] = [];
  let hasStartedBlock = false;
  let needsSeparator = false;

  doc.descendants((node, pos) => {
    const typeName = node.type?.name || '';
    if (node.isText && typeof node.text === 'string' && node.text.length > 0) {
      if (needsSeparator && hasStartedBlock) {
        text += '\n';
        posMap.push(-1);
      }
      needsSeparator = false;
      hasStartedBlock = true;
      for (let i = 0; i < node.text.length; i += 1) {
        text += node.text[i];
        posMap.push(pos + i);
      }
      return false;
    }

    if (typeName === 'hardBreak') {
      if (hasStartedBlock) {
        text += '\n';
        posMap.push(pos);
      }
      needsSeparator = false;
      return false;
    }

    if (
      typeName === 'paragraph' ||
      typeName === 'heading' ||
      typeName === 'listItem' ||
      typeName === 'tableRow'
    ) {
      if (hasStartedBlock) {
        needsSeparator = true;
      }
    }

    return true;
  });

  return { text, posMap };
}

/**
 * Resolves a substring match `[matchStart, matchEnd)` in `plain.text` to a contiguous
 * ProseMirror range `{ from, to }` only if every character in the range maps cleanly
 * inside the same text block.
 */
export function resolveRangeInPositionMap(
  plain: PlainTextWithPositions,
  original: string,
  searchFrom = 0
): { from: number; to: number; matchIdx: number } | null {
  if (!original) return null;

  let idx = plain.text.indexOf(original, Math.max(0, searchFrom));
  if (idx === -1 && searchFrom > 0) {
    idx = plain.text.indexOf(original, 0);
  }
  while (idx !== -1) {
    const startPos = plain.posMap[idx];
    const endPos = plain.posMap[idx + original.length - 1];
    let crossesBlock = false;
    for (let k = idx; k < idx + original.length; k += 1) {
      const p = plain.posMap[k];
      if (p === undefined || p < 1) {
        crossesBlock = true;
        break;
      }
      if (k > idx && p !== plain.posMap[k - 1] + 1) {
        crossesBlock = true;
        break;
      }
    }
    if (!crossesBlock && startPos >= 1 && endPos >= startPos) {
      return { from: startPos, to: endPos + 1, matchIdx: idx };
    }
    idx = plain.text.indexOf(original, idx + 1);
  }
  return null;
}

/**
 * Re-anchors AI grammar suggestions onto exact ProseMirror document positions.
 * Drops suggestions whose `original` text cannot be cleanly mapped to the document.
 */
export function reanchorSuggestionsToDoc(
  suggestions: GrammarSuggestion[],
  doc: MinimalProseMirrorNode | null | undefined
): GrammarSuggestion[] {
  const plain = buildPlainTextPositionMap(doc);
  if (!plain.text) return suggestions;

  let cursor = 0;
  const anchored: GrammarSuggestion[] = [];
  for (const s of suggestions) {
    if (s.status !== 'open') {
      anchored.push(s);
      continue;
    }
    const resolved = resolveRangeInPositionMap(plain, s.original, cursor);
    if (!resolved) continue;
    cursor = resolved.matchIdx + s.original.length;
    anchored.push({
      ...s,
      from: resolved.from,
      to: resolved.to,
    });
  }
  return anchored;
}

/**
 * Updates suggestion positions after replacing `[replacedFrom, replacedTo)` with
 * `replacementText`. Overlapping open suggestions are marked dismissed so later clicks
 * never corrupt the edited text.
 */
export function shiftSuggestionsAfterEdit(
  suggestions: GrammarSuggestion[],
  acceptedId: string,
  replacedFrom: number,
  replacedTo: number,
  replacementLength: number
): GrammarSuggestion[] {
  const delta = replacementLength - (replacedTo - replacedFrom);

  return suggestions.map((s) => {
    if (s.id === acceptedId) {
      return { ...s, status: 'accepted' as const };
    }
    if (s.status !== 'open') return s;

    // Completely before the edited span — unchanged
    if (s.to <= replacedFrom) {
      return s;
    }
    // Completely after the edited span — shift by delta
    if (s.from >= replacedTo) {
      return {
        ...s,
        from: Math.max(1, s.from + delta),
        to: Math.max(1, s.to + delta),
      };
    }
    // Overlapping span — dismiss safely so user doesn't apply stale range
    return { ...s, status: 'dismissed' as const };
  });
}
