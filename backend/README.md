# Product Management — Backend (NestJS + TypeORM + MySQL)

## Setup

```bash
cp .env.example .env
npm install
npm run start:dev
```

MySQL must be running locally. `synchronize: true` auto-creates the `products` and `users` tables on first run. Turn this off and use migrations before production.

- API base: `http://localhost:3000/api/v1`
- Swagger UI: `http://localhost:3000/api/docs`

## Auth

- `POST /api/v1/auth/register` — `{ email, name, password }`
- `POST /api/v1/auth/login` — `{ email, password }` → `{ access_token, user }`
- `GET  /api/v1/auth/me` — requires `Authorization: Bearer <token>`

### Login throttling

Only `POST /auth/login` is throttled, before database lookup/password verification.
Defaults allow **5 attempts per IP + normalized email** and **30 attempts per IP**
within a **60-second fixed window**. All attempts count, including successful and
malformed submissions; rejected attempts do not extend the window. Accounts are
not locked across IP addresses, so one attacker cannot globally lock out a user.
Responses use the existing error envelope with HTTP 429 and `Retry-After` seconds;
the sign-in form already displays the server's retry message.

Configure `AUTH_RATE_LIMIT_WINDOW_SECONDS`, `AUTH_RATE_LIMIT_MAX_ATTEMPTS`,
`AUTH_RATE_LIMIT_IP_MAX_ATTEMPTS`, `AUTH_RATE_LIMIT_MAX_LOCAL_KEYS`, and
`AUTH_RATE_LIMIT_PREFIX` in the environment. Use a unique prefix per environment.
Set `AUTH_RATE_LIMIT_REDIS_ENABLED=true` to share atomic counters across replicas
using the existing `REDIS_HOST/PORT/PASSWORD/DB`. This is independent of BullMQ.
Docker Compose, Helm, and Kubernetes configurations enable it by default; direct
local development defaults to memory-only and does not require Redis.

Local counters are always maintained, bounded to 10,000 keys by default. Redis
errors use these counters rather than bypassing protection, with one-second
connection/command timeouts. Capacity exhaustion conservatively rejects new
identities until expired keys free space. Fallback limits are **per process** and
reset on restart; they are not equivalent to distributed Redis protection. Redis
recovery may also split effective attempt budgets across the outage boundary.

Behind a reverse proxy, set `TRUST_PROXY` to its exact trusted addresses/CIDRs
(comma-separated), and configure the proxy to overwrite forwarded client headers.
Leave it empty for direct clients. Do not use `true`, hop counts, or broadly trusted
networks. Without this setup proxied clients share the proxy IP budget. This custom
limiter requires maintenance and does not replace network-level abuse protection.

## Products (all require Bearer token)

- `GET    /api/v1/products?search=<term>&page=1&limit=20` — `search` filters by `productCode` OR `product_barcode`
- `GET    /api/v1/products/:id`
- `POST   /api/v1/products`
- `PATCH  /api/v1/products/:id`
- `DELETE /api/v1/products/:id` (soft delete — sets `deleted_at` / `deleted_by`)

## Response envelope

Every success response is wrapped by `ResponseInterceptor`:

```json
{
  "success": true,
  "statusCode": 200,
  "path": "/api/v1/products",
  "timestamp": "2026-07-20T12:00:00.000Z",
  "data": { ... }
}
```

Errors go through `HttpExceptionFilter` with the same shape and `success: false`.

## Validation

`class-validator` DTOs enforce the DB precision:
- `baseQty`, `weight` — max 3 decimal places
- `buyingPrice`, `sellingPrice` — max 2 decimal places
- `productCode` — required, ≤ 255, unique
- `product_barcode` — optional, ≤ 255, indexed
