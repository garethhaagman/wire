# Permissions (RBAC): implementation

The public contract (actions, subjects, role composition, scope behaviour) is in [documentation/api/permissions.md](../../documentation/api/permissions.md). This page covers how it is built in `apps/api`.

Every authenticated endpoint declares the exact CASL `(action, subject)` permission it requires via `@RequirePermission(action, subject)`. There's no official `@casl/nestjs` package: CASL is deliberately framework-agnostic, and the integration is a thin guard + decorator.

## The pieces

| File                                                       | Role                                                                                                                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/permissions/permission.types.ts`             | The action/subject vocabulary (`PermissionAction`, `PermissionSubject`) and the `AppAbility` type                                                                |
| `apps/api/src/permissions/ability.factory.ts`              | `defineAbilityFor(role)`: builds a CASL ability via `AbilityBuilder`; this is the one place role→permission composition lives                                    |
| `apps/api/src/permissions/workspace-scope.decorator.ts`    | `@WorkspaceScope(...)`: tells the guard how to get from a route's channel/message/file id back to its workspace. Routes with a `:workspaceId` param need nothing |
| `apps/api/src/permissions/scope-resolver.service.ts`       | Resolves resource to workspace (immutable, so memoized in an in-process LRU)                                                                                     |
| `apps/api/src/permissions/member-resolver.service.ts`      | Resolves the caller's active `Member` in that workspace (Redis-cached, invalidated on member changes); claims a pending email invite on first access             |
| `apps/api/src/permissions/org-scope.decorator.ts`          | `@OrgScope(...)`: tells the guard where to find a route's organization. Routes with an `:orgId` param need nothing                                               |
| `apps/api/src/permissions/org-member-resolver.service.ts`  | Resolves the caller's active `OrgMember` in that organization (Redis-cached), the org-level parallel of `member-resolver.service.ts`                             |
| `apps/api/src/permissions/actor.ts`                        | `@CurrentActor()` / `@CurrentUser()`: the resolved caller (user, member, role) for handlers                                                                      |
| `apps/api/src/permissions/require-permission.decorator.ts` | `@RequirePermission(action, subject)`: a `Reflector.createDecorator`-based decorator, the canonical NestJS pattern                                               |
| `apps/api/src/permissions/permissions.guard.ts`            | Global guard: resolves workspace + membership (404 for non-members), derives role, checks the ability, throws `403 PERMISSION_DENIED` on failure                 |
| `apps/api/src/auth/public.decorator.ts`                    | `@Public()`: exempts a route from both `SessionGuard` and `PermissionsGuard` (health checks only, today)                                                         |

`member`'s rules are listed explicitly in `ability.factory.ts`. Per-row rules live in the services, and `ChannelAccessService` enforces channel visibility.

## Usage on a new endpoint

```typescript
@Post()
@RequirePermission("create", "Message")
@ApiCreatedResponse({ type: MessageDto })
create(@Body() body: CreateMessageRequestDto): Message { ... }
```

For a route that must work without authentication at all (not "low privilege", **no session required**), use `@Public()` instead; see `health.controller.ts`'s `get()` for the only current example.

## How the guards are wired

`SessionGuard` and `PermissionsGuard` are registered as **global** guards (`APP_GUARD` in `apps/api/src/permissions/permissions.module.ts`), not per-controller `@UseGuards()`. Global guards run in registration order, before any controller/method-level guard: `SessionGuard` first (populates `req.session`), `PermissionsGuard` second (reads it). Get this order wrong and `PermissionsGuard` silently sees no session on every request; it was confirmed from NestJS's own `guards-context-creator.js` (`globalGuards.concat(scopedGuards)`) during implementation, not assumed.

`PermissionsGuard` fails closed: a route with neither `@RequirePermission` nor `@Public()` throws `500 INTERNAL_ERROR` rather than silently allowing the request. This is defense in depth; the real enforcement is `wire-api/require-permission`, a lint rule that fails the build if any `@Get/@Post/@Put/@Patch/@Delete` handler is missing one or the other (see `packages/eslint-plugin-wire-api/rules/require-permission.js`).

## Workspace scope on routes without `:workspaceId`

Routes nested under a channel, message, thread or file declare how to find their workspace:

```typescript
@WorkspaceScope({ from: "channel", param: "channelId" })
@Controller("v1/channels/:channelId/messages")
export class MessagesController { ... }
```

Sources: `workspace` / `channel` / `message` / `file` (route param), `bodyChannel` (e.g. `POST /v1/files` takes `channelId` in the body), and `optionalQueryWorkspace` (search). A route that uses `@CurrentActor()` without any scope fails loudly with `INTERNAL_ERROR` rather than running without tenancy.

## Organization scope

A route with an `:orgId` param (or an explicit `@OrgScope({ from: "org", param })` / `@OrgScope({ from: "bodyOrg", field })`) requires an active organization membership, resolved by `OrgMemberResolverService` with the same Redis caching and email-claim behaviour as workspace membership. Handlers read it with `@CurrentOrgActor()`, which fails loudly with `INTERNAL_ERROR` if the route declared no org scope.

Rules needing the specific org role beyond admin-vs-member stay in `OrganizationsService` against `actor.orgMember.role` (helper: `isOrgAdmin`), the same way per-row workspace rules ("own message", "last owner") live in `MembersService`.
