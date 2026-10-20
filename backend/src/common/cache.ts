import { getRedis } from './redis';

/**
 * Read-through cache backed by Redis. On a hit the loader never runs; on a
 * miss the loader's result is stored with a TTL. When Redis is unavailable
 * the loader simply runs every time, so behaviour is unchanged.
 */
export async function cached<T>(key: string, ttlSec: number, loader: () => Promise<T>): Promise<T> {
  const redis = getRedis();
  if (!redis) return loader();
  try {
    const hit = await redis.get(key);
    if (hit !== null) return JSON.parse(hit) as T;
  } catch {
    /* fall through to loader */
  }
  const value = await loader();
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttlSec);
  } catch {
    /* caching is best-effort */
  }
  return value;
}

/** Deletes every cache key matching the prefix (e.g. invalidate('master:')). */
export async function invalidate(prefix: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  try {
    const keys = await redis.keys(`${prefix}*`);
    if (keys.length) await redis.del(...keys);
  } catch {
    /* best-effort */
  }
}
