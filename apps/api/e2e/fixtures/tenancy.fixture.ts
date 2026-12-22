// Deep imports, not the @wire/db barrel (index.ts): the barrel re-exports
// TypeORM entity classes (entities/*.ts, migration-CLI-only, decorator
// metadata), which Playwright's esbuild-based TS transform (apps/web/e2e/,
// no experimentalDecorators config) cannot parse. Plain repository
// functions have no decorators and import cleanly either way.

import type { Member, Organization, Workspace } from "@wire/types";
import { upsertMember } from "../../../../packages/db/src/repositories/members.js";
import {
  insertOrganization,
  upsertOrgMember,
} from "../../../../packages/db/src/repositories/organizations.js";
import { insertWorkspace } from "../../../../packages/db/src/repositories/workspaces.js";
import { getTestEnvironment } from "../support/environment.js";
import { type AuthContext, withAuthedUser } from "./auth.fixture.js";

/** Workspace role → the matching org role, for fixtures that need both memberships consistent. */
const ORG_ROLE_FOR: Record<Member["role"], "owner" | "admin" | "member"> = {
  owner: "owner",
  admin: "admin",
  member: "member",
  guest: "member",
};

export interface TenancyContext extends AuthContext {
  generalChannelId: string;
  member: Member;
  org: Organization;
  role: Member["role"];
  workspace: Workspace;
}

/** @public Parameter type of withWorkspace(); callers pass object literals, never import this by name. */
export interface WithWorkspaceOptions {
  /** Join an existing org/workspace instead of creating a new one, used for every non-owner role. */
  existing?: { org: Organization; workspace: Workspace } | undefined;
  role?: Member["role"] | undefined;
}

/**
 * Builds on withAuthedUser(): creates a brand-new organization + workspace
 * (owner role), or joins an existing one at a specific role. Direct
 * repository writes, same pattern seed-dev.ts uses, since this is
 * precondition setup, not the behavior under test: the thing actually
 * being tested always goes through `ctx.client` afterward.
 *
 * `insertWorkspace` already creates a #general public channel and joins the
 * owner to it (packages/db/src/repositories/workspaces.ts), so owner
 * contexts are channel-ready with no extra step.
 */
export async function withWorkspace(
  base: AuthContext,
  options: WithWorkspaceOptions = {}
): Promise<TenancyContext> {
  const env = await getTestEnvironment();
  const role = options.role ?? "owner";

  if (options.existing) {
    const { org, workspace } = options.existing;
    if (role === "owner") {
      throw new Error(
        "Cannot join an existing workspace as 'owner', owner is assigned at creation only."
      );
    }
    const member = await upsertMember(env.db, {
      workspaceId: workspace.id,
      email: base.user.email,
      displayName: base.user.name,
      role,
      userId: base.user.id,
    });
    if (!member) {
      throw new Error(`upsertMember returned null for ${base.user.email}`);
    }
    // Workspace membership and org membership are separate tables/role
    // vocabularies (permissions.md § Organization scope); a scenario that
    // joins an existing tenant at a given workspace role almost always
    // wants the matching org role too (e.g. "a plain member" should be a
    // plain member of both), so this keeps the two consistent by default
    // rather than leaving the org side unset.
    await upsertOrgMember(env.db, {
      orgId: org.id,
      email: base.user.email,
      displayName: base.user.name,
      role: ORG_ROLE_FOR[role],
      userId: base.user.id,
    });
    return {
      ...base,
      org,
      workspace,
      member,
      role,
      generalChannelId: await findGeneralChannelId(env.db, workspace.id),
    };
  }

  const orgName = `E2E Org ${base.user.email}`;
  const { organization } = await env.db.tx((tx) =>
    insertOrganization(tx, {
      name: orgName,
      owner: {
        userId: base.user.id,
        email: base.user.email,
        displayName: base.user.name,
      },
    })
  );

  const { workspace, ownerMemberId, generalChannelId } = await env.db.tx((tx) =>
    insertWorkspace(tx, {
      orgId: organization.id,
      name: `E2E Workspace ${base.user.email}`,
      dataRegion: "us",
      owner: {
        userId: base.user.id,
        email: base.user.email,
        displayName: base.user.name,
      },
    })
  );

  const member: Member = {
    id: ownerMemberId as Member["id"],
    workspaceId: workspace.id,
    userId: base.user.id,
    email: base.user.email,
    displayName: base.user.name,
    role: "owner",
    createdAt: workspace.createdAt,
    updatedAt: workspace.updatedAt,
  };

  return {
    ...base,
    org: organization,
    workspace,
    member,
    role: "owner",
    generalChannelId,
  };
}

async function findGeneralChannelId(
  db: Awaited<ReturnType<typeof getTestEnvironment>>["db"],
  workspaceId: string
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    "select id from channels where workspace_id = $1 and name = 'general' limit 1",
    [workspaceId]
  );
  const id = rows[0]?.id;
  if (!id) {
    throw new Error(`No #general channel found for workspace ${workspaceId}`);
  }
  return id;
}

/**
 * Convenience: a brand-new user, in a brand-new org/workspace, at the given
 * role. For `owner` (the default) this is the only user in the tenant, the
 * common case for "set up a workspace and act within it" scenarios. For any
 * other role this still creates a *fresh* org/workspace with a separate
 * owner first, then joins the new user at the requested role, since a role
 * other than owner only makes sense relative to an existing tenant; pass
 * `existing` explicitly when the scenario needs several named role-holders
 * in the *same* workspace (the common RBAC-matrix case).
 */
export async function withRole(role: Member["role"]): Promise<TenancyContext> {
  if (role === "owner") {
    return withWorkspace(await withAuthedUser());
  }
  const ownerCtx = await withWorkspace(await withAuthedUser());
  return withWorkspace(await withAuthedUser(), {
    role,
    existing: { org: ownerCtx.org, workspace: ownerCtx.workspace },
  });
}
