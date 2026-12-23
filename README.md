# elysia-supabase-template ![Bun](https://img.shields.io/badge/Bun-1.4.2-black?logo=bun&logoColor=white) ![Elysia](https://img.shields.io/badge/Elysia-1.4.34-blue) ![Biome](https://img.shields.io/badge/Biome-2.6.12-green)

Elysia boilerplate + Supabase Auth + Postgres DB.
Starter Elysia/Bun backend with Supabase Auth, Prisma (Postgres), React Email/Resend, clustering, rate limiting, CORS, logging, OpenAPI docs, and admin/role enforcement.

## Structure

- `src/app.ts` – Elysia app factory (prefix `/`), middleware, routes.
- `src/index.ts` – cluster bootstrap/startup.
- `src/routes/` – route modules (`auth`, `admin`, `email`, `system`).
- `src/services/` – email helpers.
- `src/schemas/` – request validation (Elysia `t.*`).
- `src/lib/` – Prisma client, Supabase client, logger.
- `src/config/` – env parsing and normalized config.
- `src/utils/` – security headers, docs guard, password checks.
- `prisma/` – Prisma schema, migrations, seed.

## Overview / Architecture

- **Framework/runtime**: Elysia on Bun with clustering (`cluster`), rate limiting, CORS, security headers, and OpenAPI docs at `/docs`.
- **Auth**: Supabase Auth (email/password + magic link) with access/refresh tokens and admin guard via profiles.
- **Data**: Prisma/Postgres `profiles` table aligned to Supabase `auth.users`. The optional seed promotes a verified profile.
- **Email**: React Email templates with Resend sender.
- **Logging**: JSON request logs with generated request IDs and environment-driven levels.
- **Routing**: API served under `/`; routes split by domain in `src/routes`.
- **Prisma 7 config**: datasource URL lives in `prisma.config.ts` (not `schema.prisma`). Migrations require `DATABASE_URL`; runtime uses the Prisma Postgres adapter (`@prisma/adapter-pg`) with `pg` pool.

```mermaid
flowchart LR
  Client[Client / API Consumer] -->|HTTP| Elysia[Elysia App]
  Elysia --> Routes[Routes: auth/admin/email/system]
  Routes --> Auth[Supabase Auth]
  Routes --> Services[Services: email]
  Routes --> Prisma[Prisma Client]
  Prisma --> Postgres[(Postgres DB)]
  Services --> Resend[Resend Email API]
  Elysia --> Docs[/docs OpenAPI/]
```

## Features

- Supabase Auth (email/password + magic link) with access/refresh tokens and profile sync.
- Prisma/Postgres schema (profiles + rate limits) with optional admin provisioning.
- React Email + Resend send endpoint.
- Docker Compose for Postgres; clustering via Node `cluster`; structured JSON logging.
- OpenAPI docs at `/docs`.

## Setup

1. Install Bun 1.4.2+ (recommended via `asdf` with `.tool-versions`), then dependencies: `bun install`
2. Copy `.env.example` to `.env` and set:
   - Required: `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CORS_ORIGINS` (explicit origins in prod, not `*`).
   - Auth/Admin: `ADMIN_ROLE`, `FRONTEND_URL`, `SUPABASE_MAGIC_LINK_REDIRECT_URL`, `SUPABASE_PASSWORD_RESET_REDIRECT_URL`, `SIGNUP_MIN_PASSWORD_LENGTH`, `SIGNUP_PWNED_CHECKS`, `SIGNUP_RATE_LIMIT_WINDOW_MS`, `SIGNUP_RATE_LIMIT_MAX`.
   - Email: `RESEND_API_KEY`, `EMAIL_FROM` if using emails.
3. Start Postgres: `docker compose up -d db`
4. Migrate manually with `bunx prisma migrate deploy` (Prisma 7 reads the URL from `prisma.config.ts` or env; `schema.prisma` no longer contains `url`).
5. Generate Prisma client: `DATABASE_URL=... bun run prisma:generate`
6. Run: `bun --watch src/index.ts` (or `docker compose up --build`)
7. Commits: follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0-beta.4/) for commit messages.

## Supabase Setup Guide

1. Create a new Supabase project and copy the project URL and API keys.
   - Use the new keys: `SUPABASE_PUBLISHABLE_KEY` (client) and `SUPABASE_SECRET_KEY` (server).
