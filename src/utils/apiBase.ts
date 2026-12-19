/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

/**
 * Resolves a backend API path.
 * - On the web app (same-origin), returns the relative path (e.g. "/api/ai").
 * - Inside a Capacitor native APK built with VITE_API_BASE_URL set, prepends
 *   the live backend origin so API requests route properly.
 */
export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return RAW_API_BASE ? `${RAW_API_BASE}${normalizedPath}` : normalizedPath;
}
