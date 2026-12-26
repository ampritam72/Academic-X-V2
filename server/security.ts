/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

export const MAX_PROMPT_LENGTH = 12000;
export const MAX_HISTORY_TURNS = 20;
export const MAX_HISTORY_ITEM_LENGTH = 4000;
export const MAX_DECODED_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

export type AiStudyMode = 'general' | 'exam' | 'code' | 'bilingual';

export const ALLOWED_AI_MODES = new Set<AiStudyMode>([
  'general',
  'exam',
  'code',
  'bilingual',
]);

export interface ValidatedAiPayload {
  prompt: string;
  mode: AiStudyMode;
  history: { role: 'user' | 'model'; parts: { text: string }[] }[];
  image?: {
    mimeType: string;
    base64Data: string;
    byteLength: number;
  };
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export class SlidingWindowRateLimiter {
  private hits = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;

  constructor(maxRequests: number, windowMs: number, maxKeys = 5000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.maxKeys = maxKeys;
  }

  consume(key: string, now = Date.now()): RateLimitResult {
    const cutoff = now - this.windowMs;
    const prev = this.hits.get(key) || [];
    const active = prev.filter((ts) => ts > cutoff);

    if (active.length >= this.maxRequests) {
      this.hits.set(key, active);
      const oldest = active[0] || now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSeconds };
    }

    active.push(now);
    this.hits.set(key, active);

    if (this.hits.size > this.maxKeys) {
      for (const [entryKey, timestamps] of this.hits.entries()) {
        const valid = timestamps.filter((ts) => ts > cutoff);
        if (valid.length === 0) {
          this.hits.delete(entryKey);
        }
        if (this.hits.size <= this.maxKeys) break;
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - active.length),
      retryAfterSeconds: 0,
    };
  }
}

export class DistributedRateLimiter {
  private readonly namespace: string;
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly fallback: SlidingWindowRateLimiter;
  private readonly fetchFn: typeof fetch;

  constructor(
    namespace: string,
    maxRequests: number,
    windowMs: number,
    maxKeys = 5000,
    fetchFn: typeof fetch = fetch
  ) {
    this.namespace = namespace;
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.fallback = new SlidingWindowRateLimiter(maxRequests, windowMs, maxKeys);
    this.fetchFn = fetchFn;
  }

