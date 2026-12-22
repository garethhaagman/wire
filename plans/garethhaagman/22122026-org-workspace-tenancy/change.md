# Organization/Workspace multi-tenancy

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** architectural-decision

## Description of change

Wire now has a real Organization entity. It is the parent of Workspace, as
`internal-docs/api/auth-tenancy.md` always described. Before this change
`workspaces.org_id` was a loose text column holding the creating user's id. Now
it is a foreign key to a real `organizations` table. Organizations have their own
members and their own roles.

## Implementation details

- `packages/db/src/migrations/1700000000004-CreateOrganizations.ts`, creates
  `organizations` and `org_members`, backfills one org per distinct legacy
  `org_id`, then adds the FK from `workspaces.org_id`.
- `packages/db/src/repositories/organizations.ts`, org and org-member queries,
  mirroring the existing `members.ts` patterns (claim-by-email, owner locking,
  soft delete).
- `packages/db/src/entities/organization.entity.ts`,
  `packages/db/src/entities/org-member.entity.ts`, TypeORM entities for the
  migration CLI only, registered in `data-source.ts`.
- `packages/types/src/organization.ts`, `Organization`, `OrgMember`,
  `OrgMemberRole`, and their request types.
- `packages/types/src/workspace.ts`, `orgId` is now `org_${string}` and is a
  required field on `CreateWorkspaceRequest`. The stale codegen TODO is gone.
- `apps/api/src/organizations/`, controller, service, and DTOs following the
  `workspaces`/`members` module conventions exactly.
- `apps/api/src/permissions/`, new `Organization` and `OrgMember` CASL subjects,
  an `@OrgScope` decorator, `OrgMemberResolverService`, and `orgId`/`orgMember`
  on `RequestActor`. `PermissionsGuard` resolves org membership for org-scoped
  routes and 404s non-members.
- `apps/api/src/workspaces/`, the "org_id derived from the session user's id"
  simplification is removed. Creating a workspace now requires an `orgId` the
  caller is an org admin or owner of.
- `apps/api/scripts/seed-dev.ts`, seeds an organization before the workspace.
- `internal-docs/`, data model, permissions matrix, and auth-tenancy docs updated
  to match.

## Trade-offs

- **Chosen:** a separate `org_members` table. The existing `members` table is
  hard-FK'd to `workspaces` and carries workspace-only columns
  (`ui_config_override`, channel preferences). Adding org rows there would mean
  making `workspace_id` nullable, which weakens the constraint every existing
  query depends on.
- **Rejected:** reusing `members` with a nullable `workspace_id`. Cheaper to
  write, but it removes a real database guarantee and makes every existing
  workspace-scoped query subtly wrong unless it adds a null check.
- **Chosen:** map org `owner`/`admin` onto the existing CASL `admin` role in the
  guard, and keep the finer rules in `OrganizationsService`. Live testing caught a
  real bug here: the first version left org role out of CASL entirely, so an
  org-scoped route (which has no workspace) fell through to the default `member`
  role and denied an org owner its own admin-only routes. The role is scoped to the
  resolved `orgId`, so it grants nothing outside that org.
- **Rejected:** adding a third value to the CASL `Role` union. That union is
  derived from `Member.role` in the guard; a third value would need a second,
  parallel role-resolution path through the same ability factory, and the two
  would be easy to confuse at a call site.
- **Chosen:** backfill rather than drop. Wire is pre-launch, so the only rows are
  dev fixtures, but a backfilling migration is the same amount of work and does
  not require anyone to reset their local database.
- **Chosen:** look up the `user` table conditionally in the backfill. Merging
  `main` exposed a bug here: `bun run migrate` applies the TypeORM migrations
  before `migrate-auth.ts` creates the auth schema, so `user` does not exist on a
  clean database and the migration failed. It had only ever been tested on dev
  databases that already had the table. The lookup supplies a nicer org name, so
  it degrades to a default rather than being required.
- **Rejected:** moving the migration after the auth schema, or hard-depending on
  `user`. Migration order is owned by the `migrate` script, and reordering it to
  satisfy a cosmetic name lookup would couple the app schema to Better Auth's.

## Merge notes

Merging `main` (PR #2's CI fixes) produced six conflicts, all punctuation from the
repo-wide em-dash sweep landing on comment lines this branch also edited. Took
main's wording in every case. Two substantive changes came out of the merge:

- The migration was renamed from `1700000000004` to `1700000000005`. Main added
  `AddAgentRunLeaseAndDedupe` at the same timestamp, so their relative order was
  undefined.
- The `user` table lookup became conditional, per the trade-off above.

`tools.snapshot.json` was regenerated from the merged spec: 73 tools, covering
both main's agent-run routes and this branch's 10 organization operations. Main
also excluded that file from Biome, which settles the formatter-versus-generator
conflict this branch had worked around by hand.

## Deferred, deliberately

- **Billing and SSO.** `auth-tenancy.md` lists these as organization
  responsibilities. They are clearly future scope and were explicitly excluded
  from this task. The entity carries no billing or identity-provider fields.
- **JWT `ws` claim and `POST /v1/session/workspace`.** Sessions are Better Auth
  opaque cookies; no JWT is issued anywhere in the API. There is no token to put a
  `ws` claim on. Adding one means introducing JWT issuance alongside the cookie
  session, choosing how the two interact on refresh and revocation, and a
  migration path for clients, a self-contained change larger than the org work
  itself. Multi-workspace access already works via the `:workspaceId` path
  parameter; what is missing is only a server-side notion of _active_ workspace.
  Rushing a half-correct version of this would be worse than leaving it, so it is
  documented as a gap in `auth-tenancy.md` instead.
- **OpenAPI-to-types codegen.** `packages/types/src/workspace.ts` carried a TODO
  about generating from `openapi.yaml` via an `x-wire-codegen` marker. That marker
  appears nowhere else in the repo and `packages/types` has no codegen script, the
  pipeline is aspirational, not dead or partial. Building one was out of scope, so
  the `Organization` types are hand-written like every other type in that package
  and the misleading TODO is removed.

## User input

The task and its constraints were specified in full. Key verbatim constraints:

> "Do NOT invent a billing/SSO implementation, `auth-tenancy.md` lists those as
> Organization responsibilities but that's clearly future scope; just build the
> entity/membership/workspace-scoping layer, not billing or SSO integration."

On the membership model, the decision was explicitly left to investigation:

> "mirror the pattern at the org level if a direct parallel makes sense, or extend
> the existing membership table with an org-level row if that's a better fit for
> this codebase's actual schema (make the real call based on what you find, don't
> assume)."

On session switching:

> "if genuinely large, implement the org/workspace data model and CRUD fully
> (that's the core ask) and clearly flag the session-switching endpoint as a
> follow-up in your PR description rather than rushing a half-correct
> implementation of it."
