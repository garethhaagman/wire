import type { Organization, OrgMember, OrgMemberRole } from "@wire/types";
import { isoRequired, type Queryable } from "../database.js";
import { newId } from "../ids.js";

interface OrganizationRow {
  created_at: Date;
  id: string;
  name: string;
  updated_at: Date;
}

interface OrgMemberRow {
  created_at: Date;
  display_name: string;
  email: string;
  id: string;
  org_id: string;
  role: OrgMemberRole;
  updated_at: Date;
  user_id: string | null;
}

function toOrganization(row: OrganizationRow): Organization {
  return {
    id: row.id as Organization["id"],
    name: row.name,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

function toOrgMember(row: OrgMemberRow): OrgMember {
  return {
    id: row.id as OrgMember["id"],
    orgId: row.org_id,
    userId: row.user_id,
    displayName: row.display_name,
    email: row.email,
    role: row.role,
    createdAt: isoRequired(row.created_at),
    updatedAt: isoRequired(row.updated_at),
  };
}

const ACTIVE = "deactivated_at is null";

/** Organizations the user is an active member of, membership is the tenancy boundary. */
export async function listOrganizationsForUser(
  db: Queryable,
  userId: string,
  page: number,
  perPage: number
): Promise<{ items: Organization[]; total: number }> {
  const [rows, count] = await Promise.all([
    db.query<OrganizationRow>(
      `select o.* from organizations o
       join org_members om on om.org_id = o.id and om.user_id = $1 and om.${ACTIVE}
       order by o.created_at desc
       limit $2 offset $3`,
      [userId, perPage, (page - 1) * perPage]
    ),
    db.query<{ total: number }>(
      `select count(*)::int as total from org_members where user_id = $1 and ${ACTIVE}`,
      [userId]
    ),
  ]);
  return {
    items: rows.rows.map(toOrganization),
    total: count.rows[0]?.total ?? 0,
  };
}

export async function findOrganization(
  db: Queryable,
  id: string
): Promise<Organization | null> {
  const { rows } = await db.query<OrganizationRow>(
    "select * from organizations where id = $1",
    [id]
  );
  return rows[0] ? toOrganization(rows[0]) : null;
}

export interface OrgOwnerInput {
  displayName: string;
  email: string;
  userId: string;
}

/**
 * Creates the organization and its owner member in the caller's transaction, so an
 * organization never exists without someone who can administer it (the same
 * invariant insertWorkspace holds for workspaces).
 */
export async function insertOrganization(
  tx: Queryable,
  input: { name: string; owner: OrgOwnerInput }
): Promise<{ organization: Organization; ownerMemberId: string }> {
  const orgId = newId("org");
  const memberId = newId("omem");

  const { rows } = await tx.query<OrganizationRow>(
    "insert into organizations (id, name) values ($1, $2) returning *",
    [orgId, input.name]
  );
  await tx.query(
    `insert into org_members (id, org_id, user_id, email, display_name, role)
     values ($1, $2, $3, $4, $5, 'owner')`,
    [
      memberId,
      orgId,
      input.owner.userId,
      input.owner.email,
      input.owner.displayName,
    ]
  );

  return { organization: toOrganization(rows[0]!), ownerMemberId: memberId };
}

export async function updateOrganization(
  db: Queryable,
  id: string,
  patch: { name?: string }
): Promise<Organization | null> {
  const { rows } = await db.query<OrganizationRow>(
    "update organizations set name = coalesce($2, name), updated_at = now() where id = $1 returning *",
    [id, patch.name ?? null]
  );
  return rows[0] ? toOrganization(rows[0]) : null;
}

export async function findOrgMemberByUser(
  db: Queryable,
  orgId: string,
  userId: string
): Promise<OrgMember | null> {
  const { rows } = await db.query<OrgMemberRow>(
    `select * from org_members where org_id = $1 and user_id = $2 and ${ACTIVE}`,
    [orgId, userId]
  );
  return rows[0] ? toOrgMember(rows[0]) : null;
}

export async function findOrgMember(
  db: Queryable,
  orgId: string,
  id: string
): Promise<OrgMember | null> {
  const { rows } = await db.query<OrgMemberRow>(
    `select * from org_members where org_id = $1 and id = $2 and ${ACTIVE}`,
    [orgId, id]
  );
  return rows[0] ? toOrgMember(rows[0]) : null;
}

export async function listOrgMembers(
  db: Queryable,
  orgId: string,
  options: { page: number; perPage: number; search?: string | undefined }
): Promise<{ items: OrgMember[]; total: number }> {
  const search = options.search
    ? `%${options.search.replace(/[%_\\]/gu, "\\$&")}%`
    : null;
  const where = `org_id = $1 and ${ACTIVE} and ($2::text is null or display_name ilike $2 or email ilike $2)`;
  const [rows, count] = await Promise.all([
    db.query<OrgMemberRow>(
      `select * from org_members where ${where} order by display_name, id limit $3 offset $4`,
      [orgId, search, options.perPage, (options.page - 1) * options.perPage]
    ),
    db.query<{ total: number }>(
      `select count(*)::int as total from org_members where ${where}`,
      [orgId, search]
    ),
  ]);
  return {
    items: rows.rows.map(toOrgMember),
    total: count.rows[0]?.total ?? 0,
  };
}

/**
 * Invites (or re-activates) an org member. Returns null when an active member with
 * this email already exists, the caller maps that to 409.
 */
export async function upsertOrgMember(
  db: Queryable,
  input: {
    displayName: string;
    email: string;
    orgId: string;
    role: OrgMemberRole;
    userId: string | null;
  }
): Promise<OrgMember | null> {
  const { rows } = await db.query<OrgMemberRow>(
    `insert into org_members (id, org_id, user_id, email, display_name, role)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (org_id, lower(email)) do update
       set display_name = excluded.display_name, role = excluded.role,
           user_id = coalesce(org_members.user_id, excluded.user_id),
           deactivated_at = null, updated_at = now()
       where org_members.deactivated_at is not null
     returning *`,
    [
      newId("omem"),
      input.orgId,
      input.userId,
      input.email,
      input.displayName,
      input.role,
    ]
  );
  return rows[0] ? toOrgMember(rows[0]) : null;
}

export async function updateOrgMember(
  db: Queryable,
  orgId: string,
  id: string,
  patch: { displayName?: string; role?: OrgMemberRole }
): Promise<OrgMember | null> {
  const { rows } = await db.query<OrgMemberRow>(
    `update org_members set display_name = coalesce($3, display_name), role = coalesce($4, role), updated_at = now()
     where org_id = $1 and id = $2 and ${ACTIVE} returning *`,
    [orgId, id, patch.displayName ?? null, patch.role ?? null]
  );
  return rows[0] ? toOrgMember(rows[0]) : null;
}

/** Locks and counts active owners, call inside a transaction before demoting/removing an owner. */
export async function lockActiveOrgOwnerIds(
  tx: Queryable,
  orgId: string
): Promise<string[]> {
  const { rows } = await tx.query<{ id: string }>(
    `select id from org_members where org_id = $1 and role = 'owner' and ${ACTIVE} for update`,
    [orgId]
  );
  return rows.map((r) => r.id);
}

export async function deactivateOrgMember(
  db: Queryable,
  orgId: string,
  id: string
): Promise<OrgMember | null> {
  const { rows } = await db.query<OrgMemberRow>(
    `update org_members set deactivated_at = now(), updated_at = now()
     where org_id = $1 and id = $2 and ${ACTIVE} returning *`,
    [orgId, id]
  );
  return rows[0] ? toOrgMember(rows[0]) : null;
}

/**
 * Binds pending org invites for this email to the signing-in user, the org-level
 * equivalent of claimInvitesByEmail (internal-docs/import/claim-flow.md). Atomic:
 * `user_id is null` in the WHERE means two concurrent claims can't both win.
 */
export async function claimOrgInvitesByEmail(
  db: Queryable,
  userId: string,
  email: string,
  orgId?: string
): Promise<OrgMember[]> {
  const { rows } = await db.query<OrgMemberRow>(
    `update org_members set user_id = $1, updated_at = now()
     where lower(email) = lower($2) and user_id is null and ${ACTIVE}
       and ($3::text is null or org_id = $3)
       and not exists (
         select 1 from org_members other where other.org_id = org_members.org_id and other.user_id = $1
       )
     returning *`,
    [userId, email, orgId ?? null]
  );
  return rows.map(toOrgMember);
}

/** Workspaces inside one organization, the org-scoped view of the data plane. */
export async function countWorkspacesInOrg(
  db: Queryable,
  orgId: string
): Promise<number> {
  const { rows } = await db.query<{ total: number }>(
    "select count(*)::int as total from workspaces where org_id = $1",
    [orgId]
  );
  return rows[0]?.total ?? 0;
}
