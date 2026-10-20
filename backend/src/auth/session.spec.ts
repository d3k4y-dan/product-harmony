import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { csrfMiddleware, cookieOpts, revokedSessions, CSRF_COOKIE } from './session';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './jwt.strategy';

function run(method: string, path: string, headers: Record<string, string> = {}) {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
  const next = vi.fn();
  csrfMiddleware({ method, path, headers } as never, res as never, next);
  return { res, next };
}

const prevEnv = { ...process.env };
afterEach(() => {
  process.env = { ...prevEnv };
  revokedSessions.clear();
});

describe('CSRF protection', () => {
  it('lets safe methods and login through without a token', () => {
    expect(run('GET', '/api/v1/products').next).toHaveBeenCalled();
    expect(run('POST', '/api/v1/auth/login').next).toHaveBeenCalled();
  });
  it('rejects unsafe requests without a matching header', () => {
    const missing = run('POST', '/api/v1/products', { cookie: `${CSRF_COOKIE}=abc` });
    expect(missing.next).not.toHaveBeenCalled();
    expect(missing.res.status).toHaveBeenCalledWith(403);
    expect(run('DELETE', '/x', { cookie: `${CSRF_COOKIE}=abc`, 'x-csrf-token': 'abd' }).next).not.toHaveBeenCalled();
    expect(run('PATCH', '/x', { 'x-csrf-token': 'abc' }).next).not.toHaveBeenCalled();
  });
  it('accepts a header that matches the cookie', () => {
    expect(run('PUT', '/x', { cookie: `a=1; ${CSRF_COOKIE}=abc`, 'x-csrf-token': 'abc' }).next).toHaveBeenCalled();
  });
});

describe('secure cookie defaults', () => {
  it('is secure unless explicitly local', () => {
    delete process.env.NODE_ENV;
    expect(cookieOpts().secure).toBe(true);
    process.env.NODE_ENV = 'development';
    expect(cookieOpts().secure).toBe(false);
    process.env.NODE_ENV = 'production';
    process.env.COOKIE_SECURE = 'false';
    expect(cookieOpts().secure).toBe(false);
  });
  it('SameSite=None always forces secure', () => {
    process.env.NODE_ENV = 'development';
    process.env.COOKIE_SAMESITE = 'none';
    expect(cookieOpts()).toMatchObject({ sameSite: 'none', secure: true });
  });
  it('session cookie is httpOnly, csrf cookie is readable', () => {
    expect(cookieOpts().httpOnly).toBe(true);
    expect(cookieOpts(false).httpOnly).toBe(false);
  });
});

describe('session rotation', () => {
  const strategy = new JwtStrategy(new ConfigService({ JWT_SECRET: 's' }));
  const payload = { sub: 'ref_x', email: 'a', name: 'A', role: null, jti: 'old', exp: Math.floor(Date.now() / 1000) + 600 };
  beforeEach(() => revokedSessions.clear());

  it('refresh issues a new cookie and revokes the previous session id', async () => {
    const auth = { refresh: vi.fn().mockResolvedValue({ access_token: 'new', user: {} }) };
    const res = { cookie: vi.fn(), clearCookie: vi.fn() };
    const out = await new AuthController(auth as never).refresh(
      { user: { id: 'u', email: 'a', name: 'A', jti: 'old', exp: payload.exp } },
      res as never,
    );
    expect(out.csrf_token).toBeTruthy();
    expect(revokedSessions.isRevoked('old')).toBe(true);
    await expect(strategy.validate(payload)).rejects.toThrow(/ended/);
  });

  it('logout revokes the cookie session', () => {
    const token = new JwtService({ secret: 's' }).sign({ sub: 'x', jti: 'gone' }, { expiresIn: '10m' });
    const res = { cookie: vi.fn(), clearCookie: vi.fn() };
    new AuthController({} as never).logout({ headers: { cookie: `pm_session=${token}` } }, res as never);
    expect(revokedSessions.isRevoked('gone')).toBe(true);
    expect(res.clearCookie).toHaveBeenCalledTimes(2);
  });

  it('distinct sessions get distinct ids', () => {
    const jwt = new JwtService({ secret: 's' });
    const a = jwt.decode(jwt.sign({ sub: 'x', jti: crypto.randomUUID() }));
    const b = jwt.decode(jwt.sign({ sub: 'x', jti: crypto.randomUUID() }));
    expect(a.jti).not.toBe(b.jti);
  });
});
