import {
  appendEvents,
  claimAgentRuns,
  completeAgentRun,
  Database,
  failAgentRun,
  findAgent,
  insertAgentRunStep,
  insertMessage,
} from "@wire/db";
import { selectModel } from "@wire/harness";
import type { Agent, AgentRun } from "@wire/types";
import { generateText } from "ai";

const POLL_INTERVAL_MS = 500;
const BATCH_SIZE = 20;
/** Comfortably longer than a real generateText() call so a slow run can't be claimed twice. */
const LEASE_SECONDS = 180;
/**
 * Hard ceiling on a single generateText() call, strictly under LEASE_SECONDS so a
 * hung model call is aborted and freed back up (as a retry, via giveUpOrLeaveForRetry)
 * well before the lease would otherwise expire and another worker reclaims the same row.
 */
const MODEL_CALL_TIMEOUT_MS = 120 * 1000;
/** Low: unlike a webhook retry, a stale agent reply days later is actively confusing in a live channel. */
const MAX_ATTEMPTS = 3;
const GIVE_UP_AFTER_MS = 30 * 60_000;
/**
 * agent_runs.error is returned by the API and carried on agent.run.completed events,
 * so it only ever holds text we wrote (internal-docs/api/errors.md). The real cause
 * is logged here in the worker.
 */
const RUN_FAILED_MESSAGE = "The agent run failed and will not be retried.";

/**
 * Claim-with-lease executor for agent_runs, modeled on
 * apps/api/src/webhooks/webhook-delivery.worker.ts's claimDueDeliveries pattern.
 * This is the durability fix: a crashed worker's claim simply expires via
 * lease_expires_at, and the next poll's claimAgentRuns reclaims the row (Kafka
 * plays no part in this half of the pipeline). Runs whether a run was created by
 * the Kafka-driven mention path or by apps/api's synchronous manual-trigger path;
 * both converge on the same `queued` status and the same claim query.
 *
 * The executor body (generateText call, step writes, status transition, reply
 * post) is moved near-verbatim from the old AgentRunnerService.execute(), which
 * ran this fire-and-forget inside apps/api with no crash recovery at all.
 */
