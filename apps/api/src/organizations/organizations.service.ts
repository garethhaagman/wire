import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  claimOrgInvitesByEmail,
  Database,
  deactivateOrgMember,
  findOrganization,
  findOrgMember,
  findUserByEmail,
  insertOrganization,
  isUniqueViolation,
  listOrganizationsForUser,
  listOrgMembers,
  listWorkspacesInOrg,
  lockActiveOrgOwnerIds,
  updateOrganization,
  updateOrgMember,
  upsertOrgMember,
} from "@wire/db";
import type {
  CreateOrganizationRequest,
  CreateOrgMemberRequest,
  Organization,
  OrgMember,
  UpdateOrganizationRequest,
  UpdateOrgMemberRequest,
  Workspace,
} from "@wire/types";
import { ResourceConflictException } from "../common/errors/api-exception.js";
import {
  isOrgAdmin,
  type OrgActor,
  type RequestActor,
} from "../permissions/actor.js";
import { OrgMemberResolverService } from "../permissions/org-member-resolver.service.js";

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(Database) private readonly db: Database,
    private readonly orgMembers: OrgMemberResolverService
  ) {}

  /** Organizations the caller belongs to; pending invites for their email are claimed first. */
  async list(
    actor: RequestActor,
    page: number,
    perPage: number
  ): Promise<{ items: Organization[]; total: number }> {
    if (
      this.orgMembers.canClaim({
        id: actor.userId,
        email: actor.email,
        emailVerified: actor.emailVerified,
      })
    ) {
      const claimed = await claimOrgInvitesByEmail(
        this.db,
        actor.userId,
        actor.email
      );
      await Promise.all(
        claimed.map((m) => this.orgMembers.invalidate(m.orgId, actor.userId))
      );
    }
    return listOrganizationsForUser(
      this.db.primary,
      actor.userId,
      page,
      perPage
    );
  }

  /** Membership is already proven by the guard, so this only needs to load the row. */
  async getById(actor: OrgActor): Promise<Organization> {
    const org = await findOrganization(this.db, actor.orgId);
    if (!org) {
      throw new NotFoundException(`No organization with id ${actor.orgId}`);
    }
    return org;
  }

  /**
   * Any authenticated user may found an organization. The creator becomes its owner
   * member in the same transaction, so an org never exists without an administrator.
   */
  async create(
    actor: RequestActor,
    input: CreateOrganizationRequest
  ): Promise<Organization> {
    const { organization } = await this.db.tx((tx) =>
      insertOrganization(tx, {
        name: input.name,
        owner: {
          userId: actor.userId,
          email: actor.email,
          displayName: actor.name,
        },
      })
    );
    await this.orgMembers.invalidate(organization.id, actor.userId);
    return organization;
  }

  async update(
    actor: OrgActor,
    input: UpdateOrganizationRequest
  ): Promise<Organization> {
    this.requireOrgAdmin(actor, "update this organization");
    const org = await updateOrganization(this.db, actor.orgId, input);
    if (!org) {
      throw new NotFoundException(`No organization with id ${actor.orgId}`);
    }
    return org;
  }

  listWorkspaces(
    actor: OrgActor,
    page: number,
    perPage: number
  ): Promise<{ items: Workspace[]; total: number }> {
    return listWorkspacesInOrg(this.db, actor.orgId, page, perPage);
  }

  listMembers(
    actor: OrgActor,
    page: number,
    perPage: number,
    search?: string
  ): Promise<{ items: OrgMember[]; total: number }> {
    return listOrgMembers(this.db, actor.orgId, { page, perPage, search });
  }

  async getMemberById(actor: OrgActor, id: string): Promise<OrgMember> {
    const member = await findOrgMember(this.db, actor.orgId, id);
    if (!member) {
      throw new NotFoundException(`No organization member with id ${id}`);
    }
    return member;
  }

  /**
   * Invites by email. If a user with that (verified, per claim policy) email already
   * exists the membership is bound immediately; otherwise it's claimed on their
   * first sign-in, the same contract as workspace invites.
   */
  async createMember(
    actor: OrgActor,
    input: CreateOrgMemberRequest
  ): Promise<OrgMember> {
    this.requireOrgAdmin(actor, "invite organization members");
    if (input.role === "owner" && actor.orgMember.role !== "owner") {
      throw new ForbiddenException("Only an owner can invite another owner.");
    }

    const user = await findUserByEmail(this.db, input.email);
    const userId =
      user &&
      this.orgMembers.canClaim({
        id: user.id,
        email: input.email,
        emailVerified: user.emailVerified,
      })
        ? user.id
        : null;

    const member = await upsertOrgMember(this.db, {
      orgId: actor.orgId,
      email: input.email,
      displayName: input.displayName,
      role: input.role,
      userId,
    }).catch((err: unknown) => {
      if (isUniqueViolation(err)) {
        return null;
      }
      throw err;
    });

    if (!member) {
      throw new ResourceConflictException(
        `${input.email} is already a member of this organization.`
      );
    }
    await this.orgMembers.invalidate(actor.orgId, member.userId);
    return member;
  }

  /** Org members may edit their own display name; roles and others are admin-only. */
  async updateMember(
    actor: OrgActor,
    id: string,
    input: UpdateOrgMemberRequest
  ): Promise<OrgMember> {
    const self = id === actor.orgMember.id;
    if (!isOrgAdmin(actor) && (!self || input.role !== undefined)) {
      throw new ForbiddenException(
        "Organization members can only update their own display name."
      );
    }

    const member = await this.db.tx(async (tx) => {
      const target = await findOrgMember(tx, actor.orgId, id);
      if (!target) {
        return null;
      }

      if (input.role !== undefined && input.role !== target.role) {
        const touchesOwner = input.role === "owner" || target.role === "owner";
        if (touchesOwner && actor.orgMember.role !== "owner") {
          throw new ForbiddenException(
            "Only an owner can grant or revoke the owner role."
          );
        }
        if (target.role === "owner") {
          const owners = await lockActiveOrgOwnerIds(tx, actor.orgId);
          if (owners.length <= 1) {
            throw new ResourceConflictException(
              "An organization must keep at least one owner."
            );
          }
        }
      }

      return updateOrgMember(tx, actor.orgId, id, input);
    });

    if (!member) {
      throw new NotFoundException(`No organization member with id ${id}`);
    }
    await this.orgMembers.invalidate(actor.orgId, member.userId);
    return member;
  }

  async removeMember(actor: OrgActor, id: string): Promise<void> {
    this.requireOrgAdmin(actor, "remove organization members");

    const removed = await this.db.tx(async (tx) => {
      const target = await findOrgMember(tx, actor.orgId, id);
      if (!target) {
        return null;
      }
      if (target.role === "owner") {
        if (actor.orgMember.role !== "owner") {
          throw new ForbiddenException("Only an owner can remove an owner.");
        }
        const owners = await lockActiveOrgOwnerIds(tx, actor.orgId);
        if (owners.length <= 1) {
          throw new ResourceConflictException(
            "An organization must keep at least one owner."
          );
        }
      }
      return deactivateOrgMember(tx, actor.orgId, id);
    });

    if (!removed) {
      throw new NotFoundException(`No organization member with id ${id}`);
    }
    await this.orgMembers.invalidate(actor.orgId, removed.userId);
  }

  /**
   * Whether the caller may create a workspace in this org. Used by
   * WorkspacesService, which is where workspace creation actually lives.
   */
  async assertCanCreateWorkspace(
    orgId: string,
    actor: RequestActor
  ): Promise<void> {
    const member = await this.orgMembers.resolve(orgId, {
      id: actor.userId,
      email: actor.email,
      emailVerified: actor.emailVerified,
    });
    // 404, not 403: a non-member must not learn whether this org id exists.
    if (!member) {
      throw new NotFoundException(`No organization with id ${orgId}`);
    }
    if (member.role === "member") {
      throw new ForbiddenException(
        "Only an organization admin or owner can create a workspace."
      );
    }
  }

  private requireOrgAdmin(actor: OrgActor, action: string): void {
    if (!isOrgAdmin(actor)) {
      throw new ForbiddenException(
        `Only an organization admin or owner can ${action}.`
      );
    }
  }
}
