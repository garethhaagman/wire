# Fail loudly instead of faking production behavior

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** architectural-decision

## Description of change

Three places in the durable agent-runs system did something fake instead of
failing. A fresh deploy discarded every Kafka message, served mock agent
replies without a model key, and shipped a hardcoded placeholder secret. Each
now either does real work by default or raises a clear error.

## Implementation details

- `packages/config/src/worker-env.ts` and `packages/config/src/api-env.ts`,
  `MENTION_TRIGGER_SOURCE` now defaults to `"kafka"` instead of `"inline"`.
  Both services read the same var, so both defaults moved together. `"inline"`
  stays valid as an opt-in rollback mode.
- `apps/worker/src/kafka-consumer.ts`, the `inline` branch is no longer
  described as "shadow mode" and logs via `console.warn`, not `console.log`.
  Reaching it now means someone opted out of the Kafka path deliberately.
- `apps/worker/.env.example` and `apps/api/.env.example`, defaults and comments
  updated to match. Added `MENTION_TRIGGER_SOURCE` and
  `BETTER_AUTH_CLI_SECRET` to the API example, which were undocumented.
- `apps/api/src/messages/messages.service.ts`, comment on the inline
  mention-trigger gate rewritten; the gate condition itself is unchanged, so
  the new default disables this path without touching its logic.
- `packages/harness/src/model-selection.ts`, `selectModel()` throws when
  `anthropicApiKey` is unset and `nodeEnv` is `"production"`. Outside
  production it still returns the mock model, now behind a `console.warn`
  saying replies are fake. `ModelSelectionEnv` gained a `nodeEnv` field.
- `apps/worker/src/agent-run-executor.ts` and `apps/worker/src/main.ts`, thread
  `env.NODE_ENV` through to the one `selectModel()` call site.
- `apps/api/auth-cli.config.ts`, `secret` reads `BETTER_AUTH_CLI_SECRET`, then
  falls back to `BETTER_AUTH_SECRET`, and throws with setup instructions when
  neither is set.
- Docs: `internal-docs/stack/architecture.md` gained a
  `MENTION_TRIGGER_SOURCE` section (a table of who resolves mentions per value,
  plus the half-flipped-state warning). `monorepo-layout.md` and
  `harnesses/harnesses.md` updated for the new `selectModel` shape and
  production behavior.

## Trade-offs

- **Chosen:** Flip both `MENTION_TRIGGER_SOURCE` defaults to `"kafka"` in the
  same change. The two services gate on the same value, and a split default is
  exactly the half-flipped state that drops or doubles mentions. The API's
  inline path is gated on `=== "inline"`, so flipping the default disables it
  with no logic change and no double-processing.
- **Rejected:** Flip only the worker's default. Leaves the API still resolving
  mentions inline, so every mention would be handled twice.
- **Rejected:** Make `MENTION_TRIGGER_SOURCE` required with no default. Forces
  every deploy and test fixture to set it for no benefit, since `"kafka"` is
  now the one correct answer for a normal deploy.
- **Chosen:** `selectModel()` throws rather than returning an error-shaped
  model. Callers already run it inside the executor's `try`/`catch`, so a throw
  lands in `giveUpOrLeaveForRetry` and surfaces as a failed, retryable,
  visible run. No caller changes were needed beyond passing `nodeEnv`.
- **Rejected:** Validate `ANTHROPIC_API_KEY` in `workerEnvSchema` via a
  production refine, matching `APP_SECRET`'s pattern in `api-env.ts`. This
  fails the process at boot, which is arguably better, but the key is optional
  for the executor's non-model work and `@wire/harness` is the package that
  actually knows a model call is about to happen. Keeping the check next to the
  decision keeps the rule in one place.
- **Chosen:** Keep the mock available outside production. Removing it entirely
  would be stricter, but local development intentionally runs the whole
  pipeline with no external dependencies.
- **Chosen:** Source the CLI secret from env with a `BETTER_AUTH_SECRET`
  fallback. Confirmed `auth-cli.config.ts` has zero importers, so this is
  genuinely CLI-only and the value signs nothing. The literal was still worth
  removing: secret scanners flag hardcoded secrets, and nothing guarantees a
  future reader keeps the file CLI-only.

## User input

The user specified all three gaps and the fix for each, framing them as places
that "silently fake production behavior." On the Kafka default they asked for a
default where "a fresh production config does real work out of the box," and
explicitly flagged the risk to check for:

> "Make sure the inline path in `apps/api` is correctly disabled/bypassed when
> the default is `kafka`, so you don't introduce double-processing of mentions."

On the mock model they required it throw only when the key is missing **and**
the environment is production, keeping the fallback for non-production but
making it "loud." They also asked that the CLI-only claim in
`auth-cli.config.ts` be verified rather than assumed.
