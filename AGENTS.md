<INSTRUCTIONS>
Use llms/elysia-llms.txt as the primary reference for framework details and conventions.
Use llms/supabase-llms.txt as the reference for Supabase-specific details and conventions.
API responses must follow the shared response transformer in src/utils/response.ts.

## Recommended skills

Use these when available and relevant. Read the selected skill's SKILL.md first.

- `ask-matt` (Matt Pocock) is a user-invoked guide for choosing a skill or workflow. Suggest it when the user is unsure where to start.
- `ponytail` is the default for focused fixes and dependency updates. Make the smallest complete change, reuse existing helpers, and verify the affected behavior.
- `codebase-design` helps when changing module interfaces. For example, keep Supabase and Prisma details behind service functions so routes can be tested through a small interface.

## Verification

Run `bun run check` and `bunx biome check .` for code changes. Only `bun run lint:fix` rewrites files.
Run relevant tests with `bun test` and report missing coverage separately from passing tests.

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
