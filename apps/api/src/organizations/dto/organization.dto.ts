import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import type {
  CreateOrganizationRequest,
  CreateOrgMemberRequest,
  Organization,
  OrgMember,
  OrgMemberRole,
  UpdateOrganizationRequest,
  UpdateOrgMemberRequest,
} from "@wire/types";
import { IsEmail, IsIn, IsOptional, IsString, Length } from "class-validator";

const ORG_MEMBER_ROLES: OrgMemberRole[] = ["owner", "admin", "member"];

// Swagger-only schema shadow of the @wire/types interface: see health-response.dto.ts
// for why this exists alongside (not instead of) the canonical type.
export class OrganizationDto implements Organization {
  @ApiProperty({ type: String, example: "org_64d9dea525ae84ef6f7bd361" })
  id!: Organization["id"];

  @ApiProperty({ example: "Acme Inc" })
  name!: string;

  @ApiProperty({ example: "2026-01-15T09:30:00.000Z" })
  createdAt!: string;

  @ApiProperty({ example: "2026-01-15T09:30:00.000Z" })
  updatedAt!: string;
}

export class OrgMemberDto implements OrgMember {
  @ApiProperty({ type: String, example: "omem_64d9dea525ae84ef6f7bd361" })
  id!: OrgMember["id"];

  @ApiProperty({ example: "org_64d9dea525ae84ef6f7bd361" })
  orgId!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    example: "usr_64d9dea525ae84ef6f7bd361",
    description:
      "Null until the invitee signs in and claims the membership by email.",
  })
  userId!: string | null;

  @ApiProperty({ example: "Ada Lovelace" })
  displayName!: string;

  @ApiProperty({ example: "ada@acme.example" })
  email!: string;

  @ApiProperty({ enum: ORG_MEMBER_ROLES })
  role!: OrgMemberRole;

  @ApiProperty({ example: "2026-01-15T09:30:00.000Z" })
  createdAt!: string;

  @ApiProperty({ example: "2026-01-15T09:30:00.000Z" })
  updatedAt!: string;
}

export class CreateOrganizationRequestDto implements CreateOrganizationRequest {
  @ApiProperty({ example: "Acme Inc" })
  @IsString()
  @Length(1, 100)
  name!: string;
}

export class UpdateOrganizationRequestDto implements UpdateOrganizationRequest {
  @ApiPropertyOptional({ example: "Acme Inc" })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;
}

export class CreateOrgMemberRequestDto implements CreateOrgMemberRequest {
  @ApiProperty({ example: "ada@acme.example" })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: "Ada Lovelace" })
  @IsString()
  @Length(1, 100)
  displayName!: string;

  @ApiProperty({ enum: ORG_MEMBER_ROLES })
  @IsIn(ORG_MEMBER_ROLES)
  role!: OrgMemberRole;
}

export class UpdateOrgMemberRequestDto implements UpdateOrgMemberRequest {
  @ApiPropertyOptional({ example: "Ada Lovelace" })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  displayName?: string;

  @ApiPropertyOptional({ enum: ORG_MEMBER_ROLES })
  @IsOptional()
  @IsIn(ORG_MEMBER_ROLES)
  role?: OrgMemberRole;
}
