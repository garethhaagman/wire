# Agent runs exposed raw model errors, resolution

- **Date resolved:** 22 December 2026
- **Resolved by:** garethhaagman, with an AI agent
- **Related report:** 22122026-agent-run-raw-error-exposed.md

## Root cause

The worker stored `err.message` in a column that the API returns as is.

## Fix

The worker stores a fixed message and logs the real error with the run id. Before this, the final failure wasn't logged at all.

## Files changed

- `apps/worker/src/agent-run-executor.ts`, fixed message and a log line on final failure

## Verification

Typecheck and code review. The worker has no test suite yet, so no test covers this.

## Recurrence risk / notes

Rows that failed before this fix keep their raw text. The local database had none. Other environments need a check. The lint rule doesn't cover `apps/worker` or stored errors.
