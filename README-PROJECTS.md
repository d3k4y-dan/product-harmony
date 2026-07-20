# Product Management — Full Stack

Two independent, downloadable projects living in this repo:

- [`backend/`](./backend) — NestJS + Express + TypeORM + MySQL + Swagger + JWT auth
- [`frontend/`](./frontend) — Vite + React + TypeScript + React Router DOM + Tailwind CSS

They are **not** wired into the Lovable preview (Lovable runs on Cloudflare Workers / TanStack Start, which cannot host NestJS or MySQL). Download / clone the repo and run each project locally.

## Quick start

### 1. Backend

```bash
cd backend
cp .env.example .env      # fill DB + JWT_SECRET
npm install
npm run start:dev
```

- API base: `http://localhost:3000/api/v1`
- Swagger UI: `http://localhost:3000/api/docs`

### 2. Frontend

```bash
cd frontend
cp .env.example .env      # VITE_API_URL=http://localhost:3000/api/v1
npm install
npm run dev
```

- App: `http://localhost:5173`

## Auth

Local JWT auth (register / login) is implemented in the backend. The frontend stores the token in `localStorage` and attaches it as `Authorization: Bearer <token>` on every API call. `created_by` / `updated_by` / `deleted_by` are populated from the authenticated user.

## Theme

White · Black · Golden Yellow · Brown · Green (and shades). Tokens in `frontend/src/index.css`.