2. Run `bunx prisma migrate deploy` against the Supabase database. If Compose uses a separate PostgreSQL database, migrate it too. The API uses Supabase for profiles and `DATABASE_URL` for readiness, rate limits, audit records, mutation receipts and cleanup.
3. The migration enables RLS on `profiles`, `rate_limit`, `audit_event` and `mutation_receipt` and removes direct access for `anon` and `authenticated`. Use the backend for profile updates. Never grant clients write access to `role` or `banned`. The backend uses the service key for profiles and a table owner or privileged database connection for rate limits. Review any existing custom grants and policies before deploying.
4. Set `.env` values: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and optional redirect URLs.
   - Use `SUPABASE_PUBLISHABLE_KEY` on the frontend.
   - Keep `SUPABASE_SECRET_KEY` server-only.
5. Configure Supabase Auth Redirect URLs to include:
   - Magic link: `${FRONTEND_URL}/auth`
   - Password reset: `${FRONTEND_URL}/auth/forget`

### Migration Note (Legacy Keys)

- Supabase replaced `anon` and `service_role` keys with `publishable` and `secret`.
- If your existing setup uses `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY`, replace them with:
  - `SUPABASE_PUBLISHABLE_KEY` (client/frontend)
  - `SUPABASE_SECRET_KEY` (server-only)

## Magic Link Flow (Frontend)

This backend exposes `POST /auth/magic-link` which sends the Supabase magic link email.

1. Frontend requests a magic link:
```ts
await fetch("http://localhost:3000/auth/magic-link", {
	method: "POST",
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify({ email }),
});
```

2. User clicks the email link and is redirected to `${FRONTEND_URL}/auth` with a code in the URL.
3. On the frontend, exchange the code for a session using Supabase JS:
```ts
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const { data, error } = await supabase.auth.exchangeCodeForSession(
	window.location.href,
);
```

4. Use `data.session.access_token` as the `Authorization: Bearer <token>` header when calling protected backend endpoints like `/auth/me`.

## Frontend Auth Flow Cheat Sheet

Use these patterns to complete the full auth flow from the frontend.

### 1) Signup (email + password)

```ts
await fetch(`${API_URL}/auth/signup`, {
	method: "POST",
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify({ email, password, name }),
});
```

### 2) Login (email + password)

```ts
const res = await fetch(`${API_URL}/auth/login`, {
	method: "POST",
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify({ email, password }),
});
const { accessToken, refreshToken } = (await res.json()).data;
```

### 3) Magic link request + exchange

```ts
await fetch(`${API_URL}/auth/magic-link`, {
	method: "POST",
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify({ email }),
});
```

```ts
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const { data, error } = await supabase.auth.exchangeCodeForSession(
	window.location.href,
);
```

### 4) Password reset

```ts
await fetch(`${API_URL}/auth/forgot-password`, {
	method: "POST",
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify({ email }),
});
```

Configure the Supabase **Reset Password** email template to link to your frontend with `{{ .RedirectTo }}#token_hash={{ .TokenHash }}`. Set `SUPABASE_PASSWORD_RESET_REDIRECT_URL` to the allowed frontend reset page. Read and clear the fragment before loading analytics. Submit only when the user chooses a new password. Ordinary access tokens cannot be used on this endpoint. A consumed or expired link requires a fresh email.

```ts
const tokenHash = new URLSearchParams(location.hash.slice(1)).get("token_hash");
history.replaceState(null, "", location.pathname);
await fetch(`${API_URL}/auth/reset-password`, {
	method: "POST",
	headers: { "Content-Type": "application/json" },
	body: JSON.stringify({ tokenHash, password }),
});
```

### 5) Authenticated request

```ts
await fetch(`${API_URL}/auth/me`, {
	headers: { Authorization: `Bearer ${accessToken}` },
});
```

### 6) Logout

```ts
await fetch(`${API_URL}/auth/logout`, {
	method: "POST",
	headers: { Authorization: `Bearer ${accessToken}` },
});
```

## Key Endpoints (prefix `/`)

