# Comprehensive end-to-end testing strategy

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** architectural-decision

## Description of change

Wire had no end-to-end tests before this PR. CI ran lint, typecheck, unit
tests, and Docker builds, but nothing exercised a real Postgres, Redis,
Kafka, and Debezium together, and nothing drove the actual `apps/web` UI in
a browser. This document designs a composable e2e test architecture, a
coverage rubric, a scenario catalog, and a four-phase rollout: API-level
e2e first, browser-level Playwright e2e second, workspace import
correctness as its own always-on CI third, and load testing as a
manually-triggered, non-blocking fourth phase.

## Implementation status

Phase 1 is complete and verified green: `apps/api/e2e/` (`support/`,
`fixtures/`, `scenarios/`) plus the seven-shard CI matrix in
`.github/workflows/ci.yml`. 82 scenarios across the auth-tenancy,
channels-messages, reactions-threads, rbac, resources-misc, agents-kafka,
and realtime shards, every one run locally and on real GitHub Actions CI
against a real Postgres, Redis, and (for the Kafka shards) a real Debezium
connector shipping to a real Kafka topic, not simulated. `resources-misc`
now also covers files (presigned upload flow, private-channel visibility,
virus-scan seam), search (ACL-respecting, workspace-scoped, soft-delete
exclusion), webhooks (secret-shown-once, SSRF guard unit-tested directly
since it's production-gated), UI config (user/org layering, admin lock),
idempotency (`Idempotency-Key` replay and concurrent-race semantics), and
rate limiting (headers, 429+Retry-After, per-session isolation); `rbac`
now covers the full Agent/Bookmark permission matrix in addition to the
original three regression scenarios. Usage and the three different
per-shard env configurations are documented in `apps/api/e2e/README.md`.

Phase 2 (browser-level Playwright e2e) is also complete and verified
green: `apps/web/e2e/` (`support/fixtures.ts`, `specs/onboarding.spec.ts`,
`specs/messaging.spec.ts`), 4 specs driving the real `apps/web` UI against
a real running `apps/api`, reusing Phase 1's `withAuthedUser()` /
`withWorkspace()` / `withChannel()` fixtures directly (not rebuilt) for
data setup, then asserting on rendered DOM rather than HTTP responses.
Usage, the two-app boot order, and the architectural reasons the fixture
import chain is written the way it is are documented in
`apps/web/e2e/README.md`. Runs as its own `e2e-playwright` CI job,
parallel to the Phase 1 `e2e`/`e2e-kafka` jobs.

Getting Phase 2 working surfaced two categories of problem beyond ordinary
test-writing:

- **Cross-runtime module resolution.** Playwright's loader (Node +
  esbuild-based transform) can't parse NestJS or TypeORM decorators, so
  `apps/api/e2e/support/environment.ts` was split: all decorator-bearing
  Nest-boot logic moved to `apps/api/e2e/support/boot-nest-app.ts`, reached
  only via a dynamic `import()` that the `bun:test` path takes, so
  `environment.ts` itself (which Playwright's fixtures touch transitively)
  stays decorator-free. Separately, Playwright's resolver only falls back
  from a `.js` import specifier to a `.ts` file for _relative_ imports, not
  bare package specifiers the way Bun does, so the fixture files' imports
  into `@wire/db` were rewritten as deep relative imports straight into
  `packages/db/src/repositories/*.ts`, bypassing the barrel (whose
  `index.ts` re-exports TypeORM entity files, which are themselves
  decorator-bearing). Any future code reachable from a Playwright spec
  needs to follow the same two conventions.
- **A genuine React production bug**, not a test artifact: `ChannelView`
  entered an infinite render loop ("Maximum update depth exceeded") the
  first time a real browser exercised it, because `setLastChannelId`'s
  identity changed every time the user-config query cache updated,
  including as a direct side effect of calling `setLastChannelId` itself
  (PATCH to the server, cache update, new `config` reference, new
  `setLastChannelId` reference, effect deps changed, re-fire). Root-caused
  via empirical render/effect-fire counting in a browser, not static
  analysis. Memoizing `setUserOverride`/`setThemeMode`/`setLastChannelId`
  with `useCallback` (`apps/web/src/lib/ui-config/config-provider.tsx`,
  `apps/web/src/lib/ui-config/last-channel-state.ts`) was necessary but
  insufficient alone; the fix that actually stopped the loop was
  decoupling `ChannelView`'s persistence effect from `setLastChannelId`'s
  reference entirely via a `useRef`-scoped "already persisted this
  channelId" guard (`apps/web/src/features/channels/components/channel-view.tsx`),
  with `setLastChannelId` deliberately excluded from the effect's
  dependency array. This bug was real and shipping; Playwright catching it
  is the exact value a browser-level e2e suite is supposed to add over
  Phase 1's HTTP-level assertions.

Phases 3 (import correctness) and 4 (load testing) remain deliberately
deferred, not forgotten: there is no import pipeline in this codebase yet
for Phase 3 to test, and Phase 4 was explicitly scoped by the user as
manual-trigger-only and out of this rollout's initial scope (see Phasing
below).

Two real bugs were found and fixed during Phase 1, beyond the test code
itself:

- `apps/api` could not boot in this environment at all (not just under a
  test harness, `bun src/main.ts` itself crashed silently): any app
  registering a `@WebSocketGateway()` without first calling
  `app.useWebSocketAdapter(...)` crashes during `app.init()`, because Nest
  falls back to a socket.io adapter that isn't installed. `main.ts` always
  sets the adapter before `.listen()`, so this was invisible until
  something called `createApp()` without doing the same. Fixed in
  `apps/api/e2e/support/environment.ts`; worth a second look at whether
  `createApp()` itself should set this, so every caller gets it for free.
