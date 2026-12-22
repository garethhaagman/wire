import { Kafka } from "kafkajs";

const BROKER = process.env.KAFKA_BROKER ?? "localhost:29092";

/**
 * Debezium's outbox EventRouter SMT emits a JSON-converter STRING payload,
 * which is itself the JSON-stringified outbox row, so a consumer sees two
 * layers of JSON encoding, see apps/worker/src/kafka-consumer.ts's
 * parsePayload for the production equivalent of this double-decode.
 */
function parsePayload(raw: string): Record<string, unknown> {
  const once: unknown = JSON.parse(raw);
  return typeof once === "string"
    ? (JSON.parse(once) as Record<string, unknown>)
    : (once as Record<string, unknown>);
}

/**
 * Consumes `wire.events.{type}` from the earliest offset for up to
 * `timeoutMs`, returning the first record matching `predicate`. One-shot:
 * connects, reads, disconnects, meant for a single assertion in a single
 * test, not a long-lived subscriber.
 */
export async function waitForKafkaEvent(
  type: string,
  predicate: (payload: Record<string, unknown>) => boolean,
  timeoutMs = 15_000
): Promise<Record<string, unknown>> {
  const kafka = new Kafka({
    clientId: `wire-e2e-${Date.now()}`,
    brokers: [BROKER],
    retry: { retries: 2 },
  });
  const consumer = kafka.consumer({
    groupId: `wire-e2e-${type}-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  });

  await consumer.connect();
  await consumer.subscribe({
    topic: `wire.events.${type}`,
    fromBeginning: true,
  });

  try {
    return await new Promise<Record<string, unknown>>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(
          new Error(
            `No wire.events.${type} record matched the predicate within ${timeoutMs}ms.`
          )
        );
      }, timeoutMs);

      consumer
        .run({
          eachMessage: ({ message }) => {
            const raw = message.value?.toString();
            if (!raw) {
              return Promise.resolve();
            }
            const payload = parsePayload(raw);
            if (predicate(payload)) {
              clearTimeout(timer);
              resolve(payload);
            }
            return Promise.resolve();
          },
        })
        .catch(reject);
    });
  } finally {
    await consumer.disconnect();
  }
}
