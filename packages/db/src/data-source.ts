import type { DataSourceOptions } from "typeorm";
import { OrgMemberEntity } from "./entities/org-member.entity.js";
import { OrganizationEntity } from "./entities/organization.entity.js";
import { WorkspaceEntity } from "./entities/workspace.entity.js";

export function buildDataSourceOptions(databaseUrl: string): DataSourceOptions {
  return {
    type: "postgres",
    url: databaseUrl,
    entities: [WorkspaceEntity, OrganizationEntity, OrgMemberEntity],
    migrations: [new URL("migrations/*.ts", import.meta.url).pathname],
    synchronize: false,
    logging: false,
  };
}
