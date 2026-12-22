import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { joinChannel, withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";

describe("search", () => {
  test("a posted message is immediately findable by its text (synchronous, not an eventual-consistency index job)", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const marker = `zephyrquartz${Date.now()}`;
    await ctx.client.post<unknown>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: `shipping the ${marker} config today` },
      { cookie: ctx.cookie }
    );

    const res = await ctx.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}`,
      { cookie: ctx.cookie }
    );
    expect(res.status).toBe(200);
    expect((res.body.data?.length ?? 0) > 0).toBe(true);
  });

  test("a private-channel message never appears in another member's search results, even on an exact text match", async () => {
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
    const marker = `nightjarcobalt${Date.now()}`;
    await owner.client.post<unknown>(
      `/v1/channels/${owner.channel.id}/messages`,
      { body: `secret ${marker} plans` },
      { cookie: owner.cookie }
    );

    const asOwner = await owner.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}`,
      { cookie: owner.cookie }
    );
    expect((asOwner.body.data?.length ?? 0) > 0).toBe(true);

    const asOutsider = await outsider.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}`,
      { cookie: outsider.cookie }
    );
    expect(asOutsider.body.data ?? []).toEqual([]);
  });

  test("a member who joins a private channel afterwards can then find messages posted before they joined", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser()),
      {
        type: "private",
      }
    );
    const laterJoiner = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });
    const marker = `driftwoodamber${Date.now()}`;
    await owner.client.post<unknown>(
      `/v1/channels/${owner.channel.id}/messages`,
      { body: `posted before ${marker} joined` },
      { cookie: owner.cookie }
    );

    const before = await laterJoiner.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}`,
      { cookie: laterJoiner.cookie }
    );
    expect(before.body.data ?? []).toEqual([]);

    await joinChannel(laterJoiner, owner.channel);

    const after = await laterJoiner.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}`,
      { cookie: laterJoiner.cookie }
    );
    expect((after.body.data?.length ?? 0) > 0).toBe(true);
  });

  test("workspace-scoped search (?workspace_id=) excludes results from a different workspace the caller also belongs to", async () => {
    const userCtx = await withAuthedUser();
    const wsA = await withChannel(await withWorkspace(userCtx));
    const wsB = await withChannel(await withWorkspace(await withAuthedUser()));
    const { joinChannel: join } = await import(
      "../../fixtures/channel.fixture.js"
    );
    // Put userCtx into wsB too, as a member, via the raw upsert path
    // tenancy.fixture.ts's withWorkspace({existing}) wraps.
    const wsBMember = await withWorkspace(userCtx, {
      role: "member",
      existing: { org: wsB.org, workspace: wsB.workspace },
    });
    await join(wsBMember, wsB.channel);

    const marker = `pumpkinsiren${Date.now()}`;
    await wsA.client.post<unknown>(
      `/v1/channels/${wsA.channel.id}/messages`,
      { body: `only in workspace A, ${marker}` },
      { cookie: wsA.cookie }
    );

    const scoped = await wsA.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}&workspace_id=${wsB.workspace.id}`,
      { cookie: wsA.cookie }
    );
    expect(scoped.body.data ?? []).toEqual([]);

    const unscoped = await wsA.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}`,
      { cookie: wsA.cookie }
    );
    expect((unscoped.body.data?.length ?? 0) > 0).toBe(true);
  });

  test("a soft-deleted message is excluded from search results", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const marker = `lanternmossy${Date.now()}`;
    const posted = await ctx.client.post<{ id: string }>(
      `/v1/channels/${ctx.channel.id}/messages`,
      { body: `will be deleted ${marker}` },
      { cookie: ctx.cookie }
    );

    const before = await ctx.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}`,
      { cookie: ctx.cookie }
    );
    expect((before.body.data?.length ?? 0) > 0).toBe(true);

    await ctx.client.delete<unknown>(
      `/v1/channels/${ctx.channel.id}/messages/${posted.body.data?.id}`,
      { cookie: ctx.cookie }
    );

    const after = await ctx.client.get<{ id: string }[]>(
      `/v1/search?q=${marker}`,
      { cookie: ctx.cookie }
    );
    expect(after.body.data ?? []).toEqual([]);
  });
});
