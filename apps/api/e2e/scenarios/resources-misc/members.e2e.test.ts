import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import { getTestEnvironment } from "../../support/environment.js";

describe("member lifecycle", () => {
  test("inviting the same email twice is a 409, not a duplicate pending invite", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const email = `invitee-${Date.now()}@wire-e2e.test`;

    const first = await owner.client.post<{ id: string }>(
      `/v1/workspaces/${owner.workspace.id}/members`,
      { email, displayName: "Invitee", role: "member" },
      { cookie: owner.cookie }
    );
    expect(first.status).toBe(201);

    const second = await owner.client.post<unknown>(
      `/v1/workspaces/${owner.workspace.id}/members`,
      { email, displayName: "Invitee Again", role: "member" },
      { cookie: owner.cookie }
    );
    expect(second.status).toBe(409);

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{ count: string }>(
      "select count(*)::int as count from members where workspace_id = $1 and lower(email) = lower($2)",
      [owner.workspace.id, email]
    );
    expect(Number(rows[0]?.count)).toBe(1);
  });

  test("a plain member cannot invite a new member (create:Member is admin-only)", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const res = await member.client.post<unknown>(
      `/v1/workspaces/${owner.workspace.id}/members`,
      {
        email: `blocked-${Date.now()}@wire-e2e.test`,
        displayName: "Should not be invited",
        role: "member",
      },
      { cookie: member.cookie }
    );
    expect(res.status).toBe(403);
  });

  test("deactivating a member excludes them from the default member listing", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const remove = await owner.client.delete<unknown>(
      `/v1/workspaces/${owner.workspace.id}/members/${member.member.id}`,
      { cookie: owner.cookie }
    );
    expect(remove.status).toBe(200);

    const list = await owner.client.get<{ id: string }[]>(
      `/v1/workspaces/${owner.workspace.id}/members`,
      { cookie: owner.cookie }
    );
    expect(list.body.data?.some((m) => m.id === member.member.id)).toBe(false);
  });
});