- `better-auth` had drifted from the `^1.1.16` pin to `1.7.26` (a `zod@^4`
  release, against `apps/api`'s own `zod@^3.24.1`). Pinned to `1.2.12`
  (exact, not caret) in `apps/api/package.json` and `apps/web/package.json`,
  the last release still on `zod@^3`.

One scenario also caught the plan's own description being wrong: the
Reactions section below originally claimed concurrent duplicate reactions
are "idempotent from the caller's perspective." The real implementation
(`apps/api/src/reactions/reactions.service.ts`'s `add()`) deliberately
throws `409 RESOURCE_CONFLICT` on a duplicate, the dedup guarantee is at
the database level (`reaction_counts` lands on 1 either way), not at the
HTTP layer. The scenario catalog's Reactions section is corrected below;
this is flagged here because it is exactly the kind of gap a real e2e test
is supposed to surface, a unit test asserting against a mock would not
have caught the plan's own wrong assumption.

## Phasing

The user asked for this to be comprehensive but explicitly phased, not one
undifferentiated scope. Four phases, each a separate follow-up
implementation PR, in this order:

| Phase                     | Scope                                                                                                                                                                                                                                                             | Blocks every PR's CI?                                 | Depends on                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **1. API e2e**            | Everything in the Scenario catalog below: auth, tenancy, channels, messages, reactions, threads, RBAC, Kafka/Debezium agent pipeline, realtime SSE. Bun-test-driven, HTTP + DB + Kafka assertions, no browser.                                                    | Yes, once stable (see Rollout)                        | Nothing new, uses `apps/api` and existing infra profiles                                |
| **2. Browser e2e**        | Playwright driving the real `apps/web` UI for the same core user stories (sign up, create channel, send message, react, see RBAC-gated UI states), reusing Phase 1's seeding/fixture approach at the data layer but asserting on rendered UI, not HTTP responses. | Yes, once stable                                      | Phase 1's fixture/seeding helpers (reused, not rebuilt)                                 |
| **3. Import correctness** | Slack-import pipeline (`internal-docs/import/`) scenarios: mapping-table correctness, dedup, partial-failure resume. Own CI workflow, runs on every PR touching import code, so it's always green and never silently bit-rots, but doesn't block unrelated PRs.   | Only for import-path changes (path-filtered workflow) | Phase 1's Postgres/fixture conventions                                                  |
| **4. Load testing**       | Capacity/soak testing against the `scaling.md` concurrency targets. Manually triggered (`workflow_dispatch`), never on a PR, never blocking.                                                                                                                      | No, manual only                                       | A stable Phase 1 suite, so load tests aren't fighting correctness bugs at the same time |

Phase 1 is this document's primary subject, since it is the foundation every
later phase's fixtures/seeding build on. Phases 2-4 get full designs below
(not just a one-line deferral) because the user asked for them to be part of
this comprehensive plan, but each is still its own follow-up PR, scoped and
built after the phase before it is merged and stable. This sequencing is
deliberate, not just convenient: Phase 2 reuses Phase 1's data-layer fixtures
instead of re-inventing seeding at the browser layer, and Phase 4 needs a
suite that isn't itself flaky before load numbers are trustworthy.

**Not a numbered phase, flagged separately:** `apps/mcp` (the Rust MCP
server, a thin OpenAPI-derived tool proxy over `apps/api`) has its own
drift-check CI already (`cargo test` + `cargo run -- check` in the `mcp` CI
job) but no scenario exercising a real MCP client calling a tool end to end
against a live API with real auth delegation. This doesn't fit cleanly into
Phase 1 (different protocol, different app, Rust not Bun) or Phase 2
(not a browser). It's named here as a known gap rather than silently
omitted, and is sized like its own small phase once Phases 1-2 are done,
not detailed further in this document since MCP delegation-token auth
(`internal-docs/api/auth-tenancy.md`'s "MCP delegation token" row) needs its
own short design pass first.

## Why now, and why this shape

`internal-docs/stack/architecture.md` describes a system with real
distributed-systems failure modes: per-channel sequence locks, at-least-once
Kafka delivery deduped by a partial unique index, Redis as reconstructible
cache sitting beside Postgres as source of truth, 404-vs-403 tenant isolation.
None of that is exercised by the one existing test file
(`packages/ui-config/src/ui-config.test.ts`). Unit tests can mock these
boundaries away; the whole point of this plan is to stop mocking them.

Two things make this different from typical CRUD e2e testing:

1. **Multi-system assertions.** A single user story ("send a message") must
   be asserted against the HTTP response, the Postgres row (`seq`,
   `reaction_counts`, `search_vector`), the `events` outbox row, the Kafka
   topic (`wire.events.message.created`), and, for mention-triggered runs,
   the `agent_runs` claim. A test that only checks the HTTP 201 is not
   actually testing the architecture described above.
2. **Composability as the primary design constraint.** The user asked
   explicitly for permutations to be cheap to build: auth, tenancy, and
   seeding are preconditions shared by nearly every scenario, so they must be
   extracted into layers that compose, not copy-pasted per test file.

## Where this lives

```
apps/api/e2e/
├── support/
│   ├── environment.ts       # boots/tears down the real stack for a test run
│   ├── client.ts            # typed HTTP client wrapping apiFetch, cookie jar aware
│   ├── db-assertions.ts     # direct Postgres assertions (bypass the API on purpose)
│   ├── kafka-assertions.ts  # topic consumer helpers, waitForEvent()
│   ├── outbox-assertions.ts # events table polling helpers
│   └── factories/
│       ├── organization.ts
│       ├── workspace.ts
│       ├── user.ts
│       ├── channel.ts
│       ├── message.ts
│       └── agent.ts
├── fixtures/
│   ├── auth.fixture.ts       # signed-up user + session cookie
│   ├── tenancy.fixture.ts    # org + workspace + membership, composes on auth
│   ├── channel.fixture.ts    # public/private/dm channel, composes on tenancy
│   └── rbac.fixture.ts       # named role holders (owner/admin/member/guest), composes on tenancy
├── scenarios/
│   ├── auth/
│   ├── tenancy/
│   ├── channels/
│   ├── messages/
│   ├── reactions/
│   ├── threads/
│   ├── rbac/
│   ├── agents-kafka/
│   └── realtime/
└── e2e.config.ts
```

Lives inside `apps/api` (not a new top-level `apps/e2e`) because every
scenario drives the API as its entry point and needs `@wire/db`,
`@wire/types`, and `apps/api`'s own auth config to build fixtures efficiently
via direct repository calls, not just HTTP. A new workspace package would
duplicate `@wire/db`/`@wire/config` wiring for no benefit; this is the same
reasoning `seed-dev.ts` already follows by living inside `apps/api/scripts/`
rather than its own package.

Runner: **Bun's built-in test runner** (`bun:test`), the same one
`packages/ui-config` already uses, no new test framework dependency. Bun
test supports `describe`/`test`/`beforeAll`/`beforeEach`, concurrent test
files, and `--timeout`, which covers everything this phase needs. Playwright
is deliberately not introduced in Phase 1: every scenario below is
API-level (HTTP + DB + Kafka), not browser-level. `apps/web` browser e2e
(clicking through the actual UI) is Phase 2, see "Phase 2: Playwright
browser e2e" below, and is where Playwright earns its place, reusing this
phase's fixtures at the data layer rather than introducing a second,
competing seeding story.

## Composability model

The central design problem: auth is a precondition for almost every test, a
workspace is a precondition for almost every test that isn't about
organizations, and a channel is a precondition for almost every test that
isn't about workspaces. Fixtures compose in **layers**, each layer a function
that takes the layer below as input and returns a richer context. This is
plain function composition, not a DI framework. Bun test has no fixture
injection system, so the pattern has to work as plain async functions.

```typescript
// apps/api/e2e/fixtures/auth.fixture.ts
export type AuthContext = {
  user: { id: string; email: string; name: string };
  cookie: string; // session cookie, ready to attach to requests
};

export async function withAuthedUser(
  overrides?: Partial<SignUpInput>
): Promise<AuthContext> { ... }

// apps/api/e2e/fixtures/tenancy.fixture.ts
export type TenancyContext = AuthContext & {
  org: Organization;
  workspace: Workspace;
  role: "owner" | "admin" | "member" | "guest";
};

export async function withWorkspace(
  base: AuthContext,
  opts?: { role?: TenancyContext["role"] }
): Promise<TenancyContext> { ... }

// apps/api/e2e/fixtures/channel.fixture.ts
export type ChannelContext = TenancyContext & {
  channel: Channel;
};

export async function withChannel(
  base: TenancyContext,
  opts?: { type?: Channel["type"] }
): Promise<ChannelContext> { ... }
```

A scenario composes exactly the layers it needs and nothing else:

```typescript
test("member can post a message in a public channel they're not explicitly added to", async () => {
  const owner = await withChannel(await withWorkspace(await withAuthedUser()), {
    type: "public",
  });
  const member = await withWorkspace(await withAuthedUser(), {
    role: "member",
    orgId: owner.org.id,
    workspaceId: owner.workspace.id,
  });
  // member never calls POST .../channel-members, public channels don't require it
  const res = await client.post(
    `/v1/channels/${owner.channel.id}/messages`,
    { body: { text: "hello" } },
    { cookie: member.cookie }
  );
  expect(res.status).toBe(201);
});
```

### Why layered composition over the alternatives

- **Chosen:** layered async fixture functions, each returning a superset
  context of the layer below, built via direct repository/service calls
  (`@wire/db`'s `insertOrganization`/`insertWorkspace`, Better Auth's
  `signUpEmail`) rather than driving the full HTTP signup+create flow for
  every test's setup. Setup speed matters once hundreds of scenarios exist:
  an HTTP round trip per fixture layer multiplies real latency into every
  test's fixed cost. The `seed-dev.ts` script already establishes this
  precedent (`createAuth(...).api.signUpEmail` for the user, direct
  `insertOrganization`/`insertWorkspace` for the rest) specifically to get a
  real, correctly-hashed session alongside fast direct writes for everything
  that doesn't need to exercise HTTP semantics itself.
- **Rejected:** a single giant "seed everything" fixture used by every test.
  Cheaper to write once, but it means every test pays the cost of org +
  workspace + channel + agent setup even when testing something that only
  needs auth (e.g. "sign-up rejects a duplicate email"), and it hides which
  preconditions a given test actually depends on, a reader can't tell what a
  test needs by looking at it.
- **Rejected:** a fixture DI framework (something like Playwright's
  `test.extend()` or a custom pytest-fixture-style registry). Bun test has no
  built-in fixture injection, so this would mean building and maintaining a
  bespoke DI layer for marginal benefit over plain function composition,
  which Bun's loose module system already supports with no new abstraction.
- **Chosen:** every scenario-level test still exercises the real HTTP layer
  for the thing it's actually testing (the `POST .../messages` call above),
  even though its _preconditions_ were built directly. The fixture/action
  split is the thing that makes tests both fast and genuinely end-to-end: the
  path under test is never short-circuited, only its setup is.

### Parametrizing permutations

The user specifically asked for permutations to be cheap. Where a scenario's
logic is identical across a small closed set of inputs (e.g. "each of the
four roles attempts this action"), use `test.each`-style parametrization
rather than four copy-pasted test bodies:

```typescript
const ROLES = ["owner", "admin", "member", "guest"] as const;

for (const role of ROLES) {
  test(`${role} ${role === "owner" || role === "admin" ? "can" : "cannot"} archive a channel`, async () => {
    const ctx = await withChannel(
      await withWorkspace(await withAuthedUser(), { role })
    );
    const res = await client.delete(`/v1/channels/${ctx.channel.id}`, {
      cookie: ctx.cookie,
    });
    const expectAllowed = role === "owner" || role === "admin";
    expect(res.status).toBe(expectAllowed ? 200 : 403);
  });
}
```

This generates four discrete, independently reportable Bun test cases (visible
by name in CI output, not one test with four internal assertions), while the
permission matrix itself is read from one array, not copy-pasted four times.

## Seeding strategy

Three tiers, matched to what each test actually needs:

| Tier                         | What it does                                                                                      | When to use                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Direct repository writes** | Calls `@wire/db` insert functions directly inside the test process, same pattern as `seed-dev.ts` | Building preconditions (the org/workspace/channel a test needs but isn't testing)                                                                       |
| **Real HTTP calls**          | Goes through `apiFetch`/the typed client against a running `apps/api`                             | The actual behavior under test, every scenario's assertion step                                                                                         |
| **Database truth checks**    | Raw SQL against Postgres via `@wire/db`'s `Database` class, bypassing the API entirely            | Verifying what the API _doesn't_ expose: `seq` ordering, `reaction_counts` jsonb shape, soft-delete tombstones, the `events` outbox row's exact payload |

Each test run gets **database isolation via a fresh schema-per-run, not a
fresh database-per-test.** Spinning up a new Postgres/Kafka/Debezium stack per
test file is too slow (Debezium connector registration alone takes seconds).
Instead:

- One docker-compose stack (`postgres`, `redis`, `kafka` profile) per CI job,
  started once.
- Every test's fixture chain creates its own organization/workspace, so rows
  never collide across concurrent tests, this is the same tenant isolation
  the product relies on at the data-model level (`workspace_id` on every
  table), used here as a test-isolation mechanism for free.
- `apps/api/e2e/support/environment.ts` runs migrations once at suite start
  (`bun run db:migrate`), then each test is responsible only for its own
  tenant-scoped rows. No per-test `TRUNCATE`; cleanup is "create a new
  workspace", not "reset the database."
- Kafka topics are shared across the run; assertions filter by the
  `workspace_id` key Debezium's outbox router already partitions on, so one
  test's events never get confused with another's even on a shared topic.

### Why not a fresh container per test

- **Rejected:** a fresh Postgres + Kafka + Debezium stack per test file (or
  per test). Debezium's connector registration against a fresh publication
  takes real wall-clock seconds (confirmed by `infra/kafka/README.md`'s setup
  flow needing an explicit one-time `init-publication.sql` + connector
  registration step); doing this hundreds of times would dominate CI time far
  more than the tests themselves. Tenant isolation via `workspace_id` already
  gives the same guarantee (no cross-test interference) without paying that
  cost.
- **Chosen:** a few long-lived stacks (one per CI shard, see below), with
  every test creating its own tenant. This also matches how the product
  itself is meant to scale, tenant isolation inside one running system, not
  one system per tenant, so the test strategy and the product architecture
  validate the same isolation boundary.

## The rubric: what "comprehensive" means here

Every scenario in the catalog below is scored against four axes before it's
considered complete. A scenario that only hits axis 1 is an integration test
wearing an e2e costume; this is the bar that keeps the two honest.

1. **HTTP contract.** Status code, envelope shape (`success`/`data`/`error`),
   the specific `error.code` on failure paths (never a bare 500).
2. **Database truth.** The Postgres row(s) actually reflect the operation:
   correct `workspace_id`/`channel_id` scoping, correct `seq`/`revision`
   values, soft-delete via `deleted_at` rather than a hard delete, unique
   constraints behaving under `ON CONFLICT DO NOTHING` (double reactions,
   duplicate invites).
3. **Event/outbox truth.** The same transaction that performed the write
   produced the expected `events` row (type, payload shape), and that row's
   presence is a **required**, not incidental, assertion, it's what the
   write-path contract in `data-model/scaling.md` guarantees ("an event
   exists if and only if the change committed").
4. **Kafka/consumer truth** (only for event types Debezium routes:
   `message.created`, `thread.reply` today). The record lands on
   `wire.events.{type}`, keyed by `workspace_id`, and the downstream effect
   (an `agent_runs` row inserted exactly once, even under redelivery)
   actually happens. This is the axis that catches a broken Debezium SMT
   config or a `MENTION_TRIGGER_SOURCE` misconfiguration that unit tests
   structurally cannot see.

A scenario is tagged with which axes apply, not every scenario has a Kafka
axis (reactions don't go through Debezium), but every scenario has axes 1 and
2 at minimum, and any scenario touching `messages`/`threads` has axis 3.

## Scenario catalog

Organized by feature area. Each line is one composable scenario (or a
parametrized family via the role-matrix pattern above). `[K]` marks a
scenario requiring the Kafka/Debezium axis; `[P]` marks scenarios safe to run
fully in parallel within their shard (see CI section); everything not marked
`[P]` still runs in parallel _across_ shards, just not necessarily within one
(e.g. two tests racing on the same freshly-created tenant's channel `seq`).

### Auth (foundation layer, every other area composes on this)

- Sign up with email/password creates a Better Auth session cookie and a
  `user` row with a correctly hashed password (verified by signing in again
  with the same password via a second request).
- Duplicate email sign-up returns `RESOURCE_CONFLICT`, not a 500.
- Session cookie grants access to session-scoped routes; an absent or
  malformed cookie returns `AUTHENTICATION_ERROR` on any non-`@Public()`
  route. `[P]`
- Session cookie cache (5-minute Better Auth cookie cache, Redis
  `secondaryStorage`) actually reflects a revoked session within its TTL
  window, sign out, confirm the old cookie is rejected.
- Google OAuth path (if configured in the test environment) completes and
  produces the same session shape as email/password, otherwise explicitly
  skipped with a logged reason, not silently omitted.

### Multitenancy: organizations and workspaces

- Creating an organization makes the creator its `owner`; the org always
  keeps at least one active owner (attempt to demote/remove the last owner,
  expect `RESOURCE_CONFLICT`).
- Creating a workspace requires org `admin`/`owner`; a plain org `member`
  attempting `POST /v1/organizations/:orgId/workspaces` gets `403
  PERMISSION_DENIED`, not a silently-created workspace. `[P]`
  (parametrized over org role)
- A user who is a member of Org A cannot read Org B's workspaces, members, or
  anything beneath them, even by guessing a valid-looking ID, expect `404`,
  not `403`, per the documented tenant-isolation rule (`permissions.md`: "a
  missing resource and a non-member both get the same 404, so ids can't be
  probed"). This is a dedicated scenario family, not an incidental check: for
  each resource type (`Workspace`, `Channel`, `Message`, `Member`), attempt
  cross-org access with a syntactically valid ID and assert 404.
- Two workspaces under the same org don't leak channels/messages/members
  between them, parametrized the same way as the cross-org case above, one
  level down the tenancy tree.
- `workspace_id` is present and correct on every row created by a scenario
  (channels, messages, members), a direct-DB assertion that runs as a
  shared helper (`assertTenantScoped(table, id, expectedWorkspaceId)`) rather
  than being re-written per scenario.

### Channels: visibility and lifecycle

- Creating a public channel makes it listable and joinable by any non-guest
  workspace member without an explicit add. `[P]`
- Creating a private channel makes it invisible (404, not 403) to a workspace
  member who isn't on it, and visible/postable to one who is.
- A guest (role `guest`) can only see channels they're explicitly a member
  of, public or private, confirmed by listing channels as a guest and
  asserting the public channel above is absent from their list unless added.
- DM and group DM channels are created via the `dm_key` uniqueness path:
  creating a DM between the same two users twice returns the **same**
  existing DM (`ON CONFLICT ... RETURNING`), not a duplicate, direct-DB
  assertion that only one row exists.
- Archiving a channel (`delete` action, admin-only per the permission
  matrix) sets `archived_at` rather than deleting the row; archived channels
  are excluded from default listings but still resolvable by ID for message
  history.
- Renaming a channel requires channel membership even for an otherwise
  `update`-permitted member (the per-row rule layered on top of CASL,
  documented in `permissions.md`).

### Messages: the core write path, all four rubric axes

- Posting a message in a channel: `[K]`
  1. HTTP axis: `201`, response body matches `MessageDto` shape.
  2. DB axis: the channel's `last_seq` incremented exactly once; the
     message's `seq` matches; `revision` starts at a known baseline.
  3. Outbox axis: an `events` row of type `message.created` exists in the
     **same transaction**, assert this by reading at `read committed`
     immediately after the HTTP call returns, confirming no window where the
     message exists without its event.
  4. Kafka axis: a record appears on `wire.events.message.created`, keyed by
     the workspace ID, double-JSON-decodable per the Debezium outbox SMT
     shape (`parsePayload`'s double-decode, documented in
     `apps/worker/src/kafka-consumer.ts`).
- Posting a reply increments `reply_count`/`last_reply_seq` on the thread
  root and upserts `thread_participants`, a dedicated assertion, since this
  is a second write path distinct from a top-level post. `[K]`
- Editing a message requires `revision` match (optimistic concurrency); a
  stale-revision edit returns `409 RESOURCE_CONFLICT`, not a silent
  overwrite. Concurrent edit race: fire two edits with the same stale
  revision concurrently, assert exactly one succeeds.
- Deleting a message sets `deleted_at` (soft delete); the message is absent
  from default history pages but its `seq` is not reused by the next post
  (sequence gaps are expected and documented, not a bug).
- A member can delete their own message; a member cannot edit another
  member's message even though `member` has `update` on `Message` in CASL,
  this is the per-row service rule from `permissions.md`, and it's exactly
  the kind of rule a pure-CASL unit test would pass while the real behavior
  is wrong, which is why it belongs here, not only in a unit suite.
- History pagination: keyset pagination over `(channel_id, seq)` returns
  identical cost/shape for page 1 and a far page N (assert via response
  timing budget, not just correctness, since the architecture doc states
  this as a load-bearing property). `[P]`
- Posting to an archived channel is rejected.
- Posting to a channel you can't see (private, not a member) returns `404`.

### Reactions

- Adding a reaction increments `messages.reaction_counts[emoji]`, verified
  by direct-DB read of the jsonb column, not just the HTTP response. `[P]`
- Double-tapping the same reaction (same actor, same emoji, same message)
  concurrently is deduped by the `UNIQUE(message_id, actor_id, emoji)` +
  `ON CONFLICT DO NOTHING` constraint at the database level, fire two
  concurrent requests, assert the count increments by exactly one, not
  two. `reactions.service.ts`'s `add()` deliberately rejects the losing
  request with `409 RESOURCE_CONFLICT` rather than treating it as an
  idempotent success, confirmed by implementing this scenario: assert one
  `201` and one `409`, not two `201`s.
- Removing a reaction decrements the count and never goes negative (remove
  twice, assert the second is a no-op / `200` with an unchanged count, not an
  error that would make client-side retry logic dangerous).
- A member can remove only their own reaction instance of an emoji; this
  doesn't remove other members' reactions of the same emoji on the same
  message (count stays correct for the remaining reactors).

### Threads

- Thread replies maintain `thread_participants` read cursors independently
  of the parent channel's cursor, reading the thread doesn't mark the
  parent channel read, and vice versa.
- A broadcast reply (`broadcast: true`) appears in both the thread and the
  parent channel's top-level history; a non-broadcast reply appears only in
  the thread. `[P]`

### RBAC: the permission matrix as an executable contract

This area deliberately mirrors `internal-docs/api/permissions.md`'s table
structure, each row of that table becomes a parametrized test family, so the
matrix and its test coverage can be diffed against each other by a future
reader.

- For every `(subject, action)` pair in the permissions matrix, a
  parametrized test per role (`owner`/`admin`/`member`/`guest`) asserts the
  expected allow/deny outcome against the real route, not against
  `ability.factory.ts` in isolation. This is the single highest-leverage
  scenario family: it directly catches the exact bug class called out in
  `rbac-permissions/SKILL.md`'s Scenario 2 ("permission bugs are behavioral,
  not structural, and the type system can't catch it").
- A route missing `@RequirePermission` entirely surfaces as `500
  INTERNAL_ERROR`, never a silent allow, this is a **regression guard**,
  not a per-route check: one scenario that walks every registered route
  (introspected from the generated OpenAPI spec,
  `internal-docs/api/openapi.yaml`) and confirms each non-`@Public()` path
  returns either a clean 2xx/4xx or the specific `INTERNAL_ERROR` shape,
  never an unhandled exception/stack trace leak.
- Webhook endpoints: `member` gets zero permissions (not even `read`),
  confirm a member hitting any `WebhookEndpoint` route gets `403`, including
  `GET`, which is easy to forget when a matrix says "no permissions" since
  `read` often feels safe by default.
- Audit events: a plain `member` **can** read the workspace audit trail
  (explicit product decision, not a default), this is worth its own
  scenario specifically because it's the one place the matrix inverts the
  obvious assumption; a future reader changing this accidentally should see
  a test fail, not just a stale doc.
- Org-level role resolution on a workspace-less route: an org `owner` with
  no workspace membership at all can still call org-admin-only routes (the
  bug called out and fixed in `22122026-org-workspace-tenancy/change.md`,
  where the first version of this left org role out of CASL and denied an
  org owner its own routes), this is a named regression scenario, not just
  a general RBAC check, specifically because it already broke once.
- Last-owner invariants (workspace and organization) refuse to demote or
  remove the sole remaining owner, verified under concurrent attempts
  (`FOR UPDATE over active owners`, per `scaling.md`'s concurrency table).

### Agents, mentions, and the Kafka pipeline end to end

This is the area that most directly answers "assert the events, Debezium,
Kafka, and database level," so it gets its own section rather than folding
into Messages.

- Posting a message containing `@agent-handle` in a channel the agent is
  configured for: `[K]`
  1. The message write commits with its `events` outbox row
     (`message.created`), same-transaction guarantee re-verified here in the
     agent context specifically.
  2. The Debezium connector ships the row to
     `wire.events.message.created` (poll the topic directly with a test
     consumer, don't just trust the worker's own logs).
  3. `apps/worker`'s `KafkaMentionConsumer` resolves the mention and inserts
     an `agent_runs` row with `status: "queued"`.
  4. The claim-with-lease loop picks it up (`status` transitions to
     `running`, `locked_by` set), executes, and completes
     (`status: "succeeded"`, a reply message inserted).
  5. End-to-end latency from HTTP response to reply message existing is
     asserted against a budget, not just eventually-true correctness, this
     is a real user-facing latency path, not a batch job.
- **Redelivery dedup**: re-publish the same Kafka record manually (simulating
  Kafka's at-least-once redelivery) and assert the partial unique index
  (`(triggered_by_message_id, agent_id) where triggered_by_message_id is not
  null`) prevents a second `agent_runs` row, this is the scenario that
  specifically validates the architectural claim in `architecture.md` that
  redelivery is "blunted" by the dedupe index. `[K]`
- **Worker crash recovery**: insert an `agent_runs` row directly at
  `status: "running"` with an already-expired `lease_expires_at`, confirm
  the claim query (`scaling.md`'s `with due as (...)`) reclaims it rather
  than leaving it stuck, this reproduces the original bug the
  claim-with-lease pattern was built to fix, as a permanent regression test,
  not just documentation of the fix.
- **`MENTION_TRIGGER_SOURCE` consistency**: with the test environment's
  worker set to `kafka` (the default), confirm `apps/api` does _not_ also
  resolve the mention inline (no duplicate `agent_runs` row from a
  double-handling misconfiguration). A second, explicitly-separate scenario
  runs the same mention flow with both services flipped to `inline` and
  confirms the opposite: resolution happens synchronously in `apps/api`, and
  the worker's consumer logs-and-skips rather than double-inserting. These
  two scenarios cannot share a running stack (the env var is process-wide),
  so they're tagged to run in their own isolated shard, see CI below.
- A direct `POST .../agents/:id/runs` call (the non-mention trigger path)
  bypasses Kafka entirely and still converges on the same claim-with-lease
  executor, confirms the two trigger paths genuinely share one execution
  mechanism rather than silently diverging.

### Realtime (SSE) and presence

- An SSE-connected client in a public channel receives a `message.created`
  event within the fan-out latency budget after another user posts,
  delivered via the Redis pub/sub path (`wire:ws:{workspaceId}`), confirming
  the SSE fan-out and the Kafka agent pipeline are correctly two independent
  consumers of the same outbox event, not accidentally coupled.
- A reconnecting client with `Last-Event-ID` replays missed events from
  Postgres (not from Redis, which holds no durable history) and receives
  live events only after replay completes, no dropped or duplicated event
  across the replay/live boundary.
- A client more than 5000 events behind receives `resync` rather than an
  unbounded replay.
- A private-channel SSE connection never receives an event for a channel the
  connected user isn't a member of, even when another event on the same
  workspace fires concurrently (membership-set filtering, 30s cache +
  `channel.member.*` invalidation).

### Member lifecycle

Partly implied by the RBAC section already, but the lifecycle itself, not
just the permission check on each step, is its own scenario family:

- Inviting a member by email creates an unclaimed row (`user_id` null); a
  second invite to the same email in the same workspace is rejected
  (`RESOURCE_CONFLICT`, the `UNIQUE(workspace_id, lower(email))` constraint),
  not a duplicate pending invite.
- An invited-but-unclaimed member signing up with the invited email claims
  the existing row (keeps their role/display name) rather than creating a
  second `members` row for the same person, the same claim mechanism the
  import phase's member mapping also depends on.
- Deactivating a member (`deactivated_at`) revokes their access on the next
  request (membership cache invalidation, not just a 60-second wait for TTL
  expiry) and excludes them from default member listings while preserving
  their historical messages' attribution.
- Role changes take effect within the membership cache's TTL window, and a
  demoted admin immediately loses access to admin-only routes on their next
  request, fire a request within the same second as the role change and
  confirm either the old or new permission applies consistently, never a
  partial/inconsistent state.

### Files

- Uploading a file via `POST /v1/files` (channel-scoped via `bodyChannel`
  per `permissions.md`) stores the object through the configured storage
  adapter (`LocalDiskAdapter` in the test environment, matching
  `apps/api`'s own dev default, no S3/Garage dependency needed for this
  phase) and the resulting `File` row's `workspace_id`/`channel_id` match
  the upload's channel.
- The virus-scan adapter boundary (`ScanAdapter`, currently only
  `NoopScanAdapter`) is exercised as a seam, not left completely untested
  just because the real implementation is a no-op: a test-only fake adapter
  returning `"infected"` confirms the upload pipeline actually branches on
  the scan result (rejects/quarantines) rather than the field being wired
  but never read. This is the kind of gap that stays invisible until a real
  scanner is plugged in and nothing downstream was ever listening.
- A file attached to a message in a private channel is not fetchable by a
  non-member via direct file ID (404, consistent with the channel-visibility
  rule applied elsewhere).
- Deleting a message that has an attached file does not orphan the storage
  object in a way that leaks it to a workspace member who shouldn't see it
  (soft-deleted message, file access re-checked against current membership,
  not just cached from upload time).

### Search

- A message is findable by its text within the documented eventual-
  consistency budget (`data-model.md`: "message create → event → index job
  (eventual, target < 5s P95)"), this is an explicit SLO in the docs, so
  the test asserts against that budget, not just "eventually findable with
  no bound."
- Search results respect channel ACLs: a private-channel message never
  appears in another member's search results, even when their query text
  matches exactly, `search_chunks.acl_channel_ids` is the enforcement
  point, and this is a dedicated scenario precisely because search is a
  second, easy-to-miss place the same visibility rule must hold, separate
  from the channel-listing and message-history checks elsewhere in this
  catalog.
- Workspace-scoped search (`?workspace_id=`) returns only that workspace's
  results; omitting it searches every workspace the caller belongs to
  (`optionalQueryWorkspace`), and a result set spanning two workspaces never
  leaks a result from a workspace-scoped query's _other_ workspace.
- A soft-deleted message is excluded from search by default, included only
  with the admin `include_deleted` flag, and a non-admin passing that flag
  gets it ignored rather than silently honored.

### Pins and bookmarks

- Pinning a message is workspace/channel visible to any member who can see
  the channel; a member can only remove their own bookmark, never another
  member's (per `permissions.md`'s "always the caller's own" note on
  `Bookmark`), unpinning, by contrast, is channel-member-level per the
  matrix, not owner-only, so the two deletion rules are tested separately
  specifically because they differ.
- Pinning the same message twice is idempotent (no duplicate pin row), same
  dedup pattern as reactions.

### Webhooks: delivery, retries, and the SSRF guard

Webhooks are fully admin-gated per the permission matrix (already in the
RBAC section above), but delivery _mechanics_ are a distinct, untested-
elsewhere surface, and include real security-relevant logic that deserves
explicit coverage rather than being assumed correct because it exists:

- Registering a webhook endpoint returns the signing secret **once**; a
  subsequent fetch of the same endpoint never includes it in the response
  body (`webhook-secret-box.ts` exists specifically to encrypt it at rest,
  confirm the API response, not just the encryption, never leaks it back).
- A `message.created` event triggers a delivery attempt to the registered
  URL with a valid HMAC signature derivable from the stored secret.
- **SSRF guard** (`url-safety.ts`'s `assertPublicHost`): registering or
  delivering to a URL whose hostname resolves to loopback, private, link-
  local, CGNAT, or the cloud metadata address (`169.254.169.254`) is
  refused. This check runs **at delivery time, not just registration time**
  per the code comment ("DNS can change after an endpoint is created"):
  the scenario specifically re-points a test DNS entry between registration
  and delivery to prove the delivery-time check is real and not just
  registration-time theater. This is exactly the kind of security control
  that silently rots into a no-op if nothing ever exercises the "DNS
  changed after registration" path.
- A failing delivery retries for up to 72h (`scaling.md`'s retention table)
  and the failure reason lands only on the delivery row's `last_error`,
  never surfaced in an API response that could leak an internal detail
  (same "never return raw error messages" rule the API-design skill states
  generally, worth its own check here since webhook failures are especially
  likely to carry a third party's raw response body).
- Finished delivery rows are pruned after 7 days; pending ones are not
  pruned early even if old, up to the 72h retry ceiling.

### UI config

- A workspace member's own UI config layer (`read`/`update` per the
  permission matrix) persists and is returned on next fetch; the
  organization-level layer is read-only to a member and requires admin
  `manage` to change.
- `ui_config_locks` actually locks: a field locked at the org layer is not
  overridable by a workspace-level update, and the attempt either fails
  explicitly or is silently clamped, whichever the implementation commits
  to, this is a scenario specifically because "locked" needs an
  authoritative, tested answer to "what happens if you try anyway."

### Cross-cutting: idempotency and rate limiting

These apply across many endpoints rather than belonging to one feature
area, so they get their own small scenario family instead of being
re-asserted inconsistently per controller:

- An `Idempotency-Key` header on a mutating endpoint that has
  `IdempotencyInterceptor` wired (workspace/organization/member/channel/
  message/thread/agent creation, per the controllers that use it) makes a
  retried POST with the same key return the **original** response/resource,
  not create a second one, fire the same request twice concurrently with
  the same key and assert exactly one resource exists.
- An `Idempotency-Key` reused with a **different** request body is rejected
  or ignored per whatever the interceptor actually commits to (confirm the
  real behavior once, then hold it as a regression test, this is exactly
  the kind of edge case worth pinning down rather than leaving ambiguous).
- Exceeding the rate limit returns `429` with `Retry-After` and the
  documented `RateLimit-*` headers, and requests below the limit never
  carry a misleading `Retry-After`.

## CI integration and parallelization

### Job shape

A new `e2e` job family in `.github/workflows/ci.yml`, structured as a matrix
over scenario **area**, following the exact precedent the `docker-build` job
already sets (`strategy.matrix.app: [api, web, docs]`, `fail-fast: false`):

```yaml
e2e:
  name: e2e (${{ matrix.area }})
  runs-on: ubuntu-latest
  strategy:
    fail-fast: false
    matrix:
      area: [auth-tenancy, channels-messages, reactions-threads, rbac, resources-misc, agents-kafka, realtime]
  services:
    postgres: ...   # same image/healthcheck as docker-compose.yml's postgres
    redis: ...
  steps:
    - uses: actions/checkout@v4
    - uses: oven-sh/setup-bun@v2
      with: { bun-version: ${{ env.BUN_VERSION }} }
    - run: bun install --frozen-lockfile
    - run: bun run db:migrate
    # kafka + debezium only started for the areas that need it
    - if: contains(fromJSON('["agents-kafka","realtime"]'), matrix.area)
      run: docker compose --profile kafka up -d --wait
    - run: bun run --cwd apps/api e2e -- --area=${{ matrix.area }}
```

Seven shards, chosen to match the scenario catalog's natural groupings above
(each bullet-section maps to one matrix value), not an arbitrary split:

| Shard               | Needs Kafka/Debezium?                 | Why grouped together                                                                                                                                                                                                                                        |
| ------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `auth-tenancy`      | No                                    | Foundation-layer scenarios, fastest, run first for fast feedback                                                                                                                                                                                            |
| `channels-messages` | No (events axis only, not Kafka)      | Core CRUD + the outbox-row assertion, no topic consumer needed                                                                                                                                                                                              |
| `reactions-threads` | No                                    | Pure Postgres concurrency/constraint behavior                                                                                                                                                                                                               |
| `rbac`              | No                                    | Matrix-driven, highest test _count_ (every subject × action × role), isolated so a flaky permission test never blocks the Kafka shard's slow setup                                                                                                          |
| `resources-misc`    | No                                    | Files, search, pins/bookmarks, member lifecycle, webhooks, UI config, idempotency/rate-limiting, all Postgres(+storage-adapter)-only, grouped together because none individually warrants its own shard but together they're a real chunk of scenario count |
| `agents-kafka`      | Yes                                   | The only shard paying Kafka/Debezium's startup cost, including the `MENTION_TRIGGER_SOURCE` flip scenarios, which get their own nested isolation (see below)                                                                                                |
| `realtime`          | Yes (Redis pub/sub + the same outbox) | SSE fan-out shares the outbox-event precondition with the Kafka shard's assertions, grouped separately because it asserts Redis/SSE, not Kafka consumption                                                                                                  |

This keeps the five Kafka-free shards (the large majority of scenarios by
count: auth, tenancy, channels, messages, reactions, threads, RBAC, files,
search, pins, bookmarks, members, webhooks, UI config) off the slowest
infrastructure entirely, so most of the suite's wall-clock time is bounded
by Postgres alone, not by Debezium connector registration.

### Why this split over the alternatives

- **Chosen:** area-based sharding matching the scenario catalog's own
  sections, each shard an independent GitHub Actions job (parallel runners,
  not parallel steps in one job, same reasoning the `docker-build` job's
  comment already states explicitly: "GitHub Actions schedules them on
  separate runners in parallel instead of serially on one").
- **Rejected:** one single `e2e` job running everything serially. Simplest to
  write, but the Kafka-dependent scenarios (connector registration,
  consumer group rebalance latency) would gate the fast Postgres-only
  majority of scenarios behind the slowest infrastructure on every run.
- **Rejected:** per-test-file sharding (letting Bun test's own concurrency
  fan every file out independently). Bun test files in the same process can
  run concurrently already (useful _within_ a shard), but splitting shards
  at the file level rather than the area level would mean two files needing
  Kafka and two needing only Postgres could land in the same shard by
  chance, forcing every shard to pay for the slowest dependency anyway.
  Area-based sharding makes the infra-cost boundary explicit and stable.
- **Chosen:** within the `agents-kafka` shard, the `MENTION_TRIGGER_SOURCE`
  flip scenarios run as a separate process invocation (not concurrently with
  the rest of that shard's tests), since the env var is read once at process
  boot by both `apps/api` and `apps/worker` and can't be changed mid-run
  without restarting those processes. This is a narrow, deliberate exception
  to "maximize parallelism," not a precedent for the rest of the suite.

### What runs in parallel within a shard

Bun test runs files concurrently by default; scenarios marked `[P]` above are
safe to run concurrently _with each other_ because each creates its own
tenant (organization/workspace) and never asserts a global Postgres-wide
property (like total row counts). Scenarios **not** marked `[P]` are typically
testing a concurrency property deliberately (double-reaction race, concurrent
stale-revision edit, last-owner-under-concurrent-removal), these still run
in isolation from _other_ scenarios, they just internally fire concurrent
requests against one shared tenant on purpose. Bun test's default
per-file concurrency already gives this almost for free: each scenario file
gets its own tenant in its own `beforeAll`, so cross-file interference is
structurally impossible without any explicit locking.

### Fast-feedback ordering

Within the workflow, `auth-tenancy` and `channels-messages` (no external
service dependency) are listed first in the matrix array so a developer
watching CI sees the cheapest, highest-signal failures first; `agents-kafka`
and `realtime` (both paying Kafka startup cost) run last. GitHub Actions
doesn't guarantee matrix execution order strictly, but runner availability
in practice tends to honor array order closely enough that this is worth
doing for no cost.

## Phase 2: Playwright browser e2e

Once Phase 1 is merged and its fixture layers are stable, Phase 2 adds a
real browser suite driving `apps/web` (React 18 + Vite + react-router-dom).
This is the phase that answers "does a user actually see the right thing,"
which no amount of API-level testing can answer, Phase 1 can prove a
private channel returns 404 to a non-member; only a browser test can prove
the sidebar never renders that channel's name in the first place.

### Where this lives

```
apps/web/e2e/
├── support/
│   ├── fixtures.ts        # Playwright test.extend(), thin wrapper over apps/api/e2e's fixtures
│   ├── auth.ts            # programmatic sign-in: set the session cookie directly, skip the UI form
│   └── selectors.ts       # data-testid constants, one source of truth for selectors
└── scenarios/
    ├── onboarding.spec.ts       # sign up → create org → create workspace, through the real forms
    ├── channels.spec.ts         # create channel, public/private visibility in the sidebar
    ├── messaging.spec.ts        # send, edit, delete, react, reply in thread, all via the UI
    ├── rbac-visibility.spec.ts  # admin-only UI elements absent/disabled for member/guest
    └── realtime.spec.ts         # two browser contexts, one posts, the other sees it live via SSE
```

**Tool: Playwright.** It's the obvious fit once a browser is actually needed
(multi-browser-context support is required for the realtime scenario above,
two independently authenticated sessions in one test, and Playwright's
context model is built for exactly this; Cypress's single-browser-context
model would need a second worker process for the same test). This was left
as "a decision for that PR" in earlier drafts of this document; it's settled
here since the user asked for Phase 2 to be fully planned, not just named.

### Reusing Phase 1's fixtures, not rebuilding them

Phase 2 does **not** reimplement org/workspace/channel seeding. A thin
adapter in `apps/web/e2e/support/fixtures.ts` calls the exact same
`withAuthedUser`/`withWorkspace`/`withChannel` functions Phase 1 built in
`apps/api/e2e/fixtures/`, then hands the browser context a pre-authenticated
session by setting Better Auth's session cookie directly via
`context.addCookies()`, never by driving the login form for setup, the same
"don't exercise the thing under test as your own setup" principle Phase 1
already applies to HTTP:

```typescript
// apps/web/e2e/support/fixtures.ts
import {
  withWorkspace,
  withAuthedUser,
} from "../../../api/e2e/fixtures/tenancy.fixture.js";

export const test = base.extend<{ workspaceCtx: TenancyContext }>({
  workspaceCtx: async ({ context }, use) => {
    const ctx = await withWorkspace(await withAuthedUser());
    await context.addCookies([
      { name: "better-auth.session_token", value: ctx.cookie, url: APP_URL },
    ]);
    await use(ctx);
  },
});
```

This is the concrete reason Phase 1's fixtures live in `apps/api/e2e/` as
plain exported functions rather than being bundled privately inside a test
runner config: Phase 2 imports them as a library, so the two phases' seeding
logic can never drift apart into two different definitions of "a workspace."

### Scenario catalog (browser-specific additions, not a re-test of Phase 1)

Phase 2 scenarios assert **rendering and interaction**, not business logic
Phase 1 already covers. Each one below is something only a real browser can
verify:

- **Onboarding, through the real forms**: sign-up form validation messages
  render correctly for a duplicate email (not just that the API returns
  `RESOURCE_CONFLICT`, Phase 1 already proves that); the post-signup
  redirect lands on the right route; a freshly created workspace's default
  channel is visible immediately with no manual refresh.
- **Channel visibility in the sidebar**: a private channel the current user
  isn't in never appears in the sidebar's channel list, not even as a
  disabled/greyed entry, this is a stronger claim than the API's 404 and
  can only be checked by asserting the DOM, not the network tab.
- **RBAC-gated UI elements**: the "archive channel" action is absent (not
  just disabled) from a member's UI, present for admin/owner; the webhook
  settings page 403-redirects a member attempting direct navigation to its
  URL, not just the underlying API call.
- **Realtime, two browser contexts in one test**: context A posts a message;
  context B (a different authenticated user, same workspace, same public
  channel) sees it appear without a page reload, within the fan-out latency
  budget Phase 1 already established at the API level, this is the one
  scenario that genuinely cannot be written as an API-only test, since it's
  asserting the SSE-to-DOM rendering path, not just that an SSE event
  arrived.
- **Optimistic UI vs. server truth**: sending a message shows it immediately
  (optimistic render) and reconciles with the server-assigned `seq`/`id`
  without a flicker or duplicate entry if the optimistic and real IDs
  differ.
- **Thread UI**: opening a thread panel shows replies in order; a broadcast
  reply appears in both the thread panel and the main channel view without
  requiring a manual refresh of either.

### CI integration

A seventh (and eighth, if sharded by browser) matrix entry, added only
**after** Phase 1's six shards are stable and blocking (see Rollout below),
not alongside them from day one, Playwright suites are slower per-test
than API-level ones (real browser boot, real paint/layout), so they ride on
top of an already-trustworthy Phase 1 rather than being debugged
simultaneously with it:

```yaml
e2e-browser:
  name: e2e-browser (${{ matrix.browser }})
  runs-on: ubuntu-latest
  strategy:
    fail-fast: false
    matrix:
      browser: [ chromium ] # firefox/webkit added later if cross-browser bugs actually surface
  steps:
    - uses: actions/checkout@v4
    - uses: oven-sh/setup-bun@v2
    - run: bun install --frozen-lockfile
    - run: bunx playwright install --with-deps chromium
    - run: docker compose up -d --wait postgres redis
    - run: bun run db:migrate
    - run: bunx turbo run dev --filter=@wire/api --filter=@wire/web & # background, wait-on below
    - run: bunx wait-on http://localhost:3001/health http://localhost:5173
    - run: bunx playwright test
```

Starts with `chromium` only, not a cross-browser matrix from day one, Wire
has no evidence yet of browser-specific bugs, and `fail-fast: false` plus an
easy matrix extension means adding `firefox`/`webkit` later is a one-line
change, not a redesign, once there's a concrete reason to.

## Phase 3: workspace import correctness, as its own always-on CI

`internal-docs/import/` describes Slack-export import: mapping tables
(`import_mappings`, unique on `(workspace_id, source_system, resource_type,
source_id)`), dedup, and resumability. This has its own large scenario
space, deliberately separated from Phase 1's catalog for two reasons: it's a
big enough surface to deserve its own catalog rather than being squeezed
into "Messages," and, per the user's framing, it should run as its own
dedicated CI so import correctness "always works," independent of whether
other e2e phases are green.

### Why a separate workflow, not another shard of Phase 1

- **Chosen:** a new `.github/workflows/import-e2e.yml`, path-filtered to
  `apps/api/src/import/**`, `packages/db/src/repositories/import-mappings.ts`
  (and wherever the import pipeline ultimately lands), plus a manual
  `workflow_dispatch` trigger. It runs on every PR that touches import code,
  and is required (blocking) for those PRs specifically, not for unrelated
  ones.
- **Rejected:** folding import scenarios into Phase 1's matrix as an eighth
  `area`. Import tests need their own large fixture (a representative
  Slack-export fixture file, a fake/sandboxed source system), which is setup
  cost every unrelated PR running Phase 1's suite would otherwise pay for no
  benefit. A path-filtered workflow means a PR that never touches import
  code never waits on it, while a PR that does touch it can't merge with a
  broken import path, which is the "always works" guarantee the user asked
  for, scoped to the code that can actually break it.

### Scenario catalog (representative, to be expanded when the import

pipeline itself is further along, `architecture.md` lists it as planned,
not running, today)

- Importing a Slack export creates exactly one `import_mappings` row per
  source entity (member, channel, message, file), never a duplicate on
  re-import of the same export (idempotency via the table's unique
  constraint).
- A partially-failed import (killed mid-run, or re-run after a transient
  error) resumes from the last successfully mapped entity rather than
  re-creating already-imported rows or losing track of progress, this is
  the single highest-value scenario in this phase, since it's the one
  real-world failure mode ("the import died at 2am, what happens when it's
  re-run") that's easy to get wrong.
- Imported message timestamps use Slack's `ts` for `source_created_at` and
  sort/search correctly against natively-created messages in the same
  channel (temporal columns per `data-model.md`).
- An imported member who hasn't claimed their account yet (`user_id` null)
  claims it on first login by email, exactly like a workspace-invited
  member's claim flow, and their already-imported messages correctly
  attribute to the claimed `actor_id` with no re-write of historical rows.
- Cross-workspace import isolation: importing into Workspace A never creates
  or touches `import_mappings`/resource rows scoped to Workspace B, even
  given overlapping Slack-side IDs (`source_id`) across two separate
  imports.

## Phase 4: load testing, manual-trigger only

The user was explicit that load testing is not initial scope and must never
run on every PR. This phase exists in the plan so it's sequenced, not
forgotten, but it ships as its own follow-up PR, after Phase 1 (and ideally
Phase 2) are stable, load numbers measured against a suite that's itself
flaky are not trustworthy numbers.

### Why manual-trigger, not scheduled or PR-gated

- **Chosen:** a `workflow_dispatch`-only GitHub Actions workflow
  (`.github/workflows/load-test.yml`), runnable on demand from the Actions
  tab or `gh workflow run load-test.yml`, with inputs for target (which
  environment/branch) and profile (e.g. `baseline`, `message-burst`,
  `sse-fanout`). Never attached to `pull_request` or `push` triggers.
- **Rejected:** running on every PR, or on a nightly schedule by default.
  The user's own words: "we dont need load testing to be run on every pr but
  manually." A nightly schedule would be a reasonable middle ground in
  general, but wasn't what was asked for, and this phase can add one later
  as a non-breaking change to the same workflow file if the team later
  wants a recurring baseline, starting manual-only is the easy-to-loosen
  direction, not the easy-to-tighten one.
- **Tooling**: k6 (scriptable, good Postgres/HTTP/SSE support, no JVM
  warmup cost unlike Gatling), targeting the concrete numbers
  `scaling.md` already commits to: per-channel write throughput (row-lock
  bound, "typically several thousand tx/s"), SSE fan-out capacity ("roughly
  10-50k idle SSE connections" per replica), and keyset pagination's
  flat-cost claim (page 1 vs. a far page N under load, not just
  correctness as Phase 1 checks, but latency under concurrent load).
- **Where results go**: a short-lived summary artifact attached to the
  workflow run (k6's own HTML/JSON summary), not a permanent dashboard in
  this phase, wiring load-test results into the existing Grafana stack
  (`packages/observability/`) is a reasonable future enhancement but adds
  scope beyond what was asked for here.

## Rollout plan (sequencing, not scope for this PR)

This PR is the design only. Each phase below is its own follow-up
implementation PR, built and merged in order, a later phase assumes the
one before it is already stable, not just started.

### Phase 1: API e2e

1. `apps/api/e2e/support/environment.ts` + `client.ts` + the `auth`/`tenancy`
   fixture layers, with the `auth-tenancy` scenario family as the first
   working shard. This proves the composition pattern before anything else
   is built on top of it.
2. `channel`/`rbac` fixture layers + the `channels-messages`, `reactions-
   threads`, and `rbac` scenario families, the largest scenario count, no
   new infra dependency.
3. `resources-misc` scenario family (files, search, pins/bookmarks, member
   lifecycle, webhooks including the SSRF-guard regression scenario,
   UI config, idempotency/rate-limiting), also no new infra dependency
   beyond what Phase 1 already stood up, so it's sequenced alongside step 2
   rather than waiting on Kafka.
4. `kafka-assertions.ts`/`outbox-assertions.ts` support helpers + the
   `agents-kafka` scenario family, including the redelivery-dedup and
   crash-recovery regression scenarios.
5. `realtime` scenario family (SSE replay, resync, membership filtering).
6. Wire the seven-shard CI matrix into `.github/workflows/ci.yml`, gated as
   non-blocking (`continue-on-error: true`, mirroring the `knip` job's
   precedent) for its first week in CI to catch environmental flakiness
   before it becomes a merge blocker, then flip to blocking. Phase 2 does
   not start until this flip has happened.

### Phase 2: Playwright browser e2e

1. `apps/web/e2e/support/fixtures.ts`, the thin adapter importing Phase 1's
   fixture functions, plus `onboarding.spec.ts` and `channels.spec.ts` as
   the first two working specs, since they cover the broadest surface
   (routing, forms, sidebar rendering) with the least new infra.
2. `messaging.spec.ts`, `rbac-visibility.spec.ts`, the scenarios that most
   directly need a trustworthy Phase 1 underneath them, since they assert
   UI consequences of business rules Phase 1 already verified at the API
   level.
3. `realtime.spec.ts` (two-browser-context scenario) last within this phase,
   since it's the slowest and most infra-dependent (needs SSE live against
   a running API, not just a mocked response).
4. Add the `e2e-browser` matrix job, non-blocking for its first week for the
   same flakiness-shakeout reason as Phase 1's final step, then flip to
   blocking.

### Phase 3: import correctness CI

1. Build once the import pipeline itself has landed (currently unbuilt per
   `architecture.md`): the scenario catalog in "Phase 3" above, plus the
   path-filtered `import-e2e.yml` workflow. This phase's PR should not be
   started before the import pipeline exists, there's nothing to test
   yet, and a premature test suite would just be deleted and rewritten.

### Phase 4: load testing

1. `k6` scripts for the three profiles named above (`baseline`,
   `message-burst`, `sse-fanout`) plus the manual-trigger workflow. Starts
   only after Phase 1 (API e2e) is blocking and green for a sustained
   period, so a load-test failure reliably means a capacity problem, not a
   pre-existing correctness bug the load test happened to also trip.

## Deferred, deliberately

- **Automations.** Per `architecture.md`, the automations execution engine
  "remains unbuilt." No scenarios are written against unbuilt product
  surface; this catalog only covers what exists on `main` today. Once
  automations ship, they get their own scenario-catalog section (likely
  folded into Phase 1's scope at that point, since automations are
  Postgres/HTTP-level like the rest of Phase 1, not a new phase).

## User input

No user input beyond the original request, this plan was produced
autonomously based on a direct survey of the current codebase (CI config,
`internal-docs/stack/architecture.md`, `internal-docs/data-model/*.md`,
`internal-docs/api/permissions.md`, `.claude/skills/api-design/`,
`.claude/skills/rbac-permissions/`, `apps/api/scripts/seed-dev.ts`,
`infra/kafka/`, and `apps/worker/src/kafka-consumer.ts`), since the user
asked for the plan to reflect "a real system" rather than generic e2e
testing advice.

The user's own framing is preserved verbatim where it shaped a structural
decision:

> "seeding a test environment consider which tests can be run in parallel so
> that the ci time is not super slow"

> "there will be many others... sections of the e2e test that are common
> like auth, which is required by many tests"

These two constraints drove, respectively, the area-based CI sharding
section and the layered fixture-composition model, which are the two
load-bearing design decisions in this document.

A follow-up round of feedback added the phasing structure and expanded the
scope, with direct quotes preserved where they set a hard constraint:

> "are there other key areas here which are not covered in the plan? big
> product gaps or things which should be end to end tested i havent included
> yet?"

This prompted a codebase pass that surfaced files, search, pins/bookmarks,
member lifecycle, webhooks (including the SSRF guard and virus-scan seam),
UI config, idempotency, and rate limiting as real, untested product surface,
added as the `resources-misc` shard and its scenario families, plus
`apps/mcp` flagged as a known gap not yet sized into a phase.

> "i thinnk we can also have playwright e2e and those other things include
> this in the plan make this comprehensive. phase this though."

> "we dont need load testing to be run on every pr but manually and we dont
> need it initially, the inital scope can be the first pr wit ha separate
> load testing pr and import test being a separate ci to make sure that
> always works etc"

These drove the four-phase structure: Phase 1 (this document's primary
scope) ships first and becomes the foundation Phase 2 (Playwright) reuses;
Phase 3 (import) is a separate, path-filtered, always-on CI rather than a
shard of Phase 1's matrix; Phase 4 (load testing) is `workflow_dispatch`-
only, never attached to `pull_request`, and explicitly out of initial scope.
