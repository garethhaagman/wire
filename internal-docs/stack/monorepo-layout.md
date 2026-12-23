# TypeScript monorepo layout

## Tooling

- **Runtime / package manager / workspaces**: Bun (`bun.lock`, `workspaces` in the root `package.json`). Apps run TypeScript directly: `apps/api` has no build step.
- **Build orchestration**: Turborepo (task graph, local cache only, no vendor remote cache, keeping "no managed services" true).
- **TypeScript**: `strict: true` plus `exactOptionalPropertyTypes`, shared via `tsconfig.base.json`; each package runs `tsc --noEmit`.
- **Lint/format**: [Ultracite](https://www.ultracite.ai) (Biome) at the root for generic lint + format, plus a separate ESLint pass scoped to the repo's own rule plugins (`@wire/eslint-plugin-wire-api`, `@wire/eslint-plugin-wire-ui`) for Wire-specific/architectural rules Biome can't express, knip for unused files/exports.
- **Testing**: `bun test` (only in some packages, `apps/docs` and `packages/ui-config` among them). A contract suite that replays `openapi.yaml` against the running `api` is still planned (ties into [sdks/](../../documentation/sdks) drift checks).

## Directory structure

```text
wire/
├── apps/
│   ├── api/                     # NestJS HTTP + SSE service; also runs background workers (RUN_WORKERS)
│   ├── worker/                  # Bun service: durable agent-run execution, Kafka-driven mention triggering
│   ├── web/                     # Vite + React client shell, driven by UiConfig
│   └── docs/                    # Vite + React docs site: documentation/ pages + OpenAPI reference
├── packages/
│   ├── types/                   # @wire/types: API resource/event types, zero runtime deps
│   ├── db/                      # @wire/db: Database (pg pools), typed query functions, migrations
│   ├── config/                  # @wire/config: env var parsing/validation (zod), shared across apps
│   ├── harness/                 # @wire/harness: model selection today; provider adapters later (see below)
│   ├── ui/                      # @wire/ui: components, icons, theme CSS, applyTheme; Storybook
│   ├── ui-config/               # @wire/ui-config: UI config schema, resolver, theme projection
│   ├── eslint-config/           # shared ESLint parser config for the wire-rules packages
│   ├── eslint-plugin-wire-api/  # API rules (require-permission, no-bare-error-throw, no-numeric-id, etc.)
│   └── eslint-plugin-wire-ui/   # UI rules (no-hardcoded-colors, …)
├── infra/                       # Pulumi TypeScript program, see infra-pulumi.md (infra/kafka/ is the one
│                                 # exception: plain committed Docker Compose/Debezium config, not Pulumi)
├── documentation/               # this spec
├── docker-compose.yml           # Postgres + Redis for local dev; full stack under the `docker` profile
├── Makefile                     # `make dev`, `make migrate`, …
├── turbo.json
└── tsconfig.base.json
```

`apps/worker` and `packages/harness` exist now, though `packages/harness` is still just `selectModel` (no persisted `Harness` entity, tool policy, or multi-provider routing yet; see "Agent/harness isolation" below). Still planned but not yet created: `apps/mcp-server` (the hand-specified resources/prompts/subscriptions MCP layer from `mcp/mcp.md`, distinct from the OpenAPI-derived `apps/mcp` that already exists).

## Types and the OpenAPI contract

The contract is **code-first**: `documentation/api/openapi.yaml` is generated from the API's `@nestjs/swagger` decorators (`bun run openapi:export` in `apps/api`) and never hand-edited. `@wire/types` is hand-written TypeScript that the API's DTOs implement and that `apps/web` imports, so a shape change is a type error on both sides. Published SDKs and MCP tool schemas are generated from the exported spec, which is where CI drift checks belong.

## Database access: no ORM in the request path

`@wire/db` exposes a `Database` class (primary pool, optional read replica via `reader`, `tx()` helper that retries serialization failures and deadlocks) and hand-written, typed query functions per aggregate under `packages/db/src/repositories/` (`messages.ts`, `channels.ts`, etc.). Postgres also does full-text search and will do vector search (per [architecture.md](../../documentation/stack/architecture.md)), and an ORM's query builder fights exactly those queries, plus the row locks, `SKIP LOCKED` and keyset pagination the write path relies on.

TypeORM is used **only** as the migration runner: migrations are TypeScript classes containing raw SQL in `packages/db/src/migrations/`, applied with `make migrate`, which then applies Better Auth's schema from plain SQL (`packages/db/migrations/0002_create_auth_tables.sql`). Scale-relevant schema decisions are in [data-model/scaling.md](../data-model/scaling.md).

## Internal package versioning

Internal `@wire/*` packages are version-locked to the monorepo (`workspace:*` protocol): they do not get independent semver inside the monorepo. The only externally-semver'd artifacts are the published SDKs (`sdks/`) and the OpenAPI `info.version` itself. This avoids the common monorepo trap of needing a release train for packages nobody outside the repo consumes.

## Agent/harness isolation

`@wire/harness` has no dependency on `@wire/db` or `apps/api` internals. Today it's just `selectModel`, taking a narrow `{ anthropicApiKey, nodeEnv }` shape rather than the whole `ApiEnv`, specifically so it stays decoupled from apps/api's env schema. It needs `nodeEnv` because a missing `ANTHROPIC_API_KEY` throws in production and falls back to the mock model (with a loud warning) everywhere else. `apps/worker` is the only place that wires harness output back into Postgres rows. When the fuller harness abstraction is built (provider wire formats: Anthropic Messages API, OpenAI Responses API, custom HTTP envelope per [harnesses/harnesses.md](../../documentation/harnesses/harnesses.md)), it extends this same package under this same constraint. This keeps vendor SDK churn out of the request path and lets harness adapters be unit-tested against fixture payloads with no running services.
