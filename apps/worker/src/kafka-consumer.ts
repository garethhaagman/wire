import type { WorkerEnv } from "@wire/config";
import type { Database } from "@wire/db";
import type { Message } from "@wire/types";
import { Kafka, logLevel } from "kafkajs";
import { resolveMentions } from "./mention-resolver.js";

const MESSAGE_TOPICS = [
  "wire.events.message.created",
  "wire.events.thread.reply",
];

/**
 * Debezium's outbox event router SMT puts the original `events.data` jsonb as
 * the Kafka record value: for message.created/thread.reply that's always
 * `{ message: Message }` (see appendEvents call sites in apps/api).
 */
interface MessageCreatedPayload {
  message: Message;
}

/**
 * The outbox `data` jsonb column has no fixed Connect schema, so Debezium's
 * EventRouter SMT carries it as a Connect STRING (the JSON re-serialized as a
 * string value), which JsonConverter then serializes again: the Kafka record
 * value is JSON-encoded JSON, so this parses twice.
 */
function parsePayload(value: Buffer | null): MessageCreatedPayload | null {
  if (!value) {
    return null;
  }
  try {
    const outer = JSON.parse(value.toString("utf8"));
    const inner = typeof outer === "string" ? JSON.parse(outer) : outer;
    return inner as MessageCreatedPayload;
  } catch {
    return null;
  }
}

export class KafkaMentionConsumer {
  private readonly kafka: Kafka;
  private readonly consumer: ReturnType<Kafka["consumer"]>;

  constructor(
    private readonly db: Database,
    private readonly env: WorkerEnv
  ) {
    this.kafka = new Kafka({
      clientId: env.KAFKA_CLIENT_ID,
      brokers: env.KAFKA_BROKERS.split(",").map((b) => b.trim()),
      logLevel: logLevel.ERROR,
    });
    this.consumer = this.kafka.consumer({
      groupId: env.KAFKA_CONSUMER_GROUP_ID,
      retry: {
        // An unhandled eachMessage error (e.g. resolveMentions hitting a transient
        // DB error) crashes the consumer group by default; without this, the
        // worker process keeps running and looks healthy while silently never
        // consuming another message again. Always restart: resolveMentions has no
        // side effect that isn't itself idempotent (insertAgentRunForMention dedupes
        // on conflict), so re-consuming from the last committed offset is safe.
        restartOnFailure: () => Promise.resolve(true),
      },
    });
  }

  async start(): Promise<void> {
    this.consumer.on(this.consumer.events.CRASH, ({ payload }) => {
      console.error(
        `kafka consumer crashed (restarting: ${payload.restart}):`,
        payload.error
      );
    });

    await this.consumer.connect();
    await this.consumer.subscribe({
      topics: MESSAGE_TOPICS,
      fromBeginning: false,
    });
    await this.consumer.run({
      eachMessage: async ({ topic, message }) => {
        const payload = parsePayload(message.value);
        if (!payload) {
          console.warn(`${topic}: unparseable record, skipping`);
          return;
        }

        if (this.env.MENTION_TRIGGER_SOURCE === "inline") {
          // Legacy/rollback mode only (see internal-docs/stack/architecture.md):
          // apps/api is resolving mentions in-process, so this consumer must not
          // also insert agent_runs rows or every mention would be handled twice.
          // "kafka" is the default; reaching this branch means someone opted back
          // out deliberately.
          console.warn(
            `MENTION_TRIGGER_SOURCE=inline: skipping ${topic} for message ${payload.message.id}; apps/api is resolving this mention instead`
          );
          return;
        }

        await resolveMentions(
          this.db,
          payload.message.workspaceId,
          payload.message
        );
      },
    });
  }

  async stop(): Promise<void> {
    await this.consumer.disconnect();
  }
}
