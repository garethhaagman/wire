import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";

describe("pins", () => {
  test("pinning a message is idempotent: pinning twice does not duplicate the pin", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const message = await ctx.client.post<{ id: string }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: "pin me" },
      { cookie: ctx.cookie }
    );
    const messageId = message.body.data?.id;

    const firstPin = await ctx.client.post<{ id: string }>(
      `/v1/channels/${ctx.channel.id}/pins`,
      { messageId },
      { cookie: ctx.cookie }
    );
    expect(firstPin.status).toBe(201);

    // Same pattern as reactions: a duplicate is a 409, not a silent
    // idempotent success, pins.service.ts's add() deliberately rejects it.
    const secondPin = await ctx.client.post<unknown>(
      `/v1/channels/${ctx.channel.id}/pins`,
      { messageId },
      { cookie: ctx.cookie }
    );
    expect(secondPin.status).toBe(409);

    const list = await ctx.client.get<{ messageId: string }[]>(
      `/v1/channels/${ctx.channel.id}/pins`,
      { cookie: ctx.cookie }
    );
    const pinsOnMessage =
      list.body.data?.filter((p) => p.messageId === messageId) ?? [];
    expect(pinsOnMessage.length).toBe(1);
  });

  test("a channel member (not the pinner) can unpin, unlike a bookmark which is always the caller's own", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser())
    );
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });
    const { joinChannel } = await import("../../fixtures/channel.fixture.js");
    await joinChannel(member, owner.channel);

    const message = await owner.client.post<{ id: string }>(
      `/v1/channels/${owner.channel.id}/messages`,
      { body: "owner pins this" },
      { cookie: owner.cookie }
    );
    const pin = await owner.client.post<{ id: string }>(
      `/v1/channels/${owner.channel.id}/pins`,
      { messageId: message.body.data?.id },
      { cookie: owner.cookie }
    );

    const unpin = await member.client.delete<unknown>(
      `/v1/channels/${owner.channel.id}/pins/${pin.body.data?.id}`,
      { cookie: member.cookie }
    );
    expect(unpin.status).toBe(200);
  });
});
