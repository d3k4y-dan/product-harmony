import { describe, it, expect, vi } from 'vitest';
import { loginRateLimit } from './rate-limit';
import { cached, invalidate } from '../common/cache';

function run(ip = '1.2.3.4') {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn(), setHeader: vi.fn() };
  const next = vi.fn();
  return loginRateLimit(
    { method: 'POST', path: '/api/v1/auth/login', headers: { 'x-forwarded-for': ip }, socket: {} } as never,
    res as never,
    next,
  ).then(() => ({ res, next }));
}

describe('login rate limiting', () => {
  it('allows up to 10 attempts per IP, then blocks with 429', async () => {
    const ip = `test-${Date.now()}`;
    for (let i = 0; i < 10; i++) {
      const { next } = await run(ip);
      expect(next).toHaveBeenCalled();
    }
    const { res, next } = await run(ip);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
  });

  it('tracks IPs independently', async () => {
    const a = `a-${Date.now()}`;
    const b = `b-${Date.now()}`;
    for (let i = 0; i < 10; i++) await run(a);
    const blocked = await run(a);
    expect(blocked.next).not.toHaveBeenCalled();
    const allowed = await run(b);
    expect(allowed.next).toHaveBeenCalled();
  });
});

describe('cache helper (no Redis)', () => {
  it('runs the loader every time when Redis is absent', async () => {
    const loader = vi.fn().mockResolvedValue([1]);
    expect(await cached('k1', 60, loader)).toEqual([1]);
    expect(await cached('k1', 60, loader)).toEqual([1]);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('invalidate is a safe no-op without Redis', async () => {
    await expect(invalidate('master:')).resolves.toBeUndefined();
  });
});
