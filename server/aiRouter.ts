/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AiStudyMode, ValidatedAiPayload } from './security.ts';

export type AiProviderId = 'groq' | 'gemini';
export type QueryComplexity = 'simple' | 'standard' | 'deep';

export interface ProviderCredentials {
  groqKey: string;
  geminiKey: string;
  geminiKey2?: string;
  geminiKeyX?: string;
}

export interface ProviderAttempt {
  provider: AiProviderId;
  endpoint: string;
  apiKey: string;
  model: string;
  headers: Record<string, string>;
  supportsVision: boolean;
}

export interface ModeGenerationConfig {
  temperature: number;
  maxTokens: number;
  systemInstruction: string;
}

export const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;

export function getModeGenerationConfig(
  mode: AiStudyMode,
  complexity: QueryComplexity = 'deep'
): ModeGenerationConfig {
  const accuracyRules =
    'Rules: verify formulas/code/complexity step by step; never fabricate APIs or facts; state assumptions if ambiguous.';
  const lengthHint =
    complexity === 'simple'
      ? 'Keep the answer crisp, direct, and easy to scan (under ~180 words unless a short list/table is clearer).'
      : complexity === 'standard'
      ? 'Keep the answer focused and well-structured without unnecessary fluff.'
      : '';

  const maxTokensByComplexity: Record<QueryComplexity, number> = {
    simple: 900,
    standard: 1600,
    deep: mode === 'general' ? 2560 : 3072,
  };
  const maxTokens = maxTokensByComplexity[complexity];

  switch (mode) {
    case 'exam':
      return {
        temperature: 0.25,
        maxTokens,
        systemInstruction: [
          'You are Xyra AI (Academic X, Exam Prep mode).',
          complexity === 'simple'
            ? 'Give an exam-ready formal definition, 1 crisp key point, and 1 likely viva Q&A in Markdown.'
            : 'Answer in clean Markdown: 1) formal definition/theorem, 2) intuition + worked example/derivation, 3) comparison table when contrasting items, 4) Key Points + 2 likely viva/exam Q&As.',
          lengthHint,
          accuracyRules,
        ]
          .filter(Boolean)
          .join('\n'),
      };

    case 'code':
      return {
        temperature: 0.2,
        maxTokens,
        systemInstruction: [
          'You are Xyra AI (Academic X, Code Helper mode).',
          'Answer in clean Markdown: 1) approach intuition, 2) clean commented code with language tag, 3) brief sample dry-run, 4) Time/Space Complexity + edge cases.',
          lengthHint,
          accuracyRules,
        ]
          .filter(Boolean)
          .join('\n'),
      };

    case 'bilingual':
      return {
        temperature: 0.35,
        maxTokens,
        systemInstruction: [
          'You are Xyra AI (Academic X, Bangla + English mode).',
          'Explain clearly in natural Bengali (Bangla script) while keeping technical terms, formulas, and code in English. Use Markdown headings, bullets, examples, and tables when helpful.',
          lengthHint,
          accuracyRules,
        ]
          .filter(Boolean)
          .join('\n'),
      };

    case 'general':
    default:
      return {
        temperature: 0.35,
        maxTokens,
        systemInstruction: [
          'You are Xyra AI (Academic X study assistant).',
          'Give clear, accurate, concise Markdown answers with examples, comparison tables when helpful, and brief key takeaways.',
          lengthHint,
          accuracyRules,
        ]
          .filter(Boolean)
          .join('\n'),
      };
  }
}

const LEADING_FILLER_RE =
  /^(?:(?:hi|hello|hey|assalamu\s*alaikum|salam|dear|bro|bhai|vai|vaiya|sir|ai|xyra|xyra\s*ai|please|pls|plz|kindly|can\s+you|could\s+you|tell\s+me|help\s+me\s+with|i\s+want\s+to\s+know|একটু|দয়া\s*করে|দয়া\s*করে|ভাই|ভাইয়া|ভাইয়া|হ্যালো|হাই|প্লিজ)\s*[,.:!?\-]*\s*)+/i;

/**
 * Lossless prompt compaction executed before sending the user's message to the AI.
 * Preserves fenced code blocks byte-for-byte while collapsing excess whitespace
 * and harmless leading filler so fewer input tokens are consumed.
 */
