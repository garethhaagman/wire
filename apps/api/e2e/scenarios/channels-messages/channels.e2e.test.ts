import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";

describe("channels: visibility and lifecycle", () => {
  test("a public channel is listable by a workspace member who never joined it", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser()),
      {
        type: "public",
      }
    );
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const res = await member.client.get<{ id: string }[]>(
      `/v1/workspaces/${owner.workspace.id}/channels`,
      { cookie: member.cookie }
    );
    expect(res.status).toBe(200);
    expect(res.body.data?.some((c) => c.id === owner.channel.id)).toBe(true);
  });

  test("a private channel is invisible (404) to a workspace member who isn't on it", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser()),
      {
        type: "private",
      }
    );
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const res = await member.client.get<unknown>(
      `/v1/channels/${owner.channel.id}/messages`,
      { cookie: member.cookie }
    );
    expect(res.status).toBe(404);
  });

  test("a private channel is visible to a member explicitly added to it", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser()),
      {
        type: "private",
      }
    );
    const added = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });
    const { joinChannel } = await import("../../fixtures/channel.fixture.js");
    await joinChannel(added, owner.channel);

    const res = await added.client.get<unknown>(
      `/v1/channels/${owner.channel.id}/messages`,
      { cookie: added.cookie }
    );
    expect(res.status).toBe(200);
  });

  test("archiving a channel sets archivedAt rather than deleting the row", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser())
    );
    const res = await owner.client.post<{ archivedAt: string | null }>(
      `/v1/workspaces/${owner.workspace.id}/channels/${owner.channel.id}/archive`,
      {},
      { cookie: owner.cookie }
    );
    expect(res.status).toBe(200);
    expect(res.body.data?.archivedAt).not.toBeNull();

    const getRes = await owner.client.get<unknown>(
      `/v1/workspaces/${owner.workspace.id}/channels/${owner.channel.id}`,
      { cookie: owner.cookie }
    );
    expect(getRes.status).toBe(200);
  });

  test("a plain member cannot archive a channel (admin/owner only)", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser())
    );
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });
    const { joinChannel } = await import("../../fixtures/channel.fixture.js");
    await joinChannel(member, owner.channel);

    const res = await member.client.post<unknown>(
      `/v1/workspaces/${owner.workspace.id}/channels/${owner.channel.id}/archive`,
      {},
      { cookie: member.cookie }
    );
    expect(res.status).toBe(403);
  });
});
