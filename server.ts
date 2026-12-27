import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { marketAdapter } from './src/data/simulatedMarket.ts';
import { registerScannerRoutes } from './server/scannerRoutes.ts';
import { registerPaymentRoutes } from './server/paymentRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Session signing key: uses env secret if provided, otherwise ephemeral per-process CSPRNG key
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

// Shared server-side Gemini client
const geminiApiKey = process.env.GEMINI_API_KEY || '';
const ai = geminiApiKey
  ? new GoogleGenAI({
      apiKey: geminiApiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

interface StoredUser {
  id: string;
  name: string;
  email: string;
  phone?: string;
  passwordHash: string;
  salt: string;
  role: 'investor' | 'analyst' | 'admin';
  plan: 'Free' | 'Pro' | 'Premium';
  verified: boolean;
  otpCode?: string;
  createdAt: string;
}

interface AuditEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  resource: string;
  outcome: 'Allowed' | 'Denied' | 'Updated';
}

const usersByEmail = new Map<string, StoredUser>();
const auditLogs: AuditEntry[] = [
  {
    id: 'aud-1',
    timestamp: new Date().toISOString(),
    actor: 'system',
    action: 'adapter.init',
    resource: 'SimulatedMarketAdapter',
    outcome: 'Allowed',
  },
];

function appendAudit(actor: string, action: string, resource: string, outcome: AuditEntry['outcome']) {
  auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    actor,
    action,
    resource,
    outcome,
  });
  if (auditLogs.length > 80) auditLogs.pop();
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const realSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, realSalt, 64).toString('hex');
  return { hash: derived, salt: realSalt };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

function signToken(payload: { uid: string; email: string; role: string; exp: number }): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): { uid: string; email: string; role: string; exp: number } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.exp !== 'number' || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}

function sanitizeUser(u: StoredUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    plan: u.plan,
    verified: u.verified,
  };
}

// Simple in-memory rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait briefly and try again.' });
      return;
    }
    bucket.count += 1;
    return next();
  };
}

function readBearerUser(req: Request): StoredUser | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const decoded = verifyToken(auth.slice(7).trim());
  if (!decoded) return null;
  return usersByEmail.get(decoded.email) ?? null;
}

// Validation schemas
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  phone: z.string().trim().max(24).optional(),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(128),
});

const otpSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

