import type { Database } from "@wire/db";
import {
  appendEvents,
  findAgentByHandle,
  insertAgentRunForMention,
} from "@wire/db";
import type { Message } from "@wire/types";

const MENTION_PATTERN = /@(?<handle>[a-z0-9-]+)/gu;

/**
 * Moved from apps/api/src/messages/messages.service.ts's triggerMentionedAgents(),
 * now driven by Kafka (via Debezium CDC on the events outbox) instead of running
 * fire-and-forget inside the API's request handler. Only human-authored messages
 * are scanned: preserves the original anti-loop guard (an agent's own reply can't
 * re-trigger itself or another agent).
 *
 * Deduped via insertAgentRunForMention's (triggered_by_message_id, agent_id)
 * unique index: a Kafka redelivery of the same message re-resolves the same
 * mention and is a no-op rather than a second run.
 *
 * Appends agent.run.created to the outbox for parity with the old in-process
 * path, but doesn't kick a relay (apps/worker has none). apps/api's own
 * OutboxRelayService polls the shared `events` table regardless of which
 * process wrote the row, so this publishes within its normal 200ms poll tick.
 */
export async function resolveMentions(
  db: Database,
  workspaceId: string,
  message: Message
): Promise<void> {
  if (message.actorType !== "human") {
    return;
  }

  const handles = new Set(
    [...message.body.matchAll(MENTION_PATTERN)]
      .map((match) => match.groups?.handle)
      .filter((handle): handle is string => handle !== undefined)
  );

  // allSettled, not all: one handle's DB error must not abort resolution of the
  // other handles in the same message, and must not propagate up into the Kafka
  // consumer's eachMessage (which would otherwise crash the consumer group over a
  // single bad mention rather than just failing that one).
  const results = await Promise.allSettled(
    [...handles].map(async (handle) => {
      try {
        const agent = await findAgentByHandle(db, workspaceId, handle);
        if (!agent) {
          return;
        }
        await db.tx(async (tx) => {
          const run = await insertAgentRunForMention(tx, {
            workspaceId,
            agentId: agent.id,
            triggeredByMessageId: message.id,
            channelId: message.channelId,
            input: { prompt: message.body },
          });
          if (!run) {
            return;
          }
          await appendEvents(tx, [
            {
              workspaceId,
              type: "agent.run.created",
              channelId: message.channelId,
              data: { run },
            },
          ]);
        });
      } catch (err) {
        console.error(
          `mention resolution failed for handle "${handle}" on message ${message.id}`,
          err
        );
        throw err;
      }
    })
  );

  const failures = results.filter((r) => r.status === "rejected").length;
  if (failures > 0) {
    console.warn(
      `${failures}/${handles.size} mention(s) failed to resolve for message ${message.id}`
    );
  }
}
