# Kafka mention consumer can crash silently with no recovery, resolution

- **Date resolved:** 01 December 2026
- **Resolved by:** Claude Code (code review + fix in same session)
- **Related report:** 01122026-kafka-consumer-silent-crash.md

## Root cause

Two compounding gaps:

1. `kafka-consumer.ts` built the KafkaJS consumer with no
   `retry.restartOnFailure` option, so a crash (triggered by any unhandled
   `eachMessage` rejection, after KafkaJS's internal retries exhaust) left
   the consumer permanently stopped with no automatic recovery, and no
   `consumer.events.CRASH` listener existed to even log the crash loudly.
2. `mention-resolver.ts`'s `resolveMentions` used `Promise.all` across all
   mentioned handles in a single message, so one handle's transient DB
   error rejected the whole call, making the crash trigger far more likely
   than it needed to be (any single bad lookup, not just a systemic outage).

## Fix

- `kafka-consumer.ts`: the consumer is now constructed with
  `retry: { restartOnFailure: () => Promise.resolve(true) }`, telling
  KafkaJS to always restart the consumer group after a crash rather than
  leaving it stopped. `resolveMentions` is idempotent (dedup on
  `(triggered_by_message_id, agent_id)`), so restarting and re-consuming
  from the last committed offset is safe. A `consumer.on(consumer.events.CRASH,
  ...)` listener was also added, logging the error and whether KafkaJS will
  restart, so a crash is now visible in logs instead of silent.
- `mention-resolver.ts`: `resolveMentions` now uses `Promise.allSettled`
  instead of `Promise.all`, with each handle's lookup/insert wrapped in a
  try/catch that logs the specific failing handle before re-throwing (so the
  rejection still shows up in the settled results). A summary line logs how
  many of the message's mentions failed to resolve. One bad handle no longer
  aborts resolution of sibling mentions in the same message, and no longer
  propagates up to crash the consumer in the first place.

## Files changed

- `apps/worker/src/kafka-consumer.ts`, added `retry.restartOnFailure` to the
  consumer config and a `CRASH` event listener.
- `apps/worker/src/mention-resolver.ts`, switched `Promise.all` to
  `Promise.allSettled` with per-handle error logging and a failure-count
  summary.

## Verification

- `bun run --cwd apps/worker typecheck` passes.
- `npx ultracite check` (biome lint) passes on both changed files.
- Confirmed via KafkaJS's type definitions
  (`kafkajs/types/index.d.ts`: `ConsumerConfig.retry.restartOnFailure`,
  `ConsumerCrashEvent { error, groupId, restart }`) that the configured
  option and event-payload field names used in the fix match the library's
  actual contract.
- No live Kafka integration test was run against a real broker in this
  session, verification is type/lint-level and a manual read-through of the
  KafkaJS retry/crash contract, not an end-to-end reproduction.

## Recurrence risk / notes

Any other KafkaJS consumer added to this codebase in the future needs the
same `retry.restartOnFailure` treatment by default, it is not KafkaJS's
default behavior, so a new consumer written without copying this pattern
will reintroduce the same silent-permanent-stop failure mode. Worth
revisiting once the worker has real operational experience: "always
restart" is correct while `resolveMentions`'s only failure modes are
transient/idempotent-retry-safe, but would need reconsidering if a future
consumer's handler has a side effect that is NOT safe to blindly retry
forever (e.g. something that isn't naturally deduped the way
`insertAgentRunForMention`'s unique index dedupes this one).
