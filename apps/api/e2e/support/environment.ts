import type { Server } from "node:http";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { WsAdapter } from "@nestjs/platform-ws";
import { Database } from "@wire/db";
import type { Redis } from "ioredis";
import { createApp } from "../../src/create-app.js";
import { REDIS } from "../../src/redis/redis.module.js";

export interface TestEnvironment {
  app: NestExpressApplication;
  baseUrl: string;
  db: Database;
}

let shared: TestEnvironment | null = null;

/**
 * Boots one real Nest app (same createApp() main.ts uses) per test process,
 * listening on an OS-assigned port. Shared across every scenario file in a
 * bun test run via module-level memoization, since the migration/connector
 * setup this depends on is a suite-level precondition, not a per-test one.
 * Scenario files never call this directly, every fixture layer composes on
 * top of apps/api/e2e/fixtures/auth.fixture.ts instead.
 */
export async function getTestEnvironment(): Promise<TestEnvironment> {
  if (shared) {
    return shared;
  }

  const app = await createApp({ logger: false });

  // main.ts sets this before app.init()/listen(); the WebSocket gateway
  // (realtime-ws.gateway.ts) makes Nest register a socket module during
  // init() regardless, and without an explicit adapter it falls back to
  // @nestjs/platform-socket.io, which isn't installed, crashing init()
  // before any route exists. Must be set before init()/listen(), same as
  // main.ts.
  app.useWebSocketAdapter(new WsAdapter(app));

  // Nest's init hooks can issue the app's first Redis command within
  // milliseconds of the client being constructed, a window where ioredis's
  // socket is still connecting. With enableOfflineQueue: false
  // (redis.module.ts's deliberate fail-fast production setting) that
  // command throws instead of queuing. Waiting for "ready" here (test-only)
  // closes that race without changing the production client's fail-fast
  // behavior.
  const redis = app.get<Redis>(REDIS);
  if (redis.status !== "ready") {
    await new Promise<void>((resolve, reject) => {
      redis.once("ready", resolve);
      redis.once("error", reject);
    });
  }

  await app.init();
  await app.listen(0, "127.0.0.1");

  const server = app.getHttpServer() as Server;
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Test app did not bind to a TCP port.");
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const db = app.get(Database);

  shared = { app, baseUrl, db };
  return shared;
}

/**
 * Registered once via a Bun `--preload` global teardown is not available,
 * so each top-level scenario file's own `afterAll` should call this only if
 * it is the last file in its shard, in practice simplest to leave the
 * process to exit naturally (bun test tears down the process after the
 * run), so this is provided for completeness but unused by default.
 */
export async function closeTestEnvironment(): Promise<void> {
  if (!shared) {
    return;
  }
  await shared.app.close();
  shared = null;
}
