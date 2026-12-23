# Error codes: implementation

The public contract (codes, message rules, validation details) is in [documentation/api/errors.md](../../documentation/api/errors.md). This page covers how `apps/api` produces it.

Codes are defined as `ApiErrorCode` in `@wire/types` (`packages/types/src/envelope.ts`); adding a new code is a type change reviewers should treat as deliberate, not incidental.

## How a thrown error becomes a code

`apps/api/src/common/filters/api-exception.filter.ts` is the single place that maps a thrown exception to `{code, message, details}`:

1. **`ApiException` subclasses** (`apps/api/src/common/errors/api-exception.ts`) carry an explicit `ApiErrorCode`: use these when the default status-based mapping isn't precise enough, or when you need field-level `details` (e.g. `ValidationException`).
2. **Nest's built-in `HttpException`s** (`NotFoundException`, `ForbiddenException`, etc.) are mapped by HTTP status via `HTTP_STATUS_TO_ERROR_CODE` (`apps/api/src/common/errors/http-status-error-code.map.ts`). Prefer these when the status-based mapping is already correct: no need to reach for `ApiException` just to throw a 404.
3. **Anything else** (a bare `Error`, an unexpected exception) becomes `INTERNAL_ERROR` with status 500. `@wire/eslint-plugin-wire-api`'s `no-bare-error-throw` rule flags `throw new Error(...)` in `apps/api` for exactly this reason: it's almost never the status/code you actually want.

## Never return raw error messages

The filter enforces the 5xx half of this: anything that isn't an `ApiException` and has a 5xx status (a bare `Error`, an unexpected library exception, or a Nest/library `HttpException`) is returned as `INTERNAL_ERROR` / `"An unexpected error occurred."`, with the full error logged against the request's `X-Request-ID`. For 4xx, the rule is on the code author: catch expected failures where they happen (e.g. `isUniqueViolation(err, "UQ_…")` → `ResourceConflictException("…already exists.")`), and never interpolate a caught error into the message.

## Validation errors

`class-validator` failures are converted to `ValidationException` with per-field `details` by `apps/api/src/common/pipes/validation-exception-factory.ts`, wired as the global `ValidationPipe`'s `exceptionFactory`.
