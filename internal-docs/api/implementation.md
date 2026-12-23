# API conventions: implementation

The public contract is in [documentation/api](../../documentation/api/README.md). This page collects how `apps/api` implements it. See [skills/api-design](../../.claude/skills/api-design/SKILL.md) for the agent-facing version of these conventions.

## Generating the OpenAPI spec

`documentation/api/openapi.yaml` is produced by `apps/api/scripts/export-openapi.ts` from the `@nestjs/swagger` decorators on the real controllers; it is never edited directly. Regenerate it with:

```sh
cd apps/api
DATABASE_URL=... bun run openapi:export
```

Change the controllers/DTOs, then re-run the export. A stale `openapi.yaml` relative to the controllers is a bug, not a documentation lag: there is no other source of truth to fall out of sync with.

## Shared infrastructure

`apps/api/src/common/` builds the conventions into the framework: `ResponseEnvelopeInterceptor`, `ApiExceptionFilter`, `ValidationPipe` + `validationExceptionFactory`, `RequestIdMiddleware`, `RateLimitMiddleware`, `DeprecationHeadersInterceptor`, `IdempotencyInterceptor`, `PaginationQueryDto` + `buildPaginationMeta`. A new resource controller only describes _what_ it does (list/get/create plus its own DTOs). `@wire/eslint-plugin-wire-api` enforces the boundary: see [packages/eslint-plugin-wire-api](../../packages/eslint-plugin-wire-api).

`apps/web/src/lib/api-client.ts`'s `apiFetch()` is the reference client: copy it when building any new client, including a standalone SDK package.

## Response envelope

The envelope type is defined in `@wire/types` (`packages/types/src/envelope.ts`), the single canonical definition every service and client imports.

Controllers return plain data; the envelope is applied automatically by `ResponseEnvelopeInterceptor` (`apps/api/src/common/interceptors/response-envelope.interceptor.ts`), registered globally in `create-app.ts`. Errors go through `ApiExceptionFilter` (`apps/api/src/common/filters/api-exception.filter.ts`) the same way.

For paginated collections, return a `PaginatedResult` (`apps/api/src/common/dto/paginated-result.ts`) instead of a raw array; the interceptor reads it to populate `meta.pagination`.

The OpenAPI spec shows the full body too. `apps/api/src/common/openapi/` wraps every documented JSON response in the envelope and builds its example from the `example` on each DTO field when the spec is exported, so controllers and DTOs still describe only the data they return.

`@wire/eslint-plugin-wire-api`'s `no-manual-envelope` rule flags any controller/service that hand-builds an object shaped like the envelope: that always indicates a bug (double-wrapping) rather than intentional code.

## Pagination

`PaginationQueryDto` (`apps/api/src/common/dto/pagination-query.dto.ts`) validates and type-coerces `page`/`per_page`/`sort`/`search` as a `@Query()` parameter; `parseFilterQuery()` reads the dynamic `filter[field]` keys off the raw query object since they can't be bound by fixed DTO properties. An endpoint that reads `sort`, `search` or a filter declares it with `@ApiQuery` (use `enum` or `type: Boolean` where the values are fixed), which is what puts it in the spec, the docs site's request form and the MCP tool. `buildPaginationMeta()` (`apps/api/src/common/dto/pagination-meta.ts`) computes `total_pages`; controllers return a `PaginatedResult` wrapping the page of items plus the computed metadata.

`CursorQueryDto`, `CursorPaginatedResult` and `encodeCursor`/`decodeCursor` live in `apps/api/src/common/dto/cursor-paginated-result.ts`; the response interceptor writes `meta.cursor` instead of `meta.pagination`.

## Headers

`RequestIdMiddleware` (`apps/api/src/common/middleware/request-id.middleware.ts`) handles `X-Request-ID`; `ResponseEnvelopeInterceptor` sets `X-API-Version` on every response.

Rate limiting is `RateLimitMiddleware` (`apps/api/src/common/middleware/rate-limit.middleware.ts`), a fixed-window limiter in Redis (one atomic Lua `INCR`+`PEXPIRE`), shared across every API replica. Keyed by session (hashed cookie) when present, else IP; `RATE_LIMIT_PER_MINUTE` (default 1000). It fails open: a Redis outage disables limiting rather than the API.

Idempotency is `IdempotencyInterceptor` (`apps/api/src/common/interceptors/idempotency.interceptor.ts`), applied per-route via `@UseInterceptors()` on mutating endpoints, not global, since it only matters where duplicate execution is a real risk. Stored in Redis, scoped per user + method + path, 24h TTL. A request is first claimed with an atomic `SET NX` in-flight marker.

## Deprecation

`apps/api/src/common/decorators/deprecated.decorator.ts` exposes `@Deprecated({ since, sunset, migrationUrl })`, read by `DeprecationHeadersInterceptor` (`apps/api/src/common/interceptors/deprecation-headers.interceptor.ts`, registered globally in `create-app.ts`) to set the three headers automatically. Controllers never set these headers by hand.

### Change review gate

Any PR changing a controller/DTO in a way that changes response shape, required fields, or default behavior must declare whether it's additive (safe) or breaking (needs a major version + deprecation window on the old path). The generated `openapi.yaml` diff in the PR is the concrete evidence of what changed; review it alongside the code.

## Events delivery

The outbox relay is `OutboxRelayService` (any number of replicas, `FOR UPDATE SKIP LOCKED`). It moves committed events to Redis pub/sub for SSE fan-out and into `webhook_deliveries` jobs for `WebhookDeliveryWorker`.

## Numeric data in DTOs

- Every `@wire/types` resource ID is a string-literal template type (`` `ws_${string}` ``, `` `agt_${string}` ``, etc., see `packages/types/src/*.ts`): never introduce a numeric ID field.
- `@ApiProperty()` on a DTO field for an ID must declare `type: String` (or let it infer from the TS `string` type), never `type: Number`, even temporarily.
- A genuinely large integer is typed as `string` in both `@wire/types` and the DTO.

`@wire/eslint-plugin-wire-api`'s `no-numeric-id` rule flags any DTO class property named like an ID (`id`, `*Id`, `*_id`) typed as `number` or decorated with `@ApiProperty({ type: Number })`/`@IsNumber()`.

Precision/rounding and the `NaN`/`Infinity` rules aren't statically checkable by a lint rule; they're runtime data concerns, caught by tests and code review, not the linter. The ID-typing rule is the one static guarantee these rules reduce to.

## Controller handler naming

`@wire/eslint-plugin-wire-api`'s `controller-verb-naming` rule checks that handler method names match the HTTP verb they implement:

| Decorator   | Expected method name pattern         |
| ----------- | ------------------------------------ |
| `@Get()`    | `list`, `get`, `getById`, `find...`  |
| `@Post()`   | `create`, `add`, `execute`, `run...` |
| `@Put()`    | `replace`, `set...`                  |
| `@Patch()`  | `update`, `patch...`                 |
| `@Delete()` | `remove`, `delete...`                |

See `apps/api/src/workspaces/workspaces.controller.ts` for the reference shape every resource controller should follow.
