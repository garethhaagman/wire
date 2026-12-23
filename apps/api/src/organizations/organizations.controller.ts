import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseInterceptors,
} from "@nestjs/common";
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import type { Organization, OrgMember, Workspace } from "@wire/types";
import { PaginatedResult } from "../common/dto/paginated-result.js";
import { buildPaginationMeta } from "../common/dto/pagination-meta.js";
import { PaginationQueryDto } from "../common/dto/pagination-query.dto.js";
import { IdempotencyInterceptor } from "../common/interceptors/idempotency.interceptor.js";
import {
  CurrentOrgActor,
  CurrentUser,
  type OrgActor,
  type RequestActor,
} from "../permissions/actor.js";
import { RequirePermission } from "../permissions/require-permission.decorator.js";
import { WorkspaceDto } from "../workspaces/dto/workspace.dto.js";
import {
  CreateOrganizationRequestDto,
  CreateOrgMemberRequestDto,
  OrganizationDto,
  OrgMemberDto,
  UpdateOrganizationRequestDto,
  UpdateOrgMemberRequestDto,
} from "./dto/organization.dto.js";
import { OrganizationsService } from "./organizations.service.js";

/**
 * The organization is the tenancy root: it owns workspaces, which own channels and
 * messages (documentation/api/auth-tenancy.md). Routes with an `:orgId` param are
 * gated on active org membership by PermissionsGuard; the org-level role checks
 * (admin vs. member) live in OrganizationsService, since CASL derives its role from
 * workspace membership.
 *
 * Billing and SSO are listed as organization responsibilities in auth-tenancy.md
 * but are deliberately not modelled here, see this change's plans/ record.
 */
@ApiTags("Organizations")
@ApiCookieAuth()
@Controller("v1/organizations")
export class OrganizationsController {
  constructor(private readonly organizations: OrganizationsService) {}

  @Get()
  @ApiOperation({
    operationId: "list_organizations",
    summary: "List the organizations the caller belongs to",
  })
  @RequirePermission("read", "Organization")
  @ApiOkResponse({ type: OrganizationDto, isArray: true })
  async list(
    @CurrentUser() actor: RequestActor,
    @Query() query: PaginationQueryDto
  ): Promise<PaginatedResult<Organization>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 20;
    const { items, total } = await this.organizations.list(
      actor,
      page,
      perPage
    );
    return new PaginatedResult(
      items,
      buildPaginationMeta(page, perPage, total)
    );
  }

  @Post()
  @ApiOperation({
    operationId: "create_organization",
    summary: "Create an organization with the caller as its owner",
  })
  @RequirePermission("create", "Organization")
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description: "Replays the original response if the same key is sent again.",
  })
  @ApiCreatedResponse({ type: OrganizationDto })
  @UseInterceptors(IdempotencyInterceptor)
  create(
    @CurrentUser() actor: RequestActor,
    @Body() body: CreateOrganizationRequestDto
  ): Promise<Organization> {
    return this.organizations.create(actor, body);
  }

  @Get(":orgId")
  @ApiOperation({
    operationId: "get_organization",
    summary: "Get one organization",
  })
  @RequirePermission("read", "Organization")
  @ApiOkResponse({ type: OrganizationDto })
  getById(@CurrentOrgActor() actor: OrgActor): Promise<Organization> {
    return this.organizations.getById(actor);
  }

  @Patch(":orgId")
  @ApiOperation({
    operationId: "update_organization",
    summary: "Update an organization's name",
  })
  @RequirePermission("update", "Organization")
  @ApiOkResponse({ type: OrganizationDto })
  update(
    @CurrentOrgActor() actor: OrgActor,
    @Body() body: UpdateOrganizationRequestDto
  ): Promise<Organization> {
    return this.organizations.update(actor, body);
  }

  @Get(":orgId/workspaces")
  @ApiOperation({
    operationId: "list_organization_workspaces",
    summary: "List the workspaces inside an organization",
  })
  @RequirePermission("read", "Workspace")
  @ApiOkResponse({ type: WorkspaceDto, isArray: true })
  async listWorkspaces(
    @CurrentOrgActor() actor: OrgActor,
    @Query() query: PaginationQueryDto
  ): Promise<PaginatedResult<Workspace>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 20;
    const { items, total } = await this.organizations.listWorkspaces(
      actor,
      page,
      perPage
    );
    return new PaginatedResult(
      items,
      buildPaginationMeta(page, perPage, total)
    );
  }

  @Get(":orgId/members")
  @ApiOperation({
    operationId: "list_organization_members",
    summary:
      "List the members of the organization, optionally filtered by a search term",
  })
  @RequirePermission("read", "OrgMember")
  @ApiQuery({
    name: "search",
    required: false,
    type: String,
    description: "Only members whose name or email contains this text",
    example: "ada",
  })
  @ApiOkResponse({ type: OrgMemberDto, isArray: true })
  async listMembers(
    @CurrentOrgActor() actor: OrgActor,
    @Query() query: PaginationQueryDto
  ): Promise<PaginatedResult<OrgMember>> {
    const page = query.page ?? 1;
    const perPage = query.per_page ?? 20;
    const { items, total } = await this.organizations.listMembers(
      actor,
      page,
      perPage,
      query.search
    );
    return new PaginatedResult(
      items,
      buildPaginationMeta(page, perPage, total)
    );
  }

  @Get(":orgId/members/:id")
  @ApiOperation({
    operationId: "get_organization_member",
    summary: "Get one organization member",
  })
  @RequirePermission("read", "OrgMember")
  @ApiOkResponse({ type: OrgMemberDto })
  getMemberById(
    @CurrentOrgActor() actor: OrgActor,
    @Param("id") id: string
  ): Promise<OrgMember> {
    return this.organizations.getMemberById(actor, id);
  }

  @Post(":orgId/members")
  @ApiOperation({
    operationId: "invite_organization_member",
    summary: "Invite a person to the organization by email",
  })
  @RequirePermission("create", "OrgMember")
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description: "Replays the original response if the same key is sent again.",
  })
  @ApiCreatedResponse({ type: OrgMemberDto })
  @UseInterceptors(IdempotencyInterceptor)
  createMember(
    @CurrentOrgActor() actor: OrgActor,
    @Body() body: CreateOrgMemberRequestDto
  ): Promise<OrgMember> {
    return this.organizations.createMember(actor, body);
  }

  @Patch(":orgId/members/:id")
  @ApiOperation({
    operationId: "update_organization_member",
    summary: "Update an organization member's display name or role",
  })
  @RequirePermission("update", "OrgMember")
  @ApiOkResponse({ type: OrgMemberDto })
  updateMember(
    @CurrentOrgActor() actor: OrgActor,
    @Param("id") id: string,
    @Body() body: UpdateOrgMemberRequestDto
  ): Promise<OrgMember> {
    return this.organizations.updateMember(actor, id, body);
  }

  @Delete(":orgId/members/:id")
  @ApiOperation({
    operationId: "remove_organization_member",
    summary: "Deactivate a member and remove them from the organization",
  })
  @RequirePermission("delete", "OrgMember")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ schema: { type: "null" } })
  async removeMember(
    @CurrentOrgActor() actor: OrgActor,
    @Param("id") id: string
  ): Promise<null> {
    await this.organizations.removeMember(actor, id);
    return null;
  }
}
