import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withRole, withWorkspace } from "../../fixtures/tenancy.fixture.js";

describe("multitenancy", () => {
  test("creating an organization makes the creator its owner", async () => {
    const ctx = await withWorkspace(await withAuthedUser());
    expect(ctx.role).toBe("owner");

    const res = await ctx.client.get<{ email: string; role: string }[]>(
      `/v1/organizations/${ctx.org.id}/members`,
      { cookie: ctx.cookie }
    );
    expect(res.status).toBe(200);
    const self = res.body.data?.find((m) => m.email === ctx.user.email);
    expect(self?.role).toBe("owner");
  });

  test("workspace_id on a created channel matches the workspace it was created in", async () => {
    const ctx = await withWorkspace(await withAuthedUser());
    const res = await ctx.client.post<{ workspaceId: string }>(
      `/v1/workspaces/${ctx.workspace.id}/channels`,
      { type: "public", name: "proj-x" },
      { cookie: ctx.cookie }
    );
    expect(res.status).toBe(201);
    expect(res.body.data?.workspaceId).toBe(ctx.workspace.id);
  });

  test("a user with no membership in a workspace gets 404 reading its channels, not 403", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const outsider = await withAuthedUser();

    const res = await owner.client.get<unknown>(
      `/v1/workspaces/${owner.workspace.id}/channels`,
      { cookie: outsider.cookie }
    );
    expect(res.status).toBe(404);
  });

  test("a plain org member cannot create a workspace in that org", async () => {
    const ctx = await withRole("member");
    const res = await ctx.client.post<unknown>(
      "/v1/workspaces",
      { name: "should-not-exist", dataRegion: "us", orgId: ctx.org.id },
      { cookie: ctx.cookie }
    );
    expect(res.status).toBe(403);
    expect(res.body.error?.code).toBe("PERMISSION_DENIED");
  });
});
