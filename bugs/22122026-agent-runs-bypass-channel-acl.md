# Agent runs bypassed channel access checks

- **Date found:** 22 December 2026
- **Found by:** Security review of the `security-hardening-audit` branch
- **Area:** apps/api/src/agents, packages/db/src/repositories/agent-runs.ts
- **Severity:** high

## Summary

The agent run endpoints checked the workspace and the agent, but never the run's channel. A member could read runs from, and post an agent reply into, private channels and DMs they weren't in.

## Expected behavior

Runs follow the access rules of their channel, the same as messages and events.

## Actual behavior

- `GET .../agents/:agentId/runs` and `GET .../runs/:runId` returned every run of the agent. A mention-triggered run stores the full message as its prompt, so message text and replies were exposed.
- `POST .../agents/:agentId/runs` accepted any `channelId`, and the worker posted the reply there.

## Steps to reproduce

1. As member A, mention an agent in a private channel.
2. As member B, who isn't in that channel, list the agent's runs.
3. The response includes A's message and the agent's reply.

## Evidence

Found by reading the code. `listAgentRunsForAgent` and `findAgentRun` filtered on workspace and agent only.

## Suspected root cause (at time of discovery)

The endpoints treated runs as belonging to the agent only, not to a channel as well.
