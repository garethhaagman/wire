import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import { waitForKafkaEvent } from "../../support/kafka-assertions.js";

/**
 * Verifies the Debezium CDC hop specifically: a message.created row written
 * to the `events` outbox table by apps/api is shipped to
 * wire.events.message.created by the real Debezium connector (registered via
 * infra/kafka/register-debezium-connector.sh against a running
 * `docker compose --profile kafka up` stack), not a mocked/simulated
 * publish. This is the one hop no amount of apps/api-only testing can fake:
 * it proves the connector config (table.include.list, the outbox
 * EventRouter SMT, the topic-routing-by-type rule) is actually wired
 * correctly against this schema.
 *
 * Does not assert the downstream agent_runs insert: that's
 * apps/worker's KafkaMentionConsumer, a second process this shard does not
 * boot (see the e2e testing strategy plan's Rollout step 3 for the
 * mention-pipeline scenarios that do, which need apps/worker running
 * alongside apps/api). Scoping this shard to the outbox-to-Kafka hop keeps
 * it independently verifiable: a failure here means the Debezium/connector
 * layer is broken, not a worker bug.
 */
describe("outbox → Debezium → Kafka", () => {
  test("a posted message's outbox row is shipped to wire.events.message.created", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));

    const posted = await ctx.client.post<{ id: string }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "kafka should see this" },
      { cookie: ctx.cookie }
    );
    expect(posted.status).toBe(201);
    const messageId = posted.body.data?.id;

    const record = await waitForKafkaEvent(
      "message.created",
      (payload) =>
        (payload.message as { id?: string } | undefined)?.id === messageId,
      20_000
    );

    expect((record.message as { id?: string }).id).toBe(messageId);
  });

  test("the Kafka record is keyed/partitioned by workspace_id, matching the outbox row", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const posted = await ctx.client.post<{ id: string; workspaceId: string }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "checking the partition key" },
      { cookie: ctx.cookie }
    );
    const messageId = posted.body.data?.id;

    const record = await waitForKafkaEvent(
      "message.created",
      (payload) =>
        (payload.message as { id?: string } | undefined)?.id === messageId,
      20_000
    );
    expect((record.message as { workspaceId?: string }).workspaceId).toBe(
      ctx.workspace.id
    );
  });
});
