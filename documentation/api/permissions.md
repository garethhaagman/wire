# Permissions (RBAC)

Every authenticated endpoint requires one exact `(action, subject)` permission. Two roles compose from the same permission vocabulary, `admin` (full access) and `member` (a curated subset), rather than each endpoint hand-rolling its own role check.

## Why CASL

[`@casl/ability`](https://casl.js.org) models permissions as `can(action, subject)` rules rather than flat role strings. The advantage over a hand-rolled permission enum: CASL's rule model extends cleanly to conditional/instance-level rules (e.g. "member can delete their own message, not others'") without a rewrite, once that's needed; flat enums don't carry that path.

## Actions and subjects

```typescript
type PermissionAction = "manage" | "create" | "read" | "update" | "delete";

type PermissionSubject =
  | "all" // CASL wildcard, only used by admin's `can("manage", "all")`
  | "Organization"
  | "OrgMember"
  | "Workspace"
  | "Member"
  | "Channel"
  | "ChannelMember"
  | "Message"
  | "Thread"
  | "Reaction"
  | "Pin"
  | "Bookmark"
  | "Agent"
  | "File"
  | "Search"
  | "WebhookEndpoint"
  | "AuditEvent"
  | "UiConfig"
  | "Event"
  | "Presence";
```

One subject per resource. `manage` is CASL's wildcard action (implies every other action on that subject), used only in the admin rule.

## Role composition

Workspace member roles `owner` and `admin` map to the CASL `admin` role; `member` and `guest` map to `member`. On an org-scoped route, org roles `owner` and `admin` map to `admin` the same way (see Organization scope below).

| Subject          | admin  | member                                                                                                             |
| ---------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| Organization     | manage | create, read (a plain org member cannot rename; org owner/admin resolves to `admin`)                               |
| OrgMember        | manage | read (inviting, re-roling, and removing need org owner/admin, which resolves to `admin`)                           |
| Workspace        | manage | create, read                                                                                                       |
| Member           | manage | read, update (**not** create; inviting is admin-only); non-admins can only change their own `displayName`          |
| Channel          | manage | create, read, update (archive/unarchive (`delete`) is admin-only; renaming requires channel membership)            |
| ChannelMember    | manage | create, read, update (own read cursor), delete (removing someone else is admin-only)                               |
| Message          | manage | create, read, update, delete (members are limited to their own messages; admins can delete but never edit others') |
| Thread           | manage | create, read, update (own read cursor)                                                                             |
| Reaction         | manage | create, read, delete                                                                                               |
| Pin              | manage | create, read, delete                                                                                               |
| Bookmark         | manage | create, read, delete (always the caller's own)                                                                     |
| Agent            | manage | create, read (update/delete, i.e. pause/retire, are admin-only)                                                    |
| File             | manage | create, read                                                                                                       |
| Search           | manage | read                                                                                                               |
| Event / Presence | manage | read / create, read                                                                                                |
| AuditEvent       | manage | **read** (explicit product decision, not a default; see below)                                                     |
| UiConfig         | manage | read, update (own layer; the org layer (`manage`) is admin-only)                                                   |
| WebhookEndpoint  | manage | **no permissions at all** (admin-only)                                                                             |

`admin`'s single `can("manage", "all")` rule covers every subject; `member`'s rules are listed explicitly; there is no implicit grant.

CASL answers "may this role do this kind of thing"; per-row rules (own message, channel membership, last owner) are checked per resource. On top of both, channel visibility applies: public channels are readable by any non-guest member, private/dm/group_dm channels (and everything, for guests) require channel membership, and an invisible channel is a 404, never a 403.

### Two decisions worth calling out

- **Audit events are member-readable.** The obvious default ("audit logs are admin-only") was considered and explicitly rejected for this product: any authenticated workspace member can read the workspace's audit trail.
- **Webhook endpoints are fully admin-gated.** Configuring where the workspace's events get delivered (and seeing/regenerating the signing secret) is sensitive enough that `member` gets zero permissions on this subject, not even `read`.

## Unauthenticated endpoints

Only health checks work without a session. Every other endpoint requires authentication and a permission.

## Workspace scope on routes without `:workspaceId`

Routes nested under a channel, message, thread or file resolve their workspace from that resource (for example `POST /v1/files` takes `channelId` in the body). Search is scoped when `?workspace_id=` is present; otherwise it searches every workspace the caller belongs to. The caller then needs an active membership in that workspace: a missing resource and a non-member both get the same 404, so ids can't be probed.

## Organization scope

One layer up the tenancy tree, a route with an `:orgId` param (or an organization id in the body) additionally requires an active **organization** membership. Non-members get 404, not 403, for the same reason.

Org role maps into the same two CASL roles as workspace role: an org `owner` or `admin` resolves to `admin`, a plain org `member` to `member`. Most org-scoped routes carry no workspace, so without this an org owner would fall through to the default `member` role and be denied its own admin-only routes. Which organization that `admin` role applies to is already pinned by the `orgId`, so it grants nothing outside that org.

CASL still only decides whether the _kind_ of operation is allowed. Rules needing the specific org role beyond admin-vs-member, "only an owner can grant the owner role" and "an organization must keep at least one owner", are checked against the caller's exact org role, the same way per-row workspace rules ("own message", "last owner") are.
