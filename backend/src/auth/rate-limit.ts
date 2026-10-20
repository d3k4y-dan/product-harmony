import type { NextFunction, Request, Response } from 'express';
import { getRedis } from '../common/redis';

const WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 10; // per IP per window

/** In-memory fallback when Redis is unavailable. */
const attempts = new Map<string, { count: number; resetAt: number }>();

function clientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : fwd?.split(',')[0];
  return (first ?? req.socket.remoteAddress ?? 'unknown').trim();
}

function limited(res: Response, retryAfterSec: number) {
  res.setHeader('Retry-After', String(retryAfterSec));
  res.status(429).json({
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Try again later.' },
  });
}

/**
 * Brute-force protection for the login endpoint: at most MAX_ATTEMPTS sign-in
 * attempts per IP per 10-minute window. Redis-backed so the limit is shared
 * across replicas and survives restarts; falls back to in-memory per instance.
 */
export async function loginRateLimit(req: Request, res: Response, next: NextFunction) {
  const ip = clientIp(req);
  const redis = getRedis();

  if (redis) {
    try {
      const key = `ratelimit:login:${ip}`;
      const count = await redis.incr(key);
      if (count === 1) await redis.pexpire(key, WINDOW_MS);
      if (count > MAX_ATTEMPTS) {
        const ttl = await redis.pttl(key);
        return limited(res, Math.max(1, Math.ceil(ttl / 1000)));
      }
      return next();
    } catch {
      /* Redis hiccup — fall through to in-memory */
    }
  }

  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return next();
  }
  entry.count += 1;
  if (entry.count > MAX_ATTEMPTS) {
    return limited(res, Math.max(1, Math.ceil((entry.resetAt - now) / 1000)));
  }
  next();
}
