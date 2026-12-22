import { z } from "zod";

/** Blank `KEY=` lines in .env files mean "unset", not an empty value. */
const optionalString = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().min(1).optional()
);

/**
 * apps/worker's own env surface, deliberately narrower than ApiEnv (no auth
 * secrets, no S3, no email): the worker only needs Postgres, Kafka, and the
 * harness provider key. Keeping it separate means apps/worker never depends on
 * apps/api's env schema or internals, matching the isolation goal that motivated
 * splitting @wire/harness out in the first place.
 */
export const workerEnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().url(),
  DATABASE_READ_URL: optionalString.pipe(z.string().url().optional()),
  DATABASE_POOL_MAX: z.coerce.number().int().positive().default(10),
  /** Comma-separated list, e.g. "localhost:29092" or "kafka:9092". */
  KAFKA_BROKERS: z.string().min(1).default("localhost:29092"),
  KAFKA_CLIENT_ID: z.string().min(1).default("wire-worker"),
  KAFKA_CONSUMER_GROUP_ID: z.string().min(1).default("wire-worker"),
  /**
   * Mirrors apps/api's MENTION_TRIGGER_SOURCE: in "inline" mode (the default
   * during rollout) the worker's Kafka consumer resolves mentions but does not
   * insert/claim agent_runs rows; it only proves the Kafka/Debezium plumbing
   * against real traffic. Flip to "kafka" once apps/api stops inserting
   * mention-triggered runs itself; see internal-docs/stack/architecture.md.
   */
  MENTION_TRIGGER_SOURCE: z.enum(["inline", "kafka"]).default("inline"),
  /** Agent harness LLM backend. Unset means agent runs use the deterministic mock harness. */
  ANTHROPIC_API_KEY: optionalString,
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace"])
    .default("info"),
});

export type WorkerEnv = z.infer<typeof workerEnvSchema>;

export function parseWorkerEnv(
  source: NodeJS.ProcessEnv = process.env
): WorkerEnv {
  const result = workerEnvSchema.safeParse(source);
  if (!result.success) {
    throw new Error(`Invalid worker environment:\n${result.error.toString()}`);
  }
  return result.data;
}
