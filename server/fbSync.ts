/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';

export const AUTO_FB_SYNC_COOLDOWN_MS = 12 * 60 * 60 * 1000; // 12 hours
export const MANUAL_FB_SYNC_COOLDOWN_MS = 2 * 60 * 1000; // 2 minutes safety lock (Admin only)
export const INITIAL_FB_POSTS_LIMIT = 10;
export const DELTA_FB_POSTS_LIMIT = 3;
export const MAX_CLUBS_PER_SYNC_BATCH = 15;

export const APIFY_ACTOR_ID = 'apify~facebook-posts-scraper';

const ALLOWED_FB_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'fb.com',
  'www.fb.com',
]);

const TRACKING_PARAMS = new Set([
  'mibextid',
  'ref',
  'rdid',
  'share_url',
  'sfnsn',
  '__tn__',
  'locale',
]);

export interface SyncClubRequestItem {
  clubId: string;
  clubName: string;
  clubLogoUrl: string;
  fbPageUrl: string;
  lastSyncedAtMs: number;
  lastPostDate: string;
}

export interface ValidatedFbSyncRequest {
  mode: 'auto' | 'manual';
  clubs: SyncClubRequestItem[];
}

export interface NormalizedFbPost {
  id: string;
  clubId: string;
  clubName: string;
  clubLogoUrl: string;
  text: string;
  imageUrl: string;
  postUrl: string;
  publishedAt: string;
  publishedAtMs: number;
  reactionsCount: number;
  commentsCount: number;
  sharesCount: number;
}

export function isSafeHttpUrl(rawUrl: unknown, maxLen = 2000): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function normalizePublicFacebookPageUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_FB_HOSTS.has(host)) {
    return null;
  }

  const lowerPath = parsed.pathname.toLowerCase();
  if (lowerPath.startsWith('/groups/') || lowerPath.startsWith('/share/')) {
    return null;
  }

  const cleanParams = new URLSearchParams();
  parsed.searchParams.forEach((value, key) => {
    if (!TRACKING_PARAMS.has(key.toLowerCase())) {
      cleanParams.set(key, value);
    }
  });

  const cleanPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
  const query = cleanParams.toString();
  if (!cleanPath && !query) return null;

  return `https://www.facebook.com${cleanPath}${query ? `?${query}` : ''}`;
}

export function getFacebookPageKey(urlStr: string): string {
  const normalized = normalizePublicFacebookPageUrl(urlStr);
  if (!normalized) return '';
  try {
    const parsed = new URL(normalized);
    if (parsed.pathname.toLowerCase() === '/profile.php') {
      const id = parsed.searchParams.get('id') || '';
      return id ? `profile:${id.toLowerCase()}` : '';
    }
    const peopleMatch = parsed.pathname.match(/\/people\/[^/]+\/(\d+)\/?$/i);
    if (peopleMatch) {
      return `profile:${peopleMatch[1].toLowerCase()}`;
    }
    return parsed.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  } catch {
    return '';
  }
}

export function validateFbSyncRequest(
  rawBody: unknown
):
  | { ok: true; data: ValidatedFbSyncRequest }
  | { ok: false; status: number; code: string; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_BODY',
      error: 'Request body must be a JSON object.',
    };
  }

  const body = rawBody as Record<string, unknown>;
  const mode = body.mode === 'manual' ? 'manual' : 'auto';
  const rawClubs = body.clubs;

  if (!Array.isArray(rawClubs) || rawClubs.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'EMPTY_CLUBS',
      error: 'At least one club with a public Facebook Page URL is required.',
    };
  }

  if (rawClubs.length > MAX_CLUBS_PER_SYNC_BATCH) {
    return {
      ok: false,
      status: 400,
      code: 'TOO_MANY_CLUBS',
      error: `Maximum ${MAX_CLUBS_PER_SYNC_BATCH} clubs can be synced per batch.`,
    };
  }

  const clubs: SyncClubRequestItem[] = [];
  const seenClubIds = new Set<string>();

  for (const item of rawClubs) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const clubId = typeof obj.clubId === 'string' ? obj.clubId.trim() : '';
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(clubId) || seenClubIds.has(clubId)) continue;

    const canonicalUrl = normalizePublicFacebookPageUrl(obj.fbPageUrl);
    if (!canonicalUrl) continue;

    const rawName = typeof obj.clubName === 'string' ? obj.clubName.trim() : '';
    const rawLogo = isSafeHttpUrl(obj.clubLogoUrl, 2000);
    const rawLastSynced = Number(obj.lastSyncedAtMs);
    const lastSyncedAtMs =
      Number.isFinite(rawLastSynced) && rawLastSynced > 0 ? Math.floor(rawLastSynced) : 0;

    const rawLastDate = typeof obj.lastPostDate === 'string' ? obj.lastPostDate.trim() : '';
    const lastPostDate = /^\d{4}-\d{2}-\d{2}$/.test(rawLastDate) ? rawLastDate : '';

    seenClubIds.add(clubId);
    clubs.push({
      clubId,
      clubName: rawName.slice(0, 120),
      clubLogoUrl: rawLogo,
      fbPageUrl: canonicalUrl,
      lastSyncedAtMs,
      lastPostDate,
    });
  }

  if (clubs.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'NO_VALID_FB_PAGES',
      error:
        'No valid public Facebook Page URLs found. Groups and /share/ links cannot be scraped automatically.',
    };
  }

  return { ok: true, data: { mode, clubs } };
}

