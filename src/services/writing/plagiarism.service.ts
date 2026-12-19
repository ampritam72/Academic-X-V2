/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface PlagiarismCheckRequest {
  text: string;
  excludeBibliography: boolean;
  excludeQuotations: boolean;
  minMatchWords: number;
}

export interface PlagiarismCheckResponse {
  status: 'coming_soon' | 'ok';
  similarityScorePct: number | null;
  matchingSources: Array<{
    title: string;
    url: string;
    matchType: 'exact' | 'semantic';
    sourceGroup: 'web' | 'academic' | 'indexed';
    similarityPct: number;
  }>;
}

export const PLAGIARISM_CHECKER_ENABLED = false;

/**
 * Reserved interface for future Copyleaks / Hybrid similarity engine integration.
 * Uses Similarity Score (not raw "Plagiarism %"). Disabled until backend is ready.
 */
export async function runPlagiarismCheck(
  _req: PlagiarismCheckRequest
): Promise<PlagiarismCheckResponse> {
  return {
    status: 'coming_soon',
    similarityScorePct: null,
    matchingSources: [],
  };
}
