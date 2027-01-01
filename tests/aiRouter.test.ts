import { describe, it, expect } from 'vitest';
import {
  buildProviderPlan,
  classifyQueryComplexity,
  compactPromptForModel,
  createThinkTagFilter,
  getModeGenerationConfig,
  optimizeAiPayload,
  stripThinkBlocks,
  type ProviderCredentials,
} from '../server/aiRouter';
import type { ValidatedAiPayload } from '../server/security';

const ALL_KEYS: ProviderCredentials = {
  groqKey: 'gsk-test',
  geminiKey: 'AIza-test-1',
  geminiKey2: 'AIza-test-2',
  geminiKeyX: 'AIza-test-x',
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
  it('routes normal study prompts strictly through Groq and Gemini in fast TTFT order', () => {
    const plan = buildProviderPlan(makePayload({ mode: 'code' }), ALL_KEYS);
    expect(plan.every((p) => p.provider === 'groq' || p.provider === 'gemini')).toBe(true);
    expect(plan[0]).toMatchObject({ provider: 'groq', model: 'openai/gpt-oss-120b' });
    expect(plan.some((p) => p.provider === 'gemini' && p.model === 'gemini-3.5-flash-lite')).toBe(
      true
    );
  });

  it('routes simple quick-Q&A prompts to fastest low-cost Flash-Lite and GPT-OSS 20B models first', () => {
    const simplePayload = makePayload({ prompt: 'What is DNS?' });
    expect(classifyQueryComplexity(simplePayload)).toBe('simple');
    const plan = buildProviderPlan(simplePayload, ALL_KEYS, 'simple');
    expect(plan[0]).toMatchObject({ provider: 'gemini', model: 'gemini-3.5-flash-lite' });
    expect(plan.some((p) => p.provider === 'groq' && p.model === 'openai/gpt-oss-20b')).toBe(true);
  });

  it('rotates evenly across all configured Gemini keys including GEMINI_API_KEY_X', () => {
    const onlyGemini: ProviderCredentials = {
      groqKey: '',
      geminiKey: 'k1',
      geminiKey2: 'k2',
      geminiKeyX: 'kx',
    };
    const p1 = buildProviderPlan(makePayload(), onlyGemini);
    const p2 = buildProviderPlan(makePayload(), onlyGemini);
    const p3 = buildProviderPlan(makePayload(), onlyGemini);
    const firstKeys = new Set([p1[0].apiKey, p2[0].apiKey, p3[0].apiKey]);
    expect(firstKeys.size).toBe(3);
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
      model: 'qwen/qwen3.8-27b',
    });
    expect(plan.some((p) => p.provider === 'gemini' && p.model === 'gemini-3.5-flash-lite')).toBe(
      true
    );
  });

  it('adapts cleanly when only Gemini or only Groq is configured', () => {
    const groqOnly = buildProviderPlan(makePayload({ mode: 'bilingual' }), {
      groqKey: 'gsk-only',
      geminiKey: '',
    });
    expect(groqOnly.length).toBeGreaterThanOrEqual(3);
    expect(new Set(groqOnly.map(p=>p.model))).toEqual(new Set(['openai/gpt-oss-20b','openai/gpt-oss-120b','qwen/qwen3.8-27b']));
    expect(groqOnly.every((p) => p.provider === 'groq')).toBe(true);

    const geminiOnly = buildProviderPlan(makePayload({ mode: 'exam' }), {
      groqKey: '',
      geminiKey: 'AIza-only',
    });
    expect(geminiOnly.length).toBeGreaterThanOrEqual(2);
    expect(geminiOnly.every((p) => p.provider === 'gemini')).toBe(true);
  });

  it('assigns strict lower temperatures and balanced token budgets for Exam and Code modes', () => {
    const codeCfg = getModeGenerationConfig('code', 'deep');
    const examCfg = getModeGenerationConfig('exam', 'deep');
    const simpleCfg = getModeGenerationConfig('general', 'simple');

    expect(codeCfg.temperature).toBeLessThanOrEqual(0.25);
    expect(examCfg.temperature).toBeLessThanOrEqual(0.3);
    expect(codeCfg.maxTokens).toBeGreaterThanOrEqual(3000);
    expect(simpleCfg.maxTokens).toBeLessThanOrEqual(1000);
  });

  it('strips polite filler, compacts whitespace, trims standalone history, and emits cache keys', () => {
    const raw = 'Explain   this code????\n\n\n\n```cpp\nint  a   = 1;\n\n\nint b = 2;\n```\n\nThanks   a   lot';
    const compact = compactPromptForModel(raw);
    expect(compact).toBe('Explain this code??\n```cpp\nint  a   = 1;\n\n\nint b = 2;\n```\nThanks a lot');

    const opt = optimizeAiPayload(
      makePayload({
        prompt: 'Hey bro, please tell me what is deadlock???',
        history: [
          { role: 'user', parts: [{ text: 'Previous unrelated topic about TCP' }] },
          { role: 'model', parts: [{ text: 'TCP is connection-oriented.' }] },
        ],
      })
    );
    expect(opt.complexity).toBe('simple');
    expect(opt.payload.prompt).toBe('what is deadlock??');
    expect(opt.payload.history).toHaveLength(0);
    expect(opt.cacheKey).toBe('general:what is deadlock');
    expect(opt.savedChars).toBeGreaterThan(50);

    const followUp = optimizeAiPayload(
      makePayload({
        prompt: 'Explain it with an example',
        history: [
          { role: 'user', parts: [{ text: 'What is deadlock?' }] },
          { role: 'model', parts: [{ text: 'Circular wait...' }] },
        ],
      })
    );
    expect(followUp.payload.history).toHaveLength(2);
    expect(followUp.cacheKey).toBeNull();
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