function toSafeInt(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.min(100_000_000, Math.floor(num));
}

const ALLOWED_FB_IMAGE_CDN_SUFFIXES = ['.fbcdn.net', '.fbsbx.com'];
const ALLOWED_FB_IMAGE_CDN_EXACT = new Set(['lookaside.fbsbx.com', 'lookaside.instagram.com']);
const FB_HTML_PAGE_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'fb.com',
  'www.fb.com',
  'fb.watch',
  'l.facebook.com',
  'lm.facebook.com',
]);

export function isAllowedFbImageProxyHost(hostname: string): boolean {
  const host = (hostname || '').trim().toLowerCase();
  if (!host) return false;
  if (ALLOWED_FB_IMAGE_CDN_EXACT.has(host)) return true;
  return ALLOWED_FB_IMAGE_CDN_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function isLikelyDirectImageUrl(rawUrl: unknown, maxLen = 2000): string {
  const safe = isSafeHttpUrl(rawUrl, maxLen);
  if (!safe) return '';
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    // Never treat Facebook HTML page links (/photo/, /reel/, /watch/, /posts/) as <img> sources
    if (FB_HTML_PAGE_HOSTS.has(host)) {
      return '';
    }
    if (isAllowedFbImageProxyHost(host)) {
      return safe;
    }
    if (/\.(?:jpe?g|png|webp|gif|avif)(?:$|\?)/i.test(parsed.pathname + parsed.search)) {
      return safe;
    }
    return '';
  } catch {
    return '';
  }
}

function collectMediaImageCandidates(mediaList: unknown, candidates: unknown[]): void {
  if (!Array.isArray(mediaList)) return;
  for (const m of mediaList) {
    if (!m || typeof m !== 'object') continue;
    const mediaObj = m as Record<string, unknown>;
    const photoImage = mediaObj.photo_image as Record<string, unknown> | undefined;
    if (photoImage) candidates.push(photoImage.uri);
    const imageObj = mediaObj.image as Record<string, unknown> | undefined;
    if (imageObj) candidates.push(imageObj.uri);
    candidates.push(mediaObj.thumbnail);
    const prefThumb = mediaObj.preferred_thumbnail as Record<string, unknown> | undefined;
    const prefThumbImg = prefThumb?.image as Record<string, unknown> | undefined;
    if (prefThumbImg) candidates.push(prefThumbImg.uri);
    const largeShareImg = mediaObj.large_share_image as Record<string, unknown> | undefined;
    if (largeShareImg) candidates.push(largeShareImg.uri);
    const flexShareImg = mediaObj.flexible_height_share_image as Record<string, unknown> | undefined;
    if (flexShareImg) candidates.push(flexShareImg.uri);
    candidates.push(mediaObj.photoUrl, mediaObj.thumbnailUrl, mediaObj.url);
  }
}

function extractImageUrlFromApifyItem(item: Record<string, unknown>): string {
  // Apify facebook-posts-scraper returns media arrays in several shapes depending on post type
  const candidates: unknown[] = [];
  collectMediaImageCandidates(item.media, candidates);
  if (item.sharedPost && typeof item.sharedPost === 'object' && !Array.isArray(item.sharedPost)) {
    const shared = item.sharedPost as Record<string, unknown>;
    collectMediaImageCandidates(shared.media, candidates);
    candidates.push(shared.thumbnailUrl, shared.imageUrl, shared.image);
  }
  candidates.push(item.thumbnailUrl, item.imageUrl, item.previewImage, item.image);

  for (const cand of candidates) {
    const directImg = isLikelyDirectImageUrl(cand, 2000);
    if (directImg) return directImg;
  }
  return '';
}

