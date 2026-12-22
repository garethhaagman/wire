import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from "typeorm";

/**
 * Org-level membership; the workspace-level equivalent is the `members` table.
 * Used by the TypeORM migration CLI only, runtime queries go through
 * repositories/organizations.ts.
 */
@Entity({ name: "org_members" })
export class OrgMemberEntity {
  @PrimaryColumn({ type: "text" })
  id!: string;

  @Index()
  @Column({ name: "org_id", type: "text" })
  orgId!: string;

  @Column({ name: "user_id", type: "text", nullable: true })
  userId!: string | null;

  @Column({ type: "text" })
  email!: string;

  @Column({ name: "display_name", type: "text" })
  displayName!: string;

  @Column({ type: "text" })
  role!: string;

  @Column({ name: "deactivated_at", type: "timestamptz", nullable: true })
  deactivatedAt!: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}
