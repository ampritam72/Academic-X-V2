import { Capacitor } from '@capacitor/core';
import { productionOrigin } from './apiOrigin.mjs';
export { isAiStudioProxyUrl } from './apiOrigin.mjs';

const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function getActiveApiBase(): string {
  // The PWA may serve its own /api routes. Capacitor only serves static files.
  return Capacitor.isNativePlatform() ? productionOrigin(configured) : configured;
}

export function getApiUrl(path: string): string {
  const base = getActiveApiBase();
  if (!base && Capacitor.isNativePlatform()) {
    throw new Error('This app needs a configured Academic X server. Please install the updated build.');
  }
  return base + (path.startsWith('/') ? path : '/' + path);
}
