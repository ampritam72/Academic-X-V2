/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Capacitor } from '@capacitor/core';
import { auth } from '../lib/firebase';
import { getActiveApiBase, getApiUrl, isAiStudioProxyUrl } from '../utils/apiBase';
import { isRenderUrl, waitForRenderHealth } from '../utils/apiOrigin.mjs';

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

const PROXY_UNREACHABLE_MESSAGE =
  'Xyra received a preview or sign-in page. Use the deployed API address and rebuild the Android app.';

async function getAiRequestContext(path: '/api/ai' | '/api/ai/stream') {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to use AI study tools.');
  }
  const isNative = Capacitor.isNativePlatform();
  if (isNative && !getActiveApiBase()) {
    throw new Error('This build has no valid Xyra server. Please install the updated app.');
  }
  const endpointUrl = getApiUrl(path);
  try {
    const idToken = await currentUser.getIdToken();
    if (!idToken) throw new Error('Empty ID token');
    return { endpointUrl, idToken };
  } catch (error: unknown) {
    const code = (error as { code?: string } | null)?.code;
    if (code === 'auth/network-request-failed' || error instanceof TypeError ||
        (error instanceof Error && /failed to fetch|networkerror|load failed/i.test(error.message))) {
      throw new Error('Could not reach Firebase to refresh your sign-in. Check the connection and retry. Your message was not sent to Xyra.');
    }
    throw new Error('Could not verify your Firebase session. Sign in again and retry.');
  }
}

function isCookieGateResponse(response: Response): boolean {
  const url = response.url || '';
  return (
    response.type === 'opaqueredirect' ||
    (response.status >= 300 && response.status < 400) ||
    response.redirected ||
    url.includes('__cookie_check') ||
    url.includes('accounts.google.com')
  );
}

function formatAiNetworkError(error: unknown, endpointUrl: string): Error {
  const isNative = Capacitor.isNativePlatform();
  const isFetchFailure =
    error instanceof TypeError ||
    (error instanceof Error && /failed to fetch|networkerror|load failed/i.test(error.message));

  if (isFetchFailure && isAiStudioProxyUrl(endpointUrl)) {
    return new Error(PROXY_UNREACHABLE_MESSAGE);
  }
  if (isFetchFailure) {
    return new Error(isNative
      ? 'The connection to the Xyra API failed. Check the Android network, deployed API and CORS settings.'
      : 'Cannot reach Xyra AI right now. Check your internet connection and try again.');
  }
  return error instanceof Error ? error : new Error('Failed to connect to Xyra AI.');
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

  const { endpointUrl, idToken } = await getAiRequestContext('/api/ai');
  if (signal?.aborted) throw Object.assign(new Error('Request cancelled'), { name: 'AbortError' });
  const internalController = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    internalController.abort();
  }, isRenderUrl(endpointUrl) ? 155000 : 35000);

  const onExternalAbort = () => internalController.abort();
  signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    if (isRenderUrl(endpointUrl)) {
      await waitForRenderHealth(endpointUrl, fetch, internalController.signal);
    }
    if (internalController.signal.aborted) throw Object.assign(new Error('Request cancelled'), { name: 'AbortError' });
    const response = await fetch(endpointUrl, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ prompt, image, history, mode }),
      signal: internalController.signal,
    });

    if (isCookieGateResponse(response)) {
      throw new Error(PROXY_UNREACHABLE_MESSAGE);
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (!response.ok) {
      let errorMsg = 'Failed to generate AI content';
      if (contentType.includes('application/json')) {
        try {
          const errorData = await response.json();
          errorMsg = errorData.error || errorMsg;
        } catch {
          // ignore malformed JSON error body
        }
      } else if (contentType.includes('text/html') && isAiStudioProxyUrl(endpointUrl)) {
        errorMsg = PROXY_UNREACHABLE_MESSAGE;
      }
      throw new Error(errorMsg);
    }

    if (!contentType.includes('application/json')) {
      if (contentType.includes('text/html')) {
        throw new Error(
          isAiStudioProxyUrl(endpointUrl)
            ? PROXY_UNREACHABLE_MESSAGE
            : 'Unexpected HTML response from AI server. Please try again later.'
        );
      }
      throw new Error('Invalid response format received from Xyra AI server.');
    }

    const data = await response.json();
    if (typeof data?.text !== 'string' || !data.text.trim()) throw new Error('Xyra returned an empty answer. Please try again.');
    return data.text;
  } catch (error: any) {
    if (error?.name === 'AbortError' || signal?.aborted) {
      if (timedOut && !signal?.aborted) {
        throw new Error('AI request timed out. Please try again.');
      }
      const cancelErr = new Error('Request cancelled');
      cancelErr.name = 'AbortError';
      throw cancelErr;
    }
    const friendly = formatAiNetworkError(error, endpointUrl);
    console.error('AI Service Error:', friendly);
    throw friendly;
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
  if (signal?.aborted) return { text: '', aborted: true };
  const { endpointUrl, idToken } = await getAiRequestContext('/api/ai/stream');
  const internalController = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    internalController.abort();
  }, isRenderUrl(endpointUrl) ? 185000 : 65000);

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
    if (isRenderUrl(endpointUrl)) {
      await waitForRenderHealth(endpointUrl, fetch, internalController.signal);
    }
    if (internalController.signal.aborted) throw Object.assign(new Error('Request cancelled'), { name: 'AbortError' });
    const response = await fetch(endpointUrl, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ prompt, image, history, mode }),
      signal: internalController.signal,
    });

    if (isCookieGateResponse(response)) {
      throw new Error(PROXY_UNREACHABLE_MESSAGE);
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (!response.ok) {
      let errorMsg = 'Failed to connect to Xyra AI.';
      if (contentType.includes('application/json')) {
        try {
          const errData = await response.json();
          errorMsg = errData.error || errorMsg;
        } catch {
          // ignore malformed JSON error body
        }
      } else if (contentType.includes('text/html') && isAiStudioProxyUrl(endpointUrl)) {
        errorMsg = PROXY_UNREACHABLE_MESSAGE;
      }
      throw new Error(errorMsg);
    }

    if (!contentType.includes('text/event-stream')) {
      if (contentType.includes('text/html')) {
        throw new Error(
          isAiStudioProxyUrl(endpointUrl)
            ? PROXY_UNREACHABLE_MESSAGE
            : 'Unexpected HTML response from AI streaming server. Please try again later.'
        );
      }
      throw new Error('Xyra AI streaming endpoint did not return an event stream.');
    }

    if (!response.body) {
      throw new Error('Streaming is not supported in this browser.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      buffer += done ? decoder.decode() + '\n' : decoder.decode(value, { stream: true });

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
      if (done) break;
    }
    if (!accumulated.trim()) throw new Error('Xyra closed the stream without an answer. Please try again.');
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
    throw formatAiNetworkError(error, endpointUrl);
  } finally {
    clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
