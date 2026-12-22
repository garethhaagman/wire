# Architecture

## Why self-hosted, no managed services

Wire's buyers in the dev-tool/agent-ops wedge (see [gtm/icp-wedge.md](../gtm/icp-wedge.md)) are disproportionately likely to have compliance, data-residency, or cost reasons to run infrastructure themselves. Managed services (RDS, managed Kafka, hosted vector DBs) are faster to start with but become the thing enterprise self-hosters explicitly reject during procurement: "why does your self-hosted product still phone home to your cloud vendor." Owning the full stack as containers:

- Makes the on-prem/VPC story true, not aspirational.
- Removes a class of vendor dependency and billing surprise for operators.
- Keeps the infra surface small enough that one platform team can run it: this is a deliberate simplicity trade, not a scale flex.

The cost: Wire owns operational concerns (backups, failover, upgrades) that managed services would otherwise absorb. [self-hosting.md](./self-hosting.md) covers what that commits an operator to.

## Service boundaries

```text
┌─────────────┐     ┌──────────────┐     ┌─────────────────┐
│   api        │────▶│  postgres     │────▶│  debezium CDC    │
│  (HTTP+SSE)  │     │ (pg + pgvector│     │  (logical repl.  │
│              │     │   + fts)      │     │   on `events`)   │
└──┬───────┬───┘     └──────┬───────┘     └────────┬─────────┘
   │       │                │                       ▼
   │       ▼                │                ┌────────────┐
   │  ┌──────────┐          │                │   kafka     │
   │  │ redis     │         │                └─────┬──────┘
   │  │ (cache,   │         │                       ▼
   │  │  pub/sub) │   ┌──────────────┐◀─────────────┘
   │  └──────────┘   │  worker        │
   │                  │ (agent runs:   │
   │                  │  running; auto-│
   │                  │  mations/import/│
   │                  │  indexing: not  │
   │                  │  yet built)     │
   ▼                  └──────────────┘
┌─────────────┐
│  mcp-server  │  (thin adapter over api, same auth)
└─────────────┘
```

| Service        | Responsibility                                                                                                                                                  | Status                    | Maps to spec                                      |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------- |
| `api`          | HTTP + SSE surface, auth, RBAC; with `RUN_WORKERS=true` also runs the outbox relay and webhook delivery                                                         | Running                   | `api/openapi.yaml`                                |
| `postgres`     | Single system of record, relational + `tsvector` (+ `pgvector` later); also the job queue (`SKIP LOCKED` tables)                                                | Running                   | `data-model/`                                     |
| `redis`        | Reconstructible state only: session cache, rate limits, idempotency keys, presence, membership cache, realtime pub/sub fan-out. The API fails open if it's down | Running                   | [data-model/scaling.md](../data-model/scaling.md) |
| `worker`       | Agent runs (mention-triggered, via Kafka/Debezium, see below, plus direct/manual triggers); automation execution, import pipeline, and indexing remain unbuilt  | Running (agent runs only) | `product/03-agents.md`, `automations/`, `import/` |
| `mcp-server`   | MCP tools/resources/prompts, proxies to `api`                                                                                                                   | Planned                   | `mcp/`                                            |
| `object-store` | File uploads, import zips, exports (self-hosted S3-compatible, e.g. MinIO/Garage)                                                                               | Planned                   | `import/`, Files in `data-model/`                 |

