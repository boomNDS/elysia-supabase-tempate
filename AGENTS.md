<INSTRUCTIONS>
Use llms/elysia-llms.txt as the primary reference for framework details and conventions.
Use llms/supabase-llms.txt as the reference for Supabase-specific details and conventions.
API responses must follow the shared response transformer in src/utils/response.ts.

## Recommended skills

Use these when available and relevant. Read the selected skill's SKILL.md first.

- `ask-matt` (Matt Pocock) is a user-invoked guide for choosing a skill or workflow. Suggest it when the user is unsure where to start.
- `ponytail` is the default for focused fixes and dependency updates. Make the smallest complete change, reuse existing helpers, and verify the affected behavior.
- `codebase-design` helps when changing module interfaces. For example, keep Supabase and Prisma details behind service functions so routes can be tested through a small interface.

## Architecture

- Keep cluster startup and signal handling in `src/index.ts` and worker lifecycle in `src/server.ts`. Build the Elysia app in `src/app.ts` without starting a listener on import.
- Put request and response schemas in `src/schemas/`. Infer handler types from Elysia schemas and scoped guards. Keep handlers thin and put business logic in `src/services/`.
- Return `ok(data)` from the shared transformer. Throw `ApiError` only with public messages. Test both input validation and response validation. Keep OpenAPI summaries, examples and bearer requirements current.
- Reuse `requireSession()`, `requireAdmin()` and the shared authorization check. Derive roles from the Supabase profile. Use a fresh public client for each authentication flow. Never expose the service key.
- Profile operations and admin provisioning use the same Supabase project. PostgreSQL at `DATABASE_URL` coordinates quotas, cron claims and cleanup. Keep migrations manual and independent of application startup. Keep `/health` independent of database readiness.
- Validate settings in `src/config/schema.ts`, expose them through `src/config/index.ts`, and update `.env.example` and Compose together. For sensitive actions, record audit events using verified IDs. Keep credentials, request bodies, email addresses and query strings out of logs.

## Testing and verification

- Install with `bun install --frozen-lockfile`. Regenerate Prisma Client with `bun run prisma:generate` after schema or Prisma changes.
- Run `bun run lint`, `bun run check`, `bun test` and `git diff --check`. Use `bun run lint:fix` for intentional rewrites. Add regression tests for behavior changes.
- Use `createApp().handle(new Request(...))` for route tests. Use a listening server for peer-IP limits. The offline suite uses local fixtures and a loopback stub.
- Run `bun tests/database.integration.ts` on a disposable, already migrated `template_test` database via `TEST_DATABASE_URL`. Run `bun tests/auth.integration.ts` separately against a disposable local Supabase project. See README for setup. Never use production credentials or data for tests.
- For runtime changes, check Docker liveness and shutdown. Report skipped checks, changed client contracts and deployment steps. Keep commits focused and independently testable.

## Commits

Follow the Conventional Commits format when writing commit messages.

Commit format:
<type>(<scope>): <subject>

Rules:

- Header is mandatory; keep under 100 chars.
- Blank line between header/body/footer.
- Types: feat, fix, docs, style, refactor, perf, test, build, ci, chore.
- Scope optional. Subject imperative, lowercase, no period.
- Breaking changes in footer: BREAKING CHANGE: <description>.

Examples:
feat(auth): add login validation
fix: resolve memory leak in data stream
feat(api): remove deprecated v1 endpoints
BREAKING CHANGE: v1 endpoints removed; use v2
</INSTRUCTIONS>
