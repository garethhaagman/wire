import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";

describe("threads", () => {
  test("a reply increments reply_count on the thread root", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const root = await ctx.client.post<{ id: string }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "root message" },
      { cookie: ctx.cookie }
    );
    const rootId = root.body.data?.id;

    const reply = await ctx.client.post<{ threadRootId: string | null }>(
      `/v1/threads/${rootId}/messages`,
      { body: "a reply" },
      { cookie: ctx.cookie }
    );
    expect(reply.status).toBe(201);
    expect(reply.body.data?.threadRootId).toBe(rootId);

    const rootAfter = await ctx.client.get<{ replyCount: number }>(
      `/v1/channels/${ctx.channel.id}/messages/${rootId}`,
      { cookie: ctx.cookie }
    );
    expect(rootAfter.body.data?.replyCount).toBe(1);
  });

  test("a broadcast reply appears in the thread; a non-broadcast reply does not leak to the parent", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const root = await ctx.client.post<{ id: string }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "root for broadcast test" },
      { cookie: ctx.cookie }
    );
    const rootId = root.body.data?.id;

    const broadcastReply = await ctx.client.post<{
      broadcast: boolean;
      id: string;
    }>(
      `/v1/threads/${rootId}/messages`,
      { body: "also send to channel", broadcastToChannel: true },
      { cookie: ctx.cookie }
    );
    expect(broadcastReply.status).toBe(201);
    expect(broadcastReply.body.data?.broadcast).toBe(true);

    const quietReply = await ctx.client.post<{
      broadcast: boolean;
      id: string;
    }>(
      `/v1/threads/${rootId}/messages`,
      { body: "thread only" },
      { cookie: ctx.cookie }
    );
    expect(quietReply.body.data?.broadcast).toBe(false);

    const threadList = await ctx.client.get<{ id: string }[]>(
      `/v1/threads/${rootId}/messages`,
      { cookie: ctx.cookie }
    );
    const broadcastReplyId = broadcastReply.body.data?.id;
    const quietReplyId = quietReply.body.data?.id;
    expect(broadcastReplyId).toBeDefined();
    expect(quietReplyId).toBeDefined();

    const threadIds = threadList.body.data?.map((m) => m.id) ?? [];
    expect(threadIds).toContain(broadcastReplyId as string);
    expect(threadIds).toContain(quietReplyId as string);

    const channelList = await ctx.client.get<{ id: string }[]>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { cookie: ctx.cookie }
    );
    const channelIds = channelList.body.data?.map((m) => m.id) ?? [];
    expect(channelIds).toContain(broadcastReplyId as string);
    expect(channelIds).not.toContain(quietReplyId as string);
  });

  test("a user with no access to the thread root's channel gets 404 listing thread replies", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser()),
      {
        type: "private",
      }
    );
    const root = await owner.client.post<{ id: string }>(
      `/v1/channels/${owner.channel.id}/messages`,
      { body: "private root" },
      { cookie: owner.cookie }
    );
    const outsider = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const res = await outsider.client.get<unknown>(
      `/v1/threads/${root.body.data?.id}/messages`,
      { cookie: outsider.cookie }
    );
    expect(res.status).toBe(404);
  });
});
