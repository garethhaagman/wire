# Architecture: internals

The public overview is in [documentation/stack/architecture.md](../../documentation/stack/architecture.md). This page covers the event pipeline and worker internals.

## Kafka + Debezium CDC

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

## What is still unbuilt

The persisted `Harness` entity (provider/model_id/parameters/tool_policy/streaming/runner as config, per `harnesses/harnesses.md`), `ContextPack`/retrieval-backed context assembly (`retrieval/retrieval.md`), the approval flow and `trigger_type`/`parent_run_id` delegation fields (`product/03-agents.md`), and the automations execution engine (`automations/`) all remain unbuilt. `apps/worker` runs today's hardcoded `selectModel` against a raw prompt, nothing more.
