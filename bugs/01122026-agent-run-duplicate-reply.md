# Agent run can post a duplicate reply on retry

- **Date found:** 01 December 2026
- **Found by:** code review of the Kafka/apps/worker durable agent runs change
- **Area:** apps/worker/src/agent-run-executor.ts
- **Severity:** high

## Summary

`AgentRunExecutor.execute()` could post an agent's reply to a channel, then,
if anything failed between that post and the final `completeAgentRun` status
flip, have the same run retried from scratch on the next claim, posting a
second, duplicate reply.

## Expected behavior

A given `agent_run` should post at most one reply message, even if it's
claimed, retried, or reclaimed by a different worker multiple times.

## Actual behavior

`execute()` called `postReply()` (which opens and commits its own DB
transaction, independent of the run's status) and only afterwards called
`completeAgentRun` to flip the row to `succeeded` and record
`reply_message_id`. Two failure windows both led to a second post:

1. `completeAgentRun`'s `UPDATE ... WHERE status = 'running' AND locked_by =
   $2` matches zero rows because the lease expired and another worker already
   reclaimed/completed the run, `execute()` just returned, but the _first_
   worker's reply was already live in the channel, and the second worker's
   own run through `execute()` posts its own reply too.
2. Any exception thrown after `postReply()` succeeded but before
   `completeAgentRun()` committed (dropped DB connection, timeout, etc.) sent
   control to `giveUpOrLeaveForRetry`, which, for `attempts < MAX_ATTEMPTS`
   deliberately left the row `status = 'running'` so it would be reclaimed
   once the lease expired. The next claim re-ran `execute()` from scratch:
   new model call, new `postReply()`, second duplicate message.

## Steps to reproduce

1. Trigger an agent run with a `channelId` set (so it posts a reply).
2. In `execute()`, after `postReply()` resolves but before `completeAgentRun`
   is called, force a failure (e.g. kill the DB connection, or have a second
   worker instance steal the lease by letting it expire mid-call).
3. Let the run be reclaimed by a worker (same or different instance) on the
   next poll tick.
4. Observe two reply messages in the channel for the same run.

## Evidence

The migration adding `reply_message_id`
(`packages/db/src/migrations/1700000000004-AddAgentRunLeaseAndDedupe.ts`)
explicitly documents the intended guard: "reply_message_id records which
message a run posted, guarding against a second execution of a
reclaimed-but-still-alive run from posting a duplicate reply." The column was
written on success but never read back before deciding whether to post again.

## Suspected root cause (at time of discovery)

`execute()` unconditionally called `generateText` + `postReply` on every
claim of a run, never checking `run.replyMessageId` (which would already be
set on an earlier, partially-completed attempt) before doing so.
