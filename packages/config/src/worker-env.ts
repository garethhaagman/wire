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
   * Mirrors apps/api's MENTION_TRIGGER_SOURCE. "kafka" (the default) is the real
   * pipeline: this worker's Kafka consumer resolves mentions and inserts
   * agent_runs rows itself. "inline" is the opt-in legacy/rollback mode, where
   * apps/api resolves mentions in-process instead and this worker's consumer
   * only logs what it saw without touching agent_runs. Both services must be set
   * to the same value in the same deploy: a half-flipped state means mentions are
   * dropped or double-handled. See documentation/stack/architecture.md.
   */
  MENTION_TRIGGER_SOURCE: z.enum(["inline", "kafka"]).default("kafka"),
  /**
   * Agent harness LLM backend. Required in production: selectModel() throws
   * rather than serving mock replies when this is unset and NODE_ENV=production.
   * Outside production, unset means agent runs use the deterministic mock harness.
   */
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
