import { Controller, Get, Post, Body, Req, Res, UseGuards, HttpCode } from '@nestjs/common';
import type { Response } from 'express';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './jwt-auth.guard';
import { AUTH_COOKIE, fromCookie } from './jwt.strategy';
import { CSRF_COOKIE, cookieOpts, newCsrfToken, revokedSessions } from './session';

interface AuthedRequest {
  user: { id: string; email: string; name: string; jti?: string; exp?: number };
}

type CookieRes = Pick<Response, 'cookie' | 'clearCookie'>;

/** Sets the session + a fresh CSRF token; returns the token so SPA clients on another origin can use it. */
function issue(res: CookieRes, accessToken: string) {
  const csrf = newCsrfToken();
  res.cookie(AUTH_COOKIE, accessToken, cookieOpts());
  res.cookie(CSRF_COOKIE, csrf, cookieOpts(false));
  return csrf;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    const { access_token, user } = await this.auth.login(dto);
    const csrf_token = issue(res, access_token);
    return { user, csrf_token };
  }

  /** Clears the session and revokes its id. Public so an expired session can still sign out. */
  @Post('logout')
  @HttpCode(200)
  logout(@Req() req: { headers?: { cookie?: string } }, @Res({ passthrough: true }) res: Response) {
    const token = fromCookie(req ?? {});
    if (token) {
      try {
        const [, body] = token.split('.');
        const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as { jti?: string; exp?: number };
        revokedSessions.revoke(p.jti, p.exp);
      } catch {
        /* malformed token: nothing to revoke */
      }
    }
    const { maxAge: _m, ...opts } = cookieOpts();
    res.clearCookie(AUTH_COOKIE, opts);
    res.clearCookie(CSRF_COOKIE, { ...opts, httpOnly: false });
    return { success: true };
  }

  /** Live account from the database; also re-issues the CSRF token for page reloads. */
  @ApiCookieAuth()
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: AuthedRequest, @Res({ passthrough: true }) res?: Response) {
    const user = await this.auth.profile(req.user.id);
    if (!res) return user;
    const csrf = newCsrfToken();
    res.cookie(CSRF_COOKIE, csrf, cookieOpts(false));
    res.setHeader?.('X-CSRF-Token', csrf);
    return user;
  }

  /**
   * Rotates the session: a new token (new jti) and CSRF token are issued and
   * the old session id is revoked, so a stolen previous cookie is useless.
   */
  @ApiCookieAuth()
  @UseGuards(JwtAuthGuard)
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    const { access_token, user } = await this.auth.refresh(req.user.id);
    revokedSessions.revoke(req.user.jti, req.user.exp);
    const csrf_token = issue(res, access_token);
    return { user, csrf_token };
  }
}
