/**
 * Mirrors documentation/data-model/data-model.md `organizations` table.
 * The Organization is the billing/SSO tenant that contains workspaces
 * (documentation/api/auth-tenancy.md). Billing and SSO fields are deliberately
 * absent: the entity exists to own workspaces, the commercial surface is future scope.
 */
export interface Organization {
  createdAt: string;
  id: `org_${string}`;
  name: string;
  updatedAt: string;
}

/** Org-level roles. Workspace roles are a separate vocabulary, see Member. */
export type OrgMemberRole = "owner" | "admin" | "member";

export interface OrgMember {
  createdAt: string;
  displayName: string;
  email: string;
  id: `omem_${string}`;
  orgId: string;
  role: OrgMemberRole;
  updatedAt: string;
  userId: string | null;
}

export interface CreateOrganizationRequest {
  name: string;
}

export interface UpdateOrganizationRequest {
  name?: string;
}

export interface CreateOrgMemberRequest {
  displayName: string;
  email: string;
  role: OrgMemberRole;
}

export interface UpdateOrgMemberRequest {
  displayName?: string;
  role?: OrgMemberRole;
}
