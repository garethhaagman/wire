import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import { getTestEnvironment } from "../../support/environment.js";

/**
 * Reads SSE frames off a fetch() ReadableStream until `predicate` matches or
 * timeoutMs elapses. reader.read() has no timeout of its own (it resolves
 * only when a new chunk arrives, which is exactly "never" for the
 * no-leak test below), so the deadline has to race it with Promise.race,
 * not just check Date.now() between awaits.
 */
async function waitForSseFrame(
  body: ReadableStream<Uint8Array>,
  predicate: (frame: string) => boolean,
  timeoutMs: number
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const deadline = Date.now() + timeoutMs;

  try {
    for (
      let remaining = deadline - Date.now();
      remaining > 0;
      remaining = deadline - Date.now()
    ) {
      const timeout = new Promise<{ timedOut: true }>((resolve) => {
        setTimeout(() => resolve({ timedOut: true }), remaining);
      });
      // biome-ignore lint/performance/noAwaitInLoops: each iteration's wait depends on the previous read completing, can't be parallelized
      const result = await Promise.race([reader.read(), timeout]);
      if ("timedOut" in result || result.done) {
        break;
      }
      buffer += decoder.decode(result.value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      const match = frames.find((frame) => predicate(frame));
      if (match !== undefined) {
        return match;
      }
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  throw new Error(`No SSE frame matched within ${timeoutMs}ms.`);
}

describe("realtime SSE", () => {
  test("an SSE-connected client in a public channel receives message.created live", async () => {
    const env = await getTestEnvironment();
    const poster = await withChannel(
      await withWorkspace(await withAuthedUser())
    );
    const listener = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: poster.org, workspace: poster.workspace },
    });

    const streamRes = await fetch(
      `${env.baseUrl}/v1/workspaces/${poster.workspace.id}/events/stream`,
      { headers: { Cookie: listener.cookie } }
    );
    expect(streamRes.status).toBe(200);
    const { body } = streamRes;
    if (!body) {
      throw new Error("SSE response had no body.");
    }

    const posted = await poster.client.post<{ id: string }>(
      `/v1/channels/${poster.channel.id}/messages`,
      { body: "live over SSE" },
      { cookie: poster.cookie }
    );
    const messageId = posted.body.data?.id ?? "";

    const frame = await waitForSseFrame(
      body,
      (f) => f.includes("message.created") && f.includes(messageId),
      15_000
    );
    expect(frame).toContain("message.created");
  }, 20_000);

  test("a private-channel SSE connection never receives an event for a channel the listener isn't a member of", async () => {
    const env = await getTestEnvironment();
    const poster = await withChannel(
      await withWorkspace(await withAuthedUser()),
      { type: "private" }
    );
    const outsider = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: poster.org, workspace: poster.workspace },
    });

    const streamRes = await fetch(
      `${env.baseUrl}/v1/workspaces/${poster.workspace.id}/events/stream`,
      { headers: { Cookie: outsider.cookie } }
    );
    const { body } = streamRes;
    if (!body) {
      throw new Error("SSE response had no body.");
    }

    const posted = await poster.client.post<{ id: string }>(
      `/v1/channels/${poster.channel.id}/messages`,
      { body: "should not leak to the outsider" },
      { cookie: poster.cookie }
    );
    const messageId = posted.body.data?.id ?? "__never__";

    let leaked = false;
    try {
      await waitForSseFrame(body, (f) => f.includes(messageId), 4000);
      leaked = true;
    } catch {
      // expected: the frame never arrives within the window
    }
    expect(leaked).toBe(false);
  }, 15_000);
});
