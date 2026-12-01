/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { auth } from '../lib/firebase';

export async function generateContent(prompt: string, image?: string, history?: unknown[]) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in to use AI study tools.');
  }

  const idToken = await currentUser.getIdToken();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch('/api/ai', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ prompt, image, history }),
      signal: controller.signal,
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
    if (error?.name === 'AbortError') {
      throw new Error('AI request timed out. Please try again.');
    }
    console.error('Gemini Service Error:', error);
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
