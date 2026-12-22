import { Inject, Injectable } from "@nestjs/common";
import { appendEvents, Database, insertAgentRun } from "@wire/db";
import type { Agent, AgentRun } from "@wire/types";
import { OutboxRelayService } from "../events/outbox-relay.service.js";

interface TriggerRunInput {
  agent: Agent;
  channelId?: string | undefined;
  context?: Record<string, unknown> | undefined;
  prompt: string;
  triggeredByMessageId?: string | undefined;
  workspaceId: string;
}

/**
 * Creates the queued row for a direct/manual run (POST .../agents/:id/runs) and
 * returns immediately; it does not execute the run itself. apps/worker's
 * AgentRunExecutor claims status='queued' rows via a lease (see
 * packages/db/src/repositories/agent-runs.ts's claimAgentRuns) regardless of
 * whether they were created here or by apps/worker's own mention-resolution path;
 * this is "exactly one execution code path," per internal-docs/stack/architecture.md.
 *
 * This path has no outbox event to wait for and its whole contract is "return the
 * queued row in the response," so unlike mention-triggered runs it keeps inserting
 * synchronously here rather than moving to Kafka: routing it through Kafka would
 * add a network hop with no decoupling benefit for an already-synchronous caller.
 */
@Injectable()
export class AgentRunnerService {
  constructor(
    @Inject(Database) private readonly db: Database,
    private readonly relay: OutboxRelayService
  ) {}

  async trigger(input: TriggerRunInput): Promise<AgentRun> {
    const run = await this.db.tx(async (tx) => {
      const created = await insertAgentRun(tx, {
        workspaceId: input.workspaceId,
        agentId: input.agent.id,
        triggeredByMessageId: input.triggeredByMessageId ?? null,
        channelId: input.channelId ?? null,
        input: {
          prompt: input.prompt,
          ...(input.context ? { context: input.context } : {}),
        },
      });
      await appendEvents(tx, [
        {
          workspaceId: input.workspaceId,
          type: "agent.run.created",
          channelId: input.channelId ?? null,
          data: { run: created },
        },
      ]);
      return created;
    });
    this.relay.kick();

    return run;
  }
}