export class AgentRunExecutor {
  private readonly lockedBy: string;
  private running = false;
  private stopped = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly db: Database,
    private readonly anthropicApiKey: string | undefined,
    private readonly nodeEnv: "development" | "test" | "production"
  ) {
    this.lockedBy = `worker-${process.pid}-${crypto.randomUUID()}`;
  }

  start(): void {
    this.timer = setInterval(() => void this.tick(), POLL_INTERVAL_MS);
    void this.tick();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
    }
  }

  private async tick(): Promise<void> {
    // biome-ignore lint/suspicious/noUnnecessaryConditions: setInterval can re-enter tick() while a prior tick() is still running, and stop() sets this.stopped externally
    if (this.running || this.stopped) {
      return;
    }
    this.running = true;
    try {
      let claimed: AgentRun[];
      do {
        // biome-ignore lint/performance/noAwaitInLoops: drains batches until empty; each batch depends on the previous one finishing
        claimed = await claimAgentRuns(
          this.db,
          BATCH_SIZE,
          LEASE_SECONDS,
          this.lockedBy
        );
        await Promise.all(claimed.map((run) => this.execute(run)));
      } while (claimed.length === BATCH_SIZE && !this.stopped);
    } catch (err) {
      console.error("agent run claim tick failed", err);
    } finally {
      this.running = false;
    }
  }

  private async execute(run: AgentRun): Promise<void> {
    const agent = await findAgent(this.db, run.workspaceId, run.agentId);
    if (!agent) {
      await failAgentRun(this.db, {
        id: run.id,
        lockedBy: this.lockedBy,
        error: `agent ${run.agentId} no longer exists`,
      });
      return;
    }

    try {
      // A prior attempt of this same run (reclaimed after a crash, or retried after
      // completeAgentRun failed below) may have already posted the reply before
      // dying before the status flip to 'succeeded'. reply_message_id is set in the
      // same statement as that flip, so if it's already present here, the reply is
      // already live in the channel: skip straight to recording success instead of
      // calling the model and posting a second, duplicate reply.
      let { replyMessageId, output } = run;

      if (!replyMessageId) {
        const result = await generateText({
          model: selectModel({
            anthropicApiKey: this.anthropicApiKey,
            nodeEnv: this.nodeEnv,
          }),
          prompt: run.input.prompt,
          abortSignal: AbortSignal.timeout(MODEL_CALL_TIMEOUT_MS),
        });
        output = result.text;

        await insertAgentRunStep(this.db, {
          runId: run.id,
          seq: 0,
          type: "model_call",
          data: { prompt: run.input.prompt, usage: result.usage },
        });
        await insertAgentRunStep(this.db, {
          runId: run.id,
          seq: 1,
          type: "final",
          data: { output: result.text },
        });

        if (run.channelId) {
          replyMessageId = await this.postReply(
            run.workspaceId,
            run.channelId,
            agent,
            result.text
          );
        }
      }

      const finished = await completeAgentRun(this.db, {
        id: run.id,
        lockedBy: this.lockedBy,
        output: output ?? "",
        replyMessageId,
      });
      if (!finished) {
        // Lease expired and another worker already reclaimed/completed this run
        // first; our work above (if any) is simply discarded, no duplicate risk:
        // the reply-already-posted guard above means we never re-post, and
        // completeAgentRun's own locked_by check means we never overwrite theirs.
        return;
      }

      await appendEvents(this.db, [
        {
          workspaceId: run.workspaceId,
          type: "agent.run.completed",
          channelId: run.channelId,
          data: { run: finished },
        },
      ]);
    } catch (err) {
      await this.giveUpOrLeaveForRetry(run, err);
    }
  }

  private async giveUpOrLeaveForRetry(
    run: AgentRun,
    err: unknown
  ): Promise<void> {
    const age = Date.now() - new Date(run.createdAt).getTime();
    if (run.attempts >= MAX_ATTEMPTS || age > GIVE_UP_AFTER_MS) {
      console.error(
        `agent run ${run.id} failed permanently (attempt ${run.attempts}/${MAX_ATTEMPTS})`,
        err
      );
      const failed = await failAgentRun(this.db, {
        id: run.id,
        lockedBy: this.lockedBy,
        error: RUN_FAILED_MESSAGE,
      });
      if (failed) {
        await appendEvents(this.db, [
          {
            workspaceId: run.workspaceId,
            type: "agent.run.completed",
            channelId: run.channelId,
            data: { run: failed },
          },
        ]);
      }
      return;
    }
    // Leave status='running' with its current lease; claimAgentRuns reclaims it
    // once lease_expires_at passes, which is itself the backoff (the lease window
    // already spreads retries out, no separate backoff timer needed).
    console.error(
      `agent run ${run.id} failed (attempt ${run.attempts}/${MAX_ATTEMPTS}), will retry after lease expiry`,
      err
    );
  }

  private async postReply(
    workspaceId: string,
    channelId: string,
    agent: Agent,
    body: string
  ): Promise<AgentRun["replyMessageId"]> {
    return await this.db.tx(async (tx) => {
      const result = await insertMessage(tx, {
        workspaceId,
        channelId,
        actorId: agent.id,
        actorType: "agent",
        body,
        threadRootId: null,
        broadcast: false,
      });
      if (!result.ok) {
        console.warn(
          `agent ${agent.id} could not post to channel ${channelId}: ${result.reason}`
        );
        return null;
      }
      await appendEvents(tx, [
        {
          workspaceId,
          type: "message.created",
          channelId,
          data: { message: result.message },
        },
      ]);
      return result.message.id;
    });
  }
}
