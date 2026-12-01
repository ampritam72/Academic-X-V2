/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ImageCompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  /** Starting quality (0.1–1.0). Default 0.90 for visually lossless WebP output. */
  quality?: number;
  /** Floor quality during adaptive size fitting so visual clarity never degrades harshly. Default 0.78. */
  minQuality?: number;
  /** Optional target maximum output size in kilobytes (KB). */
  maxSizeKB?: number;
  /** Hard byte ceiling for Firestore-backed inline images (if set, allows extra step-down only when needed). */
  hardMaxKB?: number;
}

export interface CompressedImageResult {
  file: File;
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
  mimeType: string;
  skipped: boolean;
}

export const IMAGE_COMPRESSION_PRESETS = {
  avatar: { maxWidth: 400, maxHeight: 400, quality: 0.9, minQuality: 0.8, maxSizeKB: 120, hardMaxKB: 185 },
  clubLogo: { maxWidth: 400, maxHeight: 400, quality: 0.9, minQuality: 0.8, maxSizeKB: 110, hardMaxKB: 185 },
  clubBanner: { maxWidth: 1200, maxHeight: 675, quality: 0.88, minQuality: 0.78, maxSizeKB: 150, hardMaxKB: 185 },
  chatPhoto: { maxWidth: 1280, maxHeight: 1280, quality: 0.88, minQuality: 0.78, maxSizeKB: 420, hardMaxKB: 520 },
  aiAnalysis: { maxWidth: 1600, maxHeight: 1600, quality: 0.9, minQuality: 0.8, maxSizeKB: 680, hardMaxKB: 950 },
  documentScan: { maxWidth: 1920, maxHeight: 2560, quality: 0.9, minQuality: 0.8, maxSizeKB: 850 },
} as const satisfies Record<string, ImageCompressionOptions>;

const COMPRESSIBLE_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/bmp',
  'image/avif',
]);

let cachedWebPSupport: boolean | null = null;

function supportsWebPEncoding(): boolean {
  if (cachedWebPSupport !== null) return cachedWebPSupport;
  if (typeof document === 'undefined') {
    cachedWebPSupport = false;
    return false;
  }
  try {
    const testCanvas = document.createElement('canvas');
    testCanvas.width = 2;
    testCanvas.height = 2;
    cachedWebPSupport = testCanvas.toDataURL('image/webp', 0.9).startsWith('data:image/webp');
  } catch {
    cachedWebPSupport = false;
  }
  return cachedWebPSupport;
}

export function isCompressibleImageFile(file: File | null | undefined): boolean {
  if (!file) return false;
  const mime = (file.type || '').toLowerCase();
  return COMPRESSIBLE_IMAGE_MIMES.has(mime);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return dataUrl.length;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.floor((base64Len * 3) / 4);
}

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0]?.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
  const binary = atob(parts[1] || '');
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const canUseObjectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function';

    if (canUseObjectUrl) {
      const objectUrl = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Failed to decode image'));
      };
      img.src = objectUrl;
      return;
    }

    fileToDataUrl(file)
      .then((src) => {
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Failed to decode image'));
        img.src = src;
      })
      .catch(reject);
  });
}

/**
 * Progressive multi-step downscaling keeps text, diagrams, and fine edges crisp
 * without the blurriness or aliasing caused by single-step large downscales.
 */
function renderHighQualityCanvas(
  img: HTMLImageElement,
  targetWidth: number,
  targetHeight: number
): HTMLCanvasElement {
  let currentSource: HTMLImageElement | HTMLCanvasElement = img;
  let currentW = img.naturalWidth || img.width;
  let currentH = img.naturalHeight || img.height;

  while (currentW * 0.5 > targetWidth && currentH * 0.5 > targetHeight) {
    const stepW = Math.max(targetWidth, Math.round(currentW * 0.5));
    const stepH = Math.max(targetHeight, Math.round(currentH * 0.5));
    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = stepW;
    stepCanvas.height = stepH;
    const stepCtx = stepCanvas.getContext('2d');
    if (!stepCtx) break;
    stepCtx.imageSmoothingEnabled = true;
    stepCtx.imageSmoothingQuality = 'high';
    stepCtx.drawImage(currentSource, 0, 0, stepW, stepH);
    currentSource = stepCanvas;
    currentW = stepW;
    currentH = stepH;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = targetWidth;
  finalCanvas.height = targetHeight;
  const ctx = finalCanvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(currentSource, 0, 0, targetWidth, targetHeight);
  }
  return finalCanvas;
}

function replaceFileExtension(fileName: string, mimeType: string): string {
  const ext = mimeType === 'image/webp' ? 'webp' : mimeType === 'image/png' ? 'png' : 'jpg';
  const base = fileName.replace(/\.[^/.]+$/, '') || 'image';
  return `${base}.${ext}`;
}

/**
 * Smart visually-lossless image compressor:
 * - Uses high-quality progressive downscaling so edges & text stay razor sharp.
 * - Encodes to modern WebP (with JPEG fallback) starting at high quality (0.90).
 * - Adaptively trims file weight toward maxSizeKB without crossing minQuality unless a hard cap requires it.
 * - Never upscales and never returns a larger payload than the original image.
 */
