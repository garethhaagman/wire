import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import {
  type TenancyContext,
  withWorkspace,
} from "../../fixtures/tenancy.fixture.js";

const ROLES = ["owner", "admin", "member", "guest"] as const;

async function memberAtRole(
  owner: TenancyContext,
  role: (typeof ROLES)[number]
): Promise<TenancyContext> {
  if (role === "owner") {
    return owner;
  }
  return withWorkspace(await withAuthedUser(), {
    role,
    existing: { org: owner.org, workspace: owner.workspace },
  });
}

describe("rbac: permission matrix as an executable contract", () => {
  describe.each(ROLES)(
    "channel archive (delete:Channel), as %s",
    (role: (typeof ROLES)[number]) => {
      test(`${role === "owner" || role === "admin" ? "is allowed" : "is denied"}`, async () => {
        const owner = await withChannel(
          await withWorkspace(await withAuthedUser())
        );
        const actor = await memberAtRole(owner, role);
        if (role !== "owner") {
          const { joinChannel } = await import(
            "../../fixtures/channel.fixture.js"
          );
          await joinChannel(actor, owner.channel);
        }

        const res = await actor.client.post<unknown>(
          `/v1/workspaces/${owner.workspace.id}/channels/${owner.channel.id}/archive`,
          {},
          { cookie: actor.cookie }
        );
        const expectAllowed = role === "owner" || role === "admin";
        expect(res.status).toBe(expectAllowed ? 200 : 403);
      });
    }
  );

  describe.each(ROLES)(
    "webhook endpoints (read), as %s",
    (role: (typeof ROLES)[number]) => {
      test(`${role === "owner" || role === "admin" ? "is allowed" : "is denied, even for read"}`, async () => {
        const owner = await withWorkspace(await withAuthedUser());
        const actor = await memberAtRole(owner, role);

        const res = await actor.client.get<unknown>(
          `/v1/workspaces/${owner.workspace.id}/webhook-endpoints`,
          { cookie: actor.cookie }
        );
        const expectAllowed = role === "owner" || role === "admin";
        expect(res.status).toBe(expectAllowed ? 200 : 403);
        if (!expectAllowed) {
          expect(res.body.error?.code).toBe("PERMISSION_DENIED");
        }
      });
    }
  );

  test("a plain member CAN read the workspace audit trail (deliberate product decision, not the obvious default)", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const member = await memberAtRole(owner, "member");

    const res = await member.client.get<unknown>(
      `/v1/workspaces/${owner.workspace.id}/audit-events`,
      { cookie: member.cookie }
    );
    expect(res.status).toBe(200);
  });

  test("an org owner with no workspace membership can still call org-admin-only routes (regression: role resolution for workspace-less routes)", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    // owner.user is already the org owner by construction; call an
    // org-scoped, no-workspace-param route and confirm it isn't denied by
    // falling through to the CASL "member" default, the exact bug fixed in
    // 22122026-org-workspace-tenancy/change.md.
    const res = await owner.client.post<unknown>(
      `/v1/organizations/${owner.org.id}/members`,
      {
        email: "new-invite@wire-e2e.test",
        displayName: "New Invite",
        role: "member",
      },
      { cookie: owner.cookie }
    );
    expect(res.status).toBe(201);
  });

  test("a route the caller has no session for returns AUTHENTICATION_ERROR, never a bare 500", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const res = await owner.client.get<unknown>(
      `/v1/workspaces/${owner.workspace.id}/webhook-endpoints`
    );
    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe("AUTHENTICATION_ERROR");
  });
});
