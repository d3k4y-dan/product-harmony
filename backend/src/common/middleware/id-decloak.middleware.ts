import type { NextFunction, Request, Response } from 'express';
import { uncloakPayload, uncloakText } from '../id-cipher';

/**
 * Inbound counterpart of the cloaking interceptor: translates the opaque public
 * refs the frontend holds back into real database UUIDs before routing, so
 * route params, query strings and bodies reach controllers unchanged.
 */
export function idDecloakMiddleware(req: Request, _res: Response, next: NextFunction) {
  if (req.url && req.url.includes('ref_')) req.url = uncloakText(req.url);
  if (req.query && typeof req.query === 'object') {
    const q = req.query as Record<string, unknown>;
    for (const k of Object.keys(q)) q[k] = uncloakPayload(q[k]);
  }
  if (req.body && typeof req.body === 'object') {
    req.body = uncloakPayload(req.body);
  }
  next();
}