function parsePublishedTimestamp(raw: Record<string, unknown>): {
  iso: string;
  ms: number;
} {
  const tsCandidate = raw.timestamp ?? raw.time ?? raw.publishedAt ?? raw.createdAt;
  if (typeof tsCandidate === 'number' && Number.isFinite(tsCandidate) && tsCandidate > 0) {
    const ms = tsCandidate < 10_000_000_000 ? tsCandidate * 1000 : tsCandidate;
    const d = new Date(ms);
    if (!Number.isNaN(d.getTime())) {
      return { iso: d.toISOString(), ms: Math.floor(d.getTime()) };
    }
  }

  if (typeof tsCandidate === 'string' && tsCandidate.trim()) {
    const d = new Date(tsCandidate.trim());
    if (!Number.isNaN(d.getTime())) {
      return { iso: d.toISOString(), ms: Math.floor(d.getTime()) };
    }
  }

  const now = Date.now();
  return { iso: new Date(now).toISOString(), ms: now };
}

function buildSafePostDocId(rawId: unknown, postUrl: string): string {
  if (typeof rawId === 'string') {
    const cleaned = rawId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
    if (cleaned.length >= 4 && cleaned.length <= 96) {
      return `fb_${cleaned}`;
    }
  } else if (typeof rawId === 'number' && Number.isFinite(rawId)) {
    return `fb_${Math.floor(Math.abs(rawId))}`;
  }

  const digest = crypto.createHash('sha256').update(postUrl).digest('hex').slice(0, 24);
  return `fb_${digest}`;
}

export function mapApifyItemToFbPost(
  rawItem: unknown,
  club: SyncClubRequestItem
): NormalizedFbPost | null {
  if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return null;
  const item = rawItem as Record<string, unknown>;

  const postUrl =
    isSafeHttpUrl(item.url, 1500) ||
    isSafeHttpUrl(item.topLevelUrl, 1500) ||
    isSafeHttpUrl(item.postUrl, 1500) ||
    club.fbPageUrl;

  if (!postUrl) return null;

  const rawText =
    typeof item.text === 'string'
      ? item.text
      : typeof item.message === 'string'
      ? item.message
      : typeof item.caption === 'string'
      ? item.caption
      : '';

  const text = rawText.trim().slice(0, 5000);
  const imageUrl = extractImageUrlFromApifyItem(item);

  // Skip completely empty scraper artifacts
  if (!text && !imageUrl) return null;

  const { iso, ms } = parsePublishedTimestamp(item);
  const rawId = item.postId ?? item.facebookId ?? item.id;
  const id = buildSafePostDocId(rawId, postUrl);

  const reactionsCount = toSafeInt(item.likes ?? item.reactionsCount ?? item.reactionCount);
  const commentsCount = toSafeInt(item.comments ?? item.commentsCount);
  const sharesCount = toSafeInt(item.shares ?? item.sharesCount);

  return {
    id,
    clubId: club.clubId,
    clubName: club.clubName,
    clubLogoUrl: club.clubLogoUrl,
    text,
    imageUrl,
    postUrl,
    publishedAt: iso,
    publishedAtMs: ms,
    reactionsCount,
    commentsCount,
    sharesCount,
  };
}

export function matchApifyItemToClub(
  rawItem: unknown,
  clubs: SyncClubRequestItem[]
): SyncClubRequestItem | null {
  if (clubs.length === 1) return clubs[0];
  if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) return null;
  const item = rawItem as Record<string, unknown>;

  const candidateUrls = [
    item.facebookUrl,
    item.inputUrl,
    item.pageUrl,
    item.url,
  ].filter((u): u is string => typeof u === 'string' && u.length > 0);

  for (const urlStr of candidateUrls) {
    const key = getFacebookPageKey(urlStr);
    if (!key) continue;
    const matched = clubs.find((c) => getFacebookPageKey(c.fbPageUrl) === key);
    if (matched) return matched;
  }

  const rawPageId =
    typeof item.pageId === 'string'
      ? item.pageId.trim()
      : typeof item.pageId === 'number' && Number.isFinite(item.pageId)
      ? String(Math.floor(Math.abs(item.pageId)))
      : '';
  if (rawPageId) {
    const idKey = `profile:${rawPageId.toLowerCase()}`;
    const matched = clubs.find((c) => getFacebookPageKey(c.fbPageUrl) === idKey);
    if (matched) return matched;
  }

  const pageName =
    typeof item.pageName === 'string' ? item.pageName.trim().toLowerCase() : '';
  if (pageName) {
    const matched = clubs.find((c) => getFacebookPageKey(c.fbPageUrl) === pageName);
    if (matched) return matched;
  }

  return null;
}

export function formatUtcDateYmd(ms: number): string {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}
