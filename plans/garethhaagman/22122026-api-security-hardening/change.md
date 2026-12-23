# API security hardening

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** feature

## Description of change

The API now sends standard security headers. A new lint rule stops caught error text from reaching clients. Agent runs now follow the access rules of their channel. A webhook delivery's raw failure text is documented as server-side only, since no endpoint exposes it yet.

## Implementation details

- `apps/api/src/create-app.ts`, adds `helmet` (new dependency). The content security policy is on in production and off elsewhere, because Swagger UI needs inline scripts.
- `apps/api/src/files/files.controller.ts`, allows other origins to embed local-disk downloads, which helmet blocks by default.
- `packages/eslint-plugin-wire-api/rules/no-caught-error-in-exception.js`, new rule with tests.
- `apps/api/src/ui-config/ui-config.service.ts`, uses `safeParse` in place of catching a `ZodError`. Behavior is the same.
- `apps/api`, now runs `bun test`.
- `packages/db/src/repositories/webhooks.ts`, `failDelivery` documents that its raw error text must stay out of any future `WebhookDelivery` read path or DTO; there's no such path today so there was nothing to fix in code.
- The agent run fixes are recorded in `bugs/22122026-agent-runs-bypass-channel-acl.md` and `bugs/22122026-agent-run-raw-error-exposed.md`.

## Trade-offs

- **Chosen:** filter runs by channel in SQL, so page totals stay correct and hidden runs look missing.
- **Rejected:** filter runs in the controller after the query, because pages would come back short and totals would leak a count.
- **Chosen:** the lint rule tracks variables through ESLint scopes, so it covers `.catch()` callbacks and local variables.
- **Rejected:** matching on the caught error's name only, because it missed casts, callbacks, and `details`.
- **Chosen:** keep runs with no channel visible to all members. Limiting them needs a new column for who started the run.

## User input

The user asked for a review of the branch, then asked for every finding to be fixed.

> "fix all these."
