import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Public } from "../auth/public.decorator.js";
import type { AuthedRequest } from "../auth/session.guard.js";
import { ApiException } from "../common/errors/api-exception.js";
import { defineAbilityFor } from "./ability.factory.js";
import {
  MemberResolverService,
  type ResolvedMember,
} from "./member-resolver.service.js";
import {
  OrgMemberResolverService,
  type ResolvedOrgMember,
} from "./org-member-resolver.service.js";
import { OrgScope, type OrgScopeSource } from "./org-scope.decorator.js";
import type { Role } from "./permission.types.js";
import { PermissionMetadata } from "./require-permission.decorator.js";
import { ScopeResolverService } from "./scope-resolver.service.js";
import {
  WorkspaceScope,
  type WorkspaceScopeSource,
} from "./workspace-scope.decorator.js";

/**
 * Registered globally (app.module.ts), after SessionGuard, so req.session is
 * already populated. For workspace-scoped routes it resolves the workspace (from
 * `:workspaceId` or the route's @WorkspaceScope), requires an active membership,
 * and derives the CASL role from the member's role; then checks the route's
 * @RequirePermission. A route with no @RequirePermission (and not @Public()) is a
 * configuration bug, not an open route, see internal-docs/api/permissions.md; the
 * lint rule is the real enforcement, this guard fails closed as defense in depth.
 *
 * Org-scoped routes (a `:orgId` param or an explicit @OrgScope) additionally
 * require an active org membership, resolved the same way one layer up the tenancy
 * tree. Org-level *role* checks stay in OrganizationsService: CASL derives its role
 * from workspace membership and has no view of org membership.
 *
 * Non-members get 404, not 403, so organization, workspace, and channel ids can't
 * be probed.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly scopes: ScopeResolverService,
    private readonly members: MemberResolverService,
    private readonly orgMembers: OrgMemberResolverService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.get(Public, context.getHandler())) {
      return true;
    }

    const required = this.reflector.get(
      PermissionMetadata,
      context.getHandler()
    );

    if (!required) {
      this.logger.error(
        `${context.getClass().name}.${context.getHandler().name} has no @RequirePermission, denying by default`
      );
      throw new ApiException(
        "INTERNAL_ERROR",
        "This endpoint is missing a required permission declaration.",
        HttpStatus.INTERNAL_SERVER_ERROR
      );
    }

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    // biome-ignore lint/style/noNonNullAssertion: SessionGuard runs first (app.module.ts) and always populates req.session
    const { user } = req.session!;
    const source = this.scopeSource(context, req);
    const workspaceId = source
      ? await this.scopes.resolve(source, req)
      : undefined;

    if (workspaceId === null) {
      throw new NotFoundException("The requested resource does not exist.");
    }

    let role: Role = "member";
    let member: ResolvedMember | null = null;
    if (workspaceId) {
      member = await this.members.resolve(workspaceId, {
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
      });
      if (!member) {
        throw new NotFoundException("The requested resource does not exist.");
      }
      role =
        member.role === "owner" || member.role === "admin" ? "admin" : "member";
    }

    const orgId = this.orgId(context, req);
    let orgMember: ResolvedOrgMember | null = null;
    if (orgId) {
      orgMember = await this.orgMembers.resolve(orgId, {
        id: user.id,
        email: user.email,
        emailVerified: user.emailVerified,
      });
      if (!orgMember) {
        throw new NotFoundException("The requested resource does not exist.");
      }
      // An org-scoped route usually has no workspace, so `role` would otherwise
      // stay "member" and CASL would deny an org owner its own admin-only routes.
      // Org owner/admin maps to the CASL admin role exactly as workspace
      // owner/admin does; which org it applies to is already pinned by orgId.
      if (orgMember.role === "owner" || orgMember.role === "admin") {
        role = "admin";
      }
    }

    req.actor = {
      userId: user.id,
      email: user.email,
      name: user.name,
      emailVerified: user.emailVerified,
      workspaceId: workspaceId ?? null,
      member,
      orgId: orgId ?? null,
      orgMember,
      role,
    };

    const ability = defineAbilityFor(role);
    if (!ability.can(required.action, required.subject)) {
      throw new ApiException(
        "PERMISSION_DENIED",
        `Role '${role}' cannot ${required.action} ${required.subject}.`,
        HttpStatus.FORBIDDEN
      );
    }

    return true;
  }

  /**
   * The organization a request is scoped to, from the route's @OrgScope, or the
   * conventional `:orgId` param. Unlike a workspace scope this never needs a
   * lookup: both sources carry the id directly.
   */
  private orgId(
    context: ExecutionContext,
    req: AuthedRequest
  ): string | undefined {
    const declared: OrgScopeSource | undefined =
      this.reflector.getAllAndOverride(OrgScope, [
        context.getHandler(),
        context.getClass(),
      ]);
    if (declared?.from === "bodyOrg") {
      const body = req.body as Record<string, unknown> | undefined;
      const value = body?.[declared.field];
      return typeof value === "string" && value ? value : undefined;
    }
    const param = declared?.from === "org" ? declared.param : "orgId";
    const value = req.params[param];
    const id = Array.isArray(value) ? value[0] : value;
    return id || undefined;
  }

  private scopeSource(
    context: ExecutionContext,
    req: AuthedRequest
  ): WorkspaceScopeSource | null {
    const declared = this.reflector.getAllAndOverride(WorkspaceScope, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (declared) {
      return declared;
    }
    return req.params.workspaceId
      ? { from: "workspace", param: "workspaceId" }
      : null;
  }
}
