# Kafka + Debezium CDC (local dev)

Feeds `apps/worker`'s agent-mention pipeline. Durable change capture off the
`events` outbox table (the same table the Redis/webhook relay already drains),
shipped to Kafka via Debezium's Postgres connector. No application code
publishes to Kafka directly, so there's no dual-write risk between Postgres and
the bus. See `internal-docs/stack/architecture.md` for why Kafka was introduced
here specifically (an explicit architectural choice, not a load-driven one) and
what it does and doesn't replace.

## Local dev

```bash
make kafka-up
```

This starts `kafka` (KRaft mode, no ZooKeeper) and `kafka-connect`, waits for
both healthy, then registers the connector. Before the connector can run for
the first time, the logical replication publication it reads from must exist:

```bash
docker compose exec postgres psql -U wire -d wire -f /dev/stdin < infra/kafka/init-publication.sql
```

(Only needed once per Postgres volume; `make kafka-up` does not run this for
you, since it's a one-time schema-adjacent setup step, not a service lifecycle
action.)

Check connector status:

```bash
curl -s http://localhost:8083/connectors/wire-outbox-connector/status | jq
```

Inspect a topic from the host:

```bash
docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh \
  --bootstrap-server localhost:9092 \
  --topic wire.events.message.created \
  --from-beginning --max-messages 1
```

Or use the Kafka UI at http://localhost:8080.

## What's in `debezium-outbox-connector.json`

- **Scoped to `public.events` only**: never `agent_runs`/`messages` directly.
  The outbox table stays the single contract between Postgres and everything
  downstream of it (realtime fan-out, webhooks, and now Kafka).
- **Routes by `type`** via Debezium's outbox event router SMT, producing one
  topic per event type (`wire.events.message.created`,
  `wire.events.thread.reply`, etc.). `apps/worker` subscribes only to the
  topics it needs.
- **Keys by `workspace_id`**, preserving per-workspace ordering the same way
  the outbox's `seq` column already does.
- **`tombstones.on.delete: false`**: the outbox's 7-day prune job deletes
  published rows; without this setting those deletes would emit spurious Kafka
  tombstones that look like domain events.

## Production note

This local setup authenticates Debezium as the shared `wire` dev role for
simplicity. A real deployment should use a dedicated role instead:

```sql
alter role debezium replication;
grant select on events to debezium;
```

Not blanket superuser: Debezium only ever needs `REPLICATION` (for the
logical replication slot) and `SELECT` on the one table it captures.
