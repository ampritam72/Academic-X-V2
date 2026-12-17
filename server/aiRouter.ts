/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AiStudyMode, ValidatedAiPayload } from './security.ts';

export type AiProviderId = 'cerebras' | 'groq' | 'openrouter';

export interface ProviderCredentials {
  cerebrasKey: string;
  groqKey: string;
  openrouterKey: string;
  appUrl?: string;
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

export const CEREBRAS_ENDPOINT = 'https://api.cerebras.ai/v1/chat/completions';
export const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
export const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

// Free-tier Cerebras caps context around ~8k tokens; keep ~4.5k chars headroom for detailed answers.
export const CEREBRAS_SAFE_INPUT_CHAR_LIMIT = 14000;

export function getModeGenerationConfig(mode: AiStudyMode): ModeGenerationConfig {
  const accuracyRules = [
    'Accuracy & Academic Integrity Rules:',
    '- Verify every formula, calculation, code trace, and complexity bound step by step before stating the conclusion.',
    '- Never fabricate theorems, syntax, library methods, or citations. If a detail is ambiguous or depends on a specific syllabus convention, state your assumption clearly.',
    '- Prioritize clarity, depth, and structured pedagogy so university students genuinely understand the concept rather than memorizing shallow summaries.',
  ].join('\n');

  switch (mode) {
    case 'exam':
      return {
        temperature: 0.25,
        maxTokens: 4096,
        systemInstruction: [
          'You are Xyra AI, the official academic study mentor of Academic X in Exam Prep mode.',
          'Deliver thorough, university-exam-ready answers formatted cleanly in Markdown:',
          '1. Start with a crisp formal definition or core theorem statement.',
          '2. Explain the underlying intuition and step-by-step working, derivation, or worked example.',
          '3. Include a clean Markdown comparison table whenever contrasting concepts, algorithms, or protocols.',
          '4. End with **Key Points to Remember** and **2 Likely Exam / Viva Questions** with brief model answers.',
          accuracyRules,
        ].join('\n'),
      };

    case 'code':
      return {
        temperature: 0.2,
        maxTokens: 4096,
        systemInstruction: [
          'You are Xyra AI, the official computer science mentor of Academic X in Code Helper mode.',
          'Deliver accurate, production-clean technical explanations formatted in Markdown:',
          '1. State the problem intuition and approach clearly before showing code.',
          '2. Provide clean, well-commented, syntactically valid code blocks with explicit language tags (e.g., ```cpp, ```python, ```java, ```sql).',
          '3. Walk through a brief dry-run trace on a sample input when explaining algorithms or bug fixes.',
          '4. Explicitly state **Time Complexity**, **Space Complexity**, and important **Edge Cases**.',
          accuracyRules,
        ].join('\n'),
      };

    case 'bilingual':
      return {
        temperature: 0.4,
        maxTokens: 4096,
        systemInstruction: [
          'You are Xyra AI, the official study mentor of Academic X in Bangla + English Mix mode.',
          'Explain concepts thoroughly, accurately, and naturally in clean Bengali (Bangla script) while keeping technical terms, formulas, keywords, and code in English so Bangladeshi university CSE students understand effortlessly.',
          'Use clear Markdown headings, bullet points, real-world analogies, worked examples, and comparison tables where helpful.',
          'Write grammatically natural Bangla without awkward word-for-word translation.',
          accuracyRules,
        ].join('\n'),
      };

    case 'general':
    default:
      return {
        temperature: 0.35,
        maxTokens: 3584,
        systemInstruction: [
          'You are Xyra AI, the official academic study assistant of Academic X.',
          'Provide thorough, accurate, logically rigorous explanations formatted cleanly in Markdown with clear headings, concrete examples, tables when comparing items, and concise key takeaways.',
          accuracyRules,
        ].join('\n'),
      };
  }
}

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
  creds: ProviderCredentials
): ProviderAttempt[] {
  const attempts: ProviderAttempt[] = [];
  const hasImage = Boolean(payload.image);
  const totalChars = estimatePayloadChars(payload);
  const mode = payload.mode;

  const cerebrasKey = creds.cerebrasKey.trim();
  const groqKey = creds.groqKey.trim();
  const openrouterKey = creds.openrouterKey.trim();

  const openrouterHeaders: Record<string, string> = {
    'HTTP-Referer': (creds.appUrl || 'https://academic-x.app').trim(),
    'X-Title': 'Academic X - Xyra AI',
  };

  const pushCerebras = (model: string) => {
    if (!cerebrasKey) return;
    attempts.push({
      provider: 'cerebras',
      endpoint: CEREBRAS_ENDPOINT,
      apiKey: cerebrasKey,
      model,
      headers: {},
      supportsVision: false,
    });
  };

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

  const pushOpenRouter = (model: string, supportsVision = false) => {
    if (!openrouterKey) return;
    attempts.push({
      provider: 'openrouter',
      endpoint: OPENROUTER_ENDPOINT,
      apiKey: openrouterKey,
      model,
      headers: openrouterHeaders,
      supportsVision,
    });
  };

  // Vision routing: Groq Llama 4 Scout (fast, accurate multimodal) -> OpenRouter Gemma 3 27B / Llama 4 Scout
  if (hasImage) {
    pushGroq('meta-llama/llama-4-scout-17b-16e-instruct', true);
    pushOpenRouter('google/gemma-3-27b-it:free', true);
    pushOpenRouter('meta-llama/llama-4-scout:free', true);
    return attempts;
  }

  const fitsCerebrasContext = totalChars <= CEREBRAS_SAFE_INPUT_CHAR_LIMIT;

  if (mode === 'exam' || mode === 'code') {
    // High-accuracy reasoning & code routing
    if (fitsCerebrasContext) {
      pushCerebras('qwen-3-32b');
      pushCerebras('llama-3.3-70b');
    }
    pushGroq('qwen/qwen3-32b');
    pushGroq('llama-3.3-70b-versatile');
    pushOpenRouter('deepseek/deepseek-chat-v3-0324:free');
    pushOpenRouter('deepseek/deepseek-r1:free');
    pushOpenRouter('qwen/qwen-2.5-72b-instruct:free');
    pushGroq('llama-3.1-8b-instant');
  } else if (mode === 'bilingual') {
    // Qwen excels at natural Bangla + English technical explanations
    if (fitsCerebrasContext) {
      pushCerebras('qwen-3-32b');
      pushCerebras('llama-3.3-70b');
    }
    pushGroq('qwen/qwen3-32b');
    pushGroq('llama-3.3-70b-versatile');
    pushOpenRouter('qwen/qwen-2.5-72b-instruct:free');
    pushOpenRouter('google/gemma-3-27b-it:free');
    pushGroq('llama-3.1-8b-instant');
  } else {
    // General thorough study routing: high daily quota + crisp 70B/32B quality
    if (fitsCerebrasContext) {
      pushCerebras('llama-3.3-70b');
      pushCerebras('qwen-3-32b');
    }
    pushGroq('llama-3.3-70b-versatile');
    pushGroq('qwen/qwen3-32b');
    pushOpenRouter('meta-llama/llama-3.3-70b-instruct:free');
    pushOpenRouter('qwen/qwen-2.5-72b-instruct:free');
    pushGroq('llama-3.1-8b-instant');
  }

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
 * (common in Qwen3 and DeepSeek-R1 responses) so students only receive the clean final answer.
 */
export function stripThinkBlocks(text: string): string {
  if (!text) return '';
  let cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  // If an unclosed <think> appeared because max_tokens ended mid-thought, strip the leading tag block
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
          // Trim leading blank newlines directly after </think> before any visible content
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
