import { Reflector } from "@nestjs/core";

/**
 * Where PermissionsGuard finds the organization a request belongs to. Mirrors
 * WorkspaceScope one layer up the tenancy tree (documentation/api/auth-tenancy.md:
 * Organization -> Workspace). A route declaring this requires an active org
 * membership, non-members get 404 so org ids can't be probed.
 */
export type OrgScopeSource =
  | { from: "org"; param: string }
  | { from: "bodyOrg"; field: string };

/** Applied at class or handler level; the handler wins. */
export const OrgScope = Reflector.createDecorator<OrgScopeSource>();
