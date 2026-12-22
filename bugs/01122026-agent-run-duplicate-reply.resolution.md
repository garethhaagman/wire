# Agent run can post a duplicate reply on retry, resolution

- **Date resolved:** 01 December 2026
- **Resolved by:** Claude Code (code review + fix in same session)
- **Related report:** 01122026-agent-run-duplicate-reply.md

## Root cause

`AgentRunExecutor.execute()` had no guard against re-running the "call the
model and post a reply" side effect on a run that had already posted one.
The `reply_message_id` column (added by migration
`1700000000004-AddAgentRunLeaseAndDedupe`) was written on success but never
read back at the top of `execute()`, so every claim of a run, including a
retry of a run that already posted, redid the full model-call-and-post
sequence unconditionally.

## Fix

`execute()` now destructures `{ replyMessageId, output }` from the claimed
`run` up front. If `replyMessageId` is already set, the model call and
`postReply()` are skipped entirely and execution goes straight to
`completeAgentRun` with the existing `output`/`replyMessageId`, recording
success without posting again. Only when `replyMessageId` is unset does it
call `generateText`, write run steps, and (if `channelId` is set) post the
reply.

This closes both failure windows from the report: a worker that loses the
lease race just returns via the existing `if (!finished)` early-return (no
new post happened, since `replyMessageId` is already null or already set
from a previous success depending on ordering); a worker retrying after a
crash between `postReply` and `completeAgentRun` now sees the already-set
`replyMessageId` on its next claim and skips straight to completing instead
of posting again.

## Files changed

- `apps/worker/src/agent-run-executor.ts`, `execute()` now checks
  `run.replyMessageId` before calling the model/posting a reply; skips both
  when already set.

## Verification

- `bun run --cwd apps/worker typecheck` passes.
- `npx ultracite check` (biome lint) passes on the changed file.
- Manually traced both failure windows from the report against the new code
  path to confirm neither re-posts.
- No automated test exercises the claim/retry loop yet (no test harness for
  apps/worker in this change), this is a code-review-only verification, not
  a regression-tested one.

## Recurrence risk / notes

Any future executor logic that performs an external side effect (posting a
message, calling a third-party API, sending a webhook) as part of a
claim-with-lease retry loop needs the same shape of guard: persist proof the
side effect happened, and check that proof before repeating it on retry. The
general pattern, "write the idempotency marker in the same statement as the
terminal status, but also _read_ it back before redoing the side effect",
is the piece that was missing here; the write half was already correct.
