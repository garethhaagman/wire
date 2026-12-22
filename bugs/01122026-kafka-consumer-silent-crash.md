# Kafka mention consumer can crash silently with no recovery

- **Date found:** 01 December 2026
- **Found by:** code review of the Kafka/apps/worker durable agent runs change
- **Area:** apps/worker/src/kafka-consumer.ts, apps/worker/src/mention-resolver.ts
- **Severity:** high

## Summary

An unhandled exception inside the Kafka consumer's `eachMessage` handler
(e.g. a transient Postgres error from `resolveMentions`) would crash the
KafkaJS consumer group with no restart logic and no alerting, while the
worker process itself kept running and looking healthy. All future
`@mention` resolution would silently stop with no visible failure beyond a
single log line.

## Expected behavior

A transient failure in processing one Kafka message should not permanently
stop the consumer from processing any future messages. Either the consumer
recovers and keeps consuming, or the failure is loud enough (process exit,
alert) to get attention.

## Actual behavior

KafkaJS's default behavior on an unhandled `eachMessage` rejection is to
retry internally per its retry policy, then emit a `consumer.crash` event
and stop the consumer group, with no listener registered and no
`retry.restartOnFailure` configured, the consumer simply stayed crashed.
`main.ts`'s `bootstrap()` has no handling that would notice this either
(the crash doesn't throw out of `consumer.run()`'s returned promise, and
nothing calls `process.exitCode` on it), so the process kept running,
`AgentRunExecutor`'s poll loop kept ticking normally, and nothing indicated
that Kafka-sourced mention resolution had stopped.

Compounding this, `resolveMentions` used `Promise.all` across all mentioned
handles in a message, one handle's DB error rejected the whole call,
making it more likely that a single bad lookup (not even a systemic outage)
would trigger the crash.

## Steps to reproduce

1. Start the worker with `MENTION_TRIGGER_SOURCE=kafka`.
2. Post a message mentioning an agent while briefly interrupting the
   worker's Postgres connectivity (or inject a thrown error in
   `findAgentByHandle`/`insertAgentRunForMention`) so `resolveMentions`
   rejects.
3. Observe (pre-fix) that after KafkaJS's internal retries exhaust, the
   consumer stops consuming any further messages, while the worker process
   keeps running and the executor's claim loop is unaffected.

## Evidence

`kafka-consumer.ts`'s `consumer.run({ eachMessage })` had no
`consumer.on(consumer.events.CRASH, ...)` listener, and the consumer was
constructed with no `retry.restartOnFailure` option, both confirmed by
reading `kafkajs`'s type definitions
(`node_modules/.bun/kafkajs@2.2.4/node_modules/kafkajs/types/index.d.ts`,
`ConsumerCrashEvent`/`RetryOptions.restartOnFailure`).

## Suspected root cause (at time of discovery)

Missing KafkaJS consumer configuration (`retry.restartOnFailure`) and
missing error isolation in `resolveMentions` (which used `Promise.all`
instead of `Promise.allSettled`), combined with no crash-visibility logging.
