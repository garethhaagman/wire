import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Introduces the Organization as the real tenancy parent of Workspace
 * (documentation/api/auth-tenancy.md: Organization -> Workspace -> Channels).
 *
 * Before this migration `workspaces.org_id` was a loose text column holding the
 * creating user's id (a documented skeleton-scope simplification). Wire is
 * pre-launch and the only rows that exist are dev/test fixtures from
 * `bun run db:seed`, so rather than dropping data the backfill below mints one
 * organization per distinct existing `org_id` and rewrites workspaces to point at
 * it. Each backfilled org takes its owner member from the workspace owner, so no
 * workspace ends up in an org nobody can administer.
 */
export class CreateOrganizations1700000000005 implements MigrationInterface {
  name = "CreateOrganizations1700000000005";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      create table "organizations" (
        "id" text not null default ('org_' || encode(gen_random_bytes(12), 'hex')),
        "name" text not null,
        "created_at" timestamptz not null default now(),
        "updated_at" timestamptz not null default now(),
        constraint "PK_organizations" primary key ("id")
      )
    `);

    await queryRunner.query(`
      create table "org_members" (
        "id" text primary key,
        "org_id" text not null references "organizations" ("id") on delete cascade,
        "user_id" text,
        "email" text not null,
        "display_name" text not null,
        "role" text not null check ("role" in ('owner', 'admin', 'member')),
        "deactivated_at" timestamptz,
        "created_at" timestamptz not null default now(),
        "updated_at" timestamptz not null default now()
      )
    `);
    await queryRunner.query(
      `create unique index "UQ_org_members_org_email" on "org_members" ("org_id", lower("email"))`
    );
    await queryRunner.query(
      `create unique index "UQ_org_members_org_user" on "org_members" ("org_id", "user_id") where "user_id" is not null`
    );
    await queryRunner.query(
      `create index "IDX_org_members_user" on "org_members" ("user_id") where "user_id" is not null`
    );
    await queryRunner.query(
      `create index "IDX_org_members_unclaimed_email" on "org_members" (lower("email")) where "user_id" is null`
    );

    // Backfill: one organization per distinct legacy org_id (which was a user id).
    // The new id is minted alongside the legacy one in a single CTE, so the mapping
    // never depends on the order INSERT ... RETURNING happens to emit rows in
    // (Postgres does not guarantee it matches the source scan order).
    //
    // The legacy org_id was a user id, so Better Auth's "user" table supplies a
    // nicer org name when it is available. It is NOT guaranteed to exist here:
    // `bun run migrate` applies these TypeORM migrations before migrate-auth.ts
    // creates the auth schema, so on a clean database "user" is still absent. The
    // name lookup is therefore conditional, and the backfill itself is a no-op on a
    // clean database because "workspaces" is empty.
    const [{ has_user_table: hasUserTable }] = (await queryRunner.query(
      `select to_regclass('public.user') is not null as has_user_table`
    )) as [{ has_user_table: boolean }];

    const orgNameExpr = hasUserTable
      ? `coalesce(u."name", 'Organization')`
      : `'Organization'`;
    const userJoin = hasUserTable
      ? `left join "user" u on u."id" = legacy.legacy_org_id`
      : "";

    await queryRunner.query(`
      with minted as (
        select
          legacy.legacy_org_id,
          'org_' || encode(gen_random_bytes(12), 'hex') as new_org_id,
          ${orgNameExpr} as org_name
        from (select distinct "org_id" as legacy_org_id from "workspaces") legacy
        ${userJoin}
      ),
      created as (
        insert into "organizations" ("id", "name")
        select minted.new_org_id, minted.org_name from minted
      )
      update "workspaces" w
      set "org_id" = minted.new_org_id
      from minted
      where w."org_id" = minted.legacy_org_id
    `);

    // Every workspace owner becomes an owner of the workspace's organization, so a
    // backfilled org always has someone who can administer it.
    await queryRunner.query(`
      insert into "org_members" ("id", "org_id", "user_id", "email", "display_name", "role")
      select distinct on (w."org_id", lower(m."email"))
        'omem_' || encode(gen_random_bytes(12), 'hex'),
        w."org_id",
        m."user_id",
        m."email",
        m."display_name",
        'owner'
      from "members" m
      join "workspaces" w on w."id" = m."workspace_id"
      where m."role" = 'owner' and m."deactivated_at" is null
      order by w."org_id", lower(m."email"), m."created_at"
      on conflict do nothing
    `);

    // Safe to add now: the backfill above rewrote every workspace's org_id to a
    // freshly minted organization, so no row can violate the constraint.
    await queryRunner.query(`
      alter table "workspaces"
      add constraint "FK_workspaces_org" foreign key ("org_id")
      references "organizations" ("id") on delete restrict
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `alter table "workspaces" drop constraint "FK_workspaces_org"`
    );
    await queryRunner.query(`drop table "org_members"`);
    await queryRunner.query(`drop table "organizations"`);
  }
}
