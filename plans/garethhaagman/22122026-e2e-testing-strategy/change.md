# Comprehensive end-to-end testing strategy

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** architectural-decision

## Description of change

Wire has no end-to-end tests today. CI runs lint, typecheck, unit tests, and
Docker builds, but nothing exercises a real Postgres, Redis, Kafka, and
Debezium together. This document is a plan, not an implementation. It designs
a composable e2e test architecture, a coverage rubric, and a scenario catalog
covering auth, multitenancy, channels, messages, reactions, RBAC, and the
outbox/Kafka/Debezium pipeline. It also proposes how CI shards these tests to
keep wall-clock time low. No test code ships in this PR; it is the design to
build against.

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
   topic (`wire.events.message.created`), and — for mention-triggered runs —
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
`packages/ui-config` already uses — no new test framework dependency. Bun
test supports `describe`/`test`/`beforeAll`/`beforeEach`, concurrent test
files, and `--timeout`, which covers everything this plan needs. Playwright
is deliberately not introduced yet: every scenario below is API-level
(HTTP + DB + Kafka), not browser-level. `apps/web` browser e2e (clicking
through the actual UI) is a separate, later initiative — see Deferred below
— and would be the point where Playwright earns its place.

## Composability model

The central design problem: auth is a precondition for almost every test, a
workspace is a precondition for almost every test that isn't about
organizations, and a channel is a precondition for almost every test that
isn't about workspaces. Fixtures compose in **layers**, each layer a function
that takes the layer below as input and returns a richer context. This is
plain function composition, not a DI framework — Bun test has no fixture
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
  // member never calls POST .../channel-members — public channels don't require it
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
  preconditions a given test actually depends on — a reader can't tell what a
  test needs by looking at it.
- **Rejected:** a fixture DI framework (something like Playwright's
  `test.extend()` or a custom pytest-fixture-style registry). Bun test has no
  built-in fixture injection, so this would mean building and maintaining a
  bespoke DI layer for marginal benefit over plain function composition,
  which Bun's loose module system already supports with no new abstraction.
- **Chosen:** every scenario-level test still exercises the real HTTP layer
  for the thing it's actually testing (the `POST .../messages` call above),
  even though its *preconditions* were built directly. The fixture/action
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
    const ctx = await withChannel(await withWorkspace(await withAuthedUser(), { role }));
    const res = await client.delete(`/v1/channels/${ctx.channel.id}`, { cookie: ctx.cookie });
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

