/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Capacitor } from '@capacitor/core';

const DEFAULT_NATIVE_API_BASE = 'https://ais-pre-lwqb64ntqomrh2nusyrxsk-113423018580.asia-east1.run.app';
const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

/**
 * Resolves a backend API path automatically without manual env configuration:
 * - On web/PWA (same-origin), returns relative path (e.g. "/api/ai").
 * - Inside a Capacitor native APK, uses VITE_API_BASE_URL if supplied at build time,
 *   or falls back automatically to the hosted Academic X backend origin.
 */
export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  if (RAW_API_BASE) {
    return `${RAW_API_BASE}${normalizedPath}`;
  }
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    return `${DEFAULT_NATIVE_API_BASE}${normalizedPath}`;
  }
  return normalizedPath;
}
