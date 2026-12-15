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
  AiStudyMode,
  SlidingWindowRateLimiter,
  VerifiedAuthUser,
  validateAiPayload,
  validateRoutineQuery,
  validateStudentIdInput,
  verifyFirebaseIdToken,
} from './server/security.ts';

dotenv.config();

interface RequestWithContext extends Request {
  requestId?: string;
  authUser?: VerifiedAuthUser;
}

const PORT = Number(process.env.PORT) || 3000;
const FIREBASE_WEB_API_KEY = firebaseConfig.apiKey;
const GEMINI_PRIMARY_MODEL = 'gemini-4-hydrogen';
const GEMINI_FALLBACK_MODEL = 'gemini-4-argon';
const GROQ_PRIMARY_MODEL = 'llama-3.3-70b-versatile';
const GROQ_VISION_MODEL = 'llama-3.2-11b-vision-preview';
const GROQ_FALLBACK_MODEL = 'llama-3.1-8b-instant';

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

function getXyraSystemInstruction(mode: AiStudyMode): string {
  switch (mode) {
    case 'exam':
      return 'You are Xyra AI, the official AI study assistant of Academic X in Exam Prep mode. Give well-structured university-exam-ready answers using clear headings, concise bullet points, key definitions, formulas, comparison tables when helpful, and 2 quick viva/exam check tips at the end. Avoid hallucinations.';
    case 'code':
      return 'You are Xyra AI, the official AI study assistant of Academic X in Code Helper mode. Explain algorithms and debugging fixes step by step with clean syntax-highlighted code blocks, time and space complexity, and important edge cases. Avoid hallucinations.';
    case 'bilingual':
      return 'You are Xyra AI, the official AI study assistant of Academic X in Bangla + English Mix mode. Explain concepts naturally and clearly in Bengali (Bangla script) while keeping technical terms, formulas, keywords, and code in English so university students understand effortlessly. Avoid hallucinations.';
    case 'general':
    default:
      return 'You are Xyra AI, the official AI study assistant of Academic X. Provide accurate, logically rigorous academic answers formatted cleanly in Markdown. Avoid hallucinations.';
  }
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

  logEvent('info', 'server_config_checked', {
    nodeEnv: process.env.NODE_ENV || 'development',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    groqConfigured: Boolean(process.env.GROQ_API_KEY),
    projectId: firebaseConfig.projectId,
  });

  // Standard HTTP security headers (omit X-Frame-Options so iframe preview remains functional)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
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
    res.json({
      status: 'ok',
      uptimeSeconds: Math.round(process.uptime()),
      environment: process.env.NODE_ENV || 'development',
      services: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        groqConfigured: Boolean(process.env.GROQ_API_KEY),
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

  // Protected AI Endpoint (Firebase ID token required + rate limiting + strict validation)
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

    const { prompt, mode, history, image } = validation.data;
    const systemInstruction = getXyraSystemInstruction(mode);

    const geminiKey = process.env.GEMINI_API_KEY || '';
    const groqKey = process.env.GROQ_API_KEY || '';
    if (!geminiKey && !groqKey) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error: 'AI service credentials are not configured on the server.',
        requestId,
      });
    }

    const requestAbortController = new AbortController();
    const timeoutTimer = setTimeout(() => {
      requestAbortController.abort(new Error('AI_TIMEOUT'));
    }, 25000);
    const onClose = () => requestAbortController.abort(new Error('CLIENT_DISCONNECTED'));
    res.on('close', onClose);

    try {
      // 1. Primary: Gemini via @google/genai
      if (geminiKey) {
        try {
          const ai = new GoogleGenAI({
            apiKey: geminiKey,
            httpOptions: {
              headers: {
                'User-Agent': 'aistudio-build',
              },
            },
          });

          const buildContents = () => {
            const items = history.map((msg) => ({
              role: msg.role,
              parts: msg.parts,
            }));

            if (image) {
              items.push({
                role: 'user',
                parts: [
                  {
                    inlineData: {
                      mimeType: image.mimeType,
                      data: image.base64Data,
                    },
                  } as any,
                  { text: prompt || 'Please analyze this image.' },
                ],
              });
            } else if (prompt) {
              items.push({
                role: 'user',
                parts: [{ text: prompt }],
              });
            }
            return items;
          };

          const callGeminiModel = async (modelName: string) => {
            if (requestAbortController.signal.aborted) {
              throw new Error('AI_ABORTED');
            }
            return ai.models.generateContent({
              model: modelName,
              contents: buildContents(),
              config: {
                systemInstruction,
              },
            });
          };

          let geminiResponse;
          try {
            geminiResponse = await callGeminiModel(GEMINI_PRIMARY_MODEL);
          } catch (primaryErr: any) {
            logEvent('warn', 'gemini_primary_fallback', {
              requestId,
              primaryModel: GEMINI_PRIMARY_MODEL,
              fallbackModel: GEMINI_FALLBACK_MODEL,
              reason: primaryErr?.message || 'primary_failed',
            });
            geminiResponse = await callGeminiModel(GEMINI_FALLBACK_MODEL);
          }

          const text = geminiResponse.text || '';
          if (text.trim()) {
            return res.json({ text });
          }
        } catch (geminiErr: any) {
          logEvent('warn', 'gemini_provider_failed', {
            requestId,
            reason: geminiErr?.message || 'gemini_failed',
          });
          if (!groqKey) {
            return res.status(502).json({
              code: 'AI_PROVIDER_ERROR',
              error: 'AI service could not complete this request right now.',
              requestId,
            });
          }
        }
      }

      // 2. Fallback: Groq / Llama (when configured)
      if (!groqKey) {
        return res.status(503).json({
          code: 'AI_PROVIDER_UNAVAILABLE',
          error: 'No fallback AI provider is configured.',
          requestId,
        });
      }

      const groqMessages: Array<{ role: string; content: unknown }> = [
        {
          role: 'system',
          content: systemInstruction,
        },
        ...history.map((m) => ({
          role: m.role === 'model' ? 'assistant' : 'user',
          content: m.parts[0]?.text || '',
        })),
      ];

      if (image) {
        const visionMessages = [
          ...groqMessages,
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt || 'Analyze this image.' },
              {
                type: 'image_url',
                image_url: { url: `data:${image.mimeType};base64,${image.base64Data}` },
              },
            ],
          },
        ];

        const visionResp = await fetchWithTimeout(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: GROQ_VISION_MODEL,
              messages: visionMessages,
              temperature: 0.4,
              max_tokens: 1536,
            }),
          },
          20000,
          requestAbortController.signal
        );

        if (visionResp.ok) {
          const data = (await visionResp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = data.choices?.[0]?.message?.content || '';
          if (text.trim()) return res.json({ text });
        }
      }

      const textMessages = [...groqMessages];
      if (prompt) {
        textMessages.push({ role: 'user', content: prompt });
      }

      const callGroqText = async (modelName: string) =>
        fetchWithTimeout(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: modelName,
              messages: textMessages,
              temperature: 0.4,
              max_tokens: 1536,
            }),
          },
          20000,
          requestAbortController.signal
        );

      let groqResp = await callGroqText(GROQ_PRIMARY_MODEL);
      if (!groqResp.ok) {
        logEvent('warn', 'groq_primary_fallback', {
          requestId,
          status: groqResp.status,
          fallbackModel: GROQ_FALLBACK_MODEL,
        });
        groqResp = await callGroqText(GROQ_FALLBACK_MODEL);
      }

      if (!groqResp.ok) {
        return res.status(502).json({
          code: 'AI_PROVIDER_ERROR',
          error: 'AI provider returned an error while processing your request.',
          requestId,
        });
      }

      const data = (await groqResp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content || '';
      if (!text.trim()) {
        return res.status(502).json({
          code: 'EMPTY_AI_RESPONSE',
          error: 'AI provider returned an empty response.',
          requestId,
        });
      }

      return res.json({ text });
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

  // Streaming SSE AI Endpoint for ChatGPT-style live Xyra AI responses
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

    const { prompt, mode, history, image } = validation.data;
    const systemInstruction = getXyraSystemInstruction(mode);

    const geminiKey = process.env.GEMINI_API_KEY || '';
    const groqKey = process.env.GROQ_API_KEY || '';
    if (!geminiKey && !groqKey) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        error: 'AI service credentials are not configured on the server.',
        requestId,
      });
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const requestAbortController = new AbortController();
    const timeoutTimer = setTimeout(() => {
      requestAbortController.abort(new Error('AI_TIMEOUT'));
    }, 60000);
    const onClose = () => requestAbortController.abort(new Error('CLIENT_DISCONNECTED'));
    res.on('close', onClose);

    const sendEvent = (payload: Record<string, unknown>) => {
      if (res.writableEnded || res.destroyed) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      let emittedChars = 0;

      // 1. Primary: Gemini real-time streaming via @google/genai
      if (geminiKey) {
        const ai = new GoogleGenAI({
          apiKey: geminiKey,
          httpOptions: {
            headers: {
              'User-Agent': 'aistudio-build',
            },
          },
        });

        const buildContents = () => {
          const items = history.map((msg) => ({
            role: msg.role,
            parts: msg.parts,
          }));

          if (image) {
            items.push({
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: image.mimeType,
                    data: image.base64Data,
                  },
                } as any,
                { text: prompt || 'Please analyze this image.' },
              ],
            });
          } else if (prompt) {
            items.push({
              role: 'user',
              parts: [{ text: prompt }],
            });
          }
          return items;
        };

        const streamGeminiModel = async (modelName: string) => {
          if (requestAbortController.signal.aborted) {
            throw new Error('AI_ABORTED');
          }
          const stream = await ai.models.generateContentStream({
            model: modelName,
            contents: buildContents(),
            config: {
              systemInstruction,
            },
          });

          for await (const chunk of stream) {
            if (requestAbortController.signal.aborted) break;
            const delta = chunk.text || '';
            if (delta) {
              emittedChars += delta.length;
              sendEvent({ delta });
            }
          }
        };

        try {
          await streamGeminiModel(GEMINI_PRIMARY_MODEL);
        } catch (primaryErr: any) {
          if (requestAbortController.signal.aborted) {
            return res.end();
          }
          if (emittedChars === 0) {
            logEvent('warn', 'gemini_stream_primary_fallback', {
              requestId,
              primaryModel: GEMINI_PRIMARY_MODEL,
              fallbackModel: GEMINI_FALLBACK_MODEL,
              reason: primaryErr?.message || 'primary_stream_failed',
            });
            try {
              await streamGeminiModel(GEMINI_FALLBACK_MODEL);
            } catch (fallbackErr: any) {
              logEvent('warn', 'gemini_stream_provider_failed', {
                requestId,
                reason: fallbackErr?.message || 'fallback_stream_failed',
              });
            }
          }
        }

        if (requestAbortController.signal.aborted) {
          return res.end();
        }

        if (emittedChars > 0) {
          sendEvent({ done: true });
          return res.end();
        }
      }

      // 2. Fallback: Groq streaming when Gemini could not emit output
      if (!groqKey) {
        sendEvent({ error: 'AI service could not complete this request right now.' });
        return res.end();
      }

      const groqMessages: Array<{ role: string; content: unknown }> = [
        { role: 'system', content: systemInstruction },
        ...history.map((m) => ({
          role: m.role === 'model' ? 'assistant' : 'user',
          content: m.parts[0]?.text || '',
        })),
      ];

      let groqModel = GROQ_PRIMARY_MODEL;
      if (image) {
        groqModel = GROQ_VISION_MODEL;
        groqMessages.push({
          role: 'user',
          content: [
            { type: 'text', text: prompt || 'Analyze this image.' },
            {
              type: 'image_url',
              image_url: { url: `data:${image.mimeType};base64,${image.base64Data}` },
            },
          ],
        });
      } else if (prompt) {
        groqMessages.push({ role: 'user', content: prompt });
      }

      const callGroqStream = (modelName: string) =>
        fetchWithTimeout(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${groqKey}`,
            },
            body: JSON.stringify({
              model: modelName,
              messages: groqMessages,
              temperature: 0.4,
              max_tokens: 2048,
              stream: true,
            }),
          },
          40000,
          requestAbortController.signal
        );

      let groqResp = await callGroqStream(groqModel);
      if (!groqResp.ok && !image) {
        groqResp = await callGroqStream(GROQ_FALLBACK_MODEL);
      }

      if (!groqResp.ok || !groqResp.body) {
        sendEvent({ error: 'AI provider returned an error while streaming.' });
        return res.end();
      }

      const reader = groqResp.body.getReader();
      const decoder = new TextDecoder();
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
              choices?: Array<{ delta?: { content?: string } }>;
            };
            const delta = parsed.choices?.[0]?.delta?.content || '';
            if (delta) {
              emittedChars += delta.length;
              sendEvent({ delta });
            }
          } catch {
            // ignore partial SSE JSON
          }
        }
      }

      if (emittedChars > 0) {
        sendEvent({ done: true });
      } else if (!requestAbortController.signal.aborted) {
        sendEvent({ error: 'AI provider returned an empty response.' });
      }
      return res.end();
    } catch (err: any) {
      if (requestAbortController.signal.aborted && err?.message !== 'AI_TIMEOUT' && err?.message !== 'UPSTREAM_TIMEOUT') {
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
