import 'reflect-metadata';
import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { ConfigService } from '@nestjs/config';
import type { ArgumentsHost, ExecutionContext } from '@nestjs/common';
import { LoginRateLimitService } from './login-rate-limit.service';
import { LoginRateLimitGuard } from './login-rate-limit.guard';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';

const servers: Server[] = [];
const limiters: LoginRateLimitService[] = [];
afterEach(async () => {
  limiters.splice(0).forEach((limiter) => limiter.onModuleDestroy());
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
});

describe('login HTTP protection', () => {
  it('rejects the sixth attempt before login work, includes Retry-After, and ignores spoofed forwarding', async () => {
    const app = express();
    app.use(express.json());
    const limiter = new LoginRateLimitService(new ConfigService({ AUTH_RATE_LIMIT_REDIS_ENABLED: 'false' }));
    limiters.push(limiter);
    const guard = new LoginRateLimitGuard(limiter);
    let loginCalls = 0;
    app.post('/auth/login', async (req, res) => {
      const host = { switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }) };
      try {
        await guard.canActivate(host as unknown as ExecutionContext);
        loginCalls++;
        res.status(200).json({ accepted: true });
      } catch (error) {
        new HttpExceptionFilter().catch(error, host as unknown as ArgumentsHost);
      }
    });
    app.get('/auth/me', (_req, res) => res.json({ unaffected: true }));
    const server = app.listen(0, '127.0.0.1');
    servers.push(server);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address() as AddressInfo;
    const url = `http://127.0.0.1:${address.port}`;
    for (let i = 0; i < 5; i++) {
      const response = await fetch(`${url}/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `192.0.2.${i}` },
        body: JSON.stringify({ email: 'example@test.invalid', password: 'example-only' }),
      });
      expect(response.status).toBe(200);
    }
    const rejected = await fetch(`${url}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.55' },
      body: JSON.stringify({ email: 'example@test.invalid', password: 'example-only' }),
    });
    expect(rejected.status).toBe(429);
    expect(Number(rejected.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(await rejected.json()).toMatchObject({ success: false, statusCode: 429, error: { code: 'HTTP_429' } });
    expect(loginCalls).toBe(5);
    expect((await fetch(`${url}/auth/me`)).status).toBe(200);
  });
});