# TeamFlow Frontend (`teamflow_frontend`)

Next.js 16 App Router frontend adapted from TeamFlow to work with the Spring Boot + PostgreSQL `teamflow_backend` REST API.

## Environment Setup

Copy `.env.example` to `.env`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8080
API_URL=http://localhost:8080
```

- When `NEXT_PUBLIC_API_URL` is set, browser requests call `${NEXT_PUBLIC_API_URL}/auth/*` and `${NEXT_PUBLIC_API_URL}/tasks/*` with `Authorization: Bearer <token>`.
- When `NEXT_PUBLIC_API_URL` is left empty, requests fall back to `/api/*` and are proxied at runtime by `src/app/api/[...path]/route.ts` to `API_URL`.

## Development & Build

```bash
npm install
npm run dev
npm run build
npm run lint
```

## Seeded Demo Accounts (via `DataSeeder` in `teamflow_backend`)

| User | Email | Password | Role |
| :--- | :--- | :--- | :--- |
| Alex Rivera | `user@zenonelabs.com` | `User@123` | `USER` (own tasks) |
| Sarah Chen | `admin@zenonelabs.com` | `Admin@123` | `ADMIN` (all workspace tasks) |
