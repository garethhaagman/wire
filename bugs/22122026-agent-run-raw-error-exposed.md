# Agent runs exposed raw model errors

- **Date found:** 22 December 2026
- **Found by:** Security review of the `security-hardening-audit` branch
- **Area:** apps/worker/src/agent-run-executor.ts
- **Severity:** medium

## Summary

When a run failed for good, the worker saved the caught error's message on the run. The API then returned that text to clients.

## Expected behavior

Clients only see error text we wrote (`internal-docs/api/errors.md`).

## Actual behavior

`agent_runs.error` held the raw model provider or database error. It was returned by the run endpoints and sent in `agent.run.completed` events.

## Steps to reproduce

1. Make the model call fail until the run uses all its attempts.
2. Fetch the run and read `error`.

## Evidence

`giveUpOrLeaveForRetry` passed `err.message` to `failAgentRun`.

## Suspected root cause (at time of discovery)

The API's exception filter only covers thrown errors, not errors stored by the worker.
