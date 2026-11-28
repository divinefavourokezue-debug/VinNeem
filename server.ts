import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';

const PORT = Number(process.env.PORT) || 3000;
const ADMIN_SALT = 'vinneem_srv_salt_2026:';
const DEFAULT_ADMIN_HASH = '0979c264811e01fb2832a5d3331e9915e778117bdd6e0b7beb18fa8a6a8c8949';
const SESSION_SECRET =
  process.env.ADMIN_SESSION_SECRET ||
  crypto.createHash('sha256').update(`${ADMIN_SALT}session_${process.env.FIREBASE_PROJECT_ID || 'vinneem-644e5'}`).digest('hex');

interface RateLimitEntry {
  failures: number;
  firstAttemptAt: number;
  lockedUntil: number;
}

const loginAttempts = new Map<string, RateLimitEntry>();
const MAX_FAILURES = 5;
const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes lockout

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function computeSaltedAdminHash(password: string): string {
  return crypto.createHash('sha256').update(`${ADMIN_SALT}${password}`).digest('hex');
}

function timingSafeHexEqual(hexA: string, hexB: string): boolean {
  if (!hexA || !hexB || hexA.length !== hexB.length) return false;
  try {
    const bufA = Buffer.from(hexA, 'hex');
    const bufB = Buffer.from(hexB, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function getExpectedAdminHash(): string {
  if (process.env.ADMIN_PASSWORD_HASH && /^[a-f0-9]{64}$/i.test(process.env.ADMIN_PASSWORD_HASH.trim())) {
    return process.env.ADMIN_PASSWORD_HASH.trim().toLowerCase();
  }
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0) {
    return computeSaltedAdminHash(process.env.ADMIN_PASSWORD.trim());
  }
  return DEFAULT_ADMIN_HASH;
}

function getAllowedAdminIdentifiers(): string[] {
  if (process.env.ADMIN_EMAIL && process.env.ADMIN_EMAIL.trim().length > 0) {
    return [process.env.ADMIN_EMAIL.trim().toLowerCase()];
  }
  return ['admin2026@vinneem.com', 'admin@vinneem.com', 'admin2026'];
}

function signAdminToken(email: string): string {
  const payload = {
    sub: 'master-admin',
    email,
    level: 'primary',
    iat: Date.now(),
    exp: Date.now() + 24 * 60 * 60 * 1000
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('hex');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('hex');
  if (!timingSafeHexEqual(sig, expectedSig)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
      level?: string;
    };
    if (parsed.sub !== 'master-admin' || parsed.level !== 'primary') return false;
    if (!parsed.exp || Date.now() > parsed.exp) return false;
    return true;
  } catch {
    return false;
  }
}

interface PendingOrangeMoneyTx {
  reference: string;
  phone: string;
  amount: number;
  monthsCount: number;
  tenantId: string;
  mode: 'production';
  payToken?: string;
  status: 'pending' | 'verified';
  createdAt: number;
}

const pendingOrangeMoneyTxs = new Map<string, PendingOrangeMoneyTx>();

function getOrangeMoneyConfig() {
  const clientId = (process.env.ORANGE_MONEY_CLIENT_ID || '').trim();
  const clientSecret = (process.env.ORANGE_MONEY_CLIENT_SECRET || '').trim();
  const merchantCode = (process.env.ORANGE_MONEY_MERCHANT_CODE || '').trim();
  const requestedEnv = (process.env.ORANGE_MONEY_ENV || '').trim().toLowerCase();
  const apiBase = (process.env.ORANGE_MONEY_API_BASE || 'https://api.orange.com').trim().replace(/\/+$/, '');
  const hasCredentials = Boolean(clientId && clientSecret && merchantCode);
  const mode: 'production' | 'unconfigured' = requestedEnv === 'production' && hasCredentials ? 'production' : 'unconfigured';
  const merchantCodeMasked = merchantCode
    ? `${merchantCode.slice(0, 2)}****${merchantCode.slice(-2)}`
    : '';
  return { clientId, clientSecret, merchantCode, merchantCodeMasked, mode, configured: mode === 'production', apiBase };
}

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    if (!process.env.ADMIN_SESSION_SECRET) {
      console.warn('[SECURITY] ADMIN_SESSION_SECRET is not set; using derived fallback secret. Set ADMIN_SESSION_SECRET before public launch.');
    }
    if (!process.env.ADMIN_PASSWORD_HASH && !process.env.ADMIN_PASSWORD) {
      console.warn('[SECURITY] ADMIN_PASSWORD_HASH / ADMIN_PASSWORD is not set; using default admin hash. Configure custom admin credentials before public launch.');
    }
  }

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Baseline security headers (iframe-safe for preview & embedded deployment)
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Server-side Primary Admin authentication endpoint with IP rate limiting
  app.post('/api/admin/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const now = Date.now();
    const record = loginAttempts.get(ip);

    if (record && record.lockedUntil > now) {
      const retryAfterSeconds = Math.ceil((record.lockedUntil - now) / 1000);
      res.status(429).json({
        ok: false,
        rateLimited: true,
        retryAfterSeconds,
        error: `Too many failed attempts. Try again in ${retryAfterSeconds}s.`
      });
      return;
    }

    const body = (req.body || {}) as { identifier?: string; password?: string };
    const identifier = String(body.identifier || '').trim().toLowerCase();
    const password = String(body.password || '').trim();

    if (!identifier || !password) {
      res.status(400).json({ ok: false, error: 'Missing credentials' });
      return;
    }

    const allowedIdentifiers = getAllowedAdminIdentifiers();
    const isAdminIdentifier = allowedIdentifiers.includes(identifier);
    const enteredHash = computeSaltedAdminHash(password);
    const expectedHash = getExpectedAdminHash();
    const isPasswordValid = timingSafeHexEqual(enteredHash, expectedHash);

    if (isAdminIdentifier && isPasswordValid) {
      loginAttempts.delete(ip);
      const canonicalEmail = allowedIdentifiers[0] || 'admin2026@vinneem.com';
      const authToken = signAdminToken(canonicalEmail);
      res.json({
        ok: true,
        authToken,
        email: canonicalEmail
      });
      return;
    }

    // Only track rate limit when someone actually targeted an admin identifier (or repeatedly fails admin gateway)
    const isAdminAttempt = Boolean(body && typeof body === 'object' && (req.body as { isAdminGateway?: boolean }).isAdminGateway) || isAdminIdentifier;
    if (isAdminAttempt) {
      const nextRecord: RateLimitEntry =
        record && now - record.firstAttemptAt < WINDOW_MS
          ? {
              failures: record.failures + 1,
              firstAttemptAt: record.firstAttemptAt,
              lockedUntil: record.failures + 1 >= MAX_FAILURES ? now + LOCKOUT_MS : 0
            }
          : {
              failures: 1,
              firstAttemptAt: now,
              lockedUntil: 0
            };
      loginAttempts.set(ip, nextRecord);
    }

    res.status(401).json({ ok: false, error: 'Invalid credentials' });
  });

  app.post('/api/admin/verify', (req: Request, res: Response) => {
    const body = (req.body || {}) as { authToken?: string };
    const valid = verifyAdminToken(String(body.authToken || ''));
    res.json({ ok: valid });
  });

  app.get('/api/admin/security-status', (req: Request, res: Response) => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!verifyAdminToken(token)) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    const om = getOrangeMoneyConfig();
    res.json({
      ok: true,
      customAdminEmail: Boolean(process.env.ADMIN_EMAIL && process.env.ADMIN_EMAIL.trim()),
      customAdminPassword: Boolean(process.env.ADMIN_PASSWORD_HASH || process.env.ADMIN_PASSWORD),
      customSessionSecret: Boolean(process.env.ADMIN_SESSION_SECRET),
      orangeMoneyMode: om.mode,
      orangeMoneyConfigured: om.configured
    });
  });

  app.get('/api/payments/orange-money/config', (_req: Request, res: Response) => {
    const om = getOrangeMoneyConfig();
    res.json({
      ok: true,
      mode: om.mode,
      configured: om.configured,
      merchantCodeMasked: om.merchantCodeMasked
    });
  });

  app.post('/api/payments/orange-money/initiate', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      phone?: string;
      amount?: number;
      monthsCount?: number;
      tenantId?: string;
    };
    const phone = String(body.phone || '').trim();
    const amount = Number(body.amount || 0);
    const monthsCount = Math.max(1, Number(body.monthsCount || 1));
    const tenantId = String(body.tenantId || '').trim();

    if (!phone || !Number.isFinite(amount) || amount <= 0 || !tenantId) {
      res.status(400).json({ ok: false, error: 'Invalid payment initiation payload' });
      return;
    }

    const om = getOrangeMoneyConfig();
    if (om.mode !== 'production') {
      res.status(503).json({
        ok: false,
        configured: false,
        error: 'Live Orange Money merchant gateway is not yet configured on the server.'
      });
      return;
    }

    const reference = `OM-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;

    try {
      const basicAuth = Buffer.from(`${om.clientId}:${om.clientSecret}`).toString('base64');
      const tokenRes = await fetch(`${om.apiBase}/oauth/v3/token`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        body: 'grant_type=client_credentials'
      });
      if (!tokenRes.ok) {
        res.status(502).json({ ok: false, error: 'Orange Money OAuth authentication failed' });
        return;
      }
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      const accessToken = tokenData.access_token;
      if (!accessToken) {
        res.status(502).json({ ok: false, error: 'Orange Money access token unavailable' });
        return;
      }

      const payRes = await fetch(`${om.apiBase}/orange-money-webpay/bf/v1/webpayment`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          merchant_key: om.merchantCode,
          currency: 'XOF',
          order_id: reference,
          amount,
          lang: 'fr',
          reference: `VinNeem-${tenantId}`
        })
      });
      if (!payRes.ok) {
        res.status(502).json({ ok: false, error: 'Orange Money gateway rejected transaction initiation' });
        return;
      }
      const payData = (await payRes.json()) as { pay_token?: string; payment_url?: string };
      pendingOrangeMoneyTxs.set(reference, {
        reference,
        phone,
        amount,
        monthsCount,
        tenantId,
        mode: 'production',
        payToken: payData.pay_token,
        status: 'pending',
        createdAt: Date.now()
      });
      res.json({
        ok: true,
        mode: 'production',
        reference,
        paymentUrl: payData.payment_url || null
      });
    } catch {
      res.status(502).json({ ok: false, error: 'Unable to reach Orange Money API' });
    }
  });

  app.post('/api/payments/orange-money/verify', async (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      reference?: string;
    };
    const txRef = String(body.reference || '').trim();
    const pending = txRef ? pendingOrangeMoneyTxs.get(txRef) : undefined;
    const om = getOrangeMoneyConfig();

    if (om.mode !== 'production') {
      res.status(503).json({
        ok: false,
        verified: false,
        error: 'Live Orange Money verification requires production merchant credentials.'
      });
      return;
    }

    if (pending && pending.status === 'verified') {
      res.json({ ok: true, verified: true, mode: 'production', reference: pending.reference, amount: pending.amount });
      return;
    }

    if (pending && pending.payToken) {
      try {
        const basicAuth = Buffer.from(`${om.clientId}:${om.clientSecret}`).toString('base64');
        const tokenRes = await fetch(`${om.apiBase}/oauth/v3/token`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: 'grant_type=client_credentials'
        });
        const tokenData = (await tokenRes.json()) as { access_token?: string };
        if (tokenData.access_token) {
          const statusRes = await fetch(`${om.apiBase}/orange-money-webpay/bf/v1/transactionstatus`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              order_id: pending.reference,
              amount: pending.amount,
              pay_token: pending.payToken
            })
          });
          const statusData = (await statusRes.json()) as { status?: string };
          if (statusData.status === 'SUCCESS') {
            pending.status = 'verified';
            res.json({ ok: true, verified: true, mode: 'production', reference: pending.reference, amount: pending.amount });
            return;
          }
          res.status(402).json({ ok: false, verified: false, error: `Transaction status: ${statusData.status || 'PENDING'}` });
          return;
        }
      } catch {
        res.status(502).json({ ok: false, verified: false, error: 'Failed to verify Orange Money transaction status' });
        return;
      }
    }

    res.status(400).json({ ok: false, verified: false, error: 'Payment requires verified Orange Money transaction confirmation' });
  });

  app.post('/api/payments/orange-money/webhook', (req: Request, res: Response) => {
    const webhookSecret = (process.env.ORANGE_MONEY_WEBHOOK_SECRET || '').trim();
    if (webhookSecret) {
      const provided = String(req.headers['x-om-signature'] || '');
      if (!provided || !timingSafeHexEqual(provided, crypto.createHmac('sha256', webhookSecret).update(JSON.stringify(req.body || {})).digest('hex'))) {
        res.status(401).json({ ok: false, error: 'Invalid webhook signature' });
        return;
      }
    }
    const body = (req.body || {}) as { order_id?: string; status?: string };
    if (body.order_id && pendingOrangeMoneyTxs.has(body.order_id) && body.status === 'SUCCESS') {
      const tx = pendingOrangeMoneyTxs.get(body.order_id)!;
      tx.status = 'verified';
    }
    res.json({ ok: true });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'vinneem-security-gateway' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VinNeem server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
