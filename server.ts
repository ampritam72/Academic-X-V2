import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import { promisify } from 'util';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import firebaseConfig from './firebase-applet-config.json';
import {
  DistributedRateLimiter,
  VerifiedAuthUser,
  validateAiPayload,
  validateRoutineQuery,
  validateStudentIdInput,
  verifyFirebaseIdToken,
  type ValidatedAiPayload,
} from './server/security.ts';
import {
  buildOpenAiMessages,
  buildProviderPlan,
  createThinkTagFilter,
  estimatePayloadChars,
  getModeGenerationConfig,
  optimizeAiPayload,
  stripThinkBlocks,
  type AiProviderId,
  type ProviderCredentials,
} from './server/aiRouter.ts';
import {
  APIFY_ACTOR_ID,
  AUTO_FB_SYNC_COOLDOWN_MS,
  DELTA_FB_POSTS_LIMIT,
  INITIAL_FB_POSTS_LIMIT,
  MANUAL_FB_SYNC_COOLDOWN_MS,
  formatUtcDateYmd,
  isAllowedFbImageProxyHost,
  mapApifyItemToFbPost,
  matchApifyItemToClub,
  validateFbSyncRequest,
  type NormalizedFbPost,
  type SyncClubRequestItem,
} from './server/fbSync.ts';

dotenv.config();

interface RequestWithContext extends Request {
  requestId?: string;
  authUser?: VerifiedAuthUser;
}

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_WEB_API_KEY = firebaseConfig.apiKey;
const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;

// Cooldown caches so invalid (401/403, 5 min) or rate-limited (429, 60s) keys don't delay every chat turn
const INVALID_KEY_COOLDOWN_MS = 5 * 60 * 1000;
const RATE_LIMITED_KEY_COOLDOWN_MS = 60 * 1000;
const AI_RESPONSE_CACHE_TTL_MS = 15 * 60 * 1000;
const AI_RESPONSE_CACHE_MAX = 200;
const invalidKeyCache = new Map<string, number>();
const rateLimitedModelCache = new Map<string, number>();
const aiResponseCache = new Map<string, { text: string; expiresAt: number }>();

function getCachedAiResponse(cacheKey: string | null): string | null {
  if (!cacheKey) return null;
  const entry = aiResponseCache.get(cacheKey);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    aiResponseCache.delete(cacheKey);
    return null;
  }
  return entry.text;
}

function setCachedAiResponse(cacheKey: string | null, text: string): void {
  if (!cacheKey || !text || text.length > 6000) return;
  if (aiResponseCache.size >= AI_RESPONSE_CACHE_MAX) {
    const oldestKey = aiResponseCache.keys().next().value;
    if (oldestKey) aiResponseCache.delete(oldestKey);
  }
  aiResponseCache.set(cacheKey, {
    text,
    expiresAt: Date.now() + AI_RESPONSE_CACHE_TTL_MS,
  });
}

function getKeyFingerprint(provider: AiProviderId, apiKey: string): string {
  return crypto.createHash('sha256').update(`${provider}:${apiKey}`).digest('hex');
}

function getModelCooldownKey(provider: AiProviderId, model: string, apiKey: string): string {
  return crypto.createHash('sha256').update(`${provider}:${model}:${apiKey}`).digest('hex');
}

function isProviderKeyCoolingDown(provider: AiProviderId, apiKey: string): boolean {
  const fp = getKeyFingerprint(provider, apiKey);
  const until = invalidKeyCache.get(fp);
  if (!until) return false;
  if (Date.now() > until) {
    invalidKeyCache.delete(fp);
    return false;
  }
  return true;
}

function markProviderKeyInvalid(provider: AiProviderId, apiKey: string): void {
  const fp = getKeyFingerprint(provider, apiKey);
  invalidKeyCache.set(fp, Date.now() + INVALID_KEY_COOLDOWN_MS);
}

function isModelKeyRateLimited(provider: AiProviderId, model: string, apiKey: string): boolean {
  const key = getModelCooldownKey(provider, model, apiKey);
  const until = rateLimitedModelCache.get(key);
  if (!until) return false;
  if (Date.now() > until) {
    rateLimitedModelCache.delete(key);
    return false;
  }
  return true;
}

function markModelKeyRateLimited(provider: AiProviderId, model: string, apiKey: string): void {
  const key = getModelCooldownKey(provider, model, apiKey);
  rateLimitedModelCache.set(key, Date.now() + RATE_LIMITED_KEY_COOLDOWN_MS);
}

function getAiProviderCredentials(): ProviderCredentials {
  return {
    groqKey: (process.env.GROQ_API_KEY || '').trim(),
    geminiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiKey2: (process.env.GEMINI_API_KEY_2 || '').trim(),
    geminiKeyX: (process.env.GEMINI_API_KEY_X || '').trim(),
  };
}

function getConfiguredGeminiKeyCount(creds: ProviderCredentials): number {
  return new Set(
    [creds.geminiKey, creds.geminiKey2 || '', creds.geminiKeyX || ''].map((k) => k.trim()).filter(Boolean)
  ).size;
}

function buildGeminiInteractionInput(payload: ValidatedAiPayload): any {
  const userBlocks: any[] = [];
  if (payload.image) {
    userBlocks.push({
      type: 'image',
      mime_type: payload.image.mimeType,
      data: payload.image.base64Data,
    });
  }
  userBlocks.push({
    type: 'text',
    text:
      payload.prompt ||
      'Analyze this image thoroughly and explain every important concept, formula, or text shown.',
  });

  if (payload.history.length === 0) {
    return payload.image ? userBlocks : userBlocks[0].text;
  }

  const turns: any[] = payload.history.map((m) => ({
    type: m.role === 'model' ? 'model_output' : 'user_input',
    content: [{ type: 'text', text: m.parts[0]?.text || '' }],
  }));
  turns.push({
    type: 'user_input',
    content: userBlocks,
  });
  return turns;
}

const DEFAULT_ROUTINE_SHEET_ID = '1Sdmr60rcZeBCa2ofswUr9mxIreIj71W9HYM1RRhvfMM';
const APPROVED_ROUTINE_SHEET_IDS = new Set([DEFAULT_ROUTINE_SHEET_ID]);
const APPROVED_SHEET_NAMES = new Set([
  '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', 'teachers',
]);

