import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request, Response } from 'express';
import { LoginRateLimitService } from './login-rate-limit.service';

@Injectable()
export class LoginRateLimitGuard implements CanActivate {
  constructor(private readonly limiter: LoginRateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    // Express only uses forwarded headers when explicitly configured to trust
    // the deployment's proxy. Never read X-Forwarded-For directly here.
    const ip = request.ip || request.socket.remoteAddress || 'unknown';
    const result = await this.limiter.consume(ip, request.body?.email);
    if (result.allowed) return true;
    http.getResponse<Response>().setHeader('Retry-After', String(result.retryAfter));
    throw new HttpException(
      `Too many sign-in attempts. Please try again in ${result.retryAfter} seconds.`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}