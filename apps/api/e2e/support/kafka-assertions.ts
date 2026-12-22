import { Kafka, KafkaJSProtocolError } from "kafkajs";

const BROKER = process.env.KAFKA_BROKER ?? "localhost:29092";
const SUBSCRIBE_RETRY_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Debezium only creates `wire.events.{type}` once the connector's first
 * change event for that type actually flows (the connector registration
 * step itself doesn't pre-create every possible topic), so a consumer
 * subscribing immediately after registration can race the topic's own
 * creation and get UNKNOWN_TOPIC_OR_PARTITION, a transient condition, not
 * a real failure. Retries subscribe() through that window instead of
 * surfacing it as a test failure.
 */
async function subscribeWithRetry(
  consumer: ReturnType<Kafka["consumer"]>,
  topic: string,
  deadline: number
): Promise<void> {
  let lastErr: unknown;
  while (Date.now() < deadline) {
    try {
      // biome-ignore lint/performance/noAwaitInLoops: each retry's wait depends on the previous subscribe attempt's result
      await consumer.subscribe({ topic, fromBeginning: true });
      return;
    } catch (err) {
      const isUnknownTopic =
        err instanceof KafkaJSProtocolError &&
        err.type === "UNKNOWN_TOPIC_OR_PARTITION";
      if (!isUnknownTopic) {
        throw err;
      }
      lastErr = err;
      await sleep(SUBSCRIBE_RETRY_MS);
    }
  }
  throw lastErr;
}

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
  await subscribeWithRetry(
    consumer,
    `wire.events.${type}`,
    Date.now() + timeoutMs
  );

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
