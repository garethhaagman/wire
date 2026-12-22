import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

// The fixture adapter (e2e/support/fixtures.ts) imports apps/api/e2e's
// fixtures directly, which call parseApiEnv() against process.env; load
// apps/api/.env into this process so those reads succeed, the same file a
// real `bun --cwd apps/api src/main.ts` run also reads.
const apiEnvPath = fileURLToPath(new URL("../api/.env", import.meta.url));
if (existsSync(apiEnvPath)) {
  for (const line of readFileSync(apiEnvPath, "utf-8").split("\n")) {
    const match = /^(?<key>[A-Z_][A-Z0-9_]*)=(?<value>.*)$/u.exec(line.trim());
    const key = match?.groups?.key;
    const value = match?.groups?.value;
    if (key && value !== undefined && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

const APP_URL = process.env.PLAYWRIGHT_APP_URL ?? "http://localhost:5173";

/**
 * Phase 2 of plans/garethhaagman/22122026-e2e-testing-strategy/change.md.
 * Drives the real apps/web UI against a real running apps/api (started by
 * apps/web/e2e/README.md's setup, same as Phase 1's env, not started by
 * Playwright itself: `webServer` is intentionally unset here, both apps
 * and their data-layer fixtures need a specific boot order Playwright's
 * own webServer orchestration doesn't model well for a two-app setup).
 */
export default defineConfig({
  testDir: "./e2e/specs",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: APP_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
