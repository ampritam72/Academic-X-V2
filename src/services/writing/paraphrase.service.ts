/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { generateContent } from '../geminiService';
import {
  WRITING_LANGUAGE_LABELS,
  type ParaphraseMode,
  type SynonymStrength,
  type WritingLanguage,
} from '../../types/writing';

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

export const PARAPHRASE_ENGINE_READY = true;

const MODE_INSTRUCTIONS: Record<ParaphraseMode, string> = {
  standard: 'Balanced rewrite for everyday clarity while preserving exact meaning.',
  academic: 'Formal scholarly academic style suitable for university assignments, reports, and papers.',
  formal: 'Professional, structured, objective phrasing without colloquialisms.',
  fluency: 'Smooth flow, natural transitions, and effortless readability.',
  creative: 'Fresh phrasing and varied sentence structures while keeping facts intact.',
  simplify: 'Clear, plain, easier-to-read sentences without losing essential concepts.',
  expand: 'Richer elaboration and supporting clarity while staying faithful to the source.',
  shorten: 'Concise, tighter phrasing removing redundancy without losing key points.',
  custom: 'Follow the user custom instruction carefully.',
};

const STRENGTH_INSTRUCTIONS: Record<SynonymStrength, string> = {
  low: 'Keep sentence structure mostly intact with minimal targeted synonym upgrades.',
  medium: 'Moderately vary vocabulary and clause phrasing.',
  high: 'Substantially restructure sentences and replace vocabulary while preserving exact meaning.',
};

export async function runParaphraseRequest(
  req: ParaphraseRequest,
  signal?: AbortSignal
): Promise<ParaphraseResponse> {
  const sourceText = req.text.trim();
  if (!sourceText) {
    throw new Error('Please enter text to paraphrase.');
  }

  const languageLabel = WRITING_LANGUAGE_LABELS[req.language] || req.language;
  const modeGuidance =
    req.mode === 'custom' && req.customInstruction?.trim()
      ? `Custom instruction: ${req.customInstruction.trim()}`
      : MODE_INSTRUCTIONS[req.mode] || MODE_INSTRUCTIONS.academic;

  const freezeClause =
    req.freezeWords.length > 0
      ? `- Keep these exact terms unchanged verbatim: ${req.freezeWords.join(', ')}.`
      : '';
  const citationClause = req.preserveCitations
    ? '- Preserve every in-text citation (e.g., [1], (Author, 2024), DOIs, URLs) verbatim.'
    : '';

  const prompt = [
    `You are Xyra Paraphraser. Rewrite the text below in ${languageLabel}.`,
    `Style requirement: ${modeGuidance}`,
    `Rewrite depth: ${STRENGTH_INSTRUCTIONS[req.strength]}`,
    freezeClause,
    citationClause,
    '- Return ONLY the paraphrased text. Do not add greetings, explanations, labels, or markdown code blocks.',
    '',
    'TEXT TO PARAPHRASE:',
    sourceText,
  ]
    .filter(Boolean)
    .join('\n');

  const rawOutput = await generateContent(
    prompt,
    undefined,
    undefined,
    req.language === 'bn' ? 'bilingual' : 'general',
    signal
  );

  const cleaned = String(rawOutput || '')
    .replace(/^```(?:\w+)?\n?/i, '')
    .replace(/\n?```$/i, '')
    .trim();

  if (!cleaned) {
    throw new Error('Could not generate paraphrased text. Please try again.');
  }

  return {
    status: 'ok',
    outputText: cleaned,
    segments: [],
  };
}
