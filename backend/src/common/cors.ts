/**
 * CORS options for the cookie session. Credentials are always allowed so the
 * browser sends the httpOnly cookie; origins come from CORS_ORIGIN (comma
 * separated). Unset reflects the request origin (local development only).
 */
export const ALLOWED_HEADERS = ['Content-Type', 'X-CSRF-Token'];

export function buildCorsOptions(raw = process.env.CORS_ORIGIN ?? '') {
  const origins = raw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  return origins.length
    ? { origin: origins, credentials: true, allowedHeaders: ALLOWED_HEADERS, exposedHeaders: ['X-CSRF-Token'] }
    : { origin: true as const, credentials: true, allowedHeaders: ALLOWED_HEADERS, exposedHeaders: ['X-CSRF-Token'] };
}
