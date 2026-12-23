# Wire HTTP API

The API follows a single set of conventions across every endpoint (naming, versioning, requests, responses, errors, and headers) so an SDK needs exactly one generic HTTP handler regardless of which endpoint it calls.

**The OpenAPI spec is generated, not hand-written.** `openapi.yaml` is produced from the API's own code and is never edited directly, so it always matches what the server actually does.

## Base URL

```
https://api.wire.example/v1
```

## Documentation map

| Doc                                          | Contents                                                                |
| -------------------------------------------- | ----------------------------------------------------------------------- |
| [versioning.md](./versioning.md)             | URL major versions, experimental/beta lifecycle, deprecation and sunset |
| [naming-and-verbs.md](./naming-and-verbs.md) | Resource naming, HTTP verb semantics                                    |
| [responses.md](./responses.md)               | The universal response envelope                                         |
| [errors.md](./errors.md)                     | Stable machine-readable error codes                                     |
| [headers.md](./headers.md)                   | Request/response headers, rate limiting, deprecation signals            |
| [pagination.md](./pagination.md)             | Shared pagination, filtering, and sorting contract                      |
| [numeric-data.md](./numeric-data.md)         | Number vs. string conventions, safe integers, money fields              |
| [sdk-architecture.md](./sdk-architecture.md) | Why one generic handler is enough for every endpoint                    |
| [auth-tenancy.md](./auth-tenancy.md)         | Auth, RBAC, org/workspace boundaries                                    |
| [events-webhooks.md](./events-webhooks.md)   | Realtime and async integration                                          |
| `openapi.yaml`                               | **Generated OpenAPI 3.0 spec**: the canonical machine-readable contract |

## Authentication

```http
Authorization: Bearer wire_sk_...
```

See [auth-tenancy.md](./auth-tenancy.md) for the full credential and scope model.

## Related

- [Feature parity](../product/05-feature-parity.md)
- [Agents](../product/03-agents.md)
- [MCP](../mcp/mcp.md)
- [Onboarding (import-first)](../import/workspace-import.md)
