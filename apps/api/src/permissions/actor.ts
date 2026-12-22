import {
  createParamDecorator,
  type ExecutionContext,
  HttpStatus,
} from "@nestjs/common";
import type { AuthedRequest } from "../auth/session.guard.js";
import { ApiException } from "../common/errors/api-exception.js";
import type { ResolvedMember } from "./member-resolver.service.js";
import type { ResolvedOrgMember } from "./org-member-resolver.service.js";
import type { Role } from "./permission.types.js";

/** Who is making the request, as resolved by PermissionsGuard. */
export interface RequestActor {
  email: string;
  emailVerified: boolean;
  member: ResolvedMember | null;
  name: string;
  orgId: string | null;
  orgMember: ResolvedOrgMember | null;
  role: Role;
  userId: string;
  workspaceId: string | null;
}

/** An actor on a workspace-scoped route, membership is guaranteed by the guard. */
export interface WorkspaceActor extends RequestActor {
  member: ResolvedMember;
  workspaceId: string;
}

/** An actor on an org-scoped route, org membership is guaranteed by the guard. */
export interface OrgActor extends RequestActor {
  orgId: string;
  orgMember: ResolvedOrgMember;
}

function actorFrom(ctx: ExecutionContext): RequestActor {
  const { actor } = ctx.switchToHttp().getRequest<AuthedRequest>();
  if (!actor) {
    throw new ApiException(
      "INTERNAL_ERROR",
      "Request actor was not resolved.",
      HttpStatus.INTERNAL_SERVER_ERROR
    );
  }
  return actor;
}

/** The caller on any authenticated route. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestActor => actorFrom(ctx)
);

/**
 * The caller on a workspace-scoped route. Using it on a route without a workspace
 * scope is a wiring bug and fails loudly rather than acting without tenancy.
 */
export const CurrentActor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): WorkspaceActor => {
    const actor = actorFrom(ctx);
    if (!(actor.workspaceId && actor.member)) {
      throw new ApiException(
        "INTERNAL_ERROR",
        "This endpoint is missing a workspace scope declaration.",
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
    return actor as WorkspaceActor;
  }
);

/**
 * The caller on an org-scoped route. Using it on a route without an org scope is a
 * wiring bug and fails loudly rather than acting without tenancy.
 */
export const CurrentOrgActor = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): OrgActor => {
    const actor = actorFrom(ctx);
    if (!(actor.orgId && actor.orgMember)) {
      throw new ApiException(
        "INTERNAL_ERROR",
        "This endpoint is missing an organization scope declaration.",
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }
    return actor as OrgActor;
  }
);

export function isAdmin(actor: RequestActor): boolean {
  return actor.role === "admin";
}

/**
 * Org-level admin rights. CASL resolves roles from *workspace* membership, so it
 * cannot express "admin of this organization", this is the org-level equivalent
 * of isAdmin and is checked in OrganizationsService.
 */
export function isOrgAdmin(actor: OrgActor): boolean {
  return actor.orgMember.role === "owner" || actor.orgMember.role === "admin";
}
