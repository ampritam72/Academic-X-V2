/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { GRAMMAR_CATEGORY_META, type GrammarSuggestion } from '../../types/writing';

export interface GrammarHighlightOptions {
  suggestions: GrammarSuggestion[];
  activeSuggestionId: string | null;
  onSelectSuggestion?: (id: string) => void;
}

export const grammarHighlightPluginKey = new PluginKey<DecorationSet>('xyraGrammarHighlights');

function buildDecorations(
  doc: Parameters<typeof DecorationSet.create>[0],
  suggestions: GrammarSuggestion[],
  activeSuggestionId: string | null
): DecorationSet {
  const docSize = doc.content.size;
  const decorations: Decoration[] = [];

  for (const item of suggestions) {
    if (item.status !== 'open') continue;
    const from = Math.max(1, Math.min(item.from, docSize));
    const to = Math.max(from, Math.min(item.to, docSize));
    if (to <= from) continue;

    const meta = GRAMMAR_CATEGORY_META[item.category];
    const isActive = item.id === activeSuggestionId;

    decorations.push(
      Decoration.inline(from, to, {
        class: `xyra-grammar-underline ${isActive ? 'xyra-grammar-underline-active' : ''}`,
        style: `text-decoration-color: ${meta.underlineHex}; ${
          isActive ? `background-color: ${meta.underlineHex}22;` : ''
        }`,
        'data-suggestion-id': item.id,
        'data-category': item.category,
      })
    );
  }

  return DecorationSet.create(doc, decorations);
}

/**
 * TipTap ProseMirror extension rendering non-destructive inline colored underlines
 * for GrammarSuggestion spans. Saved document HTML stays 100% clean.
 */
export const GrammarHighlightExtension = Extension.create<GrammarHighlightOptions>({
  name: 'grammarHighlights',

  addOptions() {
    return {
      suggestions: [],
      activeSuggestionId: null,
      onSelectSuggestion: undefined,
    };
  },

  addProseMirrorPlugins() {
    const extension = this;

    return [
      new Plugin({
        key: grammarHighlightPluginKey,
        state: {
          init(_config, state) {
            return buildDecorations(
              state.doc,
              extension.options.suggestions,
              extension.options.activeSuggestionId
            );
          },
          apply(tr, oldSet, _oldState, newState) {
            if (tr.getMeta('xyraRefreshHighlights') || tr.docChanged) {
              return buildDecorations(
                newState.doc,
                extension.options.suggestions,
                extension.options.activeSuggestionId
              );
            }
            return oldSet.map(tr.mapping, tr.doc);
          },
        },
        props: {
          decorations(state) {
            return this.getState(state);
          },
          handleClick(_view, _pos, event) {
            const target = event.target as HTMLElement | null;
            const span = target?.closest?.('[data-suggestion-id]') as HTMLElement | null;
            if (span) {
              const id = span.getAttribute('data-suggestion-id');
              if (id && extension.options.onSelectSuggestion) {
                extension.options.onSelectSuggestion(id);
                return true;
              }
            }
            return false;
          },
        },
      }),
    ];
  },
});