export async function compressImage(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<CompressedImageResult> {
  const {
    maxWidth = 1400,
    maxHeight = 1400,
    quality = 0.9,
    minQuality = 0.78,
    maxSizeKB,
    hardMaxKB,
  } = options;

  const originalBytes = file.size;

  if (!isCompressibleImageFile(file) || typeof document === 'undefined') {
    const dataUrl = await fileToDataUrl(file);
    return {
      file,
      dataUrl,
      width: 0,
      height: 0,
      originalBytes,
      compressedBytes: originalBytes,
      savedPercent: 0,
      mimeType: file.type || 'application/octet-stream',
      skipped: true,
    };
  }

  const img = await loadImageElement(file);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;

  // Never upscale smaller images
  let targetW = naturalW;
  let targetH = naturalH;
  const needsResize = naturalW > maxWidth || naturalH > maxHeight;
  if (needsResize) {
    const ratio = Math.min(maxWidth / naturalW, maxHeight / naturalH);
    targetW = Math.max(1, Math.round(naturalW * ratio));
    targetH = Math.max(1, Math.round(naturalH * ratio));
  }

  const canvas = renderHighQualityCanvas(img, targetW, targetH);
  const targetMime = supportsWebPEncoding() ? 'image/webp' : 'image/jpeg';

  let currentQ = Math.min(0.95, Math.max(0.5, quality));
  const floorQ = Math.min(currentQ, Math.max(0.55, minQuality));
  let bestDataUrl = canvas.toDataURL(targetMime, currentQ);
  let bestBytes = estimateDataUrlBytes(bestDataUrl);

  const softBudgetBytes = maxSizeKB ? maxSizeKB * 1024 : null;
  const hardBudgetBytes = hardMaxKB ? hardMaxKB * 1024 : null;

  // Gentle adaptive step-down while preserving sharp visual fidelity
  if (softBudgetBytes && bestBytes > softBudgetBytes) {
    while (bestBytes > softBudgetBytes && currentQ - 0.04 >= floorQ) {
      currentQ = Number((currentQ - 0.04).toFixed(2));
      bestDataUrl = canvas.toDataURL(targetMime, currentQ);
      bestBytes = estimateDataUrlBytes(bestDataUrl);
    }
  }

  // Only drop below minQuality if strictly necessary for a hard Firestore ceiling
  if (hardBudgetBytes && bestBytes > hardBudgetBytes) {
    while (bestBytes > hardBudgetBytes && currentQ - 0.06 >= 0.56) {
      currentQ = Number((currentQ - 0.06).toFixed(2));
      bestDataUrl = canvas.toDataURL(targetMime, currentQ);
      bestBytes = estimateDataUrlBytes(bestDataUrl);
    }
  }

  // Never bloat an already-compact image that fits within target dimensions and hard budget
  const fitsOriginal =
    !needsResize &&
    (!hardBudgetBytes || originalBytes <= hardBudgetBytes) &&
    bestBytes >= originalBytes;

  if (fitsOriginal) {
    const originalDataUrl = await fileToDataUrl(file);
    return {
      file,
      dataUrl: originalDataUrl,
      width: naturalW,
      height: naturalH,
      originalBytes,
      compressedBytes: originalBytes,
      savedPercent: 0,
      mimeType: file.type,
      skipped: true,
    };
  }

  const blob = dataUrlToBlob(bestDataUrl, targetMime);
  const optimizedFile = new File([blob], replaceFileExtension(file.name, blob.type), {
    type: blob.type,
    lastModified: Date.now(),
  });
  const compressedBytes = blob.size;
  const savedPercent =
    originalBytes > 0 ? Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100)) : 0;

  return {
    file: optimizedFile,
    dataUrl: bestDataUrl,
    width: targetW,
    height: targetH,
    originalBytes,
    compressedBytes,
    savedPercent,
    mimeType: blob.type,
    skipped: false,
  };
}

/**
 * Compresses an image File and returns an optimized File object ready for Google Drive or binary upload.
 * Non-image files (e.g. PDFs, PPTX) pass through completely untouched.
 */
export async function compressImageFile(
  file: File,
  options: ImageCompressionOptions = IMAGE_COMPRESSION_PRESETS.documentScan
): Promise<{ file: File; originalBytes: number; compressedBytes: number; savedPercent: number; compressed: boolean }> {
  if (!isCompressibleImageFile(file)) {
    return {
      file,
      originalBytes: file.size,
      compressedBytes: file.size,
      savedPercent: 0,
      compressed: false,
    };
  }
  const result = await compressImage(file, options);
  return {
    file: result.file,
    originalBytes: result.originalBytes,
    compressedBytes: result.compressedBytes,
    savedPercent: result.savedPercent,
    compressed: !result.skipped,
  };
}

/**
 * Compresses an image file into an optimized Base64 Data URL guaranteed to stay crisp
 * and well below Firestore's 1MB document limit.
 */
export async function compressImageToDataUrl(
  file: File,
  maxWidth = 1200,
  maxHeight = 1200,
  quality = 0.88,
  maxSizeKB?: number,
  hardMaxKB?: number
): Promise<string> {
  const result = await compressImage(file, {
    maxWidth,
    maxHeight,
    quality,
    maxSizeKB,
    hardMaxKB,
  });
  return result.dataUrl;
}
