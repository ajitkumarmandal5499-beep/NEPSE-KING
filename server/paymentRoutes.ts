import type { Express, Request, Response, NextFunction } from 'express';
import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import session from 'express-session';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

declare module 'express-session' {
  interface SessionData {
    admin?: boolean;
  }
}

export interface PaymentRoutesOptions {
  sessionSecret: string;
  isProduction: boolean;
}

interface MemberRow {
  id: number;
  name: string;
  email: string;
  transaction_id: string;
  screenshot: string;
  status: 'Pending' | 'Approved' | 'Rejected' | string;
  created_at: string;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const EXT_TO_MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

const adminLoginSchema = z.object({
  username: z.string().trim().min(1).max(120),
  password: z.string().min(1).max(256),
});

const paymentRequestSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(120),
  email: z.string().trim().email('Valid email is required').max(160),
  transaction_id: z
    .string()
    .trim()
    .min(3, 'Transaction ID is required')
    .max(120),
});

const positiveIdSchema = z.coerce.number().int().positive();

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function safeUnlink(filePath: string | undefined): void {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup; ignore filesystem errors on temp upload removal
  }
}

function verifyImageMagicBytes(filePath: string, mimeType: string): boolean {
  let fd: number | null = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, header, 0, 12, 0);
    if (bytesRead < 3) return false;

    if (mimeType === 'image/jpeg') {
      return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      if (bytesRead < 8) return false;
      return (
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47 &&
        header[4] === 0x0d &&
        header[5] === 0x0a &&
        header[6] === 0x1a &&
        header[7] === 0x0a
      );
    }
    if (mimeType === 'image/webp') {
      if (bytesRead < 12) return false;
      return (
        header.subarray(0, 4).toString('ascii') === 'RIFF' &&
        header.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close error
      }
    }
  }
}

function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const fetchSite = req.headers['sec-fetch-site'];
  if (fetchSite === 'cross-site') {
    res.status(403).json({ error: 'Cross-site request blocked.' });
    return;
  }

  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHostHeader = req.headers['x-forwarded-host'];
    const rawForwarded = Array.isArray(forwardedHostHeader)
      ? forwardedHostHeader[0]
      : forwardedHostHeader;
    const expectedHost = (rawForwarded?.split(',')[0]?.trim() || req.headers.host || '').toLowerCase();

    if (!expectedHost || originHost !== expectedHost) {
      res.status(403).json({ error: 'Origin validation failed.' });
      return;
    }
    next();
  } catch {
    res.status(403).json({ error: 'Invalid Origin header.' });
  }
}

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait and try again.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

