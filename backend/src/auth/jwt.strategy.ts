import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import type { RoleCode } from '../master-data/role.entity';
import { decodeId } from '../common/id-cipher';
import { revokedSessions } from './session';

export const AUTH_COOKIE = 'pm_session';

/** Reads the httpOnly session cookie (the only accepted credential; Bearer headers are ignored). */
export function fromCookie(req: { headers?: { cookie?: string } }): string | null {
  const raw = req?.headers?.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === AUTH_COOKIE) {
      return decodeURIComponent(part.slice(i + 1).trim());
    }
  }
  return null;
}

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: RoleCode | null;
  jti?: string;
  exp?: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([fromCookie]),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET', 'dev-secret'),
    });
  }

  async validate(payload: JwtPayload) {
    // Rotated or signed-out sessions are dead even if the JWT has not expired.
    if (await revokedSessions.isRevokedAsync(payload.jti)) throw new UnauthorizedException('Session has ended');
    return {
      id: decodeId(payload.sub),
      email: payload.email,
      name: payload.name,
      role: payload.role,
      jti: payload.jti,
      exp: payload.exp,
    };
  }
}
