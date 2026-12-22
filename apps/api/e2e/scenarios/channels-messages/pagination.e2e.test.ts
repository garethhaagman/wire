import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import type { TestResponse } from "../../support/client.js";

interface MessageItem {
  id: string;
}

describe("message history pagination", () => {
  test("keyset pagination returns every posted message exactly once across pages, no gaps or duplicates", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const perPage = 5;
    const total = 13;
    const postedIds: string[] = [];
    for (let i = 0; i < total; i += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: each post must land before the next to get a deterministic seq order
      const res = await ctx.client.post<{ id: string }>(
        `/v1/channels/${ctx.channel.id}/messages`,
        { body: `message ${i}` },
        { cookie: ctx.cookie }
      );
      const id = res.body.data?.id;
      if (id) {
        postedIds.push(id);
      }
    }

    const seen = new Set<string>();
    let cursor: string | null = null;
    for (let pages = 1; ; pages += 1) {
      const query: string = cursor
        ? `?per_page=${perPage}&cursor=${encodeURIComponent(cursor)}`
        : `?per_page=${perPage}`;
      // biome-ignore lint/performance/noAwaitInLoops: each page's cursor depends on the previous page's response
      const page: TestResponse<MessageItem[]> = await ctx.client.get(
        `/v1/channels/${ctx.channel.id}/messages${query}`,
        { cookie: ctx.cookie }
      );
      for (const item of page.body.data ?? []) {
        expect(seen.has(item.id)).toBe(false);
        seen.add(item.id);
      }
      const hasMore = page.body.meta.cursor?.has_more ?? false;
      if (!hasMore) {
        break;
      }
      cursor = page.body.meta.cursor?.next_cursor ?? null;
      if (pages > 20) {
        throw new Error("Pagination did not terminate within 20 pages.");
      }
    }

    for (const id of postedIds) {
      expect(seen.has(id)).toBe(true);
    }
  }, 15_000);

  test("page 1 and page 2 cost roughly the same (keyset, not offset/count): page 2 isn't measurably slower", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const perPage = 10;
    // 18 messages gives enough pages to reach a "far" one while staying
    // under this shard's RATE_LIMIT_PER_MINUTE=30 on one session (this
    // test's own ~6 GET calls below share the same budget); this is a
    // sanity bound on keyset behavior, not a load test, see Phase 4 in
    // the e2e testing strategy plan for real load testing against
    // scaling.md's throughput targets.
    for (let i = 0; i < 18; i += 1) {
      // biome-ignore lint/performance/noAwaitInLoops: seq order must be deterministic
      const posted = await ctx.client.post<unknown>(
        `/v1/channels/${ctx.channel.id}/messages`,
        { body: `bulk ${i}` },
        { cookie: ctx.cookie }
      );
      if (posted.status !== 201) {
        throw new Error(
          `Message ${i} failed to post (status ${posted.status}), can't build a reliable fixture for this test.`
        );
      }
    }

    const page1Start = performance.now();
    const page1 = await ctx.client.get<MessageItem[]>(
      `/v1/channels/${ctx.channel.id}/messages?per_page=${perPage}`,
      { cookie: ctx.cookie }
    );
    const page1Ms = performance.now() - page1Start;
    const farCursor = page1.body.meta.cursor?.next_cursor ?? null;
    if (!farCursor) {
      throw new Error("Expected a next_cursor after page 1 of 18 messages.");
    }

    const farStart = performance.now();
    await ctx.client.get<MessageItem[]>(
      `/v1/channels/${ctx.channel.id}/messages?per_page=${perPage}&cursor=${encodeURIComponent(farCursor)}`,
      { cookie: ctx.cookie }
    );
    const farMs = performance.now() - farStart;

    // Generous bound (5x), this is a sanity check that a far page isn't
    // doing an O(offset) scan, not a tight performance assertion.
    expect(farMs).toBeLessThan(page1Ms * 5 + 200);
  }, 15_000);
});