export function registerPaymentRoutes(app: Express, options: PaymentRoutesOptions): void {
  const { sessionSecret, isProduction } = options;

  const dbPath = path.resolve(process.cwd(), 'nepseking.db');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');

  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT,
      email TEXT,
      transaction_id TEXT,
      screenshot TEXT,
      status TEXT DEFAULT 'Pending',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const insertMemberStmt = db.prepare(`
    INSERT INTO members (name, email, transaction_id, screenshot)
    VALUES (?, ?, ?, ?)
  `);
  const listMembersStmt = db.prepare(`
    SELECT id, name, email, transaction_id, screenshot, status, created_at
    FROM members
    ORDER BY id DESC
  `);
  const getMemberByIdStmt = db.prepare(`
    SELECT id, name, email, transaction_id, screenshot, status, created_at
    FROM members
    WHERE id = ?
  `);
  const approveMemberStmt = db.prepare(`
    UPDATE members
    SET status = 'Approved'
    WHERE id = ? AND status = 'Pending'
  `);
  const rejectMemberStmt = db.prepare(`
    UPDATE members
    SET status = 'Rejected'
    WHERE id = ? AND status = 'Pending'
  `);

  const uploadDir = path.resolve(process.cwd(), 'private-uploads');
  fs.mkdirSync(uploadDir, { recursive: true });

  const sessionMiddleware = session({
    name: 'nepseking.sid',
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: isProduction ? 'strict' : 'lax',
      secure: isProduction,
      maxAge: 1000 * 60 * 60 * 8,
    },
  });

  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      const ext = MIME_TO_EXT[file.mimetype];
      if (!ext) {
        cb(new Error('INVALID_FILE_TYPE'), '');
        return;
      }
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  });

  const upload = multer({
    storage,
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
      files: 1,
    },
    fileFilter: (_req, file, cb) => {
      if (Object.prototype.hasOwnProperty.call(MIME_TO_EXT, file.mimetype)) {
        cb(null, true);
      } else {
        cb(new Error('INVALID_FILE_TYPE'));
      }
    },
  });

  const adminLoginLimiter = createRateLimiter(10, 15 * 60 * 1000);
  const paymentSubmitLimiter = createRateLimiter(10, 15 * 60 * 1000);

  function adminOnly(req: Request, res: Response, next: NextFunction): void {
    if (!req.session?.admin) {
      res.status(401).json({ error: 'Admin login required' });
      return;
    }
    next();
  }

  function handleScreenshotUpload(req: Request, res: Response, next: NextFunction): void {
    upload.single('screenshot')(req, res, (err: unknown) => {
      if (!err) {
        next();
        return;
      }
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: 'Screenshot must be 3 MB or smaller.' });
          return;
        }
        res.status(400).json({ error: 'Invalid upload request.' });
        return;
      }
      if (err instanceof Error && err.message === 'INVALID_FILE_TYPE') {
        res.status(400).json({ error: 'Only JPEG, PNG, or WebP screenshots are allowed.' });
        return;
      }
      res.status(400).json({ error: 'Could not process screenshot upload.' });
    });
  }

  // Scope session middleware strictly to /admin and /payment routes
  app.use(['/admin', '/payment'], sessionMiddleware);

  // Admin login
  app.post('/admin/login', adminLoginLimiter, verifySameOrigin, async (req: Request, res: Response) => {
    const adminUsername = process.env.ADMIN_USERNAME;
    const adminPasswordHash = process.env.ADMIN_PASSWORD_HASH;

    if (!adminUsername || !adminPasswordHash) {
      res.status(503).json({
        error:
          'Admin credentials are not configured. Set ADMIN_USERNAME and ADMIN_PASSWORD_HASH in server environment variables.',
      });
      return;
    }

    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const validUser = timingSafeStringEqual(parsed.data.username, adminUsername);
    let validPass = false;
    try {
      validPass = await bcrypt.compare(parsed.data.password, adminPasswordHash);
    } catch {
      validPass = false;
    }

    if (!validUser || !validPass) {
      res.status(401).json({ error: 'Invalid login' });
      return;
    }

    req.session.regenerate((regenErr) => {
      if (regenErr) {
        res.status(500).json({ error: 'Failed to create admin session.' });
        return;
      }
      req.session.admin = true;
      req.session.save((saveErr) => {
        if (saveErr) {
          res.status(500).json({ error: 'Failed to save admin session.' });
          return;
        }
        res.json({ success: true });
      });
    });
  });

  // Admin logout
  app.post('/admin/logout', verifySameOrigin, adminOnly, (req: Request, res: Response) => {
    req.session.destroy((err) => {
      if (err) {
        res.status(500).json({ error: 'Failed to end session.' });
        return;
      }
      res.clearCookie('nepseking.sid', {
        httpOnly: true,
        sameSite: isProduction ? 'strict' : 'lax',
        secure: isProduction,
      });
      res.json({ success: true });
    });
  });

  // Customer submits manual payment
  app.post(
    '/payment/request',
    paymentSubmitLimiter,
    handleScreenshotUpload,
    (req: Request, res: Response) => {
      const uploadedFile = req.file;
      if (!uploadedFile) {
        res.status(400).json({ error: 'All fields required' });
        return;
      }

      const parsed = paymentRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        safeUnlink(uploadedFile.path);
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'All fields required' });
        return;
      }

      if (!verifyImageMagicBytes(uploadedFile.path, uploadedFile.mimetype)) {
        safeUnlink(uploadedFile.path);
        res.status(400).json({ error: 'Uploaded file content does not match a valid image.' });
        return;
      }

      try {
        const result = insertMemberStmt.run(
          parsed.data.name,
          parsed.data.email.toLowerCase(),
          parsed.data.transaction_id,
          uploadedFile.filename,
        );
        res.status(201).json({
          id: Number(result.lastInsertRowid),
          message: 'Payment submitted for admin approval',
        });
      } catch {
        safeUnlink(uploadedFile.path);
        res.status(500).json({ error: 'Failed to record payment request.' });
      }
    },
  );

  // View payment requests (admin only)
  app.get('/admin/requests', adminOnly, (_req: Request, res: Response) => {
    const requests = listMembersStmt.all() as MemberRow[];
    res.json(requests);
  });

  // Stream uploaded payment screenshot securely (admin only, no public static dir)
  app.get('/admin/requests/:id/screenshot', adminOnly, (req: Request, res: Response) => {
    const parsedId = positiveIdSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid request ID.' });
      return;
    }

    const row = getMemberByIdStmt.get(parsedId.data) as MemberRow | undefined;
    if (!row || !row.screenshot) {
      res.status(404).json({ error: 'Screenshot not found.' });
      return;
    }

    const safeName = path.basename(row.screenshot);
    const resolvedPath = path.resolve(uploadDir, safeName);
    if (!resolvedPath.startsWith(uploadDir + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Screenshot file not found.' });
      return;
    }

    const ext = path.extname(safeName).toLowerCase();
    const contentType = EXT_TO_MIME[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(resolvedPath);
  });

  // Approve payment (admin only)
  app.post('/admin/approve/:id', verifySameOrigin, adminOnly, (req: Request, res: Response) => {
    const parsedId = positiveIdSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid request ID.' });
      return;
    }

    const result = approveMemberStmt.run(parsedId.data);
    if (result.changes === 0) {
      const existing = getMemberByIdStmt.get(parsedId.data) as MemberRow | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Payment request not found.' });
        return;
      }
      res.status(409).json({ error: `Payment request is already ${existing.status}.` });
      return;
    }
    res.json({ success: true, status: 'Approved' });
  });

  // Reject payment (admin only)
  app.post('/admin/reject/:id', verifySameOrigin, adminOnly, (req: Request, res: Response) => {
    const parsedId = positiveIdSchema.safeParse(req.params.id);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid request ID.' });
      return;
    }

    const result = rejectMemberStmt.run(parsedId.data);
    if (result.changes === 0) {
      const existing = getMemberByIdStmt.get(parsedId.data) as MemberRow | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Payment request not found.' });
        return;
      }
      res.status(409).json({ error: `Payment request is already ${existing.status}.` });
      return;
    }
    res.json({ success: true, status: 'Rejected' });
  });
}
