# apps/api end-to-end tests

Phase 1 of `plans/garethhaagman/22122026-e2e-testing-strategy/change.md`.
Boots a real Nest app (`createApp()`, the same one `main.ts` uses) against a
real Postgres/Redis (and, for two shards, Kafka + Debezium), and drives it
over real HTTP. No mocks at the API boundary.

## Running locally

### The five Kafka-free shards

```sh
docker compose up -d --wait postgres redis
createdb -h localhost -U wire wire_e2e   # once, or: psql -U wire -d postgres -c 'create database wire_e2e;'
DATABASE_URL=postgres://wire:wire_dev_password@localhost:5432/wire_e2e \
  bun run --cwd packages/db migrate

cd apps/api
cat > .env.test <<'EOF'
NODE_ENV=test
PORT=3099
DATABASE_URL=postgres://wire:wire_dev_password@localhost:5432/wire_e2e
REDIS_URL=redis://localhost:6379
BETTER_AUTH_SECRET=e2e-test-secret-not-for-prod-use-only-32chars
APP_SECRET=e2e-test-app-secret-not-for-prod-32charsmin
BETTER_AUTH_URL=http://localhost:3001
WEB_ORIGIN=http://localhost:5173
LOG_LEVEL=fatal
OTEL_SDK_DISABLED=true
RUN_WORKERS=false
RATE_LIMIT_PER_MINUTE=30
EOF

bun run e2e e2e/scenarios/auth-tenancy e2e/scenarios/channels-messages \
  e2e/scenarios/reactions-threads e2e/scenarios/rbac e2e/scenarios/resources-misc
```

`.env.test` is gitignored, it's a personal local file, never committed.

### `agents-kafka`

Needs the `kafka` compose profile and the Debezium connector registered
against whichever database `DATABASE_URL` points at (the connector's own
config hardcodes `database.dbname: wire`, see `infra/kafka/debezium-outbox-connector.json`,
so this shard runs against the `wire` database, not `wire_e2e`):

```sh
docker compose --profile kafka up -d --wait
docker compose exec postgres psql -U wire -d wire \
  -c "create publication wire_outbox_publication for table events;"   # once per volume
CONNECT_URL=http://localhost:8083 bash infra/kafka/register-debezium-connector.sh

cd apps/api
DATABASE_URL=postgres://wire:wire_dev_password@localhost:5432/wire bun run db:migrate
NODE_ENV=test PORT=3098 \
  DATABASE_URL=postgres://wire:wire_dev_password@localhost:5432/wire \
  REDIS_URL=redis://localhost:6379 \
  BETTER_AUTH_SECRET=e2e-test-secret-not-for-prod-use-only-32chars \
  APP_SECRET=e2e-test-app-secret-not-for-prod-32charsmin \
  BETTER_AUTH_URL=http://localhost:3001 WEB_ORIGIN=http://localhost:5173 \
  LOG_LEVEL=fatal OTEL_SDK_DISABLED=true RUN_WORKERS=false MENTION_TRIGGER_SOURCE=kafka \
  bun run e2e --no-env-file e2e/scenarios/agents-kafka
```

### `realtime`

Needs `RUN_WORKERS=true` (the outbox relay drives SSE fan-out), against the
same `wire_e2e` database as the Kafka-free shards:

```sh
cd apps/api
NODE_ENV=test PORT=3097 \
  DATABASE_URL=postgres://wire:wire_dev_password@localhost:5432/wire_e2e \
  REDIS_URL=redis://localhost:6379 \
  BETTER_AUTH_SECRET=e2e-test-secret-not-for-prod-use-only-32chars \
  APP_SECRET=e2e-test-app-secret-not-for-prod-32charsmin \
  BETTER_AUTH_URL=http://localhost:3001 WEB_ORIGIN=http://localhost:5173 \
  LOG_LEVEL=fatal OTEL_SDK_DISABLED=true RUN_WORKERS=true \
  bun run e2e --no-env-file e2e/scenarios/realtime
```

## Why three different env configurations

`agents-kafka` needs `MENTION_TRIGGER_SOURCE=kafka` and the real Debezium
connector pointed at a database with `wal_level=logical`; `realtime` needs
`RUN_WORKERS=true` so the outbox relay actually publishes to Redis pub/sub
for SSE; neither setting is correct for the other four shards. This is why
CI (`.github/workflows/ci.yml`'s `e2e` / `e2e-kafka` jobs) runs them as
separate job bodies with separate `env:` blocks rather than one matrix
sharing a single configuration.

## `bun run e2e`

`apps/api/package.json`'s `e2e` script is `bun test --timeout 20000`, with
**no hardcoded path**. Pass the scenario directories you want as arguments
(`bun run e2e e2e/scenarios/rbac`); passing none runs every `*.test.ts` file
bun can find from `apps/api`, including shards whose prerequisites (Kafka,
`RUN_WORKERS=true`) your current `.env.test` doesn't satisfy, so it will
report real failures for the shards you didn't mean to run. Each shard
decides its own fixtures/connector/worker lifecycle (`support/environment.ts`
is a `bun test`-process-local memoized singleton), so cross-shard isolation
is "different process, different env," not something this directory
enforces at the file level.
