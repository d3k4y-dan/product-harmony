import { Logger } from '@nestjs/common';
import Redis from 'ioredis';

const logger = new Logger('Redis');

let client: Redis | null = null;
let failed = false;

/**
 * Shared optional Redis client. Returns null when Redis is not configured or
 * unreachable, so callers degrade gracefully instead of crashing. The client
 * is created lazily on first use and reused afterwards.
 */
export function getRedis(): Redis | null {
  if (client || failed) return client;
  if (process.env.QUEUE_ENABLED !== 'true' && !process.env.REDIS_HOST) return null;
  try {
    client = new Redis({
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      db: Number(process.env.REDIS_DB ?? 0),
      lazyConnect: true,
      maxRetriesPerRequest: 2,
      retryStrategy: (times) => (times > 5 ? null : Math.min(times * 500, 5000)),
    });
    client.on('error', (err) => logger.warn(`Redis error: ${err.message}`));
    client.connect().catch((err) => {
      logger.warn(`Redis unreachable — falling back to in-memory state: ${err.message}`);
      failed = true;
      client?.disconnect();
      client = null;
    });
    return client;
  } catch (err) {
    logger.warn(`Redis init failed: ${(err as Error).message}`);
    failed = true;
    return null;
  }
}

/** True when Redis answered a PING within the timeout. */
export async function redisHealthy(timeoutMs = 1500): Promise<boolean> {
  const r = getRedis();
  if (!r) return false;
  try {
    const pong = await Promise.race([
      r.ping(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), timeoutMs)),
    ]);
    return pong === 'PONG';
  } catch {
    return false;
  }
}
