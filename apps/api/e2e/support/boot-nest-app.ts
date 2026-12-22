import type { Server } from "node:http";
import { WsAdapter } from "@nestjs/platform-ws";
import { parseApiEnv } from "@wire/config";
import { Database } from "@wire/db";
import type { Redis } from "ioredis";
import { createApp } from "../../src/create-app.js";
import { REDIS } from "../../src/redis/redis.module.js";
import type { TestEnvironment } from "./environment.js";

/**
 * Isolated in its own module, statically importing apps/api/src/create-app.js
 * (decorator-heavy NestJS source), so that environment.ts's `tryExistingServer`
 * path can run without ever pulling this file into the module graph.
 * Playwright's esbuild-based TS transform (apps/web/e2e/) has no
 * experimentalDecorators config and chokes on this import chain; this split
 * means it's only reached via a dynamic import() in the bun-test path, which
 * Playwright's bundler never has to evaluate statically.
 */
export async function bootNestApp(): Promise<TestEnvironment> {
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
  // Bind to env.PORT, not an OS-assigned port: LocalDiskAdapter builds
  // upload/download URLs from `http://localhost:${env.PORT}` directly
  // (files/storage/local-disk-adapter.ts), so a mismatch here makes the
  // presigned-upload flow's PUT/GET calls hit a port nothing is actually
  // listening on. Same env.PORT main.ts reads.
  const { PORT } = parseApiEnv();
  await app.listen(PORT, "127.0.0.1");

  const server = app.getHttpServer() as Server;
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Test app did not bind to a TCP port.");
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const db = app.get(Database);

  return { app, baseUrl, db };
}