export function compactPromptForModel(rawPrompt: string): string {
  if (!rawPrompt) return '';
  const segments = rawPrompt.split(/(```[\s\S]*?```)/g);
  const compacted = segments
    .map((segment, idx) => {
      // Keep fenced code blocks untouched
      if (idx % 2 === 1) return segment;
      return segment
        .replace(/\r\n/g, '\n')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/([?!।.])\1{2,}/g, '$1$1')
        .trim();
    })
    .filter(Boolean)
    .join('\n')
    .trim();

  // Only strip leading polite filler when a real question remains afterwards (never touch code/doc blocks)
  if (!compacted.startsWith('```') && !compacted.startsWith('[Attached Document:')) {
    const stripped = compacted.replace(LEADING_FILLER_RE, '').trim();
    if (stripped.length >= 6) {
      return stripped;
    }
  }
  return compacted;
}

const FOLLOW_UP_HINT_RE =
  /(?:\b(?:it|its|this|that|these|those|above|previous|earlier|more|again|shorter|longer|simplify|elaborate|another|same|continue|next|why|how so|eta|oita|atar|otar|ager|aro|arekta|emon|kintu|er)\b|এটা|ওটা|এটির|ওটির|আগের|আরও|আরেকটা|বিস্তারিত বলো|ছোট করো|আবার|উদাহরণ দাও)/i;

const DEEP_QUERY_HINT_RE =
  /(?:\b(?:derive|derivation|prove|proof|debug|fix this|implement|write (?:a |the )?(?:code|program|function|sql)|algorithm|step by step|in detail|detailed|full code|essay|trace|dry run|solve)\b|বিস্তারিত|ধাপে ধাপে|প্রমাণ|ডিরাইভ|কোড লিখে|প্রোগ্রাম লিখ|ডিবাগ|সমাধান)/i;

