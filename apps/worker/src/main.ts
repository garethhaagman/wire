import { parseWorkerEnv } from "@wire/config";
import { Database } from "@wire/db";
import { AgentRunExecutor } from "./agent-run-executor.js";
import { KafkaMentionConsumer } from "./kafka-consumer.js";

async function bootstrap(): Promise<void> {
  const env = parseWorkerEnv();

  const db = new Database({
    url: env.DATABASE_URL,
    readUrl: env.DATABASE_READ_URL,
    poolMax: env.DATABASE_POOL_MAX,
  });

  const executor = new AgentRunExecutor(
    db,
    env.ANTHROPIC_API_KEY,
    env.NODE_ENV
  );
  executor.start();

  const consumer = new KafkaMentionConsumer(db, env);
  await consumer.start();

  console.log(
    `wire worker running (mention trigger source: ${env.MENTION_TRIGGER_SOURCE})`
  );

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`shutting down (${signal})`);
    executor.stop();
    await consumer.stop();
    await db.close();
  };

  process.once("SIGINT", () => {
    void shutdown("SIGINT").finally(() => process.exit(0));
  });
  process.once("SIGTERM", () => {
    void shutdown("SIGTERM").finally(() => process.exit(0));
  });
}

bootstrap().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
