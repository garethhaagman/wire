# Durable agent runs via Kafka + Debezium CDC + apps/worker

**Date:** 01 December 2026
**Author:** garethhaagman
**Type:** architectural-decision

## Description of change

Agent runs used to execute inline inside apps/api, with no crash recovery. A
crashed process left a run stuck forever. This change adds a new apps/worker
service that executes runs durably, using a claim-with-lease pattern on
`agent_runs`. Mention-triggered runs are now resolved by apps/worker itself,
fed by Kafka via Debezium CDC on the existing `events` outbox table.

## Implementation details

- `packages/db/src/migrations/1700000000004-AddAgentRunLeaseAndDedupe.ts`,
  adds `locked_by`, `lease_expires_at`, `attempts`, `reply_message_id` to
  `agent_runs`, plus a partial unique index on
  `(triggered_by_message_id, agent_id)` for dedupe.
- `packages/db/src/repositories/agent-runs.ts`, adds `claimAgentRuns`
  (SKIP LOCKED claim-with-lease, modeled on `webhooks.ts`'s
  `claimDueDeliveries`), `completeAgentRun`, `failAgentRun`,
  `insertAgentRunForMention` (dedupe via `ON CONFLICT DO NOTHING`).
- `packages/harness/` (new package, `@wire/harness`), holds `selectModel`,
  moved out of apps/api. No dependency on `@wire/db` or apps/api internals, per
  `internal-docs/stack/monorepo-layout.md`'s "Agent/harness isolation" rule.
- `apps/worker/` (new Bun app, `@wire/worker`), a Kafka consumer
  (`kafka-consumer.ts`) subscribed to `wire.events.message.created` /
  `wire.events.thread.reply`, a mention resolver (`mention-resolver.ts`,
  moved from `messages.service.ts`), and the claim-with-lease executor
  (`agent-run-executor.ts`, the body moved from the old
  `AgentRunnerService.execute()`).
- `apps/api/src/agents/agent-runner.service.ts`, stripped down: `trigger()`
  now only inserts the queued row and returns; it no longer executes runs
  itself. Removed `ai`/`@ai-sdk/anthropic` dependency from apps/api.
- `apps/api/src/messages/messages.service.ts`, mention-triggering gated behind
  a new `MENTION_TRIGGER_SOURCE` env var (`"inline" | "kafka"`, default
  `"inline"`), so apps/api stops resolving mentions once apps/worker is live.
- `docker-compose.yml` / `infra/kafka/`, new `kafka` compose profile: Kafka
  (KRaft, no ZooKeeper), Kafka Connect running Debezium's Postgres connector
  with the outbox event router SMT, plus `wal_level=logical` on the postgres
  service. New `make kafka-up`/`kafka-down`/`kafka-logs` targets.
- Docs updated: `internal-docs/stack/architecture.md`,
  `internal-docs/data-model/scaling.md`,
  `internal-docs/stack/monorepo-layout.md`,
  `internal-docs/stack/infra-pulumi.md`, `internal-docs/product/03-agents.md`,
  `internal-docs/harnesses/harnesses.md`.

## Trade-offs

- **Chosen:** Kafka + Debezium CDC off the `events` outbox, feeding a new
  apps/worker service, with crash-safety coming from a Postgres
  claim-with-lease pattern on `agent_runs` (not from Kafka itself). The user
  explicitly chose this after being walked through alternatives.
- **Rejected:** Plain Postgres `SKIP LOCKED` on a new `agent_runs` job table,
  no message broker at all. This was the author's initial recommendation: it
  fixes the actual durability bug on its own, adds no new infrastructure, and
  matches the project's own documented principle of avoiding a third stateful
  system until load actually demands it. Rejected by explicit user choice.
- **Rejected:** NATS JetStream instead of Kafka. Lighter operationally
  (single binary, no KRaft/ZooKeeper), but the user chose Kafka specifically
  for its broader ecosystem and multi-consumer-type future (indexing,
  automations).
- **Rejected:** An app-level polling bridge (relay table → publish to Kafka)
  instead of Debezium CDC. Simpler to run (no Kafka Connect), but reintroduces
  an at-least-once poll/publish loop similar to what the Redis relay already
  does, and risks dual-write inconsistency between Postgres and Kafka if the
  publish step fails after the poll claims a row. Debezium reads the
  Postgres WAL directly, so an event ships if and only if the underlying
  transaction committed, with no application code ever calling out to Kafka.

## User input

The user asked "why redis pub sub over alternative tech that may scale
better, what about kafka or event driven, what would a most optimal setup for
this be at scale, atomic writes etc high scalability," then was presented
with three options (Postgres SKIP LOCKED, Redis Streams, Kafka/NATS now) and
explicitly picked the most aggressive one:

> "Option C: Introduce Kafka/NATS now"

When asked to choose between Kafka and NATS, and between Debezium CDC and an
app-level bridge, the user chose:

> "Kafka"

> "Debezium CDC (Recommended)"

The user then said "okay fully implement this," confirming the Kafka+Debezium
approach should be built in full rather than scoped down after seeing the
trade-offs.
