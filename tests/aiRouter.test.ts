import { describe, it, expect } from 'vitest';
import {
  buildProviderPlan,
  createThinkTagFilter,
  getModeGenerationConfig,
  stripThinkBlocks,
  type ProviderCredentials,
} from '../server/aiRouter';
import type { ValidatedAiPayload } from '../server/security';

const ALL_KEYS: ProviderCredentials = {
  groqKey: 'gsk-test',
  geminiKey: 'AIza-test',
};

function makePayload(overrides: Partial<ValidatedAiPayload> = {}): ValidatedAiPayload {
  return {
    prompt: 'Explain Dijkstra algorithm with example.',
    mode: 'general',
    history: [],
    ...overrides,
  };
}

describe('AI Router (Groq & Gemini Only)', () => {
  it('routes normal study prompts strictly through Groq and Gemini in accuracy order', () => {
    const plan = buildProviderPlan(makePayload({ mode: 'code' }), ALL_KEYS);
    expect(plan.every((p) => p.provider === 'groq' || p.provider === 'gemini')).toBe(true);
    expect(plan[0]).toMatchObject({ provider: 'groq', model: 'qwen/qwen3-32b' });
    expect(plan.some((p) => p.provider === 'gemini' && p.model === 'gemini-3.5-flash-lite')).toBe(
      true
    );
  });

  it('routes image/vision prompts exclusively to multimodal Groq and Gemini models', () => {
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
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
    });
  });

  it('adapts cleanly when only Gemini or only Groq is configured', () => {
    const groqOnly = buildProviderPlan(makePayload({ mode: 'bilingual' }), {
      groqKey: 'gsk-only',
      geminiKey: '',
    });
    expect(groqOnly.length).toBeGreaterThanOrEqual(2);
    expect(groqOnly.every((p) => p.provider === 'groq')).toBe(true);

    const geminiOnly = buildProviderPlan(makePayload({ mode: 'exam' }), {
      groqKey: '',
      geminiKey: 'AIza-only',
    });
    expect(geminiOnly.length).toBeGreaterThanOrEqual(2);
    expect(geminiOnly.every((p) => p.provider === 'gemini')).toBe(true);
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