| Tier | What it does | When to use |
| --- | --- | --- |
| **Direct repository writes** | Calls `@wire/db` insert functions directly inside the test process, same pattern as `seed-dev.ts` | Building preconditions (the org/workspace/channel a test needs but isn't testing) |
| **Real HTTP calls** | Goes through `apiFetch`/the typed client against a running `apps/api` | The actual behavior under test — every scenario's assertion step |
| **Database truth checks** | Raw SQL against Postgres via `@wire/db`'s `Database` class, bypassing the API entirely | Verifying what the API *doesn't* expose: `seq` ordering, `reaction_counts` jsonb shape, soft-delete tombstones, the `events` outbox row's exact payload |

Each test run gets **database isolation via a fresh schema-per-run, not a
fresh database-per-test.** Spinning up a new Postgres/Kafka/Debezium stack per
test file is too slow (Debezium connector registration alone takes seconds).
Instead:

- One docker-compose stack (`postgres`, `redis`, `kafka` profile) per CI job,
  started once.
- Every test's fixture chain creates its own organization/workspace, so rows
  never collide across concurrent tests — this is the same tenant isolation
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
  itself is meant to scale — tenant isolation inside one running system, not
  one system per tenant — so the test strategy and the product architecture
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
   presence is a **required**, not incidental, assertion — it's what the
   write-path contract in `data-model/scaling.md` guarantees ("an event
   exists if and only if the change committed").
4. **Kafka/consumer truth** (only for event types Debezium routes:
   `message.created`, `thread.reply` today). The record lands on
   `wire.events.{type}`, keyed by `workspace_id`, and the downstream effect
   (an `agent_runs` row inserted exactly once, even under redelivery)
   actually happens. This is the axis that catches a broken Debezium SMT
   config or a `MENTION_TRIGGER_SOURCE` misconfiguration that unit tests
   structurally cannot see.

A scenario is tagged with which axes apply — not every scenario has a Kafka
axis (reactions don't go through Debezium), but every scenario has axes 1 and
2 at minimum, and any scenario touching `messages`/`threads` has axis 3.

## Scenario catalog

Organized by feature area. Each line is one composable scenario (or a
parametrized family via the role-matrix pattern above). `[K]` marks a
scenario requiring the Kafka/Debezium axis; `[P]` marks scenarios safe to run
fully in parallel within their shard (see CI section); everything not marked
`[P]` still runs in parallel *across* shards, just not necessarily within one
(e.g. two tests racing on the same freshly-created tenant's channel `seq`).

### Auth (foundation layer — every other area composes on this)

- Sign up with email/password creates a Better Auth session cookie and a
  `user` row with a correctly hashed password (verified by signing in again
  with the same password via a second request).
- Duplicate email sign-up returns `RESOURCE_CONFLICT`, not a 500.
- Session cookie grants access to session-scoped routes; an absent or
  malformed cookie returns `AUTHENTICATION_ERROR` on any non-`@Public()`
  route. `[P]`
- Session cookie cache (5-minute Better Auth cookie cache, Redis
  `secondaryStorage`) actually reflects a revoked session within its TTL
  window — sign out, confirm the old cookie is rejected.
- Google OAuth path (if configured in the test environment) completes and
  produces the same session shape as email/password — otherwise explicitly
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
  anything beneath them, even by guessing a valid-looking ID — expect `404`,
  not `403`, per the documented tenant-isolation rule (`permissions.md`: "a
  missing resource and a non-member both get the same 404, so ids can't be
  probed"). This is a dedicated scenario family, not an incidental check: for
  each resource type (`Workspace`, `Channel`, `Message`, `Member`), attempt
  cross-org access with a syntactically valid ID and assert 404.
- Two workspaces under the same org don't leak channels/messages/members
  between them, parametrized the same way as the cross-org case above, one
  level down the tenancy tree.
- `workspace_id` is present and correct on every row created by a scenario
  (channels, messages, members) — a direct-DB assertion that runs as a
  shared helper (`assertTenantScoped(table, id, expectedWorkspaceId)`) rather
  than being re-written per scenario.

### Channels: visibility and lifecycle

- Creating a public channel makes it listable and joinable by any non-guest
  workspace member without an explicit add. `[P]`
- Creating a private channel makes it invisible (404, not 403) to a workspace
  member who isn't on it, and visible/postable to one who is.
- A guest (role `guest`) can only see channels they're explicitly a member
  of, public or private — confirmed by listing channels as a guest and
  asserting the public channel above is absent from their list unless added.
- DM and group DM channels are created via the `dm_key` uniqueness path:
  creating a DM between the same two users twice returns the **same**
  existing DM (`ON CONFLICT ... RETURNING`), not a duplicate — direct-DB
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
     **same transaction** — assert this by reading at `read committed`
     immediately after the HTTP call returns, confirming no window where the
     message exists without its event.
  4. Kafka axis: a record appears on `wire.events.message.created`, keyed by
     the workspace ID, double-JSON-decodable per the Debezium outbox SMT
     shape (`parsePayload`'s double-decode, documented in
     `apps/worker/src/kafka-consumer.ts`).
- Posting a reply increments `reply_count`/`last_reply_seq` on the thread
  root and upserts `thread_participants` — a dedicated assertion, since this
  is a second write path distinct from a top-level post. `[K]`
- Editing a message requires `revision` match (optimistic concurrency); a
  stale-revision edit returns `409 RESOURCE_CONFLICT`, not a silent
  overwrite. Concurrent edit race: fire two edits with the same stale
  revision concurrently, assert exactly one succeeds.
- Deleting a message sets `deleted_at` (soft delete); the message is absent
  from default history pages but its `seq` is not reused by the next post
  (sequence gaps are expected and documented, not a bug).
- A member can delete their own message; a member cannot edit another
  member's message even though `member` has `update` on `Message` in CASL —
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
  `ON CONFLICT DO NOTHING` constraint — fire two concurrent requests, assert
  the count increments by exactly one, not two, and both requests return
  success (idempotent from the caller's perspective).
- Removing a reaction decrements the count and never goes negative (remove
  twice, assert the second is a no-op / `200` with an unchanged count, not an
  error that would make client-side retry logic dangerous).
- A member can remove only their own reaction instance of an emoji; this
  doesn't remove other members' reactions of the same emoji on the same
  message (count stays correct for the remaining reactors).

### Threads

- Thread replies maintain `thread_participants` read cursors independently
  of the parent channel's cursor — reading the thread doesn't mark the
  parent channel read, and vice versa.
- A broadcast reply (`broadcast: true`) appears in both the thread and the
  parent channel's top-level history; a non-broadcast reply appears only in
  the thread. `[P]`

### RBAC: the permission matrix as an executable contract

This area deliberately mirrors `internal-docs/api/permissions.md`'s table
structure — each row of that table becomes a parametrized test family, so the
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
  INTERNAL_ERROR`, never a silent allow — this is a **regression guard**,
  not a per-route check: one scenario that walks every registered route
  (introspected from the generated OpenAPI spec,
  `internal-docs/api/openapi.yaml`) and confirms each non-`@Public()` path
  returns either a clean 2xx/4xx or the specific `INTERNAL_ERROR` shape,
  never an unhandled exception/stack trace leak.
- Webhook endpoints: `member` gets zero permissions (not even `read`) —
  confirm a member hitting any `WebhookEndpoint` route gets `403`, including
  `GET`, which is easy to forget when a matrix says "no permissions" since
  `read` often feels safe by default.
- Audit events: a plain `member` **can** read the workspace audit trail
  (explicit product decision, not a default) — this is worth its own
  scenario specifically because it's the one place the matrix inverts the
  obvious assumption; a future reader changing this accidentally should see
  a test fail, not just a stale doc.
- Org-level role resolution on a workspace-less route: an org `owner` with
  no workspace membership at all can still call org-admin-only routes (the
  bug called out and fixed in `22122026-org-workspace-tenancy/change.md`,
  where the first version of this left org role out of CASL and denied an
  org owner its own routes) — this is a named regression scenario, not just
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
     asserted against a budget, not just eventually-true correctness — this
     is a real user-facing latency path, not a batch job.
- **Redelivery dedup**: re-publish the same Kafka record manually (simulating
  Kafka's at-least-once redelivery) and assert the partial unique index
  (`(triggered_by_message_id, agent_id) where triggered_by_message_id is not
  null`) prevents a second `agent_runs` row — this is the scenario that
  specifically validates the architectural claim in `architecture.md` that
  redelivery is "blunted" by the dedupe index. `[K]`
- **Worker crash recovery**: insert an `agent_runs` row directly at
  `status: "running"` with an already-expired `lease_expires_at`, confirm
  the claim query (`scaling.md`'s `with due as (...)`) reclaims it rather
  than leaving it stuck — this reproduces the original bug the
  claim-with-lease pattern was built to fix, as a permanent regression test,
  not just documentation of the fix.
- **`MENTION_TRIGGER_SOURCE` consistency**: with the test environment's
  worker set to `kafka` (the default), confirm `apps/api` does *not* also
  resolve the mention inline (no duplicate `agent_runs` row from a
  double-handling misconfiguration). A second, explicitly-separate scenario
  runs the same mention flow with both services flipped to `inline` and
  confirms the opposite: resolution happens synchronously in `apps/api`, and
  the worker's consumer logs-and-skips rather than double-inserting. These
  two scenarios cannot share a running stack (the env var is process-wide),
  so they're tagged to run in their own isolated shard — see CI below.
- A direct `POST .../agents/:id/runs` call (the non-mention trigger path)
  bypasses Kafka entirely and still converges on the same claim-with-lease
  executor — confirms the two trigger paths genuinely share one execution
  mechanism rather than silently diverging.

### Realtime (SSE) and presence

- An SSE-connected client in a public channel receives a `message.created`
  event within the fan-out latency budget after another user posts,
  delivered via the Redis pub/sub path (`wire:ws:{workspaceId}`), confirming
  the SSE fan-out and the Kafka agent pipeline are correctly two independent
  consumers of the same outbox event, not accidentally coupled.
- A reconnecting client with `Last-Event-ID` replays missed events from
  Postgres (not from Redis, which holds no durable history) and receives
  live events only after replay completes — no dropped or duplicated event
  across the replay/live boundary.
- A client more than 5000 events behind receives `resync` rather than an
  unbounded replay.
- A private-channel SSE connection never receives an event for a channel the
  connected user isn't a member of, even when another event on the same
  workspace fires concurrently (membership-set filtering, 30s cache +
  `channel.member.*` invalidation).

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
      area: [auth-tenancy, channels-messages, reactions-threads, rbac, agents-kafka, realtime]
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

Six shards, chosen to match the scenario catalog's natural groupings above
(each bullet-section maps to one matrix value), not an arbitrary split:

| Shard | Needs Kafka/Debezium? | Why grouped together |
| --- | --- | --- |
| `auth-tenancy` | No | Foundation-layer scenarios, fastest, run first for fast feedback |
| `channels-messages` | No (events axis only, not Kafka) | Core CRUD + the outbox-row assertion, no topic consumer needed |
| `reactions-threads` | No | Pure Postgres concurrency/constraint behavior |
| `rbac` | No | Matrix-driven, highest test *count* (every subject × action × role), isolated so a flaky permission test never blocks the Kafka shard's slow setup |
| `agents-kafka` | Yes | The only shard paying Kafka/Debezium's startup cost, including the `MENTION_TRIGGER_SOURCE` flip scenarios, which get their own nested isolation (see below) |
| `realtime` | Yes (Redis pub/sub + the same outbox) | SSE fan-out shares the outbox-event precondition with the Kafka shard's assertions, grouped separately because it asserts Redis/SSE, not Kafka consumption |

This keeps the four Kafka-free shards (the large majority of scenarios by
count: auth, tenancy, channels, messages, reactions, threads, RBAC) off the
slowest infrastructure entirely, so most of the suite's wall-clock time is
bounded by Postgres alone, not by Debezium connector registration.

### Why this split over the alternatives

- **Chosen:** area-based sharding matching the scenario catalog's own
  sections, each shard an independent GitHub Actions job (parallel runners,
  not parallel steps in one job — same reasoning the `docker-build` job's
  comment already states explicitly: "GitHub Actions schedules them on
  separate runners in parallel instead of serially on one").
- **Rejected:** one single `e2e` job running everything serially. Simplest to
  write, but the Kafka-dependent scenarios (connector registration,
  consumer group rebalance latency) would gate the fast Postgres-only
  majority of scenarios behind the slowest infrastructure on every run.
- **Rejected:** per-test-file sharding (letting Bun test's own concurrency
  fan every file out independently). Bun test files in the same process can
  run concurrently already (useful *within* a shard), but splitting shards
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
safe to run concurrently *with each other* because each creates its own
tenant (organization/workspace) and never asserts a global Postgres-wide
property (like total row counts). Scenarios **not** marked `[P]` are typically
testing a concurrency property deliberately (double-reaction race, concurrent
stale-revision edit, last-owner-under-concurrent-removal) — these still run
in isolation from *other* scenarios, they just internally fire concurrent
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

## Rollout plan (sequencing, not scope for this PR)

This PR is the design only. Suggested build order for the follow-up
implementation work, smallest-to-largest:

1. `apps/api/e2e/support/environment.ts` + `client.ts` + the `auth`/`tenancy`
   fixture layers, with the `auth-tenancy` scenario family as the first
   working shard. This proves the composition pattern before anything else
   is built on top of it.
2. `channel`/`rbac` fixture layers + the `channels-messages`, `reactions-
   threads`, and `rbac` scenario families — the largest scenario count, no
   new infra dependency.
3. `kafka-assertions.ts`/`outbox-assertions.ts` support helpers + the
   `agents-kafka` scenario family, including the redelivery-dedup and
   crash-recovery regression scenarios.
4. `realtime` scenario family (SSE replay, resync, membership filtering).
5. Wire the six-shard CI matrix into `.github/workflows/ci.yml`, gated as
   non-blocking (`continue-on-error: true`, mirroring the `knip` job's
   precedent) for its first week in CI to catch environmental flakiness
   before it becomes a merge blocker, then flip to blocking.

## Deferred, deliberately

- **Browser-level e2e for `apps/web`** (Playwright driving the actual React
  UI). Everything in this plan is API-level. A real click-through-the-UI
  suite is valuable but is a separate initiative with its own tooling choice
  (Playwright is the obvious fit, but that's a decision for that PR, not
  this one) and its own fixture/auth story (browser session cookies vs. this
  plan's direct cookie-jar HTTP client). Introducing it here would conflate
  two different test strategies' design decisions into one document.
- **Load/soak testing** (the "hundreds of thousands of concurrent users"
  target in `scaling.md`). This plan's latency assertions (SSE fan-out
  budget, mention-to-reply budget) are correctness-with-a-budget checks on a
  single small stack, not a load test. Capacity testing against that target
  needs its own tooling (k6, Gatling) and its own environment (not CI's
  shared runners), and is out of scope here.
- **Workspace import (Slack import) scenarios.** `internal-docs/import/` is
  real product surface but wasn't included in the catalog above because it
  has its own large scenario space (mapping tables, dedup, partial-failure
  resume) that deserves its own catalog section once the import pipeline
  itself is further along; flagged here so it isn't mistaken for an
  oversight.
- **Automations.** Per `architecture.md`, the automations execution engine
  "remains unbuilt." No scenarios are written against unbuilt product
  surface; this catalog only covers what exists on `main` today.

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
