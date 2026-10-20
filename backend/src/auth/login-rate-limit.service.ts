import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import Redis from 'ioredis';

type Bucket = { count: number; expiresAt: number };
export type LoginLimitResult = { allowed: boolean; retryAfter: number };

// Check both budgets and reserve an attempt in one atomic operation. Rejections
// never extend expiry. The hash tag keeps both keys together on Redis Cluster.
export const LOGIN_LIMIT_SCRIPT = `
local retry = 0
for i = 1, #KEYS do
  local count = tonumber(redis.call('GET', KEYS[i]) or '0')
  if count >= tonumber(ARGV[i + 1]) then
    local ttl = redis.call('PTTL', KEYS[i])
    if ttl < 0 then
      redis.call('PEXPIRE', KEYS[i], ARGV[1])
      ttl = tonumber(ARGV[1])
    end
    retry = math.max(retry, math.max(1, ttl))
  end
end
if retry > 0 then return retry end
for i = 1, #KEYS do
  local count = redis.call('INCR', KEYS[i])
  if count == 1 then redis.call('PEXPIRE', KEYS[i], ARGV[1]) end
end
return 0
`;

@Injectable()
export class LoginRateLimitService implements OnModuleDestroy {
  private readonly logger = new Logger(LoginRateLimitService.name);
  private readonly buckets = new Map<string, Bucket>();
  private readonly redis?: Redis;
  private readonly windowMs: number;
  private readonly identityLimit: number;
  private readonly ipLimit: number;
  private readonly maxKeys: number;
  private readonly prefix: string;
  private redisFailed = false;

  constructor(config: ConfigService) {
    this.windowMs = this.positiveInteger(config, 'AUTH_RATE_LIMIT_WINDOW_SECONDS', 60) * 1000;
    this.identityLimit = this.positiveInteger(config, 'AUTH_RATE_LIMIT_MAX_ATTEMPTS', 5);
    this.ipLimit = this.positiveInteger(config, 'AUTH_RATE_LIMIT_IP_MAX_ATTEMPTS', 30);
    this.maxKeys = this.positiveInteger(config, 'AUTH_RATE_LIMIT_MAX_LOCAL_KEYS', 10000);
    if (this.maxKeys < 2) throw new Error('AUTH_RATE_LIMIT_MAX_LOCAL_KEYS must be at least 2');
    this.prefix = config.get<string>('AUTH_RATE_LIMIT_PREFIX') ?? 'erp:auth:{login}';

    if (config.get<string>('AUTH_RATE_LIMIT_REDIS_ENABLED') === 'true') {
      this.redis = new Redis({
        host: config.get<string>('REDIS_HOST') ?? 'localhost',
        port: this.positiveInteger(config, 'REDIS_PORT', 6379),
        password: config.get<string>('REDIS_PASSWORD') || undefined,
        db: Number(config.get<string>('REDIS_DB') ?? 0),
        lazyConnect: true,
        connectTimeout: 1000,
        commandTimeout: 1000,
        maxRetriesPerRequest: 0,
        enableOfflineQueue: false,
        retryStrategy: () => 2000,
      });
      // Never log Redis error details, which may contain connection credentials.
      this.redis.on('error', () => this.warnRedisFailure());
      void this.redis.connect().catch(() => this.warnRedisFailure());
    }
  }

  async consume(ip: string, email: unknown): Promise<LoginLimitResult> {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase().slice(0, 255) : '';
    const digest = (value: string) => createHash('sha256').update(value).digest('hex');
    const keys = [
      `${this.prefix}:ip:${digest(ip)}`,
      `${this.prefix}:identity:${digest(JSON.stringify([ip, normalizedEmail]))}`,
    ];
    const limits = [this.ipLimit, this.identityLimit];
    // Always maintain local counters, even while Redis is healthy. An outage
    // must not turn off protection or reset attempts on this process.
    const local = this.consumeLocal(keys, limits);
    if (!local.allowed || !this.redis) return local;
    try {
      const retryMs = Number(await this.redis.eval(
        LOGIN_LIMIT_SCRIPT, keys.length, ...keys, this.windowMs, ...limits,
      ));
      if (!Number.isFinite(retryMs) || retryMs < 0) throw new Error('Invalid limiter response');
      if (this.redisFailed) {
        this.logger.log('Redis login protection restored');
        this.redisFailed = false;
      }
      return { allowed: retryMs === 0, retryAfter: Math.ceil(retryMs / 1000) };
    } catch {
      this.warnRedisFailure();
      return local;
    }
  }

  private consumeLocal(keys: string[], limits: number[]): LoginLimitResult {
    const now = Date.now();
    for (const key of keys) {
      const bucket = this.buckets.get(key);
      if (bucket && bucket.expiresAt <= now) this.buckets.delete(key);
    }
    const missing = keys.filter((key) => !this.buckets.has(key)).length;
    if (this.buckets.size + missing > this.maxKeys) {
      for (const [key, bucket] of this.buckets) {
        if (bucket.expiresAt <= now) this.buckets.delete(key);
      }
      if (this.buckets.size + missing > this.maxKeys) {
        // Do not evict active blocked identities: deny new identities until
        // space expires instead of allowing churn to bypass the limiter.
        let earliest = now + this.windowMs;
        for (const bucket of this.buckets.values()) earliest = Math.min(earliest, bucket.expiresAt);
        return { allowed: false, retryAfter: Math.max(1, Math.ceil((earliest - now) / 1000)) };
      }
    }
    let retryMs = 0;
    keys.forEach((key, index) => {
      const bucket = this.buckets.get(key);
      if (bucket && bucket.count >= limits[index]) retryMs = Math.max(retryMs, bucket.expiresAt - now);
    });
    if (retryMs > 0) return { allowed: false, retryAfter: Math.ceil(retryMs / 1000) };
    keys.forEach((key) => {
      const bucket = this.buckets.get(key) ?? { count: 0, expiresAt: now + this.windowMs };
      bucket.count += 1;
      this.buckets.set(key, bucket);
    });
    return { allowed: true, retryAfter: 0 };
  }

  private positiveInteger(config: ConfigService, name: string, fallback: number): number {
    const value = Number(config.get<string>(name) ?? fallback);
    if (!Number.isSafeInteger(value) || value <= 0 || value > 2147483) {
      throw new Error(`${name} must be a positive integer no greater than 2147483`);
    }
    return value;
  }

  private warnRedisFailure() {
    if (!this.redisFailed) {
      this.logger.warn('Redis login protection unavailable; using per-process login limits');
      this.redisFailed = true;
    }
  }

  onModuleDestroy() {
    this.redis?.disconnect();
    this.buckets.clear();
  }
}