# Error codes

SDKs must never parse human-readable error messages to decide behavior. `error.code` is stable and machine-readable; `error.message` may change freely.

## Codes

| Code                   | Meaning                  | Typical status |
| ---------------------- | ------------------------ | -------------- |
| `VALIDATION_ERROR`     | Invalid request fields   | 400 / 422      |
| `AUTHENTICATION_ERROR` | Authentication failed    | 401            |
| `PERMISSION_DENIED`    | Insufficient permissions | 403            |
| `RESOURCE_NOT_FOUND`   | Resource doesn't exist   | 404            |
| `RESOURCE_CONFLICT`    | Conflicting operation    | 409            |
| `RATE_LIMIT_EXCEEDED`  | Rate limit reached       | 429            |
| `INTERNAL_ERROR`       | Unexpected server error  | 500            |
| `SERVICE_UNAVAILABLE`  | Service unavailable      | 503            |

Adding a new code is a deliberate contract change, not an incidental one.

## Never return raw error messages

`error.message` and `details[].message` are authored text only. Internal error text (exception messages and stacks, database errors, third-party response bodies, SQL, file paths) is logged server-side and never sent to the client. Raw messages leak implementation details and become an accidental contract that SDKs start matching on.

Any unexpected server failure is returned as `INTERNAL_ERROR` / `"An unexpected error occurred."`, with the full error logged against the request's `X-Request-ID`. Quote that id when reporting a problem.

## Validation errors

Validation failures return `VALIDATION_ERROR` with per-field `details`. Each detail entry is `{ field, code, message }`: `field` is the dotted path into the request body, `code` is the uppercased constraint name (e.g. `ISEMAIL`, `LENGTH`).
