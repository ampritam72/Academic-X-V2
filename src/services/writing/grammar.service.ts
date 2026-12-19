/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  GrammarSuggestion,
  WritingGoals,
  WritingPerformanceScore,
} from '../../types/writing';
import { EMPTY_WRITING_SCORE } from '../../types/writing';

export interface GrammarCheckRequest {
  text: string;
  html?: string;
  goals: WritingGoals;
}

export interface GrammarCheckResponse {
  status: 'preview_pending' | 'ok';
  suggestions: GrammarSuggestion[];
  score: WritingPerformanceScore;
  message?: string;
}

export const GRAMMAR_ENGINE_READY = false;

/**
 * API-ready placeholder for future LanguageTool + Gemini grammar analysis backend.
 * Intentionally returns `Not analyzed` scores with NO fabricated suggestions.
 */
export async function runGrammarCheckRequest(
  _req: GrammarCheckRequest
): Promise<GrammarCheckResponse> {
  return {
    status: 'preview_pending',
    suggestions: [],
    score: { ...EMPTY_WRITING_SCORE },
    message:
      'Grammar analysis engine is not connected yet (Preview UI). Your document & Writing Goals are saved and ready for inline TipTap highlighting once connected.',
  };
}