- Auth: `/auth/signup`, `/auth/refresh`, `/auth/login`, `/auth/magic-link`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/logout`, `/auth/me`, `/auth/profile`
- Admin: `GET /admin/users?page=1&limit=25` returns `data.profiles`, `data.viewer` and `data.pagination` with `page`, `limit` and `hasNext`. Pages start at 1 and the maximum limit is 100. Results sort by creation time descending, then ID ascending. Use `PATCH /admin/users/:id/role` with a UUID to change a role.
- Email: `/email/send` (admin only)
- System: `/health` (liveness), `/ready` (database readiness)
- Docs: `/docs` and `/docs/json` include authentication endpoints, bearer requirements, response schemas and example values.

## Operating the API

- Docker checks `/health` on the configured port. Compose does not run migrations or wait for database readiness. During shutdown the primary stops replacing workers, allows up to eight seconds to drain requests and then terminates remaining workers.
- Configuration is validated at startup. Use ports 1–65535 and worker counts 0–256 (0 selects available parallelism). Production requires explicit HTTP(S) origins. Set `EMAIL_FROM` to a sender verified by your email provider.
- Default per-IP limits are 100 requests per minute globally, 10 logins and 5 each for signup, magic links, recovery email requests and password resets. Each endpoint has a separate counter. See `.env.example` for overrides. A 429 response includes `Retry-After` in seconds.
- Sensitive account operations, admin actions and seeding produce JSON audit events on stdout independently of `LOG_LEVEL`. Events include outcome, status and available request, actor and target IDs. Configure retention and restricted access in your log collector. Roles use 1–64 letters, digits, underscores or hyphens.

- Send `POST /auth/refresh` with `{"refreshToken":"..."}` and replace both tokens with the values in `data`. Logout revokes refresh for that session. Existing access tokens can remain valid until expiry.
- Use `/health` to check the process and `/ready` to probe PostgreSQL. A failed database probe returns 503. The probe does not check Supabase Auth or email delivery.
- Responses carry a server-generated `x-request-id`. JSON request logs use route templates and omit bodies, authorization headers and query strings.
- Migrate before starting workers. PostgreSQL coordinates fixed windows across workers and replicas. Failed requests count, including invalid signups. A database outage returns 503 on limited routes. Client identity defaults to the socket peer. Configure trusted proxies below when clients share a reverse proxy.
- Cleanup runs at midnight UTC and keepalive every ten minutes. Each job claims its time slot once. A failed claim holder is not retried until the next slot. Cleanup removes counters older than 30 days, including IP-based keys.
- The profile creation time index supports admin listing. The rate limit timestamp index supports cleanup. Primary keys cover profile lookup and counter updates.

### Request and database limits

| Setting                 | Default | Behavior                                                                                                                                                 |
| ----------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MAX_BODY_BYTES`        | 65536   | Bun rejects oversized bodies, including chunked uploads, with HTTP 413. Transport-level rejections can have an empty body.                               |
| `TRUSTED_PROXIES`       | empty   | Comma-separated IP addresses or IPv4/IPv6 CIDRs. Only include proxies you control that overwrite or append the actual peer address to `X-Forwarded-For`. |
| `DB_POOL_MAX`           | 5       | PostgreSQL connections per worker, shared by Prisma and direct queries. Budget for workers × replicas × pool size plus maintenance connections.          |
| `DB_POOL_IDLE_MS`       | 30000   | Release idle connections after 30 seconds.                                                                                                               |
| `DB_CONNECT_TIMEOUT_MS` | 2000    | Maximum connection or pool checkout wait.                                                                                                                |
| `EXTERNAL_TIMEOUT_MS`   | 10000   | Per-request timeout for Supabase, Resend and HIBP. A workflow can make multiple requests.                                                                |
| `AUDIT_RETENTION_DAYS`  | 30      | Daily cleanup removes older database audit events. Configure stdout retention separately.                                                                |

Forwarded addresses are read from right to left until the first untrusted hop. Malformed hops fall back to the socket peer. Keep the proxy list empty on a directly exposed service.

Apply `20261223010000_audit_retention` and `20261223020000_idempotency` manually using `bunx prisma migrate deploy` before deploying. The backend needs access to both tables. HTTP audit events are written after the response and the seed records its own outcome. Persistence is best effort. If PostgreSQL is unavailable, the stdout event remains available. Restrict access to both stores.

### Retrying mutations

Use an optional `Idempotency-Key` header on `PATCH /auth/profile`, `PATCH /admin/users/:id/role` and `POST /email/send`. Generate a fresh UUID for each intended mutation and reuse it only for retries. Keys accept 1–128 letters, digits, dots, underscores, colons or hyphens.

```ts
const key = crypto.randomUUID();
const send = () =>
	fetch(`${API_URL}/auth/profile`, {
		method: "PATCH",
		headers: {
			Authorization: `Bearer ${accessToken}`,
			"Content-Type": "application/json",
			"Idempotency-Key": key,
		},
		body: JSON.stringify({ name: "Alex" }),
	});
```

