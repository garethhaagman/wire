import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import { getTestEnvironment } from "../../support/environment.js";

async function postMessage(
  ctx: Awaited<ReturnType<typeof withChannel>>
): Promise<string> {
  const res = await ctx.client.post<{ id: string }>(
    `/v1/channels/${ctx.channel.id}/messages`,
    { body: "react to me" },
    { cookie: ctx.cookie }
  );
  const id = res.body.data?.id;
  if (!id) {
    throw new Error("Failed to post message for reaction test setup.");
  }
  return id;
}

describe("reactions", () => {
  test("adding a reaction increments messages.reaction_counts, verified by direct DB read", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const messageId = await postMessage(ctx);

    const res = await ctx.client.post<{ emoji: string }>(
      `/v1/messages/${messageId}/reactions`,
      { emoji: "👍" },
      { cookie: ctx.cookie }
    );
    expect(res.status).toBe(201);

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{
      reaction_counts: Record<string, number>;
    }>("select reaction_counts from messages where id = $1", [messageId]);
    expect(rows[0]?.reaction_counts?.["👍"]).toBe(1);
  });

  test("double-tapping the same reaction concurrently is deduped to count 1, second call is a 409", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const messageId = await postMessage(ctx);

    const [first, second] = await Promise.all([
      ctx.client.post<unknown>(
        `/v1/messages/${messageId}/reactions`,
        { emoji: "🎉" },
        { cookie: ctx.cookie }
      ),
      ctx.client.post<unknown>(
        `/v1/messages/${messageId}/reactions`,
        { emoji: "🎉" },
        { cookie: ctx.cookie }
      ),
    ]);
    // reactions.service.ts's add() deliberately treats a duplicate as a
    // conflict (409), not a silent idempotent success, the UNIQUE +
    // ON CONFLICT DO NOTHING constraint is what guarantees the dedup
    // asserted below, not HTTP-level idempotency on this endpoint.
    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([201, 409]);

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{
      reaction_counts: Record<string, number>;
    }>("select reaction_counts from messages where id = $1", [messageId]);
    expect(rows[0]?.reaction_counts?.["🎉"]).toBe(1);
  });

  test("removing a reaction twice is idempotent: second remove is a no-op, not an error", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const messageId = await postMessage(ctx);
    await ctx.client.post<unknown>(
      `/v1/messages/${messageId}/reactions`,
      { emoji: "🔥" },
      { cookie: ctx.cookie }
    );

    const firstRemove = await ctx.client.delete<unknown>(
      `/v1/messages/${messageId}/reactions?emoji=${encodeURIComponent("🔥")}`,
      { cookie: ctx.cookie }
    );
    expect(firstRemove.status).toBe(200);

    const secondRemove = await ctx.client.delete<unknown>(
      `/v1/messages/${messageId}/reactions?emoji=${encodeURIComponent("🔥")}`,
      { cookie: ctx.cookie }
    );
    expect(secondRemove.status).toBe(200);

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{
      reaction_counts: Record<string, number>;
    }>("select reaction_counts from messages where id = $1", [messageId]);
    expect(rows[0]?.reaction_counts?.["🔥"] ?? 0).toBe(0);
  });

  test("a member removing their own reaction doesn't remove another member's same-emoji reaction", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser())
    );
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });
    const { joinChannel } = await import("../../fixtures/channel.fixture.js");
    await joinChannel(member, owner.channel);

    const messageId = await postMessage(owner);
    await owner.client.post<unknown>(
      `/v1/messages/${messageId}/reactions`,
      { emoji: "✅" },
      { cookie: owner.cookie }
    );
    await member.client.post<unknown>(
      `/v1/messages/${messageId}/reactions`,
      { emoji: "✅" },
      { cookie: member.cookie }
    );

    await owner.client.delete<unknown>(
      `/v1/messages/${messageId}/reactions?emoji=${encodeURIComponent("✅")}`,
      { cookie: owner.cookie }
    );

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{
      reaction_counts: Record<string, number>;
    }>("select reaction_counts from messages where id = $1", [messageId]);
    expect(rows[0]?.reaction_counts?.["✅"]).toBe(1);
  });
});
