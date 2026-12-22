import type { NestExpressApplication } from "@nestjs/platform-express";
import { parseApiEnv } from "@wire/config";
// Deep, relative import, not the @wire/db package barrel (index.ts, which
// re-exports decorator-heavy TypeORM entities) and not a @wire/db/... bare
// specifier either (Playwright's resolver, unlike Bun's, doesn't fall back
// from .js to .ts for package-resolved deep imports, only relative ones):
// see boot-nest-app.ts's comment for the decorator half of this.
import { Database } from "../../../../packages/db/src/database.js";

/** @public Return type of getTestEnvironment(), inferred at call sites rather than named. */
export interface TestEnvironment {
  app: NestExpressApplication | null;
  baseUrl: string;
  db: Database;
}

let shared: TestEnvironment | null = null;

/**
 * Resolves the running apps/api this test process should talk to: an
 * already-running server on env.PORT if one exists (Phase 2's Playwright
 * specs, apps/web/e2e/, boot apps/api as its own process since the browser
 * needs a real running server), otherwise boots one in-process via
 * boot-nest-app.ts (Phase 1's bun-test path). Shared across every scenario
 * file in one test run via module-level memoization. Scenario files never
 * call this directly, every fixture layer composes on top of
 * apps/api/e2e/fixtures/auth.fixture.ts instead.
 *
 * Deliberately has no static import of boot-nest-app.ts (which pulls in
 * apps/api/src/create-app.ts, decorator-heavy NestJS source): Playwright's
 * esbuild-based TS transform has no experimentalDecorators config and
 * fails to even parse that import chain, so it must only be reached via
 * the dynamic import() below, never evaluated when this file is bundled
 * for the browser-test process.
 */
export async function getTestEnvironment(): Promise<TestEnvironment> {
  if (shared) {
    return shared;
  }

  const existing = await tryExistingServer();
  if (existing) {
    shared = existing;
    return shared;
  }

  const { bootNestApp } = await import("./boot-nest-app.js");
  shared = await bootNestApp();
  return shared;
}

/**
 * Detects an apps/api already serving on env.PORT and returns a
 * TestEnvironment pointed at it instead of trying (and failing,
 * EADDRINUSE) to boot a second instance. Builds its own Database
 * connection for fixture writes, the same @wire/db entry point apps/api
 * itself uses, not a second Nest app.
 */
async function tryExistingServer(): Promise<TestEnvironment | null> {
  const env = parseApiEnv();
  // Must match BETTER_AUTH_URL's host exactly (both default to "localhost"):
  // Phase 2's fixtures (apps/web/e2e/support/fixtures.ts) re-apply the
  // Set-Cookie this baseUrl's sign-up response carries by targeting
  // BETTER_AUTH_URL's origin in the browser context. A browser treats
  // "localhost" and "127.0.0.1" as different origins for cookie storage,
  // so if this fetched from 127.0.0.1 while BETTER_AUTH_URL says
  // localhost, the cookie would be set for the wrong origin and every
  // "authenticated" Playwright test would silently render logged-out.
  const baseUrl = `http://localhost:${env.PORT}`;
  const isUp = await fetch(`${baseUrl}/health`)
    .then((res) => res.ok)
    .catch(() => false);
  if (!isUp) {
    return null;
  }

  const db = new Database({ url: env.DATABASE_URL, poolMax: 5 });
  return { app: null, baseUrl, db };
}