  async consume(key: string, now = Date.now()): Promise<RateLimitResult> {
    const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
    const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
    if (!redisUrl || !redisToken) {
      return this.fallback.consume(key, now);
    }

    const bucket = Math.floor(now / this.windowMs);
    const keyDigest = crypto.createHash('sha256').update(key).digest('hex').slice(0, 32);
    const redisKey = `rl:${this.namespace}:${bucket}:${keyDigest}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);

    try {
      const resp = await this.fetchFn(`${redisUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redisToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['PTTL', redisKey],
        ]),
        signal: controller.signal,
      });

      if (!resp.ok) {
        return this.fallback.consume(key, now);
      }

      const results = (await resp.json()) as Array<{ result?: unknown; error?: string }>;
      const count = Number(results?.[0]?.result);
      let pttl = Number(results?.[1]?.result);

      if (!Number.isFinite(count) || count <= 0) {
        return this.fallback.consume(key, now);
      }

      if (!Number.isFinite(pttl) || pttl < 0) {
        pttl = this.windowMs;
        void this.fetchFn(`${redisUrl}/pexpire/${encodeURIComponent(redisKey)}/${this.windowMs}`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${redisToken}` },
        }).catch(() => {});
      }

      if (count > this.maxRequests) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil(pttl / 1000)),
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - count),
        retryAfterSeconds: 0,
      };
    } catch {
      return this.fallback.consume(key, now);
    } finally {
      clearTimeout(timer);
    }
  }
}

export function validateAiPayload(rawBody: unknown): { ok: true; data: ValidatedAiPayload } | { ok: false; status: number; code: string; error: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { ok: false, status: 400, code: 'INVALID_BODY', error: 'Request body must be a JSON object.' };
  }

  const body = rawBody as Record<string, unknown>;
  const rawPrompt = body.prompt;
  const rawImage = body.image;
  const rawHistory = body.history;
  const rawMode = body.mode;

  let mode: AiStudyMode = 'general';
  if (rawMode !== undefined) {
    if (typeof rawMode !== 'string' || !ALLOWED_AI_MODES.has(rawMode as AiStudyMode)) {
      return { ok: false, status: 400, code: 'INVALID_AI_MODE', error: 'Invalid AI study mode.' };
    }
    mode = rawMode as AiStudyMode;
  }

  if (rawPrompt !== undefined && typeof rawPrompt !== 'string') {
    return { ok: false, status: 400, code: 'INVALID_PROMPT', error: 'Prompt must be a string.' };
  }

  const promptTrimmed = typeof rawPrompt === 'string' ? rawPrompt.trim() : '';
  if (!promptTrimmed && !rawImage) {
    return { ok: false, status: 400, code: 'EMPTY_REQUEST', error: 'Prompt or image is required.' };
  }

  if (promptTrimmed.length > 25000) {
    return { ok: false, status: 413, code: 'PROMPT_TOO_LONG', error: 'Prompt exceeds maximum allowed length.' };
  }

  const safePrompt =
    promptTrimmed.length > MAX_PROMPT_LENGTH
      ? `${promptTrimmed.slice(0, MAX_PROMPT_LENGTH)}\n[Truncated to fit model limits]`
      : promptTrimmed;

  const validatedHistory: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
  if (rawHistory !== undefined) {
    if (!Array.isArray(rawHistory)) {
      return { ok: false, status: 400, code: 'INVALID_HISTORY', error: 'Conversation history must be an array.' };
    }
    const bounded = rawHistory.slice(-MAX_HISTORY_TURNS);
    for (const item of bounded) {
      if (!item || typeof item !== 'object') continue;
      const turn = item as Record<string, unknown>;
      const role = turn.role === 'model' ? 'model' : 'user';
      const parts = Array.isArray(turn.parts) ? turn.parts : [];
      const firstText =
        parts[0] && typeof parts[0] === 'object' && typeof (parts[0] as Record<string, unknown>).text === 'string'
          ? String((parts[0] as Record<string, unknown>).text).slice(0, MAX_HISTORY_ITEM_LENGTH)
          : '';
      if (firstText) {
        validatedHistory.push({ role, parts: [{ text: firstText }] });
      }
    }
  }

  let validatedImage: ValidatedAiPayload['image'] | undefined;
  if (rawImage !== undefined && rawImage !== null && rawImage !== '') {
    if (typeof rawImage !== 'string') {
      return { ok: false, status: 400, code: 'INVALID_IMAGE', error: 'Image payload must be a base64 data URL string.' };
    }

    const dataUrlMatch = rawImage.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=]+)$/);
    if (!dataUrlMatch) {
      return { ok: false, status: 400, code: 'INVALID_IMAGE_FORMAT', error: 'Image must be a valid base64 data URL.' };
    }

    const mimeType = dataUrlMatch[1].toLowerCase();
    const base64Data = dataUrlMatch[2];

    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return {
        ok: false,
        status: 415,
        code: 'UNSUPPORTED_IMAGE_MIME',
        error: 'Only PNG, JPEG, and WebP images are supported.',
      };
    }

    const decodedBytes = Buffer.from(base64Data, 'base64').byteLength;
    if (decodedBytes <= 0 || decodedBytes > MAX_DECODED_IMAGE_BYTES) {
      return {
        ok: false,
        status: 413,
        code: 'IMAGE_TOO_LARGE',
        error: 'Decoded image size exceeds the 4 MB limit.',
      };
    }

    validatedImage = {
      mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
      base64Data,
      byteLength: decodedBytes,
    };
  }

  return {
    ok: true,
    data: {
      prompt: safePrompt,
      mode,
      history: validatedHistory,
      image: validatedImage,
    },
  };
}

export function validateRoutineQuery(
  sheetIdRaw: unknown,
  sheetNameRaw: unknown,
  approvedSheetIds: Set<string>,
  approvedSheetNames: Set<string>
): { ok: true; sheetId: string; sheetName: string } | { ok: false; status: number; code: string; error: string } {
  if (typeof sheetIdRaw !== 'string' || typeof sheetNameRaw !== 'string') {
    return { ok: false, status: 400, code: 'MISSING_PARAMS', error: 'sheet_ID and sheetName are required.' };
  }

  const sheetId = sheetIdRaw.trim();
  const sheetName = sheetNameRaw.trim();

  if (!/^[a-zA-Z0-9_-]{10,128}$/.test(sheetId)) {
    return { ok: false, status: 400, code: 'INVALID_SHEET_ID', error: 'Invalid spreadsheet identifier.' };
  }

  if (!approvedSheetIds.has(sheetId)) {
    return { ok: false, status: 403, code: 'SHEET_NOT_APPROVED', error: 'Spreadsheet source is not in the approved list.' };
  }

  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(sheetName) || !approvedSheetNames.has(sheetName)) {
    return { ok: false, status: 400, code: 'INVALID_SHEET_NAME', error: 'Requested semester sheet is not supported.' };
  }

  return { ok: true, sheetId, sheetName };
}

export function validateStudentIdInput(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.trim();
  if (!/^[a-zA-Z0-9_-]{3,24}$/.test(clean)) return null;
  return clean;
}

const TOKEN_CACHE_TTL_MS = 10_000;
const tokenCache = new Map<string, { user: VerifiedAuthUser; expiresAt: number }>();

export interface VerifyFirebaseTokenOptions {
  skipCache?: boolean;
  fetchFn?: typeof fetch;
}

export async function verifyFirebaseIdToken(
  authorizationHeader: string | undefined,
  firebaseApiKey: string,
  optionsOrFetchFn: VerifyFirebaseTokenOptions | typeof fetch = {}
): Promise<VerifiedAuthUser | null> {
  if (!authorizationHeader || !authorizationHeader.startsWith('Bearer ')) {
    return null;
  }

  const options: VerifyFirebaseTokenOptions =
    typeof optionsOrFetchFn === 'function' ? { fetchFn: optionsOrFetchFn } : optionsOrFetchFn;
  const fetchFn = options.fetchFn || fetch;
  const skipCache = Boolean(options.skipCache);

  const token = authorizationHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => p.length === 0)) {
    return null;
  }

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const now = Date.now();
  if (!skipCache) {
    const cached = tokenCache.get(tokenHash);
    if (cached && cached.expiresAt > now) {
      return cached.user;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetchFn(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      tokenCache.delete(tokenHash);
      return null;
    }

    const data = (await response.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }>;
    };

    const userRecord = data.users?.[0];
    if (!userRecord || !userRecord.localId || userRecord.disabled) {
      tokenCache.delete(tokenHash);
      return null;
    }

    const verified: VerifiedAuthUser = {
      uid: userRecord.localId,
      email: userRecord.email || '',
      emailVerified: Boolean(userRecord.emailVerified),
    };

    if (!skipCache) {
      tokenCache.set(tokenHash, {
        user: verified,
        expiresAt: now + TOKEN_CACHE_TTL_MS,
      });
      if (tokenCache.size > 500) {
        const oldestKey = tokenCache.keys().next().value;
        if (oldestKey) tokenCache.delete(oldestKey);
      }
    }

    return verified;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
