import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";

interface ResolvedUiConfig {
  resolved: { theme?: { mode?: string } };
  warnings: string[];
}

describe("ui config", () => {
  test("a member's own layer persists and is reflected in the resolved config on next fetch", async () => {
    const ctx = await withWorkspace(await withAuthedUser());
    const patch = await ctx.client.patch<ResolvedUiConfig>(
      `/v1/workspaces/${ctx.workspace.id}/ui-config/me`,
      { override: { theme: { mode: "dark" } } },
      { cookie: ctx.cookie }
    );
    expect(patch.status).toBe(200);
    expect(patch.body.data?.resolved.theme?.mode).toBe("dark");

    const fetched = await ctx.client.get<ResolvedUiConfig>(
      `/v1/workspaces/${ctx.workspace.id}/ui-config`,
      { cookie: ctx.cookie }
    );
    expect(fetched.body.data?.resolved.theme?.mode).toBe("dark");
  });

  test("a plain member cannot update the org layer (manage:UiConfig is admin-only)", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const res = await member.client.patch<unknown>(
      `/v1/workspaces/${owner.workspace.id}/ui-config/org`,
      { override: { theme: { mode: "light" } }, locks: [] },
      { cookie: member.cookie }
    );
    expect(res.status).toBe(403);
  });

  test("an org lock pins the resolved value even after the member sets their own override for the same path", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const member = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const orgPatch = await owner.client.patch<unknown>(
      `/v1/workspaces/${owner.workspace.id}/ui-config/org`,
      {
        override: { theme: { mode: "dark" } },
        locks: [
          { path: "theme.mode", lockedBy: "org", reason: "brand consistency" },
        ],
      },
      { cookie: owner.cookie }
    );
    expect(orgPatch.status).toBe(200);

    // The member's write to the same, now-locked path succeeds (the
    // service doesn't reject a write against a lock, resolve() is where
    // the lock actually takes effect), but the *resolved* value stays
    // pinned to the org's "dark", not the member's attempted "light".
    const memberPatch = await member.client.patch<ResolvedUiConfig>(
      `/v1/workspaces/${owner.workspace.id}/ui-config/me`,
      { override: { theme: { mode: "light" } } },
      { cookie: member.cookie }
    );
    expect(memberPatch.status).toBe(200);
    expect(memberPatch.body.data?.resolved.theme?.mode).toBe("dark");
  });
});
