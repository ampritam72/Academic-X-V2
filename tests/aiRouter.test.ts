import { describe, it, expect } from 'vitest';
import {
  buildProviderPlan,
  createThinkTagFilter,
  getModeGenerationConfig,
  stripThinkBlocks,
  CEREBRAS_SAFE_INPUT_CHAR_LIMIT,
  type ProviderCredentials,
} from '../server/aiRouter';
import type { ValidatedAiPayload } from '../server/security';

const ALL_KEYS: ProviderCredentials = {
  cerebrasKey: 'csk-test',
  groqKey: 'gsk-test',
  openrouterKey: 'sk-or-test',
  appUrl: 'https://academic-x.app',
};

function makePayload(overrides: Partial<ValidatedAiPayload> = {}): ValidatedAiPayload {
  return {
    prompt: 'Explain Dijkstra algorithm with example.',
    mode: 'general',
    history: [],
    ...overrides,
  };
}

describe('Free-Cloud AI Router (Cerebras -> Groq -> OpenRouter)', () => {
  it('routes normal study prompts through Cerebras -> Groq -> OpenRouter in accuracy order', () => {
    const plan = buildProviderPlan(makePayload({ mode: 'code' }), ALL_KEYS);
    expect(plan[0]).toMatchObject({ provider: 'cerebras', model: 'qwen-3-32b' });
    expect(plan.some((p) => p.provider === 'groq' && p.model === 'qwen/qwen3-32b')).toBe(true);
    expect(
      plan.some((p) => p.provider === 'openrouter' && p.model === 'deepseek/deepseek-chat-v3-0324:free')
    ).toBe(true);
  });

  it('skips Cerebras automatically when long PDF/history exceeds safe free-tier context window', () => {
    const longHistory = [
      { role: 'user' as const, parts: [{ text: 'a'.repeat(CEREBRAS_SAFE_INPUT_CHAR_LIMIT + 500) }] },
    ];
    const plan = buildProviderPlan(makePayload({ history: longHistory }), ALL_KEYS);
    expect(plan.every((p) => p.provider !== 'cerebras')).toBe(true);
    expect(plan[0].provider).toBe('groq');
  });

  it('routes image/vision prompts exclusively to multimodal models (Groq Llama 4 Scout -> OpenRouter)', () => {
    const plan = buildProviderPlan(
      makePayload({
        image: { mimeType: 'image/png', base64Data: 'iVBORw0KGgo=', byteLength: 8 },
      }),
      ALL_KEYS
    );
    expect(plan.every((p) => p.supportsVision)).toBe(true);
    expect(plan[0]).toMatchObject({
      provider: 'groq',
      model: 'meta-llama/llama-4-scout-17b-16e-instruct',
    });
    expect(plan[1]).toMatchObject({
      provider: 'openrouter',
      model: 'google/gemma-3-27b-it:free',
    });
  });

  it('adapts cleanly when only a single provider key is configured', () => {
    const groqOnly = buildProviderPlan(makePayload({ mode: 'bilingual' }), {
      cerebrasKey: '',
      groqKey: 'gsk-only',
      openrouterKey: '',
    });
    expect(groqOnly.length).toBeGreaterThanOrEqual(2);
    expect(groqOnly.every((p) => p.provider === 'groq')).toBe(true);
    expect(groqOnly[0].model).toBe('qwen/qwen3-32b');
  });

  it('assigns strict lower temperatures and generous token budgets for Exam and Code modes', () => {
    const codeCfg = getModeGenerationConfig('code');
    const examCfg = getModeGenerationConfig('exam');
    const generalCfg = getModeGenerationConfig('general');

    expect(codeCfg.temperature).toBeLessThanOrEqual(0.25);
    expect(examCfg.temperature).toBeLessThanOrEqual(0.3);
    expect(codeCfg.maxTokens).toBeGreaterThanOrEqual(4096);
    expect(generalCfg.maxTokens).toBeGreaterThanOrEqual(3500);
  });

  it('strips <think>...</think> blocks cleanly in both static and split-chunk streaming modes', () => {
    expect(stripThinkBlocks('<think>internal reasoning</think>\n\n**Answer:** O(V log V)')).toBe(
      '**Answer:** O(V log V)'
    );

    const filter = createThinkTagFilter();
    const chunks = ['<th', 'ink>step 1: check ', 'edge cases</thi', 'nk>\n\nHere is ', 'the answer!'];
    let visible = '';
    let sawReasoning = false;
    for (const c of chunks) {
      const out = filter.push(c);
      if (out.isReasoning) sawReasoning = true;
      visible += out.visible;
    }
    visible += filter.flush();

    expect(sawReasoning).toBe(true);
    expect(visible).toBe('Here is the answer!');
  });
});
