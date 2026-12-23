import "reflect-metadata";
import { describe, expect, mock, test } from "bun:test";
import { HttpException, HttpStatus } from "@nestjs/common";
import type { Database } from "@wire/db";
import type { Agent } from "@wire/types";
import { ChannelAccessService } from "../channels/channel-access.service.js";
import type { WorkspaceActor } from "../permissions/actor.js";
import type { AgentRunnerService } from "./agent-runner.service.js";
import { AgentRunsController } from "./agent-runs.controller.js";
import type { AgentsService } from "./agents.service.js";

const WORKSPACE_ID = "ws_test";
const AGENT_ID = "agt_test";
const CHANNEL_ID = "ch_test";

interface Scenario {
  archived?: boolean;
  isMember?: boolean;
  role?: "guest" | "member";
  type?: "private" | "public";
}

/** Real controller and ChannelAccessService over a stubbed database. */
function setup(scenario: Scenario = {}) {
  const query = mock((sql: string, _values?: unknown[]) => {
    if (sql.includes("agent_runs")) {
      return Promise.resolve({ rows: [] });
    }
    if (sql.includes("channel_members")) {
      return Promise.resolve({
        rows: scenario.isMember ? [{}] : [],
        rowCount: scenario.isMember ? 1 : 0,
      });
    }
    return Promise.resolve({
      rows: [
        {
          id: CHANNEL_ID,
          workspace_id: WORKSPACE_ID,
          type: scenario.type ?? "private",
          archived_at: scenario.archived ? new Date() : null,
          created_at: new Date(),
          updated_at: new Date(),
          last_seq: "0",
        },
      ],
      rowCount: 1,
    });
  });
  const db = { query } as unknown as Database;
  const trigger = mock(() => Promise.resolve({ id: "run_test" }));
  const controller = new AgentRunsController(
    db,
    {
      getById: () => Promise.resolve({ id: AGENT_ID } as Partial<Agent>),
    } as unknown as AgentsService,
    { trigger } as unknown as AgentRunnerService,
    new ChannelAccessService(db)
  );
  const actor = {
    workspaceId: WORKSPACE_ID,
    member: { id: "mem_test", role: scenario.role ?? "member" },
  } as WorkspaceActor;
  return { actor, controller, query, trigger };
}

async function statusOf(promise: Promise<unknown>): Promise<number | null> {
  try {
    await promise;
    return null;
  } catch (err) {
    if (err instanceof HttpException) {
      return err.getStatus();
    }
    throw err;
  }
}

describe("AgentRunsController.run", () => {
  const body = { prompt: "Summarize", channelId: CHANNEL_ID };

  test("404s for a private channel the caller isn't in, and queues nothing", async () => {
    const { actor, controller, trigger } = setup({ type: "private" });
    expect(await statusOf(controller.run(actor, AGENT_ID, body))).toBe(
      HttpStatus.NOT_FOUND
    );
    expect(trigger).not.toHaveBeenCalled();
  });

  test("404s for a guest on a public channel they haven't joined", async () => {
    const { actor, controller, trigger } = setup({
      type: "public",
      role: "guest",
    });
    expect(await statusOf(controller.run(actor, AGENT_ID, body))).toBe(
      HttpStatus.NOT_FOUND
    );
    expect(trigger).not.toHaveBeenCalled();
  });

  test("409s for an archived channel, and queues nothing", async () => {
    const { actor, controller, trigger } = setup({
      isMember: true,
      archived: true,
    });
    expect(await statusOf(controller.run(actor, AGENT_ID, body))).toBe(
      HttpStatus.CONFLICT
    );
    expect(trigger).not.toHaveBeenCalled();
  });

  test("queues a run for a private channel the caller is in", async () => {
    const { actor, controller, trigger } = setup({ isMember: true });
    await controller.run(actor, AGENT_ID, body);
    expect(trigger).toHaveBeenCalledTimes(1);
  });

  test("queues a run with no channel without a channel lookup", async () => {
    const { actor, controller, query, trigger } = setup();
    await controller.run(actor, AGENT_ID, { prompt: "Summarize" });
    expect(trigger).toHaveBeenCalledTimes(1);
    expect(query).not.toHaveBeenCalled();
  });
});

describe("AgentRunsController reads", () => {
  test("getById 404s when the run isn't visible to the caller", async () => {
    const { actor, controller, query } = setup({ role: "guest" });
    expect(
      await statusOf(controller.getById(actor, AGENT_ID, "run_hidden"))
    ).toBe(HttpStatus.NOT_FOUND);
    expect(query.mock.calls[0]?.[1]).toEqual([
      WORKSPACE_ID,
      "run_hidden",
      "mem_test",
      true,
    ]);
  });

  test("list scopes both the page and the total to the caller", async () => {
    const { actor, controller, query } = setup();
    await controller.list(actor, AGENT_ID, {});
    expect(query).toHaveBeenCalledTimes(2);
    for (const [sql, values] of query.mock.calls) {
      expect(sql).toContain("channel_members");
      expect(values?.slice(0, 4)).toEqual([
        WORKSPACE_ID,
        AGENT_ID,
        "mem_test",
        false,
      ]);
    }
  });
});
