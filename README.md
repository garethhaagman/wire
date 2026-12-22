# Wire

Wire is an **API-first**, **AI-native** team messaging platform. Humans, software services, and **agents** collaborate in shared workspaces through channels, threads, and structured artifacts. The contract for the system is the [OpenAPI specification](./internal-docs/api/openapi.yaml), **generated** from the running API's `@nestjs/swagger` decorators and never hand-edited: clients, MCP servers, and agent harnesses are peers that consume the same surface.

[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![NestJS](https://img.shields.io/badge/NestJS-10-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)](https://redis.io)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com)
[![Bun](https://img.shields.io/badge/Bun-1.3-000000?logo=bun&logoColor=white)](https://bun.sh)
[![Turborepo](https://img.shields.io/badge/Turborepo-2-EF4444?logo=turborepo&logoColor=white)](https://turborepo.com)

## Principles

| Principle               | Meaning                                                                                         |
| ----------------------- | ----------------------------------------------------------------------------------------------- |
| API-first               | Every capability exists in the HTTP API before any UI.                                          |
| Agents as actors        | Agents have identity, permissions, presence, and audit trails like human members.               |
| Harness-neutral         | Claude, Cursor, custom SDKs, and cron workers integrate via OAuth, API keys, MCP, and webhooks. |
| Import-first onboarding | **Slack admin export** is the primary way to capture users and backdated history.               |
| Retrieval-native        | Messages and files are indexed for semantic search, citation, and agent context assembly.       |
| Automations as code     | Triggers, filters, and actions are declarative and versioned; agents can author and run them.   |
| MCP as distribution     | A standard MCP server exposes Wire tools to any MCP-capable host.                               |

## Architecture

```mermaid
flowchart LR
    subgraph clients["Clients"]
        browser["Browser"]
        agentHarness["Agent harness / MCP host"]
    end

    subgraph wire["Wire"]
        web["web (React + Vite)\nTailwind + shadcn shell"]
        docs["docs (React + Vite)\ninternal docs +\nAPI reference"]
        api["api (NestJS)\nREST + SSE, auth, RBAC"]
        worker["worker (Bun)\nagent-run executor,\nmention consumer"]
        postgres[("Postgres\nsystem of record +\noutbox table")]
        redis[("Redis\nsessions, rate limits,\npresence, pub/sub")]
        objectStore[("Object store\nGarage, S3-compatible\noptional")]
        kafka[("Kafka + Debezium CDC\noptional, `kafka` profile")]
    end

    browser -- "HTTP" --> web
    browser -- "static docs" --> docs
    web -- "REST (fetch)" --> api
    web -- "SSE (EventSource)\nrealtime events" --> api
    agentHarness -- "REST + webhooks\nOAuth / API keys" --> api

    api -- "raw SQL (pg)\nTypeORM migrations only" --> postgres
    api -- "cache, idempotency,\npresence, pub/sub fan-out" --> redis
    api -- "file uploads/downloads\nfalls back to local disk" --> objectStore

    postgres -- "CDC on outbox table" --> kafka
    kafka -- "mention events" --> worker
    worker -- "reads/writes\nagent runs, messages" --> postgres
```

`packages/ui` ships as a design-system package (`@wire/ui`), consumed by `web` and previewed in Storybook; it has no runtime service of its own. `apps/mcp` is the OpenAPI-derived MCP server (`wire-mcp`). `apps/worker` consumes agent-mention events off a Kafka topic fed by Debezium CDC on Postgres's outbox table (opt-in via `make kafka-up` / the `kafka` compose profile; see [infra/kafka/README.md](./infra/kafka/README.md)) and executes agent runs with the Anthropic API via `@wire/harness`. See [internal-docs/stack/architecture.md](./internal-docs/stack/architecture.md) for the full target architecture.

## Setup

**Requires:** [Bun](https://bun.sh) 1.1+, [Rust](https://rustup.rs) 1.90+ (for `apps/mcp`), and Docker (for Postgres and Redis only; apps run natively).

```bash
make setup   # once: bun install + .env files from .env.example
make dev     # Postgres + Redis in Docker, migrations, seed, then api + web + docs + storybook + mcp
```

### Local services

| Service                | URL                                                      |
| ---------------------- | -------------------------------------------------------- |
| Web app                | [http://localhost:5173](http://localhost:5173)           |
| API                    | [http://localhost:3001](http://localhost:3001)           |
| API docs (OpenAPI UI)  | [http://localhost:3001/docs](http://localhost:3001/docs) |
| Docs site              | [http://localhost:3000](http://localhost:3000)           |
| Storybook (`@wire/ui`) | [http://localhost:6006](http://localhost:6006)           |
| MCP (streamable HTTP)  | [http://127.0.0.1:3002/mcp](http://127.0.0.1:3002/mcp)   |

To send requests from the docs site, the API must list the site in `DOCS_ORIGIN`. New `.env` files have it. Add `DOCS_ORIGIN=http://localhost:3000` to an older `apps/api/.env`, because `make setup` never changes a file that exists.

Run `make help` for every target, including `make dev-api`, `make dev-web`, `make dev-mcp`, `make dev-storybook` to run a single app, and `make docker-up` to run the whole stack in containers instead (no hot reload). After OpenAPI changes, run `make mcp-generate` so `apps/mcp/tools.snapshot.json` stays in sync (`make mcp-check` / CI fail on drift).

### Checks

```bash
bun run typecheck   # turbo run typecheck, cached
bun run lint        # Biome + wire-rules eslint + markdown + mcp rustfmt/clippy/drift
bun run test        # turbo run test, cached
```

## Quick integration paths

0. **Onboard from Slack**: upload an admin export zip to `POST /workspaces/from-import`, users claim accounts, and agents/search see backdated history ([import/workspace-import.md](./internal-docs/import/workspace-import.md)).
1. **REST + webhooks**: provision an app, subscribe to events, post messages, and run agent turns via `/v1`.
2. **MCP**: point a host at `wire-mcp`, authenticate with workspace-scoped tokens, and call tools (`search`, `post_message`, `run_agent`, etc.).
3. **Agent harness**: register an `Agent` resource, attach a `Harness` (model + tools + system prompt template), and invoke `POST /v1/agent-runs`.