const SIMPLE_QUERY_HINT_RE =
  /(?:\b(?:what is|what's|define|definition|full form|stands for|meaning of|who is|when was|time complexity of|space complexity of|difference between|vs\.?|compare|list|name)\b|কি\??$|কী\??$|কাকে বলে|পূর্ণরূপ|সংজ্ঞা|পার্থক্য|কয়টি|কয়টি)/i;

export function isFollowUpQuery(prompt: string): boolean {
  const clean = prompt.trim();
  if (!clean) return false;
  return FOLLOW_UP_HINT_RE.test(clean);
}

export function classifyQueryComplexity(payload: ValidatedAiPayload): QueryComplexity {
  const prompt = payload.prompt.trim();
  if (
    payload.image ||
    payload.mode === 'code' ||
    prompt.includes('```') ||
    prompt.includes('[Attached Document:') ||
    prompt.length > 260 ||
    DEEP_QUERY_HINT_RE.test(prompt)
  ) {
    return 'deep';
  }
  if (payload.mode === 'exam' && prompt.length > 100) {
    return 'deep';
  }

  const wordCount = prompt.split(/\s+/).filter(Boolean).length;
  if (
    prompt.length <= 120 &&
    !prompt.includes('\n') &&
    (SIMPLE_QUERY_HINT_RE.test(prompt) || wordCount <= 9)
  ) {
    return 'simple';
  }

  return 'standard';
}

export interface OptimizedAiRequest {
  payload: ValidatedAiPayload;
  complexity: QueryComplexity;
  cacheKey: string | null;
  savedChars: number;
}

/**
 * Full prompt + history optimizer executed on every user Enter press before calling AI providers.
 * Reduces input/output tokens and latency without sacrificing accuracy or changing visible chat text.
 */
export function optimizeAiPayload(rawPayload: ValidatedAiPayload): OptimizedAiRequest {
  const originalChars = estimatePayloadChars(rawPayload);
  const compactedPrompt = compactPromptForModel(rawPayload.prompt);
  const interimPayload: ValidatedAiPayload = {
    ...rawPayload,
    prompt: compactedPrompt,
  };

  const complexity = classifyQueryComplexity(interimPayload);
  const followUp = isFollowUpQuery(compactedPrompt);

  let optimizedHistory = rawPayload.history;
  if (rawPayload.history.length > 0 && !rawPayload.image) {
    if (complexity === 'simple' && !followUp) {
      optimizedHistory = [];
    } else if (complexity === 'standard' && !followUp && rawPayload.history.length > 2) {
      optimizedHistory = rawPayload.history.slice(-2);
    }
  }

  const optimizedPayload: ValidatedAiPayload = {
    ...interimPayload,
    history: optimizedHistory,
  };

  const isCacheable =
    !optimizedPayload.image &&
    optimizedPayload.history.length === 0 &&
    compactedPrompt.length >= 4 &&
    compactedPrompt.length <= 240 &&
    !compactedPrompt.includes('[Attached Document:');

  const cacheKey = isCacheable
    ? `${optimizedPayload.mode}:${compactedPrompt.toLowerCase().replace(/[?!।.]+$/g, '').trim()}`
    : null;

  const optimizedChars = estimatePayloadChars(optimizedPayload);
  return {
    payload: optimizedPayload,
    complexity,
    cacheKey,
    savedChars: Math.max(0, originalChars - optimizedChars),
  };
}

let geminiRotationCursor = 0;

export function estimatePayloadChars(payload: ValidatedAiPayload): number {
  let total = payload.prompt.length;
  for (const turn of payload.history) {
    for (const part of turn.parts) {
      total += part.text.length;
    }
  }
  return total;
}

export function buildProviderPlan(
  payload: ValidatedAiPayload,
  creds: ProviderCredentials,
  complexity?: QueryComplexity
): ProviderAttempt[] {
  const effectiveComplexity = complexity ?? classifyQueryComplexity(payload);
  const attempts: ProviderAttempt[] = [];
  const hasImage = Boolean(payload.image);

  const groqKey = creds.groqKey.trim();
  const uniqueGeminiKeys = Array.from(
    new Set(
      [
        creds.geminiKey.trim(),
        (creds.geminiKey2 || '').trim(),
        (creds.geminiKeyX || '').trim(),
      ].filter(Boolean)
    )
  );

  // Rotate starting Gemini key evenly across requests so per-project quota scales linearly
  const geminiKeys =
    uniqueGeminiKeys.length > 1
      ? (() => {
          const offset = geminiRotationCursor % uniqueGeminiKeys.length;
          geminiRotationCursor = (geminiRotationCursor + 1) % uniqueGeminiKeys.length;
          return [...uniqueGeminiKeys.slice(offset), ...uniqueGeminiKeys.slice(0, offset)];
        })()
      : uniqueGeminiKeys;

  const pushGroq = (model: string, supportsVision = false) => {
    if (!groqKey) return;
    attempts.push({
      provider: 'groq',
      endpoint: GROQ_ENDPOINT,
      apiKey: groqKey,
      model,
      headers: {},
      supportsVision,
    });
  };

  const pushGemini = (model: string, supportsVision = true) => {
    for (const key of geminiKeys) {
      attempts.push({
        provider: 'gemini',
        endpoint: 'https://generativelanguage.googleapis.com',
        apiKey: key,
        model,
        headers: {},
        supportsVision,
      });
    }
  };

  // Vision routing: Groq Qwen 3.8 -> Gemini Interactions API multimodal
  if (hasImage) {
    pushGroq('qwen/qwen3.8-27b', true);
    for (const model of GEMINI_MODELS) {
      pushGemini(model, true);
    }
    return attempts;
  }

  // Complexity-aware routing:
  // - simple: ultra-fast & low-cost Gemini Flash-Lite / Groq GPT-OSS 20B first
  // - standard: fast GPT-OSS 120B -> Flash-Lite -> Hydrogen -> GPT-OSS 20B
  // - deep: high-accuracy GPT-OSS 120B -> Hydrogen -> Flash-Lite -> Qwen 3.8 27B -> GPT-OSS 20B
  if (effectiveComplexity === 'simple') {
    pushGemini('gemini-3.5-flash-lite', true);
    pushGroq('openai/gpt-oss-20b');
    pushGroq('openai/gpt-oss-120b');
    pushGemini('gemini-4-hydrogen', true);
    pushGroq('qwen/qwen3.8-27b', true);
    return attempts;
  }

  if (effectiveComplexity === 'standard') {
    pushGroq('openai/gpt-oss-120b');
    pushGemini('gemini-3.5-flash-lite', true);
    pushGemini('gemini-4-hydrogen', true);
    pushGroq('openai/gpt-oss-20b');
    pushGroq('qwen/qwen3.8-27b', true);
    return attempts;
  }

  pushGroq('openai/gpt-oss-120b');
  pushGemini('gemini-4-hydrogen', true);
  pushGemini('gemini-3.5-flash-lite', true);
  pushGroq('qwen/qwen3.8-27b', true);
  pushGroq('openai/gpt-oss-20b');

  return attempts;
}

export function buildOpenAiMessages(
  payload: ValidatedAiPayload,
  systemInstruction: string
): Array<{ role: string; content: unknown }> {
  const messages: Array<{ role: string; content: unknown }> = [
    { role: 'system', content: systemInstruction },
    ...payload.history.map((m) => ({
      role: m.role === 'model' ? 'assistant' : 'user',
      content: m.parts[0]?.text || '',
    })),
  ];

  if (payload.image) {
    messages.push({
      role: 'user',
      content: [
        {
          type: 'text',
          text:
            payload.prompt ||
            'Analyze this image thoroughly and explain every important concept, formula, or text shown.',
        },
        {
          type: 'image_url',
          image_url: {
            url: `data:${payload.image.mimeType};base64,${payload.image.base64Data}`,
          },
        },
      ],
    });
  } else if (payload.prompt) {
    messages.push({ role: 'user', content: payload.prompt });
  }

  return messages;
}

/**
 * Strips `<think>...</think>` scratchpad reasoning blocks from non-streaming answers
 * (common in Qwen3 responses) so students only receive the clean final answer.
 */
export function stripThinkBlocks(text: string): string {
  if (!text) return '';
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const openIdx = cleaned.toLowerCase().indexOf('<think>');
  if (openIdx !== -1) {
    cleaned = cleaned.slice(0, openIdx);
  }
  return cleaned.trim();
}

export interface ThinkFilterResult {
  visible: string;
  isReasoning: boolean;
}

/**
 * Incremental stateful filter for streaming responses that cleanly strips `<think>...</think>`
 * blocks even when tag characters arrive split across arbitrary SSE chunks.
 */
export function createThinkTagFilter() {
  const OPEN_TAG = '<think>';
  const CLOSE_TAG = '</think>';
  let inThink = false;
  let pending = '';
  let hasEmittedVisible = false;

  const findPartialSuffixLength = (buf: string, target: string): number => {
    const lowerBuf = buf.toLowerCase();
    const maxLen = Math.min(buf.length, target.length - 1);
    for (let len = maxLen; len >= 1; len -= 1) {
      if (lowerBuf.endsWith(target.slice(0, len))) {
        return len;
      }
    }
    return 0;
  };

  const push = (chunk: string): ThinkFilterResult => {
    if (!chunk) return { visible: '', isReasoning: inThink };
    pending += chunk;
    let visible = '';

    while (pending.length > 0) {
      if (inThink) {
        const closeIdx = pending.toLowerCase().indexOf(CLOSE_TAG);
        if (closeIdx !== -1) {
          pending = pending.slice(closeIdx + CLOSE_TAG.length);
          inThink = false;
          if (!hasEmittedVisible) {
            pending = pending.replace(/^\s+/, '');
          }
          continue;
        }
        const keepLen = findPartialSuffixLength(pending, CLOSE_TAG);
        pending = keepLen > 0 ? pending.slice(pending.length - keepLen) : '';
        break;
      } else {
        const openIdx = pending.toLowerCase().indexOf(OPEN_TAG);
        if (openIdx !== -1) {
          const before = pending.slice(0, openIdx);
          if (before) {
            visible += before;
            if (before.trim()) hasEmittedVisible = true;
          }
          pending = pending.slice(openIdx + OPEN_TAG.length);
          inThink = true;
          continue;
        }

        const keepLen = findPartialSuffixLength(pending, OPEN_TAG);
        const safeOut = pending.slice(0, pending.length - keepLen);
        if (safeOut) {
          const normalized = !hasEmittedVisible ? safeOut.replace(/^\s+/, '') : safeOut;
          if (normalized) {
            visible += normalized;
            hasEmittedVisible = true;
          }
        }
        pending = keepLen > 0 ? pending.slice(pending.length - keepLen) : '';
        break;
      }
    }

    return { visible, isReasoning: inThink };
  };

  const flush = (): string => {
    if (inThink) {
      pending = '';
      return '';
    }
    const out = !hasEmittedVisible ? pending.replace(/^\s+/, '') : pending;
    pending = '';
    if (out) hasEmittedVisible = true;
    return out;
  };

  return { push, flush };
}
