/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface AiDetectionRequest {
  text: string;
}

export interface AiDetectionResponse {
  status: 'coming_soon' | 'ok';
  aiLikelihoodPct: number | null;
  confidenceLabel: string | null;
  sentenceFindings: Array<{
    text: string;
    likelihood: 'low' | 'moderate' | 'high';
  }>;
}

export const AI_DETECTOR_ENABLED = false;

/**
 * Reserved interface for future GPTZero / Fast-DetectGPT integration.
 * Disabled intentionally until backend integration is ready.
 */
export async function runAiDetection(_req: AiDetectionRequest): Promise<AiDetectionResponse> {
  return {
    status: 'coming_soon',
    aiLikelihoodPct: null,
    confidenceLabel: null,
    sentenceFindings: [],
  };
}
