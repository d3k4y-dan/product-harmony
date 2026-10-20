import { describe, expect, it } from 'vitest';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { LOGIN_LIMIT_SCRIPT } from './login-rate-limit.service';

// Optional integration suite: AUTH_RATE_LIMIT_TEST_REDIS_PORT must point to a
// disposable local Redis. Keys are unique and cleaned up, never FLUSHDB.
describe.skipIf(!process.env.AUTH_RATE_LIMIT_TEST_REDIS_PORT)('atomic Redis login limits', () => {
  it('shares concurrent reservations across connections and restores access after TTL', async () => {
    const port = Number(process.env.AUTH_RATE_LIMIT_TEST_REDIS_PORT);
    const first = new Redis({ host: '127.0.0.1', port });
    const second = new Redis({ host: '127.0.0.1', port });
    const prefix = `test:auth:{${randomUUID()}}`;
    const keys = [`${prefix}:ip`, `${prefix}:identity`];
    try {
      const results = await Promise.all(Array.from({ length: 30 }, (_, index) =>
        (index % 2 ? first : second).eval(LOGIN_LIMIT_SCRIPT, 2, ...keys, 300, 30, 5),
      ));
      expect(results.filter((result) => Number(result) === 0)).toHaveLength(5);
      expect(Number(await first.get(keys[0]))).toBe(5);
      expect(Number(await first.get(keys[1]))).toBe(5);
      const ttl = await first.pttl(keys[1]);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(300);
      await new Promise((resolve) => setTimeout(resolve, 350));
      expect(Number(await second.eval(LOGIN_LIMIT_SCRIPT, 2, ...keys, 300, 30, 5))).toBe(0);
    } finally {
      await first.del(...keys);
      first.disconnect();
      second.disconnect();
    }
  });
});