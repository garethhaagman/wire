import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import { getTestEnvironment } from "../../support/environment.js";

describe("DM creation and dedup", () => {
  test("creating a DM between the same two members twice returns the same DM, not a duplicate", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const first = await owner.client.post<{ id: string; type: string }>(
      `/v1/workspaces/${owner.workspace.id}/channels`,
      { type: "dm", memberIds: [member.member.id] },
      { cookie: owner.cookie }
    );
    expect(first.status).toBe(201);
    expect(first.body.data?.type).toBe("dm");

    const second = await owner.client.post<{ id: string }>(
      `/v1/workspaces/${owner.workspace.id}/channels`,
      { type: "dm", memberIds: [member.member.id] },
      { cookie: owner.cookie }
    );
    expect(second.status).toBe(201);
    expect(second.body.data?.id).toBe(first.body.data?.id as string);

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{ count: string }>(
      "select count(*)::int as count from channels where workspace_id = $1 and type = 'dm' and dm_key is not null and dm_key = (select dm_key from channels where id = $2)",
      [owner.workspace.id, first.body.data?.id]
    );
    expect(Number(rows[0]?.count)).toBe(1);
  });

  test("a guest can open a DM even though guests cannot create public/private channels", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const guest = await withWorkspace(await withAuthedUser(), {
      role: "guest",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const blocked = await guest.client.post<unknown>(
      `/v1/workspaces/${owner.workspace.id}/channels`,
      { type: "public", name: "guest-cant-make-this" },
      { cookie: guest.cookie }
    );
    expect(blocked.status).toBe(403);

    const dm = await guest.client.post<{ type: string }>(
      `/v1/workspaces/${owner.workspace.id}/channels`,
      { type: "dm", memberIds: [owner.member.id] },
      { cookie: guest.cookie }
    );
    expect(dm.status).toBe(201);
    expect(dm.body.data?.type).toBe("dm");
  });
});

describe("message lifecycle on an archived channel", () => {
  test("posting to an archived channel is rejected with 409, not silently accepted", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const channel = await owner.client.post<{ id: string }>(
      `/v1/workspaces/${owner.workspace.id}/channels`,
      { type: "public", name: `to-be-archived-${Date.now()}` },
      { cookie: owner.cookie }
    );
    const channelId = channel.body.data?.id;

    await owner.client.post<unknown>(
      `/v1/workspaces/${owner.workspace.id}/channels/${channelId}/archive`,
      {},
      { cookie: owner.cookie }
    );

    const res = await owner.client.post<unknown>(
      `/v1/channels/${channelId}/messages`,
      { body: "should not land" },
      { cookie: owner.cookie }
    );
    expect(res.status).toBe(409);
    expect(res.body.error?.code).toBe("RESOURCE_CONFLICT");
  });

  test("unarchiving a channel allows posting again", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const channel = await owner.client.post<{ id: string }>(
      `/v1/workspaces/${owner.workspace.id}/channels`,
      { type: "public", name: `unarchive-me-${Date.now()}` },
      { cookie: owner.cookie }
    );
    const channelId = channel.body.data?.id;

    await owner.client.post<unknown>(
      `/v1/workspaces/${owner.workspace.id}/channels/${channelId}/archive`,
      {},
      { cookie: owner.cookie }
    );
    const unarchived = await owner.client.post<{ archivedAt: string | null }>(
      `/v1/workspaces/${owner.workspace.id}/channels/${channelId}/unarchive`,
      {},
      { cookie: owner.cookie }
    );
    expect(unarchived.body.data?.archivedAt).toBeNull();

    const res = await owner.client.post<unknown>(
      `/v1/channels/${channelId}/messages`,
      { body: "back in business" },
      { cookie: owner.cookie }
    );
    expect(res.status).toBe(201);
  });
});
