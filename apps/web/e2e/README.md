# Playwright e2e (Phase 2)

Browser-level e2e against the real `apps/web` UI, driving a real running
`apps/api` underneath it. Reuses Phase 1's fixtures
(`apps/api/e2e/fixtures/*`) for data setup, see
`plans/garethhaagman/22122026-e2e-testing-strategy/change.md`.

`playwright.config.ts` does not boot either app itself (`webServer` is
unset): both apps need a specific boot order and DB migration step that
Playwright's own orchestration doesn't model well for a two-app setup. Start
them yourself first.

## Running locally

1. Postgres and Redis up (`docker compose up -d postgres redis` from the
   repo root).
2. Migrate: `DATABASE_URL=postgres://wire:wire_dev_password@localhost:5432/wire bun run db:migrate`
   (run from the repo root; substitute your own DB if different).
3. Start `apps/api` on port 3001 against that same database, e.g.:

   ```
   NODE_ENV=development PORT=3001 \
   DATABASE_URL=postgres://wire:wire_dev_password@localhost:5432/wire \
   REDIS_URL=redis://localhost:6379 \
   BETTER_AUTH_SECRET=<32+ chars> APP_SECRET=<32+ chars> \
   BETTER_AUTH_URL=http://localhost:3001 WEB_ORIGIN=http://localhost:5173 \
   bun --cwd apps/api src/main.ts
   ```
4. Start `apps/web` on port 5173: `bun --cwd apps/web --bun vite --port 5173`.
5. From `apps/web`: `bun run e2e`.

`playwright.config.ts` loads `apps/api/.env` (if present) into
`process.env` so the fixture adapter's `parseApiEnv()` calls succeed without
duplicating config, but the apps/api process you start in step 3 must be
using the _same_ values, since Playwright's fixtures and apps/api both
validate the session cookie against `BETTER_AUTH_URL`'s origin.

## Why specs live where they do

`apps/web/e2e/support/fixtures.ts` imports `apps/api/e2e/fixtures/*`
directly via relative paths (not a package import) to seed data ahead of a
test, the same `withAuthedUser()` to `withWorkspace()` to `withChannel()`
layering Phase 1 uses, just called from Playwright instead of `bun:test`.
Two cross-runtime constraints shape how that import chain is written:

- Playwright's module loader can't parse NestJS/TypeORM decorators, so
  anything it imports (even transitively) must avoid decorator-bearing
  files. `apps/api/e2e/support/boot-nest-app.ts` carries all the Nest-boot
  logic specifically so `environment.ts` (which Playwright's fixtures touch
  via the shared fixture files) stays decorator-free; it's only reached via
  a dynamic `import()` that the `bun:test` path takes.
- Playwright's resolver only falls back from `.js` to `.ts` for _relative_
  imports, not bare package specifiers, so fixtures import straight into
  `packages/db/src/repositories/*.ts` with relative paths rather than
  through the `@wire/db` barrel.

## CI

Runs as its own job (`e2e-playwright` in `.github/workflows/ci.yml`),
parallel to the Phase 1 `e2e`/`e2e-kafka` jobs: boots Postgres/Redis via
GitHub `services:`, migrates, starts `apps/api` and `apps/web` as background
processes, polls both for health, then runs `bun run e2e`. `continue-on-error`
during the same initial shakeout period as the other e2e jobs.
