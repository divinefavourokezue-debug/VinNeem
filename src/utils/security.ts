/**
 * Security & Cryptography Utilities
 * Provides per-user salted SHA-256 hashing, backward-compatible password verification,
 * server-side admin verification helpers, client-side brute-force cooldown, and URL/text sanitization.
 */

const LEGACY_SALT = 'vinneem_sec_salt_2026_';

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Checks whether a stored password value is already cryptographically hashed.
 */
export function isPasswordHashed(value?: string): boolean {
  if (!value) return false;
  return (
    value.startsWith('sha256v2:') ||
    value.startsWith('sha256:') ||
    value.startsWith('hashed:')
  );
}

/**
 * Computes a per-user randomly salted SHA-256 cryptographic digest (`sha256v2:<salt>:<hash>`).
 */
export async function hashPassword(password: string): Promise<string> {
  if (!password) return '';
  if (isPasswordHashed(password)) return password;
  try {
    const saltBytes = new Uint8Array(16);
    crypto.getRandomValues(saltBytes);
    const saltHex = toHex(saltBytes);
    const encoder = new TextEncoder();
    const data = encoder.encode(`${saltHex}:${password}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashHex = toHex(new Uint8Array(hashBuffer));
    return `sha256v2:${saltHex}:${hashHex}`;
  } catch (err) {
    console.warn('SubtleCrypto error, falling back to basic hash:', err);
    return `hashed:${btoa(unescape(encodeURIComponent(password)))}`;
  }
}

/**
 * Verifies an entered password against per-user salted (`sha256v2:`),
 * legacy static-salt (`sha256:` / `hashed:`), or legacy plaintext values.
 */
export async function verifyPassword(enteredPassword: string, storedHashOrPlain: string): Promise<boolean> {
  if (!enteredPassword || !storedHashOrPlain) return false;

  // 1. Per-user salted SHA-256 (`sha256v2:<saltHex>:<hashHex>`)
  if (storedHashOrPlain.startsWith('sha256v2:')) {
    const parts = storedHashOrPlain.split(':');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    try {
      const encoder = new TextEncoder();
      const data = encoder.encode(`${saltHex}:${enteredPassword}`);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const computedHex = toHex(new Uint8Array(hashBuffer));
      return computedHex === expectedHex;
    } catch {
      return false;
    }
  }

  // 2. Legacy static-salt SHA-256 (`sha256:<hashHex>`)
  if (storedHashOrPlain.startsWith('sha256:')) {
    try {
      const encoder = new TextEncoder();
      const data = encoder.encode(`${LEGACY_SALT}${enteredPassword}`);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const computedHex = `sha256:${toHex(new Uint8Array(hashBuffer))}`;
      return computedHex === storedHashOrPlain;
    } catch {
      return false;
    }
  }

  // 3. Legacy fallback base64 hash
  if (storedHashOrPlain.startsWith('hashed:')) {
    const legacy = `hashed:${btoa(unescape(encodeURIComponent(enteredPassword)))}`;
    return legacy === storedHashOrPlain;
  }

  // 4. Legacy plaintext backwards compatibility (upgraded on next save/reset)
  return enteredPassword.trim() === storedHashOrPlain.trim();
}

/**
 * Authenticates Primary Admin credentials strictly via server-side API (no secret in browser code).
 */
export async function verifyPrimaryAdminViaApi(
  identifier: string,
  password: string,
  isAdminGateway: boolean = false
): Promise<{
  ok: boolean;
  authToken?: string;
  email?: string;
  rateLimited?: boolean;
  retryAfterSeconds?: number;
}> {
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, isAdminGateway })
    });
    const data = await res.json().catch(() => ({ ok: false }));
    if (res.status === 429) {
      return {
        ok: false,
        rateLimited: true,
        retryAfterSeconds: Number(data?.retryAfterSeconds) || 60
      };
    }
    if (res.ok && data?.ok) {
      return {
        ok: true,
        authToken: data.authToken,
        email: data.email
      };
    }
    return { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function verifyAdminTokenViaApi(authToken: string): Promise<boolean> {
  if (!authToken) return false;
  try {
    const res = await fetch('/api/admin/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authToken })
    });
    const data = await res.json().catch(() => ({ ok: false }));
    return Boolean(res.ok && data?.ok);
  } catch {
    return false;
  }
}

/**
 * Client-side exponential login cooldown helper against rapid automated retries.
 */
const clientAttemptTracker = new Map<string, { count: number; lockedUntil: number }>();

export function checkLoginThrottle(scope: string): { blocked: boolean; remainingSeconds: number } {
  const entry = clientAttemptTracker.get(scope);
  if (!entry) return { blocked: false, remainingSeconds: 0 };
  const now = Date.now();
  if (entry.lockedUntil > now) {
    return { blocked: true, remainingSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  return { blocked: false, remainingSeconds: 0 };
}

export function recordLoginFailure(scope: string): { blocked: boolean; remainingSeconds: number } {
  const now = Date.now();
  const prev = clientAttemptTracker.get(scope) || { count: 0, lockedUntil: 0 };
  const nextCount = prev.count + 1;
  // Lock for 30s after 5 failures, 120s after 8+ failures
  let lockedUntil = 0;
  if (nextCount >= 8) {
    lockedUntil = now + 120 * 1000;
  } else if (nextCount >= 5) {
    lockedUntil = now + 30 * 1000;
  }
  clientAttemptTracker.set(scope, { count: nextCount, lockedUntil });
  return {
    blocked: lockedUntil > now,
    remainingSeconds: lockedUntil > now ? Math.ceil((lockedUntil - now) / 1000) : 0
  };
}

export function clearLoginFailures(scope: string): void {
  clientAttemptTracker.delete(scope);
}

/**
 * Validates and sanitizes URLs to prevent XSS (blocks javascript:, data: URIs).
 */
export function sanitizeUrl(url?: string, fallback: string = ''): string {
  if (!url) return fallback;
  const clean = url.trim();

  // Allow safe web URLs and relative paths
  if (
    clean.startsWith('https://') ||
    clean.startsWith('http://') ||
    clean.startsWith('/') ||
    clean.startsWith('data:image/') // Safe image base64 only
  ) {
    // Block inline scripts or javascript pseudo-protocols
    if (/javascript:|vbscript:|data:text\/html/i.test(clean)) {
      return fallback;
    }
    return clean;
  }

  return fallback;
}

/**
 * Basic HTML text escape helper to mitigate reflected injection in dynamic labels.
 */
export function sanitizeText(text: string): string {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
