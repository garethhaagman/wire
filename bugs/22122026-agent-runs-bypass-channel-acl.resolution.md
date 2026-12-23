# Agent runs bypassed channel access checks, resolution

- **Date resolved:** 22 December 2026
- **Resolved by:** garethhaagman, with an AI agent
- **Related report:** 22122026-agent-runs-bypass-channel-acl.md

## Root cause

`agent_runs.channel_id` was never checked against the caller's channel access, on reads or on create.

## Fix

- Reads apply the channel rule in SQL, so list pages and totals agree. A hidden run returns the same 404 as a missing one.
- Create calls `ChannelAccessService.writable`, the check `MessagesService.post` uses, before queueing the run.
- The unscoped repository functions were replaced, so a caller has to pass a viewer.

## Files changed

- `packages/db/src/repositories/agent-runs.ts`, `findAgentRunForViewer` and `listAgentRunsForViewer` replace the unscoped versions
- `apps/api/src/agents/agent-runs.controller.ts`, passes the viewer on reads and checks write access on create
- `apps/api/src/agents/agent-runs.controller.test.ts`, new tests

## Verification

Controller tests cover private, archived, guest, and allowed cases. The SQL was run against local Postgres with temp tables for a member, a non-member, and guests in and out of a public channel.

## Recurrence risk / notes

Any table with a `channel_id` needs this check on every read path. Runs with no channel stay visible to all members, because the run doesn't record who started it.
