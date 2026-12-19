/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ParaphraseMode, SynonymStrength, WritingLanguage } from '../../types/writing';

export interface ParaphraseRequest {
  text: string;
  language: WritingLanguage;
  mode: ParaphraseMode;
  strength: SynonymStrength;
  customInstruction?: string;
  freezeWords: string[];
  preserveCitations: boolean;
}

export interface ParaphraseSegment {
  text: string;
  kind: 'unchanged' | 'changed' | 'restructured' | 'added';
  alternatives?: string[];
}

export interface ParaphraseResponse {
  status: 'preview_pending' | 'ok';
  outputText: string;
  segments: ParaphraseSegment[];
  message?: string;
}

export const PARAPHRASE_ENGINE_READY = false;

/**
 * API-ready placeholder for future Gemini + Sentence Transformers backend integration.
 * Intentionally returns `preview_pending` with NO fabricated output.
 */
export async function runParaphraseRequest(
  _req: ParaphraseRequest
): Promise<ParaphraseResponse> {
  return {
    status: 'preview_pending',
    outputText: '',
    segments: [],
    message:
      'Paraphrasing engine is not connected yet (Preview UI). Your text, settings, citations, and freeze words are saved locally & ready for backend integration.',
  };
}
