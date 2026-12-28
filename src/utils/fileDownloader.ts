/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { jsPDF } from 'jspdf';

function sanitizeFileName(rawName: string): string {
  const cleaned = rawName.trim().replace(/[<>:"/\\|?*\x00-\x1F]+/g, '_');
  return cleaned || 'academicx-file';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read file contents for saving.'));
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

async function saveAndShareNativeBlob(blob: Blob, fileName: string): Promise<'shared' | 'cancelled'> {
  const safeName = sanitizeFileName(fileName);
  const base64Data = await blobToBase64(blob);
  const path = `AcademicX_${Date.now()}_${safeName}`;

  const written = await Filesystem.writeFile({
    path,
    data: base64Data,
    directory: Directory.Cache,
    recursive: true,
  });

  try {
    await Share.share({
      title: safeName,
      url: written.uri,
      dialogTitle: `Save or share ${safeName}`,
    });
    return 'shared';
  } catch (err: any) {
    const msg = String(err?.message || '').toLowerCase();
    if (err?.name === 'AbortError' || msg.includes('cancel')) {
      return 'cancelled';
    }
    throw err;
  }
}

function triggerWebBlobDownload(blob: Blob, fileName: string): void {
  const safeName = sanitizeFileName(fileName);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Downloads a Blob reliably on both Web/PWA and Capacitor native Android/iOS APKs.
 * On native APKs, writes to Cache and invokes the OS Share/Save sheet because
 * Android WebView ignores `<a download>` on `blob:` URLs.
 */
export async function downloadBlobFile(
  blob: Blob,
  fileName: string
): Promise<'downloaded' | 'shared' | 'cancelled'> {
  if (typeof window === 'undefined') return 'cancelled';
  if (Capacitor.isNativePlatform()) {
    return saveAndShareNativeBlob(blob, fileName);
  }
  triggerWebBlobDownload(blob, fileName);
  return 'downloaded';
}

export async function downloadTextFile(
  content: string,
  fileName: string,
  mimeType = 'text/plain;charset=utf-8'
): Promise<'downloaded' | 'shared' | 'cancelled'> {
  const blob = new Blob([content], { type: mimeType });
  return downloadBlobFile(blob, fileName);
}

export async function downloadDataUrlOrUrl(
  url: string,
  fileName: string
): Promise<'downloaded' | 'shared' | 'cancelled'> {
  if (typeof window === 'undefined') return 'cancelled';
  const safeName = sanitizeFileName(fileName);

  if (Capacitor.isNativePlatform()) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('Could not fetch file for saving.');
    }
    const blob = await response.blob();
    return saveAndShareNativeBlob(blob, safeName);
  }

  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return 'downloaded';
}

export async function saveJsPdfDoc(
  doc: jsPDF,
  fileName: string
): Promise<'downloaded' | 'shared' | 'cancelled'> {
  const safeName = sanitizeFileName(fileName);
  if (typeof window !== 'undefined' && Capacitor.isNativePlatform()) {
    const blob = doc.output('blob');
    return saveAndShareNativeBlob(blob, safeName);
  }
  doc.save(safeName);
  return 'downloaded';
}
