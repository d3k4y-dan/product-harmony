import { describe, it, expect, vi } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { AuthController } from './auth.controller';
import { JwtStrategy, fromCookie, AUTH_COOKIE } from './jwt.strategy';
import { buildCorsOptions } from '../common/cors';
import { encodeId } from '../common/id-cipher';

const SECRET = 'test-secret';
const UUID = '11111111-2222-4333-8444-555555555555';
const user = { id: encodeId(UUID), email: 'a@b.co', name: 'A', role: null, is_bootstrap: false };

function fakeRes() {
  return { cookie: vi.fn(), clearCookie: vi.fn() };
}

function strategyExtract(req: unknown) {
  const s = new JwtStrategy(new ConfigService({ JWT_SECRET: SECRET })) as unknown as {
    _jwtFromRequest: (r: unknown) => string | null;
  };
  return s._jwtFromRequest(req);
}

describe('cookie authentication', () => {
  it('sign-in sets an httpOnly, lax, path=/ session cookie and never returns the token', async () => {
    const auth = { login: vi.fn().mockResolvedValue({ access_token: 'tok', user }) };
    const ctrl = new AuthController(auth as never);
    const res = fakeRes();
    const body = await ctrl.login({ email: 'a@b.co', password: 'secret1' } as never, res as never);
    expect(body).toEqual({ user, csrf_token: expect.any(String) });
    expect(body.csrf_token).not.toBe('tok');
    const [name, value, opts] = res.cookie.mock.calls[0];
    expect(res.cookie.mock.calls[1][0]).toBe('pm_csrf');
    expect(res.cookie.mock.calls[1][2].httpOnly).toBe(false);
    expect(name).toBe(AUTH_COOKIE);
    expect(value).toBe('tok');
    expect(opts).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/', maxAge: 600000 });
  });

  it('marks the cookie secure in production', async () => {
    const prev = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const ctrl = new AuthController({ login: vi.fn().mockResolvedValue({ access_token: 't', user }) } as never);
    const res = fakeRes();
    await ctrl.login({} as never, res as never);
    expect(res.cookie.mock.calls[0][2].secure).toBe(true);
    process.env.NODE_ENV = prev;
  });

  it('session hydration (/auth/me) returns the live profile for the cookie user', async () => {
    const auth = { profile: vi.fn().mockResolvedValue(user) };
    const ctrl = new AuthController(auth as never);
    expect(await ctrl.me({ user: { id: UUID, email: 'a@b.co', name: 'A' } })).toEqual(user);
    expect(auth.profile).toHaveBeenCalledWith(UUID);
  });

  it('refresh re-issues the cookie', async () => {
    const auth = { refresh: vi.fn().mockResolvedValue({ access_token: 'new', user }) };
    const res = fakeRes();
    await new AuthController(auth as never).refresh({ user: { id: UUID } } as never, res as never);
    expect(res.cookie).toHaveBeenCalledWith(AUTH_COOKIE, 'new', expect.objectContaining({ httpOnly: true }));
  });

  it('logout clears the session cookie with matching attributes', () => {
    const res = fakeRes();
    expect(new AuthController({} as never).logout({} as never, res as never)).toEqual({ success: true });
    const [name, opts] = res.clearCookie.mock.calls[0];
    expect(name).toBe(AUTH_COOKIE);
    expect(opts).toMatchObject({ httpOnly: true, path: '/', sameSite: 'lax' });
  });

  it('protected routes read the token only from the cookie', () => {
    expect(fromCookie({ headers: { cookie: `x=1; ${AUTH_COOKIE}=abc%2E1` } })).toBe('abc.1');
    expect(fromCookie({ headers: {} })).toBeNull();
    expect(strategyExtract({ headers: { cookie: `${AUTH_COOKIE}=abc` } })).toBe('abc');
  });

  it('legacy Bearer headers are rejected', () => {
    expect(strategyExtract({ headers: { authorization: 'Bearer abc' } })).toBeNull();
  });

  it('validate maps the encoded subject back to the internal id', async () => {
    const s = new JwtStrategy(new ConfigService({ JWT_SECRET: SECRET }));
    const out = await s.validate({ sub: encodeId(UUID), email: 'a@b.co', name: 'A', role: null });
    expect(out.id).toBe(UUID);
  });

  it('expired tokens fail verification; fresh ones pass', () => {
    const jwt = new JwtService({ secret: SECRET });
    const fresh = jwt.sign({ sub: 'x' }, { expiresIn: '10m' });
    expect(() => jwt.verify(fresh)).not.toThrow();
    const expired = jwt.sign({ sub: 'x', exp: Math.floor(Date.now() / 1000) - 5 });
    expect(() => jwt.verify(expired)).toThrow(/expired/i);
  });

  it('cross-origin: credentials allowed and origins restricted to CORS_ORIGIN', () => {
    expect(buildCorsOptions('https://a.com, https://b.com')).toEqual({
      origin: ['https://a.com', 'https://b.com'],
      credentials: true,
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
      exposedHeaders: ['X-CSRF-Token'],
    });
    expect(buildCorsOptions('')).toEqual({ origin: true, credentials: true, allowedHeaders: ['Content-Type', 'X-CSRF-Token'], exposedHeaders: ['X-CSRF-Token'] });
  });
});
