/**
 * Mirrors documentation/data-model/data-model.md `workspaces` table.
 * `orgId` references a real Organization (see organization.ts); it is the
 * tenancy parent per documentation/api/auth-tenancy.md.
 */
export interface Workspace {
  createdAt: string;
  dataRegion: string;
  id: `ws_${string}`;
  name: string;
  orgId: `org_${string}`;
  updatedAt: string;
}

export interface CreateWorkspaceRequest {
  dataRegion: string;
  name: string;
  /** Organization to create the workspace in. The caller must be an org admin or owner. */
  orgId: `org_${string}`;
}

export interface UpdateWorkspaceRequest {
  name?: string;
}
