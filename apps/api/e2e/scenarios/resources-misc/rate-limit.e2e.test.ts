import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";

/**
 * This shard's RATE_LIMIT_PER_MINUTE is set to 30 (apps/api/.env.test and
 * ci.yml's e2e job env), far below the production default of 1000, so a
 * dedicated test can actually cross the limit within one 60s window
 * without every other test in the shard needing to worry about it, each
 * test uses its own session (a fresh withAuthedUser()), and the limiter
 * keys by session cookie hash, so bursts in other tests never share this
 * test's budget.
 */
describe("rate limiting", () => {
  test("requests below the limit carry RateLimit-* headers and never a misleading Retry-After", async () => {
    const ctx = await withWorkspace(await withAuthedUser());
    const res = await ctx.client.get<unknown>("/v1/organizations", {
      cookie: ctx.cookie,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("RateLimit-Limit")).toBe("30");
    expect(Number(res.headers.get("RateLimit-Remaining"))).toBeGreaterThan(0);
    expect(res.headers.get("Retry-After")).toBeNull();
  });

  test("exceeding the per-minute limit on one session returns 429 with Retry-After", async () => {
    const ctx = await withWorkspace(await withAuthedUser());

    let last = await ctx.client.get<unknown>("/v1/organizations", {
      cookie: ctx.cookie,
    });
    for (let i = 0; i < 40 && last.status !== 429; i += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: each request's rate-limit state depends on the previous one landing first
      last = await ctx.client.get<unknown>("/v1/organizations", {
        cookie: ctx.cookie,
      });
    }

    expect(last.status).toBe(429);
    expect(last.body.error?.code).toBe("RATE_LIMIT_EXCEEDED");
    expect(last.headers.get("Retry-After")).not.toBeNull();
  }, 20_000);

  test("the limit is per-session: a different session is unaffected by another session's burst", async () => {
    const burstCtx = await withWorkspace(await withAuthedUser());
    let last = await burstCtx.client.get<unknown>("/v1/organizations", {
      cookie: burstCtx.cookie,
    });
    for (let i = 0; i < 40 && last.status !== 429; i += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: same sequential-dependency reason as above
      last = await burstCtx.client.get<unknown>("/v1/organizations", {
        cookie: burstCtx.cookie,
      });
    }
    expect(last.status).toBe(429);

    const otherCtx = await withWorkspace(await withAuthedUser());
    const res = await otherCtx.client.get<unknown>("/v1/organizations", {
      cookie: otherCtx.cookie,
    });
    expect(res.status).toBe(200);
  }, 20_000);
});
