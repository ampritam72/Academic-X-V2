/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { generateContent } from '../geminiService';
import {
  EMPTY_WRITING_SCORE,
  GRAMMAR_CATEGORY_META,
  WRITING_LANGUAGE_LABELS,
  type GrammarCategory,
  type GrammarSuggestion,
  type WritingGoals,
  type WritingPerformanceScore,
} from '../../types/writing';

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
  truncated?: boolean;
  analyzedChars?: number;
}

export const GRAMMAR_MAX_CHARS = 9000;
export const GRAMMAR_ENGINE_READY = true;

const VALID_CATEGORIES = new Set<GrammarCategory>(
  Object.keys(GRAMMAR_CATEGORY_META) as GrammarCategory[]
);

function clampScore(value: unknown, fallback = 80): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const stripped = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = stripped.indexOf('{');
  const lastBrace = stripped.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    const parsed = JSON.parse(stripped.slice(firstBrace, lastBrace + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function runGrammarCheckRequest(
  req: GrammarCheckRequest,
  signal?: AbortSignal
): Promise<GrammarCheckResponse> {
  const sourceText = req.text.trim();
  if (!sourceText) {
    throw new Error('Please write or import some text first.');
  }

  const languageLabel = WRITING_LANGUAGE_LABELS[req.goals.language] || req.goals.language;
  const truncated = sourceText.length > GRAMMAR_MAX_CHARS;
  const analyzedText = truncated ? sourceText.slice(0, GRAMMAR_MAX_CHARS) : sourceText;
  const prompt = [
    `Analyze the following ${languageLabel} draft using these writing goals:`,
    `Domain: ${req.goals.domain}, Audience: ${req.goals.audience}, Formality: ${req.goals.formality}, Intent: ${req.goals.intent}.`,
    'Return ONLY a valid JSON object (no markdown fences, no commentary) matching this exact schema:',
    '{',
    '  "score": { "overall": 0-100, "grammar": 0-100, "clarity": 0-100, "vocabulary": 0-100, "readability": 0-100, "academicStyle": 0-100 },',
    '  "suggestions": [',
    '    {',
    '      "category": "grammar" | "spelling" | "punctuation" | "clarity" | "vocabulary" | "tone" | "conciseness" | "academic_style",',
    '      "issue": "Short issue title (max 5 words)",',
    '      "original": "Exact substring copied verbatim from the input text",',
    '      "suggested": "Improved replacement substring",',
    '      "explanation": "Brief 1-sentence reason"',
    '    }',
    '  ]',
    '}',
    'Rules: Include at most 12 high-value suggestions. Every "original" MUST match an exact substring in the text.',
    '',
    'TEXT TO ANALYZE:',
    analyzedText,
  ].join('\n');

  const rawOutput = await generateContent(
    prompt,
    undefined,
    undefined,
    req.goals.language === 'bn' ? 'bilingual' : 'general',
    signal
  );

  const parsed = extractJsonObject(String(rawOutput || ''));
  if (!parsed) {
    throw new Error('Could not parse grammar report from Xyra AI. Please try again.');
  }

  const rawScore =
    parsed.score && typeof parsed.score === 'object'
      ? (parsed.score as Record<string, unknown>)
      : {};

  const hasAnyScore = Object.keys(rawScore).length > 0;
  const score: WritingPerformanceScore = hasAnyScore
    ? {
        overall: clampScore(rawScore.overall, 82),
        grammar: clampScore(rawScore.grammar, 84),
        clarity: clampScore(rawScore.clarity, 80),
        vocabulary: clampScore(rawScore.vocabulary, 80),
        readability: clampScore(rawScore.readability, 82),
        academicStyle: clampScore(rawScore.academicStyle, 78),
      }
    : { ...EMPTY_WRITING_SCORE };

  const rawList = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
  const suggestions: GrammarSuggestion[] = [];
  let searchFrom = 0;

  for (let i = 0; i < rawList.length && suggestions.length < 15; i += 1) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const original = typeof rec.original === 'string' ? rec.original : '';
    const suggested = typeof rec.suggested === 'string' ? rec.suggested : '';
    if (!original || !suggested || original === suggested) continue;

    let matchIdx = req.text.indexOf(original, searchFrom);
    if (matchIdx === -1) {
      matchIdx = req.text.indexOf(original);
    }
    if (matchIdx === -1) continue;

    searchFrom = matchIdx + original.length;
    const rawCat = typeof rec.category === 'string' ? (rec.category as GrammarCategory) : 'grammar';
    const category: GrammarCategory = VALID_CATEGORIES.has(rawCat) ? rawCat : 'grammar';

    // ProseMirror paragraph content starts at position 1
    const from = matchIdx + 1;
    const to = from + original.length;

    suggestions.push({
      id: `sg_${i + 1}_${matchIdx}`,
      category,
      issue: typeof rec.issue === 'string' && rec.issue.trim() ? rec.issue.trim() : 'Writing suggestion',
      original,
      suggested,
      explanation:
        typeof rec.explanation === 'string' && rec.explanation.trim()
          ? rec.explanation.trim()
          : 'Improves clarity and academic tone.',
      from,
      to,
      status: 'open',
    });
  }

  return {
    status: 'ok',
    suggestions,
    score,
    truncated,
    analyzedChars: analyzedText.length,
  };
}
