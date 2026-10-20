import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { LoginRateLimitService, LOGIN_LIMIT_SCRIPT } from './login-rate-limit.service';

const redis = vi.hoisted(() => ({
  eval: vi.fn(), connect: vi.fn(), on: vi.fn(), disconnect: vi.fn(), options: {} as Record<string, unknown>,
}));
vi.mock('ioredis', () => ({ default: class {
  constructor(options: Record<string, unknown>) { redis.options = options; return redis; }
} }));

const services: LoginRateLimitService[] = [];
function create(values: Record<string, string> = {}) {
  const service = new LoginRateLimitService(new ConfigService({ AUTH_RATE_LIMIT_REDIS_ENABLED: 'false', ...values }));
  services.push(service);
  return service;
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
  redis.eval.mockReset().mockResolvedValue(0);
  redis.connect.mockReset().mockResolvedValue(undefined);
  redis.on.mockReset();
  redis.disconnect.mockReset();
});
afterEach(() => {
  services.splice(0).forEach((service) => service.onModuleDestroy());
  vi.useRealTimers();
});

describe('login limits', () => {
  it('allows five attempts and denies the sixth for 60 seconds', async () => {
    const service = create();
    for (let i = 0; i < 5; i++) expect((await service.consume('ip', 'a@example.test')).allowed).toBe(true);
    expect(await service.consume('ip', 'a@example.test')).toEqual({ allowed: false, retryAfter: 60 });
  });

  it('rejections do not slide expiry and attempts resume exactly after the window', async () => {
    const service = create();
    for (let i = 0; i < 5; i++) await service.consume('ip', 'a');
    vi.setSystemTime(59001);
    expect(await service.consume('ip', 'a')).toEqual({ allowed: false, retryAfter: 1 });
    vi.setSystemTime(60000);
    expect((await service.consume('ip', 'a')).allowed).toBe(true);
  });

  it('isolates IP identities without globally locking an account', async () => {
    const service = create();
    for (let i = 0; i < 5; i++) await service.consume('ip1', 'a');
    expect((await service.consume('ip1', 'a')).allowed).toBe(false);
    expect((await service.consume('ip2', 'a')).allowed).toBe(true);
    expect((await service.consume('ip1', 'b')).allowed).toBe(true);
  });

  it('normalizes whitespace and email casing into the same budget', async () => {
    const service = create();
    for (let i = 0; i < 5; i++) await service.consume('ip', ' A@EXAMPLE.TEST ');
    expect((await service.consume('ip', 'a@example.test')).allowed).toBe(false);
  });

  it('limits changing accounts on the same IP to thirty attempts', async () => {
    const service = create();
    for (let i = 0; i < 30; i++) expect((await service.consume('ip', `user${i}`)).allowed).toBe(true);
    expect((await service.consume('ip', 'another')).allowed).toBe(false);
  });

  it('reserves concurrent attempts without overshooting', async () => {
    const results = await Promise.all(Array.from({ length: 25 }, () => createConcurrent.consume('ip', 'a')));
    expect(results.filter((result) => result.allowed)).toHaveLength(5);
  });

  let createConcurrent: LoginRateLimitService;
  beforeEach(() => { createConcurrent = create(); });

  it('counts malformed identities before DTO validation', async () => {
    const service = create();
    for (let i = 0; i < 5; i++) await service.consume('ip', undefined);
    expect((await service.consume('ip', { email: 'fake' })).allowed).toBe(false);
  });

  it('honors configured thresholds and window', async () => {
    const service = create({ AUTH_RATE_LIMIT_MAX_ATTEMPTS: '2', AUTH_RATE_LIMIT_WINDOW_SECONDS: '10' });
    await service.consume('ip', 'a');
    await service.consume('ip', 'a');
    expect(await service.consume('ip', 'a')).toEqual({ allowed: false, retryAfter: 10 });
  });

  it.each(['0', '-1', '1.5', 'NaN', '2147484'])('rejects invalid configuration %s', (value) => {
    expect(() => create({ AUTH_RATE_LIMIT_MAX_ATTEMPTS: value })).toThrow();
  });

  it('does not evict active identities when memory capacity is exhausted', async () => {
    const service = create({ AUTH_RATE_LIMIT_MAX_LOCAL_KEYS: '2' });
    await service.consume('ip', 'a');
    expect((await service.consume('another-ip', 'b')).allowed).toBe(false);
    for (let i = 0; i < 4; i++) expect((await service.consume('ip', 'a')).allowed).toBe(true);
    expect((await service.consume('ip', 'a')).allowed).toBe(false);
    vi.setSystemTime(60000);
    expect((await service.consume('another-ip', 'b')).allowed).toBe(true);
  });

  it('never connects to Redis when disabled', async () => {
    await create().consume('ip', 'a');
    expect(redis.connect).not.toHaveBeenCalled();
    expect(redis.eval).not.toHaveBeenCalled();
  });

  it('uses Redis retry TTL and hashed keys without raw identities', async () => {
    const service = create({ AUTH_RATE_LIMIT_REDIS_ENABLED: 'true' });
    redis.eval.mockResolvedValue(1501);
    expect(await service.consume('192.0.2.1', 'sensitive@example.test')).toEqual({ allowed: false, retryAfter: 2 });
    const args = redis.eval.mock.calls[0];
    expect(args[0]).toBe(LOGIN_LIMIT_SCRIPT);
    expect(args[1]).toBe(2);
    expect(args.slice(2, 4).join()).not.toContain('sensitive@example.test');
    expect(args.slice(2, 4).join()).not.toContain('192.0.2.1');
    expect(args.slice(4)).toEqual([60000, 30, 5]);
  });

  it('maintains existing attempts across Redis failure and recovery', async () => {
    const service = create({ AUTH_RATE_LIMIT_REDIS_ENABLED: 'true' });
    for (let i = 0; i < 3; i++) await service.consume('ip', 'a');
    redis.eval.mockRejectedValue(new Error('unavailable'));
    expect((await service.consume('ip', 'a')).allowed).toBe(true);
    expect((await service.consume('ip', 'a')).allowed).toBe(true);
    redis.eval.mockResolvedValue(0);
    expect((await service.consume('ip', 'a')).allowed).toBe(false);
    vi.setSystemTime(60000);
    expect((await service.consume('ip', 'a')).allowed).toBe(true);
  });

  it('bounds connection waits and disables offline request queuing', () => {
    create({ AUTH_RATE_LIMIT_REDIS_ENABLED: 'true' });
    expect(redis.options).toMatchObject({ connectTimeout: 1000, commandTimeout: 1000, maxRetriesPerRequest: 0, enableOfflineQueue: false });
  });

  it('rejects invalid Redis results through the protected local fallback', async () => {
    const service = create({ AUTH_RATE_LIMIT_REDIS_ENABLED: 'true' });
    redis.eval.mockResolvedValue('invalid');
    for (let i = 0; i < 5; i++) expect((await service.consume('ip', 'a')).allowed).toBe(true);
    expect((await service.consume('ip', 'a')).allowed).toBe(false);
  });

  it('disconnects Redis on shutdown', () => {
    create({ AUTH_RATE_LIMIT_REDIS_ENABLED: 'true' }).onModuleDestroy();
    expect(redis.disconnect).toHaveBeenCalled();
  });
});