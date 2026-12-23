# AGENTS.md

This file provides guidance to AI coding agents (Claude Code, Cursor, etc.) when working with code in this repository.

## What this is

Wire is an **API-first, AI-native** team messaging platform (Slack-like), where humans, services, and agents are peer actors in shared workspaces. The contract for the whole system is the OpenAPI spec generated from the NestJS API, every client (web app, MCP server, agent harnesses) consumes that same surface. See `README.md` for the full principles table and architecture diagram, and `documentation/stack/architecture.md` for target architecture including planned-but-not-built services (`worker`, `object-store`).

Bun workspaces monorepo, orchestrated by Turborepo:

- `apps/api`, NestJS REST+SSE API (the system of record for all writes; even first-party code never bypasses it).
- `apps/web`, React 18 + Vite + React Router + Tailwind v4 + TanStack Query.
- `apps/mcp`, Rust MCP server (`wire-mcp`), one tool per OpenAPI operation, generated via `rmcp-openapi` from the committed spec.
- `apps/docs`, React 18 + Vite docs site: `documentation/` markdown, an API reference rendered from the committed OpenAPI spec (sign in there to send requests), a changelog built from `plans/`, and `/llms.txt` with a link to every page as Markdown. Add a new `documentation/` page to `src/lib/nav.ts` (a test fails if you forget).
- `packages/db`, TypeORM entities, repositories, and raw-SQL migrations against Postgres.
- `packages/types`, `@wire/types`, shared TS interfaces/DTO contracts used by both api and web.
- `packages/ui` / `packages/ui-config`, `@wire/ui` design-system components (Storybook-previewed, no runtime service) and the token/theming layer.
- `packages/observability`, `@wire/observability` SDK plus versioned Grafana/Tempo/Loki/Alloy config.
- `packages/eslint-config`, `packages/eslint-plugin-wire-api`, `packages/eslint-plugin-wire-ui`, repo-specific lint rules enforcing the architectural conventions below (permission checks, response envelope shape, theme tokens).

## Commands

```bash
make setup          # once: bun install + .env files from .env.example
make dev             # Postgres+Redis in Docker, migrate, seed, then api+web+docs+storybook+mcp
make dev-api         # just the API (+ Postgres/Redis)
make dev-web         # just the web app
make dev-mcp         # just the MCP server (expects API at WIRE_API_URL)
make dev-storybook   # just @wire/ui Storybook
make help            # full target list
```

Requires Bun 1.1+, Rust 1.90+ (for `apps/mcp`), Docker (Postgres/Redis only, apps run natively with hot reload).

```bash
bun run typecheck    # turbo run typecheck, cached
bun run lint         # Biome + wire-rules eslint + markdown + mcp rustfmt/clippy/drift
bun run test         # turbo run test, cached
bun run fix          # ultracite (Biome) autofix
bun run knip         # find unused files/exports/deps (non-blocking in CI, known false positives)
```

- Single workspace: `bun run --cwd apps/api typecheck`, `turbo run lint:wire-rules --filter=@wire/web`, etc.
- After any controller/DTO change in `apps/api`: regenerate the OpenAPI spec (`bun run --cwd apps/api openapi:export`, needs `apps/api/.env` but no running database) and commit the diff (CI fails on drift).
- After an OpenAPI change: `make mcp-generate` to refresh `apps/mcp/tools.snapshot.json` (`make mcp-check` / CI fails on drift).
- DB migrations: `bun run --cwd packages/db migration:generate` / `migration:run` / `migration:revert` (TypeORM CLI against `src/cli-data-source.ts`); raw SQL files live in `packages/db/migrations/`.
- JS/TS tests run on `bun test` and exist only in some packages, `apps/docs` among them (`turbo run test` is a no-op for the rest), so check the target package first when asked to "run the tests". `apps/mcp` does have Rust tests (`cargo test`).

CI (`.github/workflows/ci.yml`) runs Biome, wire-rules eslint + markdown lint, typecheck, openapi (spec drift), mcp (rustfmt/clippy/test/snapshot drift), test, knip (non-blocking), build, and a per-app docker build, all as independent parallel jobs, Biome first and alone since it needs no install.

## Architecture conventions (read before writing code)

