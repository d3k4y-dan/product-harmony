import { randomBytes, randomUUID, timingSafeEqual } from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getRedis } from '../common/redis';

export const CSRF_COOKIE = 'pm_csrf';
export const CSRF_HEADER = 'x-csrf-token';
export const SESSION_MS = 10 * 60 * 1000;

/**
 * Secure-by-default cookie attributes. `secure` is on everywhere except an
 * explicit local environment (NODE_ENV development/test) or COOKIE_SECURE=false.
 * COOKIE_SAMESITE may tighten to "strict" (or "none" for cross-site, which forces secure).
 */
export function cookieOpts(httpOnly = true) {
  const env = process.env.NODE_ENV ?? 'production';
  const sameSite = (process.env.COOKIE_SAMESITE ?? 'lax').toLowerCase() as 'lax' | 'strict' | 'none';
  const secure =
    sameSite === 'none' ||
    (process.env.COOKIE_SECURE !== 'false' && env !== 'development' && env !== 'test');
  return {
    httpOnly,
    secure,
    sameSite,
    path: '/',
    maxAge: SESSION_MS,
    ...(process.env.COOKIE_DOMAIN ? { domain: process.env.COOKIE_DOMAIN } : {}),
  };
}

export const newCsrfToken = () => randomBytes(32).toString('base64url');
export const newSessionId = () => randomUUID();

function readCookie(req: { headers?: { cookie?: string } }, name: string): string | null {
  for (const part of (req.headers?.cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);
/** Endpoints that are reachable before a CSRF token exists. */
const EXEMPT = [/\/auth\/login$/, /\/auth\/csrf$/, /\/health/];

/**
 * Double-submit CSRF check: unsafe requests must echo the pm_csrf cookie value
 * in the X-CSRF-Token header. A cross-site form cannot read the cookie, so it
 * cannot forge the header.
 */
export function csrfMiddleware(req: Request, res: Response, next: NextFunction) {
  if (SAFE.has(req.method) || EXEMPT.some((r) => r.test(req.path))) return next();
  const cookie = readCookie(req, CSRF_COOKIE);
  const header = req.headers[CSRF_HEADER];
  const sent = Array.isArray(header) ? header[0] : header;
  if (cookie && sent && cookie.length === sent.length && timingSafeEqual(Buffer.from(cookie), Buffer.from(sent))) {
    return next();
  }
  res.status(403).json({
    success: false,
    error: { code: 'CSRF_INVALID', message: 'Security check failed. Refresh the page and try again.' },
  });
}

/**
 * Revoked session ids (rotated or signed out). Entries expire with the token
 * they belong to. Backed by Redis when it is reachable so every backend
 * replica shares the list and it survives restarts; falls back to an
 * in-memory map otherwise.
 */
class RevocationStore {
  private map = new Map<string, number>();
  private readonly prefix = 'revoked:';

  revoke(jti: string | undefined, expSec?: number) {
    if (!jti) return;
    const expMs = expSec ? expSec * 1000 : Date.now() + SESSION_MS;
    this.map.set(jti, expMs);
    this.sweep();
    const redis = getRedis();
    if (redis) {
      const ttlSec = Math.max(1, Math.ceil((expMs - Date.now()) / 1000));
      redis.set(this.prefix + jti, '1', 'EX', ttlSec).catch(() => undefined);
    }
  }

  isRevoked(jti: string | undefined) {
    if (!jti) return false;
    if (this.map.has(jti)) return true;
    const redis = getRedis();
    if (redis) {
      redis
        .exists(this.prefix + jti)
        .then((n) => {
          if (n > 0) this.map.set(jti, Date.now() + SESSION_MS);
        })
        .catch(() => undefined);
    }
    return false;
  }

  /** Async check that consults Redis directly — use where await is possible. */
  async isRevokedAsync(jti: string | undefined): Promise<boolean> {
    if (!jti) return false;
    if (this.map.has(jti)) return true;
    const redis = getRedis();
    if (!redis) return false;
    try {
      return (await redis.exists(this.prefix + jti)) > 0;
    } catch {
      return false;
    }
  }

  private sweep() {
    const now = Date.now();
    for (const [k, exp] of this.map) if (exp < now) this.map.delete(k);
  }
  clear() {
    this.map.clear();
  }
}
export const revokedSessions = new RevocationStore();
