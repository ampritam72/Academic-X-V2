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
  SlidingWindowRateLimiter,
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
  getModeGenerationConfig,
  stripThinkBlocks,
  type AiProviderId,
  type ProviderCredentials,
} from './server/aiRouter.ts';

dotenv.config();

interface RequestWithContext extends Request {
  requestId?: string;
  authUser?: VerifiedAuthUser;
}

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_WEB_API_KEY = firebaseConfig.apiKey;
// gemini-3.5-flash-lite responds in ~1s (vs 24-50s heavy thinking delay on gemini-4-hydrogen)
const GEMINI_SAFETY_MODELS = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;

// Cooldown cache (5 min) keyed by hash(provider:key) so invalid/expired keys don't delay every chat turn
const INVALID_KEY_COOLDOWN_MS = 5 * 60 * 1000;
const invalidKeyCache = new Map<string, number>();

function getKeyFingerprint(provider: AiProviderId, apiKey: string): string {
  return crypto.createHash('sha256').update(`${provider}:${apiKey}`).digest('hex');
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

function getAiProviderCredentials(): ProviderCredentials {
  return {
    cerebrasKey: (process.env.CEREBRAS_API_KEY || '').trim(),
    groqKey: (process.env.GROQ_API_KEY || '').trim(),
    openrouterKey: (process.env.OPENROUTER_API_KEY || '').trim(),
    appUrl: (process.env.APP_URL || '').trim(),
  };
}

function getGeminiSafetyKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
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

const aiUserLimiter = new SlidingWindowRateLimiter(20, 5 * 60 * 1000);
const aiIpLimiter = new SlidingWindowRateLimiter(35, 5 * 60 * 1000);
const routineLimiter = new SlidingWindowRateLimiter(60, 5 * 60 * 1000);
const studentLoginIpLimiter = new SlidingWindowRateLimiter(10, 5 * 60 * 1000);
const studentLoginIdLimiter = new SlidingWindowRateLimiter(6, 5 * 60 * 1000);

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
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
    cerebrasConfigured: Boolean(startupCreds.cerebrasKey),
    groqConfigured: Boolean(startupCreds.groqKey),
    openrouterConfigured: Boolean(startupCreds.openrouterKey),
    fallbackConfigured: Boolean(getGeminiSafetyKey()),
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
  app.use((req: RequestWithContext, res: Response, next: NextFunction) => {
    const reqId = (req.headers['x-request-id'] as string) || crypto.randomUUID();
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
    const fallbackConfigured = Boolean(getGeminiSafetyKey());
    res.json({
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      environment: process.env.NODE_ENV || 'development',
      services: {
        aiConfigured: Boolean(
          creds.cerebrasKey || creds.groqKey || creds.openrouterKey || fallbackConfigured
        ),
        cerebrasConfigured: Boolean(creds.cerebrasKey),
        groqConfigured: Boolean(creds.groqKey),
        openrouterConfigured: Boolean(creds.openrouterKey),
        fallbackConfigured,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // Student ID Password Login (zero-PII encrypted envelope + Firebase Auth verification)
  app.post('/api/auth/student-login', async (req: RequestWithContext, res: Response) => {
    const requestId = req.requestId || 'unknown';
    const ip = getClientIp(req);

    const ipRate = studentLoginIpLimiter.consume(ip);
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

    const idRate = studentLoginIdLimiter.consume(studentId.toLowerCase());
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
          salt?: { stringValue?: string };
          iv?: { stringValue?: string };
          ciphertext?: { stringValue?: string };
        };
      };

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

      const pbkdf2Async = promisify(crypto.pbkdf2);
      const derivedKey = await pbkdf2Async(password, salt, 100_000, 32, 'sha256');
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

  // Protected AI Endpoint (Firebase ID token + rate limiting + free-cloud accuracy router)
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

    const userLimit = aiUserLimiter.consume(authUser.uid);
    const ipLimit = aiIpLimiter.consume(ip);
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

    const payload = validation.data;
    const creds = getAiProviderCredentials();
    const geminiSafetyKey = getGeminiSafetyKey();
    if (!creds.cerebrasKey && !creds.groqKey && !creds.openrouterKey && !geminiSafetyKey) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error: 'AI service credentials are not configured on the server.',
        requestId,
      });
    }

    const plan = buildProviderPlan(payload, creds);
    if (plan.length === 0 && !geminiSafetyKey) {
      return res.status(503).json({
        code: 'AI_VISION_UNAVAILABLE',
        error: payload.image
          ? 'Image analysis requires Groq or OpenRouter to be configured on the server.'
          : 'No suitable AI provider is configured for this request.',
        requestId,
      });
    }

    const modeConfig = getModeGenerationConfig(payload.mode);
    const messages = buildOpenAiMessages(payload, modeConfig.systemInstruction);

    const requestAbortController = new AbortController();
    const timeoutTimer = setTimeout(() => {
      requestAbortController.abort(new Error('AI_TIMEOUT'));
    }, 35000);
    const onClose = () => requestAbortController.abort(new Error('CLIENT_DISCONNECTED'));
    res.on('close', onClose);

    try {
      const failedAuthProviders = new Set<AiProviderId>();

      for (const attempt of plan) {
        if (requestAbortController.signal.aborted) break;
        if (failedAuthProviders.has(attempt.provider)) continue;
        if (isProviderKeyCoolingDown(attempt.provider, attempt.apiKey)) {
          failedAuthProviders.add(attempt.provider);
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
              failedAuthProviders.add(attempt.provider);
              markProviderKeyInvalid(attempt.provider, attempt.apiKey);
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

      // Automatic safety-net fallback when free-cloud keys are unconfigured or rejected
      if (geminiSafetyKey && !requestAbortController.signal.aborted) {
        const ai = new GoogleGenAI({
          apiKey: geminiSafetyKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const input = buildGeminiInteractionInput(payload);

        for (const fallbackModel of GEMINI_SAFETY_MODELS) {
          if (requestAbortController.signal.aborted) break;
          try {
            const interaction = await ai.interactions.create({
              model: fallbackModel,
              input,
              system_instruction: modeConfig.systemInstruction,
              store: false,
            });
            const cleanText = stripThinkBlocks(interaction.output_text || '');
            if (cleanText) {
              return res.json({ text: cleanText });
            }
          } catch (fallbackErr: any) {
            logEvent('warn', 'ai_safety_fallback_failed', {
              requestId,
              model: fallbackModel,
              reason: fallbackErr?.message || 'fallback_failed',
            });
          }
        }
      }

      return res.status(502).json({
        code: 'AI_PROVIDER_ERROR',
        error: 'Xyra AI is temporarily busy across providers. Please try again in a moment.',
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

  // Streaming SSE AI Endpoint (Cerebras -> Groq -> OpenRouter with live stages & <think> filtering)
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

    const userLimit = aiUserLimiter.consume(authUser.uid);
    const ipLimit = aiIpLimiter.consume(ip);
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

    const payload = validation.data;
    const creds = getAiProviderCredentials();
    const geminiSafetyKey = getGeminiSafetyKey();
    if (!creds.cerebrasKey && !creds.groqKey && !creds.openrouterKey && !geminiSafetyKey) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error: 'AI service credentials are not configured on the server.',
        requestId,
      });
    }

    const plan = buildProviderPlan(payload, creds);
    if (plan.length === 0 && !geminiSafetyKey) {
      return res.status(503).json({
        code: 'AI_VISION_UNAVAILABLE',
        error: payload.image
          ? 'Image analysis requires Groq or OpenRouter to be configured on the server.'
          : 'No suitable AI provider is configured for this request.',
        requestId,
      });
    }

    const modeConfig = getModeGenerationConfig(payload.mode);
    const messages = buildOpenAiMessages(payload, modeConfig.systemInstruction);

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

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
      let lastStage = '';
      const emitStage = (stage: 'analyzing' | 'reading_image' | 'reasoning' | 'writing') => {
        if (lastStage === stage) return;
        lastStage = stage;
        sendEvent({ stage });
      };

      emitStage(payload.image ? 'reading_image' : 'analyzing');

      const failedAuthProviders = new Set<AiProviderId>();

      for (let i = 0; i < plan.length; i += 1) {
        const attempt = plan[i];
        if (requestAbortController.signal.aborted) break;
        if (failedAuthProviders.has(attempt.provider)) continue;
        if (isProviderKeyCoolingDown(attempt.provider, attempt.apiKey)) {
          failedAuthProviders.add(attempt.provider);
          continue;
        }

        if (i > 0) {
          emitStage('reasoning');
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
              failedAuthProviders.add(attempt.provider);
              markProviderKeyInvalid(attempt.provider, attempt.apiKey);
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
                  if (emittedChars === 0) emitStage('writing');
                  emittedChars += filtered.visible.length;
                  sendEvent({ delta: filtered.visible });
                }
              } catch {
                // ignore partial SSE JSON
              }
            }
          }

          const flushed = thinkFilter.flush();
          if (flushed && !requestAbortController.signal.aborted) {
            if (emittedChars === 0) emitStage('writing');
            emittedChars += flushed.length;
            sendEvent({ delta: flushed });
          }

          if (emittedChars > 0) {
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

      // Automatic safety-net fallback when free-cloud keys are unconfigured or rejected
      if (emittedChars === 0 && geminiSafetyKey && !requestAbortController.signal.aborted) {
        emitStage('reasoning');
        const ai = new GoogleGenAI({
          apiKey: geminiSafetyKey,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const input = buildGeminiInteractionInput(payload);

        for (const fallbackModel of GEMINI_SAFETY_MODELS) {
          if (requestAbortController.signal.aborted) break;
          try {
            const stream = await ai.interactions.create({
              model: fallbackModel,
              input,
              system_instruction: modeConfig.systemInstruction,
              stream: true,
              store: false,
            });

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
                  if (emittedChars === 0) emitStage('writing');
                  emittedChars += event.delta.text.length;
                  sendEvent({ delta: event.delta.text });
                }
              }
            }

            if (emittedChars > 0) {
              sendEvent({ done: true });
              return res.end();
            }
          } catch (fallbackErr: any) {
            if (requestAbortController.signal.aborted) break;
            if (emittedChars > 0) {
              sendEvent({ done: true });
              return res.end();
            }
            logEvent('warn', 'ai_stream_safety_fallback_failed', {
              requestId,
              model: fallbackModel,
              reason: fallbackErr?.message || 'fallback_stream_failed',
            });
          }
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

    const rate = routineLimiter.consume(ip);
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