This repo encodes most of its conventions as **Claude Code skills** (`.claude/skills/`), not prose docs, load the relevant skill before touching that surface rather than guessing:

- **`api-design`**, every new/changed endpoint in `apps/api`. Non-obvious rules worth internalizing even before loading it in full:
  - Response envelope (`{success, data, error, meta}`) is applied globally by `ResponseEnvelopeInterceptor`/`ApiExceptionFilter`, controllers return plain data, never hand-build the envelope. 204 is never used; deletions return 200 with `data: null`.
  - Every handler needs exactly one of `@RequirePermission(action, subject)` or `@Public()`, lint-enforced (`wire-api/require-permission`).
  - Never `throw new Error(...)` in `apps/api` (always 500s as `INTERNAL_ERROR`) and never leak a caught error's raw `message`/stack to the client, log server-side, throw an authored `ApiException`.
  - Observability (access logs, OTEL traces, request-id correlation) is automatic per-request; don't add per-route logging/interceptors.
  - The OpenAPI spec is generated, never hand-edited.
- **`rbac-permissions`**, adding/changing a permission, role, or what admin vs. member can do (CASL-based, `apps/api/src/permissions/`).
- **`design-system`**, any UI component, color, spacing, typography, or theming decision in `apps/web` (`@wire/ui` + `@wire/ui-config`).
- **`ui-component-creator`**, building a genuinely new UI primitive (checks for an existing/composable match in `@wire/ui` first).
- **`change-log`**, read at the start of, and write a `plans/` record at the end of, any new feature, architectural change, new module/service/dependency, data model/API contract change, or approach decision. Not for routine bugfixes or trivial edits.
- **`bugtracker`**, write a record under `bugs/` immediately after fixing a real bug (not during investigation).
- **`create-pr`** / **`create-pull-request`**, commit message and PR conventions, including how to document a breaking/non-breaking contract change.
- **`react-doctor`**, lint/accessibility/bundle/architecture triage for React code; also backs `bun run doctor`.
- **`humanizer`**, **`writing-guidelines`**, **`web-design-guidelines`**, prose and UI-copy/accessibility review passes.

`documentation/` holds the longer-form design docs these skills condense (api conventions, data model, retrieval, automations, import, security), written for external developers and published on the docs site; consult it for the "why" behind a convention, not as the first stop for "how do I build X." `internal-docs/` is not published: it holds how Wire is built (file paths, packages, lint rules, infra) and internal planning (gtm, pricing, roadmap, threat model). Keep code references out of `documentation/` and put them in `internal-docs/` instead.

## Code style

This project uses **Ultracite**, a zero-config preset that enforces strict code quality standards through automated formatting and linting (Biome underneath). Most issues are automatically fixable.

```bash
bunx ultracite fix     # format + autofix
bunx ultracite check   # check for issues
bunx ultracite doctor  # diagnose setup
```

Write code that is **accessible, performant, type-safe, and maintainable**, favoring clarity and explicit intent over brevity. Points not caught by autofix, worth holding to deliberately:

- Prefer `unknown` over `any`; use type narrowing instead of assertions.
- Arrow functions assigned to `const`, defined above where they're used; `for...of` over `.forEach()`/indexed loops; `const` by default, `let` only when reassigned, never `var`.
- Always `await` promises in async functions; don't catch an error just to rethrow it; prefer early returns over nested conditionals for error cases.
- Hooks only at the top level; don't define components inside other components; resolve a multi-way JSX condition in a variable/helper above `return`, not a ternary chain.
- A single ternary for a two-way choice; three or more outcomes use early returns or a lookup, never nested ternaries.
- No `console.log`/`debugger`/`alert` in committed code; throw `Error` objects with descriptive messages, never strings (and never a bare `throw new Error(...)` in `apps/api` specifically, see `api-design` above).
- No TODO/FIXME left in new code; for an existing one, either do the task and delete it, or leave it as-is, never reword it to dodge the linter.
- Avoid barrel files (index files that only re-export) inside an app; a package's own entry point is fine.
- Avoid import cycles; move shared code into a module both sides import.

Full checklist (accessibility, security, testing, framework-specific guidance): run `bunx ultracite doctor` or see the Ultracite docs.