const aiAnalyzeSchema = z.object({
  question: z.string().trim().min(3).max(1200),
  language: z.enum(['en', 'ne']).default('en'),
  symbol: z.string().trim().max(16).optional(),
  contextSummary: z.string().trim().max(3500).optional(),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  // Basic security headers (no X-Frame-Options so AI Studio preview iframe works properly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Register NEPSE KING Custom Scanner API routes
  registerScannerRoutes(app);

  // Register manual payment approval & admin session routes
  registerPaymentRoutes(app, { sessionSecret: SESSION_SECRET, isProduction });

  // Health & provider status
  app.get('/api/health', (_req, res) => {
    const licensedConfigured = Boolean(
      process.env.NEPSE_DATA_PROVIDER_URL && process.env.NEPSE_DATA_PROVIDER_API_KEY,
    );
    res.json({
      status: 'ok',
      service: 'nepse-pro-api',
      dataProvider: licensedConfigured ? 'licensed-configured' : 'simulated-fixture',
      aiConfigured: Boolean(ai),
      timestamp: new Date().toISOString(),
    });
  });

  // Market snapshot from provider adapter
  app.get('/api/market/snapshot', (_req, res) => {
    res.json({
      providerName: marketAdapter.providerName,
      mode: marketAdapter.mode,
      disclaimer:
        'Illustrative simulated fixture data for research and testing. Connect a licensed NEPSE data adapter for live prices.',
      indices: marketAdapter.getIndices(),
      sectors: marketAdapter.getSectors(),
      stocksCount: marketAdapter.getStocks().length,
    });
  });

  // Server-side Auth routes (scrypt + HMAC bearer tokens kept in React memory)
  app.post('/api/auth/register', rateLimit(15, 60_000), (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid registration details' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    if (usersByEmail.has(email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const { hash, salt } = hashPassword(parsed.data.password);
    const isFirstAccount = usersByEmail.size === 0;
    const otpCode = String(crypto.randomInt(100000, 999999));
    const user: StoredUser = {
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: parsed.data.name,
      email,
      phone: parsed.data.phone,
      passwordHash: hash,
      salt,
      role: isFirstAccount ? 'admin' : 'investor',
      plan: 'Free',
      verified: false,
      otpCode,
      createdAt: new Date().toISOString(),
    };
    usersByEmail.set(email, user);
    appendAudit(email, 'auth.register', user.id, 'Allowed');

    const token = signToken({
      uid: user.id,
      email: user.email,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.status(201).json({
      token,
      user: sanitizeUser(user),
      // Displayed only in local preview because no SMS/SMTP provider is configured
      previewOtpNotice: `Local preview OTP verification code: ${otpCode} (connect SMS/SMTP in production)`,
    });
  });

  app.post('/api/auth/login', rateLimit(20, 60_000), (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please provide a valid email and password.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const user = usersByEmail.get(email);
    if (!user || !verifyPassword(parsed.data.password, user.salt, user.passwordHash)) {
      appendAudit(email, 'auth.login', 'session', 'Denied');
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signToken({
      uid: user.id,
      email: user.email,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });
    appendAudit(email, 'auth.login', user.id, 'Allowed');
    res.json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/verify-otp', rateLimit(20, 60_000), (req, res) => {
    const parsed = otpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid OTP code.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const user = usersByEmail.get(email);
    if (!user || !user.otpCode || user.otpCode !== parsed.data.code) {
      res.status(400).json({ error: 'Incorrect verification code.' });
      return;
    }
    user.verified = true;
    user.otpCode = undefined;
    appendAudit(email, 'auth.otp_verified', user.id, 'Updated');
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const user = readBearerUser(req);
    if (user) appendAudit(user.email, 'auth.logout', user.id, 'Allowed');
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = readBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  // Protected admin audit log endpoint
  app.get('/api/admin/overview', (req, res) => {
    const user = readBearerUser(req);
    if (!user) {
      res.status(401).json({ error: 'Sign in with an admin account to view live audit records.' });
      return;
    }
    if (user.role !== 'admin') {
      appendAudit(user.email, 'admin.overview', 'audit_logs', 'Denied');
      res.status(403).json({ error: 'Admin role required.' });
      return;
    }
    res.json({
      registeredUsers: Array.from(usersByEmail.values()).map(sanitizeUser),
      auditLogs,
    });
  });

  // Server-side Gemini AI Research Assistant (uses Interactions API + gemini-helium)
  app.post('/api/ai/analyze', rateLimit(20, 60_000), async (req, res) => {
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets to enable the AI research assistant.',
      });
      return;
    }

    const parsed = aiAnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid prompt request.' });
      return;
    }

    const { question, language, symbol, contextSummary } = parsed.data;
    const stock = symbol ? marketAdapter.getStockBySymbol(symbol) : undefined;

    const structuredContext = stock
      ? [
          `Stock Symbol: ${stock.symbol} (${stock.name})`,
          `Sector: ${stock.sector}`,
          `Data Tag: SIMULATED FIXTURE (NOT live market price)`,
          `LTP: NPR ${stock.ltp}, Prev Close: NPR ${stock.prevClose}, Change: ${stock.changePercent}%`,
          `52W Range: NPR ${stock.low52w} - NPR ${stock.high52w}`,
          `Volume: ${stock.volume} (20D Avg: ${stock.avgVolume})`,
          `Fundamentals (fixture): EPS=${stock.fundamentals.eps}, P/E=${stock.fundamentals.peRatio}, P/B=${stock.fundamentals.pbRatio}, BVPS=${stock.fundamentals.bvps}, ROE=${stock.fundamentals.roe}%, ROA=${stock.fundamentals.roa}%, DivYield=${stock.fundamentals.dividendYield}%, D/E=${stock.fundamentals.debtToEquity}`,
          `Recent Quarters (NPR millions): ${stock.fundamentals.quarters
            .map((q) => `${q.quarter}: Rev ${q.revenue}, NetProfit ${q.netProfit}, EPS ${q.eps}`)
            .join(' | ')}`,
        ].join('\n')
      : 'No single stock selected; answer generally or using supplied portfolio context.';

    const systemInstruction = [
      'You are NEPSE PRO Research Assistant, an educational financial analyst specializing in the Nepal Stock Exchange (NEPSE).',
      'Core compliance rules:',
      '1. NEVER promise, guarantee, or predict specific future returns or exact target prices.',
      '2. NEVER give personalized buy/sell directives. Frame insights objectively as financial education, ratio analysis, and risk considerations.',
      '3. Explicitly note when referenced numbers are simulated fixture data rather than live exchange quotes.',
      '4. Never ask for MeroShare, TMS, or brokerage passwords.',
      '5. Keep answers concise, well-structured with plain headings and bullet points (max ~350 words).',
      language === 'ne'
        ? '6. Respond clearly in Nepali (Devanagari script), keeping standard financial abbreviations like EPS, P/E, P/B, WACC, RSI in English brackets when helpful.'
        : '6. Respond clearly in English.',
    ].join('\n');

    const promptInput = [
      'Context:',
      structuredContext,
      contextSummary ? `\nAdditional User Workspace Context:\n${contextSummary}` : '',
      `\nUser Question:\n${question}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: promptInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const answer = interaction.output_text?.trim();
      if (!answer) {
        res.status(502).json({ error: 'Empty response received from the AI service.' });
        return;
      }

      appendAudit(readBearerUser(req)?.email || 'guest', 'ai.analyze', symbol || 'general', 'Allowed');
      res.json({
        answer,
        symbol: stock?.symbol ?? null,
        dataTag: 'SIMULATED_CONTEXT',
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upstream AI request failed.';
      const status =
        message.includes('PERMISSION_DENIED') || message.includes('403')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED') || message.includes('429')
            ? 429
            : 502;
      res.status(status).json({
        error:
          status === 403
            ? 'AI key permission error. Please check GEMINI_API_KEY in Settings > Secrets.'
            : status === 429
              ? 'AI rate limit reached. Please retry shortly.'
              : `AI assistant unavailable: ${message}`,
      });
    }
  });

  // Vite middleware in dev, static dist in production
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEPSE PRO server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
