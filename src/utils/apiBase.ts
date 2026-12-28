/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Capacitor } from '@capacitor/core';

const DEFAULT_NATIVE_API_BASE = 'https://ais-pre-lwqb64ntqomrh2nusyrxsk-113423018580.asia-east1.run.app';
const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function getActiveApiBase(): string {
  if (RAW_API_BASE) return RAW_API_BASE;
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    return DEFAULT_NATIVE_API_BASE;
  }
  return '';
}

export function isAiStudioProxyUrl(url: string): boolean {
  return /^https?:\/\/ais-(?:pre|dev)-[a-z0-9-]+(?:\.[a-z0-9-]+)*\.run\.app(?:\/|$)/i.test(url.trim());
}

/**
 * Resolves a backend API path automatically without manual env configuration:
 * - On web/PWA (same-origin), returns relative path (e.g. "/api/ai").
 * - Inside a Capacitor native APK, uses VITE_API_BASE_URL if supplied at build time,
 *   or falls back automatically to the hosted Academic X backend origin.
 */
export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getActiveApiBase();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

