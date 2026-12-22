# Pagination, filtering, and sorting

Every collection endpoint uses the same names for paging, sorting, filtering and searching, but only paging works everywhere. `list_channels` reads `search` and three filters, `list_members` and `list_organization_members` read `search`, and no endpoint reads `sort` yet. Endpoints accept the options they ignore, and the OpenAPI spec lists only the ones they read.

```http
GET /v1/workspaces?page=1&per_page=20
GET /v1/workspaces/{workspaceId}/channels?filter[type]=public&filter[joined]=true
GET /v1/workspaces/{workspaceId}/members?search=ada
```

| Parameter       | Purpose                                    | Default          |
| --------------- | ------------------------------------------ | ---------------- |
| `page`          | Page number (1-indexed)                    | `1`              |
| `per_page`      | Results per page                           | `20` (max `100`) |
| `sort`          | Sort field; prefix with `-` for descending | resource-defined |
| `filter[field]` | Filter by field                            | none             |
| `search`        | Free-text search query                     | none             |

Pagination metadata is always in the response envelope's `meta.pagination`, never in the response body itself:

```json
{
  "success": true,
  "data": [ ... ],
  "error": null,
  "meta": {
    "request_id": "req_...",
    "api_version": "v1",
    "pagination": { "page": 1, "per_page": 20, "total": 134, "total_pages": 7 }
  }
}
```

## Implementation

`PaginationQueryDto` (`apps/api/src/common/dto/pagination-query.dto.ts`) validates and type-coerces `page`/`per_page`/`sort`/`search` as a `@Query()` parameter; `parseFilterQuery()` reads the dynamic `filter[field]` keys off the raw query object since they can't be bound by fixed DTO properties. An endpoint that reads `sort`, `search` or a filter declares it with `@ApiQuery` (use `enum` or `type: Boolean` where the values are fixed), which is what puts it in the spec, the docs site's request form and the MCP tool. `buildPaginationMeta()` (`apps/api/src/common/dto/pagination-meta.ts`) computes `total_pages`; controllers return a `PaginatedResult` wrapping the page of items plus the computed metadata; see [responses.md](./responses.md).

Page-based pagination is used for bounded, low-write collections (workspaces, members, channels, agents, bookmarks, files, webhook endpoints, audit events, search).

## Cursor pagination (messages, thread replies, events)

High-write streams use keyset pagination on a per-channel (or per-workspace, for events) sequence number, so page N costs the same as page 1 and inserts never shift a page:

```
GET /v1/channels/{id}/messages?per_page=50            newest first
GET /v1/channels/{id}/messages?cursor=YjoxMjM0        next (older) page
GET /v1/channels/{id}/messages?after_seq=1234         oldest first from a known position (catch-up)
```

```json
{
  "meta": {
    "request_id": "req_...",
    "cursor": { "per_page": 50, "has_more": true, "next_cursor": "YjoxMTg1" }
  }
}
```

Cursors are opaque: clients pass `next_cursor` back unchanged and never construct one. `after_seq` is the exception: every message carries its `seq`, so a client that knows the last `seq` it rendered can catch up with `after_seq` directly. `CursorQueryDto`, `CursorPaginatedResult` and `encodeCursor`/`decodeCursor` live in `apps/api/src/common/dto/cursor-paginated-result.ts`; the response interceptor writes `meta.cursor` instead of `meta.pagination`.
