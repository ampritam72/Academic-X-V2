import crypto from 'crypto';
import { promisify } from 'util';
import { describe, it, expect } from 'vitest';
import {
  DistributedRateLimiter,
  SlidingWindowRateLimiter,
  validateAiPayload,
  validateRoutineQuery,
  validateStudentIdInput,
  verifyFirebaseIdToken,
} from '../server/security';
import { isSafeHttpUrl } from '../src/components/SafeMarkdown';
import {
  normalizeSemester,
  normalizeSection,
  getDhakaNowParts,
  isValidSafeExternalUrl,
  isSafeChatMediaUrl,
  isSafeImageUrl,
  isValidStudentIdFormat,
} from '../src/utils/academicUtils';
import { encryptEmailForStudentLogin } from '../src/utils/studentLoginCrypto';
import { formatAuthErrorMessage } from '../src/utils/authErrors';
import { getEmbedPreviewUrl } from '../src/utils/questionBankUtils';

describe('Server Security & Rate Limiting', () => {
  it('enforces sliding window rate limits and computes retryAfterSeconds', () => {
    const limiter = new SlidingWindowRateLimiter(3, 60_000);
    const t0 = 1_700_000_000_000;

    expect(limiter.consume('user-1', t0).allowed).toBe(true);
    expect(limiter.consume('user-1', t0 + 100).allowed).toBe(true);
    expect(limiter.consume('user-1', t0 + 200).allowed).toBe(true);

    const blocked = limiter.consume('user-1', t0 + 300);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(59);

    // Separate identity stays unaffected
    expect(limiter.consume('user-2', t0 + 300).allowed).toBe(true);

    // Recovers after window elapses
    expect(limiter.consume('user-1', t0 + 60_001).allowed).toBe(true);
  });

  it('supports distributed Redis rate limiting and gracefully falls back locally', async () => {
    const origUrl = process.env.UPSTASH_REDIS_REST_URL;
    const origToken = process.env.UPSTASH_REDIS_REST_TOKEN;
    try {
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;

      const localFallback = new DistributedRateLimiter('test_ns', 2, 60_000);
      expect((await localFallback.consume('u1', 1000)).allowed).toBe(true);
      expect((await localFallback.consume('u1', 1100)).allowed).toBe(true);
      expect((await localFallback.consume('u1', 1200)).allowed).toBe(false);

      process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.test';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
      let hitCount = 0;
      const mockFetch = (async () => {
        hitCount += 1;
        return new Response(
          JSON.stringify([{ result: hitCount }, { result: 45_000 }]),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }) as unknown as typeof fetch;

      const distributed = new DistributedRateLimiter('test_ns', 2, 60_000, 100, mockFetch);
      expect((await distributed.consume('u1', 2000)).allowed).toBe(true);
      expect((await distributed.consume('u1', 2100)).allowed).toBe(true);
      const denied = await distributed.consume('u1', 2200);
      expect(denied.allowed).toBe(false);
      expect(denied.retryAfterSeconds).toBe(45);
    } finally {
      if (origUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = origUrl;
      if (origToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = origToken;
    }
  });

  it('rejects disabled Firebase users even when skipCache is enabled', async () => {
    const fakeJwt = 'header.payload.signature';
    let calls = 0;
    const mockFetch = (async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          users: [
            {
              localId: 'uid-1',
              email: 'student@vu.edu',
              emailVerified: true,
              disabled: calls > 1,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const first = await verifyFirebaseIdToken(`Bearer ${fakeJwt}`, 'api-key', {
      fetchFn: mockFetch,
    });
    expect(first?.uid).toBe('uid-1');

    const second = await verifyFirebaseIdToken(`Bearer ${fakeJwt}`, 'api-key', {
      skipCache: true,
      fetchFn: mockFetch,
    });
    expect(second).toBeNull();
  });

  it('rejects empty, oversized, and unsupported-MIME AI payloads', () => {
    expect(validateAiPayload({}).ok).toBe(false);
    expect(validateAiPayload({ prompt: 'a'.repeat(26_000) })).toMatchObject({
      ok: false,
      status: 413,
      code: 'PROMPT_TOO_LONG',
    });

    // Reject SVG/HTML XSS payloads disguised as images
    const svgRes = validateAiPayload({
      prompt: 'Inspect',
      image: `data:image/svg+xml;base64,${Buffer.from('<svg onload=alert(1)/>').toString('base64')}`,
    });
    expect(svgRes).toMatchObject({ ok: false, status: 415, code: 'UNSUPPORTED_IMAGE_MIME' });

    // Reject >4MB decoded binary image
    const bigBase64 = Buffer.alloc(4 * 1024 * 1024 + 100).toString('base64');
    const bigRes = validateAiPayload({
      prompt: 'Analyze',
      image: `data:image/png;base64,${bigBase64}`,
    });
    expect(bigRes).toMatchObject({ ok: false, status: 413, code: 'IMAGE_TOO_LARGE' });
  });

  it('accepts valid AI prompts/images and truncates overly long prompts + caps history', () => {
    const tinyPng = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).toString('base64');
    const history = Array.from({ length: 25 }, (_, idx) => ({
      role: idx % 2 === 0 ? 'user' : 'model',
      parts: [{ text: `turn ${idx}` }],
    }));

    const res = validateAiPayload({
      prompt: 'x'.repeat(15_000),
      history,
      image: `data:image/png;base64,${tinyPng}`,
      mode: 'exam',
    });

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.prompt.length).toBeLessThan(12_100);
      expect(res.data.history).toHaveLength(20);
      expect(res.data.image?.mimeType).toBe('image/png');
      expect(res.data.mode).toBe('exam');
    }

    const badMode = validateAiPayload({ prompt: 'hello', mode: 'hack_mode' });
    expect(badMode).toMatchObject({ ok: false, status: 400, code: 'INVALID_AI_MODE' });
  });

  it('blocks SSRF against unapproved Google Sheets IDs or sheet names', () => {
    const approvedIds = new Set(['1Sdmr60rcZeBCa2ofswUr9mxIreIj71W9HYM1RRhvfMM']);
    const approvedSheets = new Set(['1st', '2nd', '7th', 'teachers']);

    expect(
      validateRoutineQuery('evilSheet123456789', '7th', approvedIds, approvedSheets)
    ).toMatchObject({ ok: false, status: 403, code: 'SHEET_NOT_APPROVED' });

    expect(
      validateRoutineQuery('1Sdmr60rcZeBCa2ofswUr9mxIreIj71W9HYM1RRhvfMM', '../../etc/passwd', approvedIds, approvedSheets)
    ).toMatchObject({ ok: false, status: 400, code: 'INVALID_SHEET_NAME' });

    expect(
      validateRoutineQuery('1Sdmr60rcZeBCa2ofswUr9mxIreIj71W9HYM1RRhvfMM', '7th', approvedIds, approvedSheets)
    ).toEqual({
      ok: true,
      sheetId: '1Sdmr60rcZeBCa2ofswUr9mxIreIj71W9HYM1RRhvfMM',
      sheetName: '7th',
    });
  });

  it('validates Student ID formats strictly', () => {
    expect(validateStudentIdInput('231311070')).toBe('231311070');
    expect(validateStudentIdInput('  231-311-049  ')).toBe('231-311-049');
    expect(validateStudentIdInput('../admin')).toBeNull();
    expect(validateStudentIdInput('a')).toBeNull();

    expect(isValidStudentIdFormat('231311070')).toBe(true);
    expect(isValidStudentIdFormat('231 311 070')).toBe(false);
    expect(isValidStudentIdFormat('ab')).toBe(false);
    expect(isValidStudentIdFormat('student@vu.edu')).toBe(false);
  });

  it('decrypts WebCrypto Student ID login envelopes identically on the Node server', async () => {
    const email = 'Student.VU@Example.com';
    const pass = 'StrongPass#2026';
    const envelope = await encryptEmailForStudentLogin(email, pass);

    expect(envelope.v).toBe(2);
    expect(envelope.salt).toHaveLength(24);
    expect(envelope.iv).toHaveLength(16);

    const salt = Buffer.from(envelope.salt, 'base64');
    const iv = Buffer.from(envelope.iv, 'base64');
    const rawCipher = Buffer.from(envelope.ciphertext, 'base64');

    const pbkdf2Async = promisify(crypto.pbkdf2);
    const derivedKey = await pbkdf2Async(pass, salt, 210_000, 32, 'sha256');
    const authTag = rawCipher.subarray(rawCipher.length - 16);
    const encryptedPayload = rawCipher.subarray(0, rawCipher.length - 16);

    const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encryptedPayload), decipher.final()])
      .toString('utf8')
      .trim()
      .toLowerCase();

    expect(decrypted).toBe('student.vu@example.com');
  });
});