const aiUserLimiter = new DistributedRateLimiter('ai_user', 20, 5 * 60 * 1000);
const aiIpLimiter = new DistributedRateLimiter('ai_ip', 35, 5 * 60 * 1000);
const routineLimiter = new DistributedRateLimiter('routine', 60, 5 * 60 * 1000);
const studentLoginIpLimiter = new DistributedRateLimiter('login_ip', 10, 5 * 60 * 1000);
const studentLoginIdLimiter = new DistributedRateLimiter('login_id', 6, 5 * 60 * 1000);
const fbSyncUserLimiter = new DistributedRateLimiter('fb_sync', 10, 15 * 60 * 1000);
const fbSyncClubLimiter = new DistributedRateLimiter('fb_sync_club', 2, 15 * 60 * 1000);
const fbImageProxyLimiter = new DistributedRateLimiter('fb_img', 120, 60 * 1000);
const fbSyncCooldownByClub = new Map<string, number>();

function getClientIp(req: Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}



function logEvent(level: 'info' | 'warn' | 'error', event: string, meta: Record<string, unknown>) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...meta,
  };
  if (level === 'error') {
    console.error(JSON.stringify(payload));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(payload));
  } else {
    console.log(JSON.stringify(payload));
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
  parentSignal?: AbortSignal
): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('UPSTREAM_TIMEOUT')), timeoutMs);
  const onParentAbort = () => controller.abort(parentSignal?.reason || new Error('CLIENT_ABORTED'));

  if (parentSignal) {
    if (parentSignal.aborted) {
      clearTimeout(timer);
      throw new Error('CLIENT_ABORTED');
    }
    parentSignal.addEventListener('abort', onParentAbort, { once: true });
  }

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    if (parentSignal) {
      parentSignal.removeEventListener('abort', onParentAbort);
    }
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  const startupCreds = getAiProviderCredentials();
  logEvent('info', 'server_config_checked', {
    nodeEnv: process.env.NODE_ENV || 'development',
    groqConfigured: Boolean(startupCreds.groqKey),
    geminiConfigured: Boolean(startupCreds.geminiKey),
    apifyConfigured: Boolean((process.env.APIFY_API_TOKEN || '').trim()),
    projectId: firebaseConfig.projectId,
  });

  // Standard HTTP security headers (omit X-Frame-Options so iframe preview remains functional)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(self), geolocation=()');
    next();
  });

  // Strict CORS allowlist for Capacitor native APK WebView origins on /api/*
  const CAPACITOR_ORIGINS = new Set([
    'https://localhost',
    'http://localhost',
    'capacitor://localhost',
  ]);
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
    if (CAPACITOR_ORIGINS.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Request-Id');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  // Request ID & structured API access log
  const REQUEST_ID_RE = /^[A-Za-z0-9._-]{1,64}$/;
  app.use((req: RequestWithContext, res: Response, next: NextFunction) => {
    const rawReqId = typeof req.headers['x-request-id'] === 'string' ? req.headers['x-request-id'].trim() : '';
    const reqId = REQUEST_ID_RE.test(rawReqId) ? rawReqId : crypto.randomUUID();
    req.requestId = reqId;
    res.setHeader('X-Request-Id', reqId);

    const start = Date.now();
    res.on('finish', () => {
      if (req.path.startsWith('/api/')) {
        logEvent('info', 'api_request', {
          requestId: reqId,
          method: req.method,
          path: req.path,
          status: res.statusCode,
          durationMs: Date.now() - start,
          uid: req.authUser?.uid || null,
        });
      }
    });
    next();
  });

  // Strict JSON payload size (6 MB covers up to 4 MB binary image base64-encoded + prompt)
  app.use(express.json({ limit: '6mb' }));

  // Health Endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    const creds = getAiProviderCredentials();
    const groqConfigured = Boolean(creds.groqKey);
    const geminiKeyCount = getConfiguredGeminiKeyCount(creds);
    const geminiConfigured = geminiKeyCount > 0;
    const apifyConfigured = Boolean((process.env.APIFY_API_TOKEN || '').trim());
    const redisConfigured = Boolean(
      (process.env.UPSTASH_REDIS_REST_URL || '').trim() &&
        (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim()
    );
    res.json({
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      environment: process.env.NODE_ENV || 'development',
      services: {
        aiConfigured: groqConfigured || geminiConfigured,
        groqConfigured,
        geminiConfigured,
        geminiKeyCount,
        apifyConfigured,
        redisConfigured,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Student ID Password Login (zero-PII encrypted envelope + Firebase Auth verification)
  app.post('/api/auth/student-login', async (req: RequestWithContext, res: Response) => {
    const requestId = req.requestId || 'unknown';
    const ip = getClientIp(req);

    const ipRate = await studentLoginIpLimiter.consume(ip);
    if (!ipRate.allowed) {
      res.setHeader('Retry-After', String(ipRate.retryAfterSeconds));
      return res.status(429).json({
        code: 'LOGIN_RATE_LIMITED',
        error: 'Too many login attempts. Please wait a few minutes and try again.',
        requestId,
      });
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const studentId = validateStudentIdInput(body.studentId);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!studentId || !password || password.length > 128) {
      return res.status(400).json({
        code: 'INVALID_LOGIN_INPUT',
        error: 'Valid Student ID and password are required.',
        requestId,
      });
    }

    const idRate = await studentLoginIdLimiter.consume(studentId.toLowerCase());
    if (!idRate.allowed) {
      res.setHeader('Retry-After', String(idRate.retryAfterSeconds));
      return res.status(429).json({
        code: 'LOGIN_RATE_LIMITED',
        error: 'Too many attempts for this Student ID. Please wait a few minutes.',
        requestId,
      });
    }

    const genericUnauthorized = () =>
      res.status(401).json({
        code: 'INVALID_CREDENTIALS',
        error:
          'Invalid Student ID or password. If this is your first time using Student ID login, sign in once with your registered Email to activate it.',
        requestId,
      });

    try {
      const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        firebaseConfig.projectId
      )}/databases/${encodeURIComponent(
        firebaseConfig.firestoreDatabaseId
      )}/documents/studentIdLogins/${encodeURIComponent(studentId)}`;

      const docResp = await fetchWithTimeout(firestoreUrl, { method: 'GET' }, 8000);
      if (!docResp.ok) {
        return genericUnauthorized();
      }

      const docJson = (await docResp.json()) as {
        fields?: {
          v?: { integerValue?: string };
          salt?: { stringValue?: string };
          iv?: { stringValue?: string };
          ciphertext?: { stringValue?: string };
        };
      };

      const version = Number(docJson.fields?.v?.integerValue || '1');
      if (version !== 1 && version !== 2) {
        return genericUnauthorized();
      }
      const saltB64 = docJson.fields?.salt?.stringValue || '';
      const ivB64 = docJson.fields?.iv?.stringValue || '';
      const cipherB64 = docJson.fields?.ciphertext?.stringValue || '';
      if (!saltB64 || !ivB64 || !cipherB64) {
        return genericUnauthorized();
      }

      const salt = Buffer.from(saltB64, 'base64');
      const iv = Buffer.from(ivB64, 'base64');
      const rawCipher = Buffer.from(cipherB64, 'base64');
      if (salt.length !== 16 || iv.length !== 12 || rawCipher.length <= 16) {
        return genericUnauthorized();
      }

      const iterations = version === 2 ? 210_000 : 100_000;
      const pbkdf2Async = promisify(crypto.pbkdf2);
      const derivedKey = await pbkdf2Async(password, salt, iterations, 32, 'sha256');
      const authTag = rawCipher.subarray(rawCipher.length - 16);
      const encryptedPayload = rawCipher.subarray(0, rawCipher.length - 16);

      let decryptedEmail = '';
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', derivedKey, iv);
        decipher.setAuthTag(authTag);
        decryptedEmail = Buffer.concat([
          decipher.update(encryptedPayload),
          decipher.final(),
        ])
          .toString('utf8')
          .trim()
          .toLowerCase();
      } catch {
        return genericUnauthorized();
      }

      if (!decryptedEmail || !decryptedEmail.includes('@')) {
        return genericUnauthorized();
      }

      // Confirm credentials directly against Firebase Auth before returning email
      const verifyResp = await fetchWithTimeout(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(
          FIREBASE_WEB_API_KEY
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: decryptedEmail,
            password,
            returnSecureToken: false,
          }),
        },
        8000
      );

      if (!verifyResp.ok) {
        return genericUnauthorized();
      }

      return res.json({ ok: true, email: decryptedEmail });
    } catch (err: any) {
      logEvent('error', 'student_login_failed', {
        requestId,
        message: err?.message || 'unknown',
      });
      return res.status(502).json({
        code: 'STUDENT_LOGIN_UNAVAILABLE',
        error: 'Could not verify Student ID right now. Please sign in with your Email or Google.',
        requestId,
      });
    }
  });

  // Protected AI Endpoint (Firebase ID token + rate limiting + Groq & Gemini router)
  app.post('/api/ai', async (req: RequestWithContext, res: Response) => {
    const requestId = req.requestId || 'unknown';
    const ip = getClientIp(req);

    const authUser = await verifyFirebaseIdToken(req.headers.authorization, FIREBASE_WEB_API_KEY);
    if (!authUser) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        error: 'Authentication is required to use AI study tools.',
        requestId,
      });
    }
    req.authUser = authUser;

    const [userLimit, ipLimit] = await Promise.all([
      aiUserLimiter.consume(authUser.uid),
      aiIpLimiter.consume(ip),
    ]);
    if (!userLimit.allowed || !ipLimit.allowed) {
      const retryAfter = Math.max(userLimit.retryAfterSeconds, ipLimit.retryAfterSeconds);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        code: 'AI_RATE_LIMITED',
        error: 'AI request quota reached temporarily. Please wait a short moment before retrying.',
        requestId,
      });
    }

    const validation = validateAiPayload(req.body);
    if ('error' in validation) {
      return res.status(validation.status).json({
        code: validation.code,
        error: validation.error,
        requestId,
      });
    }

    const optimized = optimizeAiPayload(validation.data);
    const { payload, complexity, cacheKey, savedChars } = optimized;
    const cachedText = getCachedAiResponse(cacheKey);
    if (cachedText) {
      logEvent('info', 'ai_response_cache_hit', {
        requestId,
        mode: payload.mode,
        complexity,
        savedChars,
        outputChars: cachedText.length,
      });
      return res.json({ text: cachedText });
    }

    const creds = getAiProviderCredentials();
    const hasAnyGeminiKey = getConfiguredGeminiKeyCount(creds) > 0;
    if (!creds.groqKey && !hasAnyGeminiKey) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error: 'AI service credentials are not configured on the server.',
        requestId,
      });
    }

    const plan = buildProviderPlan(payload, creds, complexity);
    if (plan.length === 0) {
      return res.status(503).json({
        code: 'AI_VISION_UNAVAILABLE',
        error: payload.image
          ? 'Image analysis requires Gemini or Groq to be configured on the server.'
          : 'No suitable AI provider is configured for this request.',
        requestId,
      });
    }

    const modeConfig = getModeGenerationConfig(payload.mode, complexity);
    const messages = buildOpenAiMessages(payload, modeConfig.systemInstruction);
    const requestStartedAt = Date.now();
    const payloadChars = estimatePayloadChars(payload);

    const requestAbortController = new AbortController();
    const timeoutTimer = setTimeout(() => {
      requestAbortController.abort(new Error('AI_TIMEOUT'));
    }, 35000);
    const onClose = () => requestAbortController.abort(new Error('CLIENT_DISCONNECTED'));
    res.on('close', onClose);

    try {
      const failedAuthKeys = new Set<string>();
      const geminiClients = new Map<string, GoogleGenAI>();
      const geminiInput = hasAnyGeminiKey ? buildGeminiInteractionInput(payload) : null;

      for (const attempt of plan) {
        if (requestAbortController.signal.aborted) break;
        const attemptFp = getKeyFingerprint(attempt.provider, attempt.apiKey);
        if (failedAuthKeys.has(attemptFp)) continue;
        if (isProviderKeyCoolingDown(attempt.provider, attempt.apiKey)) {
          failedAuthKeys.add(attemptFp);
          continue;
        }
        if (isModelKeyRateLimited(attempt.provider, attempt.model, attempt.apiKey)) {
          continue;
        }

        if (attempt.provider === 'gemini') {
          try {
            let geminiClient = geminiClients.get(attemptFp);
            if (!geminiClient) {
              geminiClient = new GoogleGenAI({
                apiKey: attempt.apiKey,
                httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
              });
              geminiClients.set(attemptFp, geminiClient);
            }
            const modelName = attempt.model || GEMINI_MODELS[0];
            const generationConfig =
              modelName === 'gemini-4-hydrogen'
                ? { thinking_level: payload.mode === 'exam' || payload.mode === 'code' ? ('medium' as const) : ('low' as const) }
                : undefined;
            const interaction = await geminiClient.interactions.create(
              {
                model: modelName,
                input: geminiInput,
                system_instruction: modeConfig.systemInstruction,
                ...(generationConfig ? { generation_config: generationConfig } : {}),
                store: false,
              },
              { signal: requestAbortController.signal }
            );
            if (requestAbortController.signal.aborted) break;
            const cleanText = stripThinkBlocks(interaction.output_text || '');
            if (cleanText) {
              setCachedAiResponse(cacheKey, cleanText);
              logEvent('info', 'ai_response_completed', {
                requestId,
                provider: 'gemini',
                model: modelName,
                mode: payload.mode,
                complexity,
                savedChars,
                historyTurns: payload.history.length,
                totalMs: Date.now() - requestStartedAt,
                payloadChars,
                outputChars: cleanText.length,
              });
              return res.json({ text: cleanText });
            }
          } catch (geminiErr: any) {
            if (requestAbortController.signal.aborted) {
              throw geminiErr;
            }
            const status = Number(geminiErr?.status || 0);
            if (status === 401 || status === 403) {
              failedAuthKeys.add(attemptFp);
              markProviderKeyInvalid('gemini', attempt.apiKey);
            } else if (status === 429) {
              markModelKeyRateLimited('gemini', attempt.model, attempt.apiKey);
            }
            logEvent('warn', 'ai_gemini_attempt_failed', {
              requestId,
              model: attempt.model,
              status,
              reason: geminiErr?.message || 'gemini_failed',
            });
          }
          continue;
        }

        try {
          const upstreamResp = await fetchWithTimeout(
            attempt.endpoint,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${attempt.apiKey}`,
                ...attempt.headers,
              },
              body: JSON.stringify({
                model: attempt.model,
                messages,
                temperature: modeConfig.temperature,
                max_tokens: modeConfig.maxTokens,
              }),
            },
            18000,
            requestAbortController.signal
          );

          if (!upstreamResp.ok) {
            if (upstreamResp.status === 401 || upstreamResp.status === 403) {
              failedAuthKeys.add(attemptFp);
              markProviderKeyInvalid(attempt.provider, attempt.apiKey);
            } else if (upstreamResp.status === 429) {
              markModelKeyRateLimited(attempt.provider, attempt.model, attempt.apiKey);
            }
            logEvent('warn', 'ai_provider_attempt_failed', {
              requestId,
              provider: attempt.provider,
              model: attempt.model,
              status: upstreamResp.status,
            });
            continue;
          }

          const data = (await upstreamResp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const rawText = data.choices?.[0]?.message?.content || '';
          const cleanText = stripThinkBlocks(rawText);
          if (cleanText) {
            setCachedAiResponse(cacheKey, cleanText);
            logEvent('info', 'ai_response_completed', {
              requestId,
              provider: attempt.provider,
              model: attempt.model,
              mode: payload.mode,
              complexity,
              savedChars,
              historyTurns: payload.history.length,
              totalMs: Date.now() - requestStartedAt,
              payloadChars,
              outputChars: cleanText.length,
            });
            return res.json({ text: cleanText });
          }
        } catch (attemptErr: any) {
          if (requestAbortController.signal.aborted) {
            throw attemptErr;
          }
          logEvent('warn', 'ai_provider_attempt_error', {
            requestId,
            provider: attempt.provider,
            model: attempt.model,
            reason: attemptErr?.message || 'request_failed',
          });
        }
      }

      return res.status(502).json({
        code: 'AI_PROVIDER_ERROR',
        error: 'Xyra AI is temporarily busy across Gemini & Groq. Please try again in a moment.',
        requestId,
      });
    } catch (err: any) {
      if (res.headersSent || res.writableEnded) return;
      const isTimeout = err?.message === 'AI_TIMEOUT' || err?.message === 'UPSTREAM_TIMEOUT';
      logEvent('error', 'ai_proxy_exception', {
        requestId,
        isTimeout,
        message: err?.message || 'unknown',
      });
      return res.status(isTimeout ? 504 : 502).json({
        code: isTimeout ? 'AI_TIMEOUT' : 'AI_PROXY_ERROR',
        error: isTimeout
          ? 'The AI request timed out. Please try a shorter prompt.'
          : 'Failed to generate AI response.',
        requestId,
      });
    } finally {
      clearTimeout(timeoutTimer);
      res.off('close', onClose);
    }
  });

  // Streaming SSE AI Endpoint (Groq & Gemini with live stages & <think> filtering)
  app.post('/api/ai/stream', async (req: RequestWithContext, res: Response) => {
    const requestId = req.requestId || 'unknown';
    const ip = getClientIp(req);

    const authUser = await verifyFirebaseIdToken(req.headers.authorization, FIREBASE_WEB_API_KEY);
    if (!authUser) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        error: 'Authentication is required to use AI study tools.',
        requestId,
      });
    }
    req.authUser = authUser;

    const [userLimit, ipLimit] = await Promise.all([
      aiUserLimiter.consume(authUser.uid),
      aiIpLimiter.consume(ip),
    ]);
    if (!userLimit.allowed || !ipLimit.allowed) {
      const retryAfter = Math.max(userLimit.retryAfterSeconds, ipLimit.retryAfterSeconds);
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        code: 'AI_RATE_LIMITED',
        error: 'AI request quota reached temporarily. Please wait a short moment before retrying.',
        requestId,
      });
    }

    const validation = validateAiPayload(req.body);
    if ('error' in validation) {
      return res.status(validation.status).json({
        code: validation.code,
        error: validation.error,
        requestId,
      });
    }

    const optimized = optimizeAiPayload(validation.data);
    const { payload, complexity, cacheKey, savedChars } = optimized;
    const creds = getAiProviderCredentials();
    const hasAnyGeminiKey = getConfiguredGeminiKeyCount(creds) > 0;
    if (!creds.groqKey && !hasAnyGeminiKey) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error: 'AI service credentials are not configured on the server.',
        requestId,
      });
    }

    const plan = buildProviderPlan(payload, creds, complexity);
    if (plan.length === 0) {
      return res.status(503).json({
        code: 'AI_VISION_UNAVAILABLE',
        error: payload.image
          ? 'Image analysis requires Gemini or Groq to be configured on the server.'
          : 'No suitable AI provider is configured for this request.',
        requestId,
      });
    }

    const modeConfig = getModeGenerationConfig(payload.mode, complexity);
    const messages = buildOpenAiMessages(payload, modeConfig.systemInstruction);
    const streamStartedAt = Date.now();
    const payloadChars = estimatePayloadChars(payload);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    // Instant zero-token reply when exact standalone question is cached
    const cachedStreamText = getCachedAiResponse(cacheKey);
    if (cachedStreamText) {
      res.write(`data: ${JSON.stringify({ stage: 'writing' })}\n\n`);
      res.write(`data: ${JSON.stringify({ delta: cachedStreamText })}\n\n`);
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      logEvent('info', 'ai_stream_cache_hit', {
        requestId,
        mode: payload.mode,
        complexity,
        savedChars,
        totalMs: Date.now() - streamStartedAt,
        outputChars: cachedStreamText.length,
      });
      return res.end();
    }

    const requestAbortController = new AbortController();
    const timeoutTimer = setTimeout(() => {
      requestAbortController.abort(new Error('AI_TIMEOUT'));
    }, 65000);
    const onClose = () => requestAbortController.abort(new Error('CLIENT_DISCONNECTED'));
    res.on('close', onClose);

    const sendEvent = (eventPayload: Record<string, unknown>) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`data: ${JSON.stringify(eventPayload)}\n\n`);
    };

    try {
      let emittedChars = 0;
      let ttftMs = 0;
      let lastStage = '';
      const emitStage = (stage: 'analyzing' | 'reading_image' | 'reasoning' | 'writing') => {
        if (lastStage === stage) return;
        lastStage = stage;
        sendEvent({ stage });
      };

      emitStage(payload.image ? 'reading_image' : 'analyzing');

      const failedAuthKeys = new Set<string>();
      const geminiClients = new Map<string, GoogleGenAI>();
      const geminiInput = hasAnyGeminiKey ? buildGeminiInteractionInput(payload) : null;

      for (let i = 0; i < plan.length; i += 1) {
        const attempt = plan[i];
        if (requestAbortController.signal.aborted) break;
        const attemptFp = getKeyFingerprint(attempt.provider, attempt.apiKey);
        if (failedAuthKeys.has(attemptFp)) continue;
        if (isProviderKeyCoolingDown(attempt.provider, attempt.apiKey)) {
          failedAuthKeys.add(attemptFp);
          continue;
        }
        if (isModelKeyRateLimited(attempt.provider, attempt.model, attempt.apiKey)) {
          continue;
        }

        if (i > 0) {
          emitStage('reasoning');
        }

        if (attempt.provider === 'gemini') {
          try {
            let geminiClient = geminiClients.get(attemptFp);
            if (!geminiClient) {
              geminiClient = new GoogleGenAI({
                apiKey: attempt.apiKey,
                httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
              });
              geminiClients.set(attemptFp, geminiClient);
            }
            const modelName = attempt.model || GEMINI_MODELS[0];
            const generationConfig =
              modelName === 'gemini-4-hydrogen'
                ? { thinking_level: payload.mode === 'exam' || payload.mode === 'code' ? ('medium' as const) : ('low' as const) }
                : undefined;
            const stream = await geminiClient.interactions.create(
              {
                model: modelName,
                input: geminiInput,
                system_instruction: modeConfig.systemInstruction,
                ...(generationConfig ? { generation_config: generationConfig } : {}),
                stream: true,
                store: false,
              },
              { signal: requestAbortController.signal }
            );

            let geminiAccumulated = '';
            for await (const event of stream) {
              if (requestAbortController.signal.aborted) break;
              if (event.event_type === 'step.delta') {
                if (
                  (event.delta?.type === 'thought_summary' ||
                    event.delta?.type === 'thought_signature') &&
                  emittedChars === 0
                ) {
                  emitStage('reasoning');
                } else if (event.delta?.type === 'text' && event.delta.text) {
                  if (emittedChars === 0) {
                    ttftMs = Date.now() - streamStartedAt;
                    emitStage('writing');
                  }
                  emittedChars += event.delta.text.length;
                  if (cacheKey) geminiAccumulated += event.delta.text;
                  sendEvent({ delta: event.delta.text });
                }
              }
            }

            if (requestAbortController.signal.aborted) break;

            if (emittedChars > 0) {
              if (cacheKey && geminiAccumulated.trim()) {
                setCachedAiResponse(cacheKey, geminiAccumulated.trim());
              }
              logEvent('info', 'ai_stream_completed', {
                requestId,
                provider: 'gemini',
                model: modelName,
                mode: payload.mode,
                complexity,
                savedChars,
                historyTurns: payload.history.length,
                ttftMs,
                totalMs: Date.now() - streamStartedAt,
                payloadChars,
                outputChars: emittedChars,
              });
              sendEvent({ done: true });
              return res.end();
            }
          } catch (geminiErr: any) {
            if (requestAbortController.signal.aborted) break;
            if (emittedChars > 0) {
              sendEvent({ done: true });
              return res.end();
            }
            const status = Number(geminiErr?.status || 0);
            if (status === 401 || status === 403) {
              failedAuthKeys.add(attemptFp);
              markProviderKeyInvalid('gemini', attempt.apiKey);
            } else if (status === 429) {
              markModelKeyRateLimited('gemini', attempt.model, attempt.apiKey);
            }
            logEvent('warn', 'ai_stream_gemini_attempt_failed', {
              requestId,
              model: attempt.model,
              status,
              reason: geminiErr?.message || 'gemini_stream_failed',
            });
          }
          continue;
        }

        try {
          const upstreamResp = await fetchWithTimeout(
            attempt.endpoint,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${attempt.apiKey}`,
                ...attempt.headers,
              },
              body: JSON.stringify({
                model: attempt.model,
                messages,
                temperature: modeConfig.temperature,
                max_tokens: modeConfig.maxTokens,
                stream: true,
              }),
            },
            20000,
            requestAbortController.signal
          );

          if (!upstreamResp.ok || !upstreamResp.body) {
            if (upstreamResp.status === 401 || upstreamResp.status === 403) {
              failedAuthKeys.add(attemptFp);
              markProviderKeyInvalid(attempt.provider, attempt.apiKey);
            } else if (upstreamResp.status === 429) {
              markModelKeyRateLimited(attempt.provider, attempt.model, attempt.apiKey);
            }
            logEvent('warn', 'ai_stream_attempt_failed', {
              requestId,
              provider: attempt.provider,
              model: attempt.model,
              status: upstreamResp.status,
            });
            continue;
          }

          const reader = upstreamResp.body.getReader();
          const decoder = new TextDecoder();
          const thinkFilter = createThinkTagFilter();
          let buffer = '';
          let groqAccumulated = '';

          while (!requestAbortController.signal.aborted) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const jsonPart = line.slice(5).trim();
              if (!jsonPart || jsonPart === '[DONE]') continue;

              try {
                const parsed = JSON.parse(jsonPart) as {
                  choices?: Array<{
                    delta?: { content?: string; reasoning_content?: string; reasoning?: string };
                  }>;
                };
                const choiceDelta = parsed.choices?.[0]?.delta;
                if (!choiceDelta) continue;

                if (choiceDelta.reasoning_content || choiceDelta.reasoning) {
                  if (emittedChars === 0) emitStage('reasoning');
                }

                const rawDelta = choiceDelta.content || '';
                if (!rawDelta) continue;

                const filtered = thinkFilter.push(rawDelta);
                if (filtered.isReasoning && emittedChars === 0) {
                  emitStage('reasoning');
                }
                if (filtered.visible) {
                  if (emittedChars === 0) {
                    ttftMs = Date.now() - streamStartedAt;
                    emitStage('writing');
                  }
                  emittedChars += filtered.visible.length;
                  if (cacheKey) groqAccumulated += filtered.visible;
                  sendEvent({ delta: filtered.visible });
                }
              } catch {
                // ignore partial SSE JSON
              }
            }
          }

          const flushed = thinkFilter.flush();
          if (flushed && !requestAbortController.signal.aborted) {
            if (emittedChars === 0) {
              ttftMs = Date.now() - streamStartedAt;
              emitStage('writing');
            }
            emittedChars += flushed.length;
            if (cacheKey) groqAccumulated += flushed;
            sendEvent({ delta: flushed });
          }

          if (emittedChars > 0) {
            if (cacheKey && groqAccumulated.trim()) {
              setCachedAiResponse(cacheKey, groqAccumulated.trim());
            }
            logEvent('info', 'ai_stream_completed', {
              requestId,
              provider: attempt.provider,
              model: attempt.model,
              mode: payload.mode,
              complexity,
              savedChars,
              historyTurns: payload.history.length,
              ttftMs,
              totalMs: Date.now() - streamStartedAt,
              payloadChars,
              outputChars: emittedChars,
            });
            sendEvent({ done: true });
            return res.end();
          }

          logEvent('warn', 'ai_stream_empty_attempt', {
            requestId,
            provider: attempt.provider,
            model: attempt.model,
          });
        } catch (attemptErr: any) {
          if (requestAbortController.signal.aborted) {
            throw attemptErr;
          }
          if (emittedChars > 0) {
            sendEvent({ done: true });
            return res.end();
          }
          logEvent('warn', 'ai_stream_attempt_error', {
            requestId,
            provider: attempt.provider,
            model: attempt.model,
            reason: attemptErr?.message || 'stream_failed',
          });
        }
      }

      if (!requestAbortController.signal.aborted) {
        sendEvent({
          error: 'Xyra AI is temporarily busy right now. Please try again in a few seconds.',
        });
      }
      return res.end();
    } catch (err: any) {
      if (
        requestAbortController.signal.aborted &&
        err?.message !== 'AI_TIMEOUT' &&
        err?.message !== 'UPSTREAM_TIMEOUT'
      ) {
        if (!res.writableEnded) res.end();
        return;
      }
      const isTimeout = err?.message === 'AI_TIMEOUT' || err?.message === 'UPSTREAM_TIMEOUT';
      logEvent('error', 'ai_stream_proxy_exception', {
        requestId,
        isTimeout,
        message: err?.message || 'unknown',
      });
      sendEvent({
        error: isTimeout
          ? 'The AI request timed out. Please try a shorter prompt.'
          : 'Failed to generate AI response.',
      });
      if (!res.writableEnded) res.end();
    } finally {
      clearTimeout(timeoutTimer);
      res.off('close', onClose);
    }
  });

  // Secured Google Sheets Routine Proxy (strict SSRF allowlist + timeout + response validation)
  app.get('/api/routine', async (req: RequestWithContext, res: Response) => {
    const requestId = req.requestId || 'unknown';
    const ip = getClientIp(req);

    const rate = await routineLimiter.consume(ip);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        code: 'ROUTINE_RATE_LIMITED',
        error: 'Too many routine sync requests. Please wait a moment.',
        requestId,
      });
    }

    const validation = validateRoutineQuery(
      req.query.sheet_ID,
      req.query.sheetName,
      APPROVED_ROUTINE_SHEET_IDS,
      APPROVED_SHEET_NAMES
    );
    if ('error' in validation) {
      return res.status(validation.status).json({
        code: validation.code,
        error: validation.error,
        requestId,
      });
    }

    const url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
      validation.sheetId
    )}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(validation.sheetName)}`;

    try {
      const response = await fetchWithTimeout(url, { method: 'GET' }, 10000);
      if (!response.ok) {
        return res.status(502).json({
          code: 'ROUTINE_UPSTREAM_ERROR',
          error: `Routine source is temporarily unavailable (HTTP ${response.status}).`,
          requestId,
        });
      }

      const text = await response.text();
      if (!text.includes('google.visualization.Query.setResponse') || !text.includes('"table"')) {
        return res.status(502).json({
          code: 'INVALID_ROUTINE_FORMAT',
          error: 'Routine source returned an unexpected response format.',
          requestId,
        });
      }

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      return res.send(text);
    } catch (err: any) {
      const isTimeout = err?.message === 'UPSTREAM_TIMEOUT';
      logEvent('error', 'routine_fetch_failed', { requestId, isTimeout, message: err?.message });
      return res.status(isTimeout ? 504 : 502).json({
        code: isTimeout ? 'ROUTINE_TIMEOUT' : 'ROUTINE_FETCH_FAILED',
        error: isTimeout
          ? 'Routine sync timed out. Falling back to cached schedule if available.'
          : 'Unable to fetch live routine from university source.',
        requestId,
      });
    }
  });

  // Protected Apify Facebook Posts Sync Route (Admin / Club Leader only + 12h auto / 30m manual cooldown)
  app.post('/api/clubs/sync-fb', async (req: RequestWithContext, res: Response) => {
    const requestId = req.requestId || 'unknown';

    const authHeader = req.headers.authorization;
    const authUser = await verifyFirebaseIdToken(authHeader, FIREBASE_WEB_API_KEY, { skipCache: true });
    if (!authUser || !authHeader) {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        error: 'Authentication is required to sync club Facebook posts.',
        requestId,
      });
    }
    req.authUser = authUser;

    const rate = await fbSyncUserLimiter.consume(authUser.uid);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).json({
        code: 'FB_SYNC_RATE_LIMITED',
        error: 'Too many Facebook sync attempts. Please wait a few minutes.',
        requestId,
      });
    }

    const validation = validateFbSyncRequest(req.body);
    if ('error' in validation) {
      return res.status(validation.status).json({
        code: validation.code,
        error: validation.error,
        requestId,
      });
    }

    const { mode, clubs } = validation.data;

    // Verify caller is Admin or Club Leader of every requested club via Firestore REST using caller's own ID token
    const firestoreBase = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;
    const fsHeaders = { Authorization: authHeader };

    const readDoc = async (docPath: string): Promise<Record<string, any> | null> => {
      try {
        const r = await fetchWithTimeout(`${firestoreBase}/${docPath}`, { headers: fsHeaders }, 6000);
        if (!r.ok) return null;
        return (await r.json()) as Record<string, any>;
      } catch {
        return null;
      }
    };

    const getStringArrayField = (docJson: Record<string, any> | null, field: string): string[] => {
      const vals = docJson?.fields?.[field]?.arrayValue?.values;
      if (!Array.isArray(vals)) return [];
      return vals
        .map((v: any) => (typeof v?.stringValue === 'string' ? v.stringValue : ''))
        .filter(Boolean);
    };

    const [adminDoc, roleGrantDoc] = await Promise.all([
      readDoc(`admins/${encodeURIComponent(authUser.uid)}`),
      readDoc(`roleGrants/${encodeURIComponent(authUser.uid)}`),
    ]);

    const grantRoles = getStringArrayField(roleGrantDoc, 'roles');
    const verifiedEmail = (authUser.email || '').toLowerCase();
    const isBootstrapAdminEmail =
      authUser.emailVerified &&
      (verifiedEmail === 'abirmahmudpritam001@gmail.com' ||
        verifiedEmail === 'admin@academicx.tech');
    const isAdminCaller =
      isBootstrapAdminEmail || Boolean(adminDoc?.name) || grantRoles.includes('Admin');

    if (!isAdminCaller) {
      return res.status(403).json({
        code: 'FORBIDDEN',
        error: 'Only Admins can sync club Facebook posts.',
        requestId,
      });
    }

    const authorizedClubs = clubs;

    const apifyToken = (process.env.APIFY_API_TOKEN || '').trim();
    if (!apifyToken) {
      return res.status(503).json({
        code: 'APIFY_NOT_CONFIGURED',
        error: 'APIFY_API_TOKEN is not configured on the server yet.',
        requestId,
      });
    }

    const now = Date.now();
    const cooldownMs = mode === 'manual' ? MANUAL_FB_SYNC_COOLDOWN_MS : AUTO_FB_SYNC_COOLDOWN_MS;
    const eligibleClubs: SyncClubRequestItem[] = [];
    const skipped: Array<{ clubId: string; reason: 'cooldown'; nextSyncAtMs: number }> = [];

    for (const club of authorizedClubs) {
      const serverLastMs = fbSyncCooldownByClub.get(club.clubId) || 0;
      const effectiveLastMs = Math.max(club.lastSyncedAtMs || 0, serverLastMs);
      if (effectiveLastMs > 0 && now - effectiveLastMs < cooldownMs) {
        skipped.push({
          clubId: club.clubId,
          reason: 'cooldown',
          nextSyncAtMs: effectiveLastMs + cooldownMs,
        });
        continue;
      }
      const clubLimit = await fbSyncClubLimiter.consume(club.clubId, now);
      if (!clubLimit.allowed) {
        skipped.push({
          clubId: club.clubId,
          reason: 'cooldown',
          nextSyncAtMs: now + clubLimit.retryAfterSeconds * 1000,
        });
        continue;
      }
      eligibleClubs.push(club);
    }

    if (eligibleClubs.length === 0) {
      return res.json({
        ok: true,
        synced: {},
        skipped,
        message: 'All requested clubs are within their sync cooldown window.',
      });
    }

    // Reserve cooldown slots immediately to prevent concurrent double-billing
    for (const club of eligibleClubs) {
      fbSyncCooldownByClub.set(club.clubId, now);
    }

    // Split into initial-sync batch (10 posts) and delta-sync batch (3 posts newer than last post date)
    const initialClubs = eligibleClubs.filter((c) => !c.lastPostDate || c.lastSyncedAtMs === 0);
    const deltaClubs = eligibleClubs.filter((c) => c.lastPostDate && c.lastSyncedAtMs > 0);

    const runApifyBatch = async (
      batchClubs: SyncClubRequestItem[],
      resultsLimit: number,
      onlyPostsNewerThan?: string
    ): Promise<unknown[]> => {
      if (batchClubs.length === 0) return [];
      const payload: Record<string, unknown> = {
        startUrls: batchClubs.map((c) => ({ url: c.fbPageUrl })),
        resultsLimit,
      };
      if (onlyPostsNewerThan) {
        payload.onlyPostsNewerThan = onlyPostsNewerThan;
      }

      const apifyUrl = `https://api.apify.com/v2/acts/${APIFY_ACTOR_ID}/run-sync-get-dataset-items?timeout=90&memory=512`;
      const resp = await fetchWithTimeout(
        apifyUrl,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apifyToken}`,
          },
          body: JSON.stringify(payload),
        },
        95_000
      );

      if (!resp.ok) {
        const errText = await resp.text().catch(() => '');
        throw new Error(`APIFY_HTTP_${resp.status}:${errText.slice(0, 160)}`);
      }

      const data = await resp.json();
      return Array.isArray(data) ? data : [];
    };

    try {
      const oldestDeltaDate = deltaClubs
        .map((c) => c.lastPostDate)
        .sort()[0];

      const [initialItems, deltaItems] = await Promise.all([
        initialClubs.length > 0
          ? runApifyBatch(initialClubs, INITIAL_FB_POSTS_LIMIT)
          : Promise.resolve([]),
        deltaClubs.length > 0
          ? runApifyBatch(deltaClubs, DELTA_FB_POSTS_LIMIT, oldestDeltaDate || undefined)
          : Promise.resolve([]),
      ]);

      const syncedMap: Record<
        string,
        {
          posts: NormalizedFbPost[];
          lastSyncedAtMs: number;
          lastPostDate: string;
          lastPostMs: number;
          status: 'ok' | 'empty';
        }
      > = {};

      for (const club of eligibleClubs) {
        syncedMap[club.clubId] = {
          posts: [],
          lastSyncedAtMs: now,
          lastPostDate: club.lastPostDate,
          lastPostMs: 0,
          status: 'empty',
        };
      }

      const ingestItems = (rawItems: unknown[], batchClubs: SyncClubRequestItem[]) => {
        for (const rawItem of rawItems) {
          const matchedClub = matchApifyItemToClub(rawItem, batchClubs);
          if (!matchedClub) continue;
          const post = mapApifyItemToFbPost(rawItem, matchedClub);
          if (!post) continue;

          const entry = syncedMap[matchedClub.clubId];
          if (!entry) continue;
          if (!entry.posts.some((existing) => existing.id === post.id)) {
            entry.posts.push(post);
          }
          if (post.publishedAtMs > entry.lastPostMs) {
            entry.lastPostMs = post.publishedAtMs;
            entry.lastPostDate = formatUtcDateYmd(post.publishedAtMs);
          }
        }
      };

      ingestItems(initialItems, initialClubs);
      ingestItems(deltaItems, deltaClubs);

      for (const club of eligibleClubs) {
        const entry = syncedMap[club.clubId];
        entry.posts.sort((a, b) => b.publishedAtMs - a.publishedAtMs);
        entry.status = entry.posts.length > 0 ? 'ok' : 'empty';
      }

      logEvent('info', 'fb_sync_completed', {
        requestId,
        mode,
        uid: authUser.uid,
        syncedClubs: eligibleClubs.length,
        skippedClubs: skipped.length,
        totalPostsReturned: Object.values(syncedMap).reduce((sum, e) => sum + e.posts.length, 0),
      });

      return res.json({
        ok: true,
        synced: syncedMap,
        skipped,
      });
    } catch (err: any) {
      // Release cooldown locks on transient upstream failure so retry is possible
      for (const club of eligibleClubs) {
        const prev = club.lastSyncedAtMs || 0;
        if (prev > 0) fbSyncCooldownByClub.set(club.clubId, prev);
        else fbSyncCooldownByClub.delete(club.clubId);
      }
      const isTimeout = err?.message === 'UPSTREAM_TIMEOUT';
      logEvent('error', 'fb_sync_failed', {
        requestId,
        isTimeout,
        message: err?.message || 'unknown',
      });
      return res.status(isTimeout ? 504 : 502).json({
        code: isTimeout ? 'APIFY_TIMEOUT' : 'APIFY_ERROR',
        error: isTimeout
          ? 'Facebook sync timed out. Please try again in a moment.'
          : 'Could not sync Facebook posts from Apify right now.',
        requestId,
      });
    }
  });

  // SSRF-safe Facebook/Meta CDN image proxy (handles CORP same-origin / hotlink blocks on club feed media)
  app.get('/api/fb-image', async (req: RequestWithContext, res: Response) => {
    const ip = getClientIp(req);
    const rate = await fbImageProxyLimiter.consume(ip);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      return res.status(429).end();
    }

    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2000) {
      return res.status(400).end();
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).end();
    }

    if (parsed.protocol !== 'https:' || !isAllowedFbImageProxyHost(parsed.hostname)) {
      return res.status(403).end();
    }

    try {
      let currentUrl = parsed;
      let upstream: globalThis.Response | null = null;
      const MAX_REDIRECTS = 3;

      for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
        if (currentUrl.protocol !== 'https:' || !isAllowedFbImageProxyHost(currentUrl.hostname)) {
          return res.status(403).end();
        }
        const attempt = await fetchWithTimeout(
          currentUrl.toString(),
          {
            method: 'GET',
            redirect: 'manual',
            headers: {
              Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            },
          },
          8000
        );

        if (attempt.status >= 300 && attempt.status < 400) {
          const location = attempt.headers.get('location');
          if (!location || hop === MAX_REDIRECTS) {
            return res.status(502).end();
          }
          try {
            currentUrl = new URL(location, currentUrl);
          } catch {
            return res.status(502).end();
          }
          continue;
        }

        upstream = attempt;
        break;
      }

      if (!upstream) {
        return res.status(502).end();
      }

      if (!upstream.ok) {
        return res.status(upstream.status === 404 ? 404 : 502).end();
      }

      const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!contentType.startsWith('image/')) {
        return res.status(415).end();
      }

      const contentLength = Number(upstream.headers.get('content-length') || 0);
      const MAX_BYTES = 8 * 1024 * 1024;
      if (contentLength > MAX_BYTES) {
        return res.status(413).end();
      }

      if (!upstream.body) {
        return res.status(502).end();
      }

      const reader = upstream.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_BYTES) {
            await reader.cancel().catch(() => {});
            return res.status(413).end();
          }
          chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }

      if (totalBytes === 0) {
        return res.status(502).end();
      }

      const buf = Buffer.concat(chunks, totalBytes);

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(buf);
    } catch {
      return res.status(502).end();
    }
  });

  // Reject unmatched /api/* with JSON 404 before Vite SPA fallback
  app.all('/api/*', (req: RequestWithContext, res: Response) => {
    res.status(404).json({
      code: 'API_NOT_FOUND',
      error: `Endpoint ${req.method} ${req.path} does not exist.`,
      requestId: req.requestId || 'unknown',
    });
  });

  const httpServer = http.createServer(app);
  let viteServerInstance: Awaited<ReturnType<typeof createViteServer>> | null = null;

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    viteServerInstance = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        watch: { ignored: ['**/*'] },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req: Request, res: Response, next: NextFunction) => {
        try {
          const transformed = await viteServerInstance!.transformRequest('/@vite/client');
          if (!transformed?.code) return next();
          const safeCode = transformed.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket disabled via DISABLE_HMR=true */'
            )
            .replace(
              'ws.send(JSON.stringify(data));',
              'if (ws && ws.readyState === 1) { ws.send(JSON.stringify(data)); }'
            )
            .replace(
              'throw new Error("send was called before connect");',
              'return;'
            );
          res.status(200);
          res.setHeader('Content-Type', 'text/javascript');
          res.setHeader('Cache-Control', 'no-cache');
          return res.send(safeCode);
        } catch {
          return next();
        }
      });
    }

    app.use(viteServerInstance.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Centralized error handler (JSON body parse errors, payload-too-large, unexpected runtime faults)
  app.use((err: any, req: RequestWithContext, res: Response, _next: NextFunction) => {
    const requestId = req.requestId || 'unknown';
    if (res.headersSent) return;

    if (err?.type === 'entity.too.large' || err?.status === 413) {
      return res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Request payload exceeds the 6 MB maximum limit.',
        requestId,
      });
    }

    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({
        code: 'MALFORMED_JSON',
        error: 'Invalid JSON request body.',
        requestId,
      });
    }

    logEvent('error', 'unhandled_express_error', {
      requestId,
      path: req.path,
      message: err?.message || 'Internal error',
    });
    return res.status(500).json({
      code: 'INTERNAL_SERVER_ERROR',
      error: 'An unexpected server error occurred.',
      requestId,
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    logEvent('info', 'server_listening', { port: PORT });
  });

  const shutdown = async (signal: string) => {
    logEvent('info', 'server_shutting_down', { signal });
    try {
      if (viteServerInstance) {
        await viteServerInstance.close();
      }
      httpServer.close(() => {
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 3000).unref();
    } catch {
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer();