The queue is **Postgres-backed** (`SKIP LOCKED` job tables: `events` outbox, `webhook_deliveries`, and now `agent_runs`, claimed with a lease so a crashed worker's claim expires and another worker reclaims the row) to avoid a third stateful system for _execution_; promote to NATS/Redis Streams only if queue depth or latency demands it. Redis is deliberately not a system of record: losing it costs cache warmth and in-flight presence, never data.

**Kafka + Debezium CDC**, however, has been introduced ahead of that stated trigger, by explicit choice and not because queue depth or latency ever demanded it. `apps/worker` consumes `message.created`/`thread.reply` off Kafka, fed by a Debezium connector reading the `events` outbox table's WAL via Postgres logical replication (see [infra/kafka/README.md](../../infra/kafka/README.md)); no application code publishes to Kafka directly, so there's no dual-write risk. Be clear about what this does and doesn't change: Kafka sits **upstream of** the worker's claim loop, not in place of it. It decouples _how the worker learns a mention-triggered run needs executing_ from the API's request path, and gives a durable, replayable, multi-consumer-ready log for future consumers (indexing, automations) beyond this one. It does **not** provide the actual crash-safety guarantee; that's still the `agent_runs` claim-with-lease mechanism below, which would work identically with no Kafka at all. Realtime SSE/webhook fan-out is unchanged; it's still Redis pub/sub, as described above. Scaling details live in [data-model/scaling.md](../data-model/scaling.md).

## Request flow (example: agent mention)

1. Client posts message → `api` validates the request DTO → writes to Postgres → appends a `message.created` row to the `events` outbox in the same transaction.
2. The outbox relay fans the event out (Redis pub/sub for SSE, `webhook_deliveries` for webhooks). In parallel, Debezium CDC ships the same outbox row to Kafka; `apps/worker` consumes it, resolves `@mention`s, and inserts the `agent_run` row (deduped on `(triggered_by_message_id, agent_id)` so Kafka's at-least-once redelivery can't create a second run).
3. `apps/worker`'s claim-with-lease loop picks up the `queued` run (whether created by step 2's mention path or by a direct `POST .../agents/:id/runs` call, which still inserts synchronously in `apps/api`, see [data-model/scaling.md](../data-model/scaling.md)), calls the harness provider (`@wire/harness`'s `selectModel` today, no persisted `Harness`/`context_pack` yet, see `product/03-agents.md`/`harnesses/harnesses.md`), writes `AgentRunStep`s.
4. On completion, `apps/worker` posts the reply message via `insertMessage` directly, **not** through the same `api` write path as this doc previously stated as the target. "Agents never bypass the HTTP contract internally" remains the eventual goal but is not true today; flagged here deliberately rather than silently corrected, since closing this gap is a separate, larger change than what landed with the Kafka/worker pipeline.

### `MENTION_TRIGGER_SOURCE` (who resolves `@mentions`)

Step 2 above is the **default**. `MENTION_TRIGGER_SOURCE` selects which service resolves `@mentions`, and both `apps/api` and `apps/worker` read it (`packages/config/src/api-env.ts`, `packages/config/src/worker-env.ts`):

| Value                 | `apps/api`                                         | `apps/worker`                                               |
| --------------------- | -------------------------------------------------- | ----------------------------------------------------------- |
| `kafka` **(default)** | Does not resolve mentions                          | Consumes off Kafka, resolves mentions, inserts `agent_runs` |
| `inline` (rollback)   | Resolves mentions in-process, as it originally did | Consumes, logs a warning, inserts nothing                   |

Exactly one service resolves a given mention; they are never both on. **Set both services to the same value in the same deploy**: a half-flipped state either drops every mention (`api=kafka`, `worker=inline`) or handles each one twice (`api=inline`, `worker=kafka`, which the `(triggered_by_message_id, agent_id)` dedupe index blunts but does not make correct).

`inline` is the opt-in legacy mode, kept only as a rollback path if the Kafka pipeline needs to be taken out of the loop without reverting code. It is not a staging step for new deploys: a fresh deploy defaults to `kafka` and does real work immediately. This default was deliberately inverted. It previously defaulted to `inline`, so a correctly deployed worker silently discarded every Kafka message and no mention was ever resolved by the worker, with no error raised.

## Why Postgres for everything (v1)

`pgvector` and native FTS are good enough for the retrieval scale in [retrieval/retrieval.md](../retrieval/retrieval.md) (P95 &lt; 300ms target at &lt;10M chunks) without a second database. One backup/restore story, one connection pool to size, one thing to patch. Revisit only when a workspace's chunk count or query shape actually demands a dedicated vector/search engine, don't pre-build that path.

## What's explicitly not here

UI/frontend architecture is out of scope for this folder, see [ui/](../ui/) for the client UI stack and config system; [product/01-vision.md](../product/01-vision.md) still scopes a full per-feature UI spec out of v0.1.

The persisted `Harness` entity (provider/model_id/parameters/tool_policy/streaming/runner as config, per `harnesses/harnesses.md`), `ContextPack`/retrieval-backed context assembly (`retrieval/retrieval.md`), the approval flow and `trigger_type`/`parent_run_id` delegation fields (`product/03-agents.md`), and the automations execution engine (`automations/`) all remain unbuilt. `apps/worker` runs today's hardcoded `selectModel` against a raw prompt, nothing more.
