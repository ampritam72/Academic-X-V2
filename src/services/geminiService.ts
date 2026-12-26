/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { auth } from '../lib/firebase';
import { getApiUrl } from '../utils/apiBase';

export type AiStudyMode = 'general' | 'exam' | 'code' | 'bilingual';
export type AiStreamStage = 'analyzing' | 'reading_image' | 'reasoning' | 'writing';

export interface StreamAiOptions {
  prompt: string;
  image?: string;
  history?: unknown[];
  mode?: AiStudyMode;
  signal?: AbortSignal;
  onDelta: (delta: string, accumulated: string) => void;
  onStage?: (stage: AiStreamStage) => void;
}

export function isAbortError(error: unknown): boolean {
  if (!error) return false;
  const err = error as { name?: string; code?: string };
  return err.name === 'AbortError' || err.code === 'ABORT_ERR';
}

export async function generateContent(
  prompt: string,
  image?: string,
  history?: unknown[],
  mode: AiStudyMode = 'general',
  signal?: AbortSignal
) {
  if (signal?.aborted) {
    const abortErr = new Error('Request cancelled');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to use AI study tools.');
  }

  const idToken = await currentUser.getIdToken();
  const internalController = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    internalController.abort();
  }, 35000);

  const onExternalAbort = () => internalController.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const response = await fetch(getApiUrl('/api/ai'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ prompt, image, history, mode }),
      signal: internalController.signal,
    });

    if (!response.ok) {
      let errorMsg = 'Failed to generate AI content';
      try {
        const errorData = await response.json();
        errorMsg = errorData.error || errorMsg;
      } catch {
        // ignore non-JSON error body
      }
      throw new Error(errorMsg);
    }

    const data = await response.json();
    return data.text || '';
  } catch (error: any) {
    if (error?.name === 'AbortError' || signal?.aborted) {
      if (timedOut && !signal?.aborted) {
        throw new Error('AI request timed out. Please try again.');
      }
      const cancelErr = new Error('Request cancelled');
      cancelErr.name = 'AbortError';
      throw cancelErr;
    }
    console.error('AI Service Error:', error);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function streamAiContent({
  prompt,
  image,
  history,
  mode = 'general',
  signal,
  onDelta,
  onStage,
}: StreamAiOptions): Promise<{ text: string; aborted: boolean }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to use AI study tools.');
  }

  const idToken = await currentUser.getIdToken();
  const internalController = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    internalController.abort();
  }, 65000);

  const onExternalAbort = () => internalController.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timer);
      return { text: '', aborted: true };
    }
    signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let accumulated = '';

  try {
    const response = await fetch(getApiUrl('/api/ai/stream'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ prompt, image, history, mode }),
      signal: internalController.signal,
    });

    if (!response.ok) {
      let errorMsg = 'Failed to connect to Xyra AI.';
      try {
        const errData = await response.json();
        errorMsg = errData.error || errorMsg;
      } catch {
        // ignore non-JSON error body
      }
      throw new Error(errorMsg);
    }

    if (!response.body) {
      throw new Error('Streaming is not supported in this browser.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line.startsWith('data:')) continue;
        const jsonPart = line.slice(5).trim();
        if (!jsonPart) continue;

        let parsed: {
          stage?: AiStreamStage;
          delta?: string;
          done?: boolean;
          error?: string;
        };
        try {
          parsed = JSON.parse(jsonPart);
        } catch {
          continue;
        }

        if (parsed.error) {
          throw new Error(parsed.error);
        }
        if (parsed.stage) {
          onStage?.(parsed.stage);
        }
        if (parsed.delta) {
          accumulated += parsed.delta;
          onDelta(parsed.delta, accumulated);
        }
      }
    }

    return { text: accumulated, aborted: false };
  } catch (error: any) {
    if (signal?.aborted) {
      return { text: accumulated, aborted: true };
    }
    if (timedOut) {
      throw new Error('AI request timed out. Please try a shorter prompt.');
    }
    if (error?.name === 'AbortError') {
      return { text: accumulated, aborted: true };
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