Authorization and rate limiting still apply on every attempt. For 24 hours, the same actor, operation, key and input replay the original result or sanitized error. Concurrent attempts and changed input return 409. The database stores hashed keys and input fingerprints plus the result, which can include profile data. Daily cleanup deletes expired receipts. Authentication tokens and passwords are excluded. Resend also receives the scoped key.

If the process stops after reserving a key, the receipt can remain pending until expiry. Verify the external outcome before using a new key. Without the header, mutations run normally.

### Integration tests

Run `bun test` for offline tests. CI also migrates a disposable PostgreSQL database named `template_test`. To repeat locally, set `TEST_DATABASE_URL` to a loopback URL using `127.0.0.1` and that database name, run `DATABASE_URL="$TEST_DATABASE_URL" bunx prisma migrate deploy`, then `bun tests/database.integration.ts`. The test resets loopback counters.

For auth tests, start a disposable local Supabase project with email confirmation disabled. Export `API_URL`, `ANON_KEY`, `SERVICE_ROLE_KEY` and `DB_URL` from its `supabase status -o env` output. Run `DATABASE_URL="$DB_URL" bunx prisma migrate deploy` followed by `bun tests/auth.integration.ts`. The suite creates and removes a test user and uses a generated recovery link without sending email.

## Notes

- Profiles live in `public.profiles`, aligned to Supabase `auth.users`. Auth is managed by Supabase; Prisma does not create auth users.
- Roles: Prisma `Profile.role` (default `user`); only an unbanned profile with the configured `ADMIN_ROLE` has admin access. Email allowlists are ignored.
- After verifying an account and signing in once, confirm its UUID in the intended Supabase project and run `SEED_ADMIN_USER_ID=<uuid> bunx prisma db seed` with the placeholder replaced. The seed updates the existing Supabase profile only. It never creates credentials or promotes a user by email. Review previously seeded accounts and rotate any legacy default passwords.

## Contributing

Define input schemas in `src/schemas/` and response contracts in `src/schemas/responses.ts`. Let Elysia infer handler parameters from the schemas and scoped guards. Keep auth workflows in `src/services/auth-service.ts`. Return successes with `ok` from the shared transformer. Throw `ApiError` only with a public message. The global handler returns 400 for invalid input and 500 for invalid output.

- Open to contributions and suggestions. Feel free to open issues or PRs.

## References

- Elysia best practices: https://elysiajs.com/essential/best-practice
- Supabase Auth docs: https://supabase.com/docs/guides/auth

## Upgrading from January 2026

Use Bun 1.4.2 with `bun install --frozen-lockfile`. Set the environment variables described above, then run `bun run prisma:generate`, `bun run lint`, `bun run check` and `bun test`. Lint now checks without writing. Use `bun run lint:fix` to apply fixes.

### Elysia 1.4.22 to 1.4.34

[1.4.33](https://github.com/elysiajs/elysia/releases/tag/1.4.33) hardened request parsing and response handling. [1.4.34](https://github.com/elysiajs/elysia/releases/tag/1.4.34) fixed query array validation, header decoding in dynamic mode and default route parameters. This app uses the default compilation mode and does not set the deprecated `handler.standardHostname` option.

In `src/app.ts`, `createApp()` registers the production docs guard before OpenAPI. Routes use Elysia schemas for input validation and scoped session or admin checks for protected handlers. The shared after-handler runs across the route plugins. The following application fixes affect existing clients.

- Read success payloads under `data`. For example, `GET /health` now returns `{"status":200,"message":"ok","data":{"uptimeMs":123}}`.
- Validation errors return HTTP 400 with `{"status":400,"message":"validation failed"}`. The response omits submitted values. Missing credentials on protected routes return HTTP 401 with the original error message.
- Production requests to `/docs` and `/docs/json` require an authorized admin bearer token. The OpenAPI document keeps its standard format.

Prisma CLI, client and PostgreSQL adapter are pinned together at 7.10.1. Apply the pending migrations manually before upgrading workers. Dependency overrides cover advisories in Prisma tooling and React Email's HTML parser. Recheck them when upgrading those packages, especially the domutils 4 override. Prisma pins older versions of effect and mysql2. Keep their overrides until upstream versions pass the audit without them. Lodash now resolves within its upstream range. The email test exercises both HTML rendering and text conversion.