describe('Markdown XSS & URL Sanitization + Academic Normalization', () => {
  it('blocks dangerous URL protocols in Markdown links and notice attachments', () => {
    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isSafeHttpUrl('vbscript:msgbox(1)')).toBe(false);
    expect(isSafeHttpUrl('https://vu.edu.bd/notices/1')).toBe(true);
    expect(isSafeHttpUrl('mailto:info@vu.edu.bd')).toBe(true);

    expect(isValidSafeExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isValidSafeExternalUrl('//evil.example/phish')).toBe(false);
    expect(isValidSafeExternalUrl('https://drive.google.com/file/d/123')).toBe(true);
    expect(isValidSafeExternalUrl('/assets/syllabus.pdf')).toBe(true);

    expect(isSafeImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
    expect(isSafeImageUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true);
    expect(isSafeImageUrl('https://example.com/banner.webp')).toBe(true);

    expect(isSafeChatMediaUrl('javascript:alert(1)', 'doc')).toBe(false);
    expect(isSafeChatMediaUrl('data:text/html;base64,PHNjcmlwdD4=', 'doc')).toBe(false);
    expect(isSafeChatMediaUrl('data:image/svg+xml;base64,PHN2Zz4=', 'image')).toBe(false);
    expect(isSafeChatMediaUrl('data:image/png;base64,iVBORw0KGgo=', 'image')).toBe(true);
    expect(isSafeChatMediaUrl('data:audio/webm;codecs=opus;base64,GkXf', 'audio')).toBe(true);
    expect(isSafeChatMediaUrl('data:application/pdf;base64,JVBERi0=', 'doc')).toBe(true);

    const blockedPreview = getEmbedPreviewUrl('javascript:alert(1)', 'pdf');
    expect(blockedPreview.src).toBe('');
    expect(blockedPreview.downloadUrl).toBe('');

    const httpPreview = getEmbedPreviewUrl('http://insecure.example/paper.pdf', 'pdf');
    expect(httpPreview.src).toBe('');

    const httpsPreview = getEmbedPreviewUrl('https://cdn.example.com/paper.pdf', 'pdf');
    expect(httpsPreview.mode).toBe('iframe');
    expect(httpsPreview.src).toBe('https://cdn.example.com/paper.pdf');
  });

  it('normalizes semester and section tokens consistently', () => {
    expect(normalizeSemester('7')).toBe('7th');
    expect(normalizeSemester('7th Semester')).toBe('7th');
    expect(normalizeSemester('1')).toBe('1st');
    expect(normalizeSemester('2')).toBe('2nd');
    expect(normalizeSemester('3')).toBe('3rd');

    expect(normalizeSection('b')).toBe('B');
    expect(normalizeSection('Sec A')).toBe('A');
    expect(normalizeSection('Section c')).toBe('C');
    expect(normalizeSection('Section g')).toBe('G');
  });

  it('formats Firebase Auth error codes cleanly without leaking raw SDK wrappers', () => {
    expect(formatAuthErrorMessage({ code: 'auth/popup-closed-by-user' }, 'google')).toMatch(
      /popup was closed/i
    );
    expect(formatAuthErrorMessage({ code: 'auth/popup-blocked' }, 'google')).toMatch(
      /popup was blocked/i
    );
    expect(formatAuthErrorMessage({ code: 'auth/invalid-credential' }, 'signin')).toMatch(
      /Email \/ Student ID/i
    );
    expect(formatAuthErrorMessage({ code: 'auth/email-already-in-use' }, 'register')).toMatch(
      /already exists/i
    );
    expect(
      formatAuthErrorMessage({ message: 'Firebase: Error (auth/too-many-requests).' }, 'reset')
    ).toMatch(/Too many attempts/i);
    expect(
      formatAuthErrorMessage(
        { message: 'Firebase: Error (auth/custom-problem). Custom details here.' },
        'signin'
      )
    ).toBe('Custom details here.');
  });

  it('calculates Asia/Dhaka date & tomorrow boundaries accurately at UTC midnight', () => {
    // 2026-04-10T20:30:00Z is already 2026-04-11 02:30:00 in Asia/Dhaka (+06:00)
    const utcEvening = new Date('2026-04-10T20:30:00Z');
    const parts = getDhakaNowParts(utcEvening);
    expect(parts.dateStr).toBe('2026-04-11');
    expect(parts.tomorrowStr).toBe('2026-04-12');
    expect(parts.hours).toBe(2);
    expect(parts.minutes).toBe(30);
    expect(parts.weekday).toBe('Sat');
  });
});
