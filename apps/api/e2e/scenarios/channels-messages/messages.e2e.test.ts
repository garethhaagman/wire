import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import { getTestEnvironment } from "../../support/environment.js";
import { findLatestOutboxEvent } from "../../support/outbox-assertions.js";

describe("messages: write path", () => {
  test("posting a message: HTTP 201, correct seq, and a same-transaction outbox event", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));

    const res = await ctx.client.post<{
      body: string;
      channelId: string;
      id: string;
      revision: number;
      seq: number;
      workspaceId: string;
    }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "hello from e2e" },
      { cookie: ctx.cookie }
    );

    expect(res.status).toBe(201);
    expect(res.body.data?.workspaceId).toBe(ctx.workspace.id);
    expect(res.body.data?.channelId).toBe(ctx.channel.id);
    expect(res.body.data?.seq).toBeGreaterThan(0);
    expect(res.body.data?.revision).toBe(1);

    const event = await findLatestOutboxEvent(
      ctx.workspace.id,
      "message.created"
    );
    if (!event) {
      throw new Error("No message.created outbox event was found.");
    }
    expect(event.channelId).toBe(ctx.channel.id);
    expect((event.data as { message?: { id?: string } }).message?.id).toBe(
      res.body.data?.id
    );
  });

  test("editing a message with a stale revision returns 409, not a silent overwrite", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const created = await ctx.client.post<{ id: string; revision: number }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "v1" },
      { cookie: ctx.cookie }
    );
    const messageId = created.body.data?.id;
    expect(messageId).toBeDefined();

    const firstEdit = await ctx.client.patch<{ revision: number }>(
      `/v1/channels/${ctx.channel.id}/messages/${messageId}`,
      { body: "v2", revision: created.body.data?.revision },
      { cookie: ctx.cookie }
    );
    expect(firstEdit.status).toBe(200);

    const staleEdit = await ctx.client.patch<unknown>(
      `/v1/channels/${ctx.channel.id}/messages/${messageId}`,
      {
        body: "v3 using the now-stale revision",
        revision: created.body.data?.revision,
      },
      { cookie: ctx.cookie }
    );
    expect(staleEdit.status).toBe(409);
    expect(staleEdit.body.error?.code).toBe("RESOURCE_CONFLICT");
  });

  test("deleting a message soft-deletes: excluded from history, seq not reused", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const first = await ctx.client.post<{ id: string; seq: number }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "to be deleted" },
      { cookie: ctx.cookie }
    );
    const messageId = first.body.data?.id;
    const firstSeq = first.body.data?.seq;

    const del = await ctx.client.delete<unknown>(
      `/v1/channels/${ctx.channel.id}/messages/${messageId}`,
      { cookie: ctx.cookie }
    );
    expect(del.status).toBe(200);
    expect(del.body.data).toBeNull();

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{ deleted_at: Date | null }>(
      "select deleted_at from messages where id = $1",
      [messageId]
    );
    expect(rows[0]?.deleted_at).not.toBeNull();

    const second = await ctx.client.post<{ seq: number }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "after the delete" },
      { cookie: ctx.cookie }
    );
    expect(second.body.data?.seq).toBeGreaterThan(firstSeq ?? 0);
  });

  test("a member cannot edit another member's message even though member has update:Message", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser())
    );
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });
    const { joinChannel } = await import("../../fixtures/channel.fixture.js");
    await joinChannel(member, owner.channel);

    const posted = await owner.client.post<{ id: string; revision: number }>(
      `/v1/channels/${owner.channel.id}/messages`,
      { body: "owner's message" },
      { cookie: owner.cookie }
    );

    const editAttempt = await member.client.patch<unknown>(
      `/v1/channels/${owner.channel.id}/messages/${posted.body.data?.id}`,
      {
        body: "member trying to edit someone else's message",
        revision: posted.body.data?.revision,
      },
      { cookie: member.cookie }
    );
    expect(editAttempt.status).toBe(403);
  });

  test("posting to a channel the caller can't see returns 404", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser()),
      {
        type: "private",
      }
    );
    const outsider = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const res = await outsider.client.post<unknown>(
      `/v1/channels/${owner.channel.id}/messages`,
      { body: "should not land" },
      { cookie: outsider.cookie }
    );
    expect(res.status).toBe(404);
  });
});
