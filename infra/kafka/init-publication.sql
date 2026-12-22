-- One-time setup: the logical replication publication Debezium's pgoutput
-- plugin reads from. Run once against the `wire` database before the connector
-- starts (see infra/kafka/README.md):
--   docker compose exec postgres psql -U wire -d wire -f /dev/stdin < infra/kafka/init-publication.sql
create publication wire_outbox_publication for table events;
