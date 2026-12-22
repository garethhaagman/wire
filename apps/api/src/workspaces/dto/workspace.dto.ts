import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import type {
  CreateWorkspaceRequest,
  UpdateWorkspaceRequest,
  Workspace,
} from "@wire/types";
import { IsOptional, IsString, Length, Matches } from "class-validator";

const DATA_REGION_PATTERN = /^[a-z]{2}$/u;
const ORG_ID_PATTERN = /^org_[0-9a-z]+$/u;

// Swagger-only schema shadow of the @wire/types interface: see health-response.dto.ts
// for why this exists alongside (not instead of) the canonical type.
export class WorkspaceDto implements Workspace {
  @ApiProperty({ type: String, example: "ws_64d9dea525ae84ef6f7bd361" })
  id!: Workspace["id"];

  @ApiProperty({ type: String, example: "org_64d9dea525ae84ef6f7bd361" })
  orgId!: Workspace["orgId"];

  @ApiProperty({ example: "Acme Corp" })
  name!: string;

  @ApiProperty({ example: "us" })
  dataRegion!: string;

  @ApiProperty({ example: "2026-01-15T09:30:00.000Z" })
  createdAt!: string;

  @ApiProperty({ example: "2026-01-15T09:30:00.000Z" })
  updatedAt!: string;
}

export class CreateWorkspaceRequestDto implements CreateWorkspaceRequest {
  @ApiProperty({
    type: String,
    example: "org_64d9dea525ae84ef6f7bd361",
    description:
      "Organization to create the workspace in. The caller must be an admin or owner of it.",
  })
  @IsString()
  @Matches(ORG_ID_PATTERN, { message: "orgId must be an org_ prefixed id" })
  orgId!: CreateWorkspaceRequest["orgId"];

  @ApiProperty({ example: "Acme Corp" })
  @IsString()
  @Length(1, 100)
  name!: string;

  @ApiProperty({ example: "us" })
  @IsString()
  @Matches(DATA_REGION_PATTERN, {
    message: "dataRegion must be a 2-letter region code, e.g. 'us' or 'eu'",
  })
  dataRegion!: string;
}

export class UpdateWorkspaceRequestDto implements UpdateWorkspaceRequest {
  @ApiPropertyOptional({ example: "Acme Corp" })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  name?: string;
}
