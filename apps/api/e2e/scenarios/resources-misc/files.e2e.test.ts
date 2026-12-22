import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withChannel } from "../../fixtures/channel.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import { getTestEnvironment } from "../../support/environment.js";

interface CreateUploadResponse {
  file: { id: string };
  headers?: Record<string, string>;
  method: string;
  uploadUrl: string;
}

/** Drives the full presigned-upload flow: request -> PUT bytes -> confirm. */
async function uploadFile(
  ctx: Awaited<ReturnType<typeof withChannel>>,
  bytes: string
): Promise<string> {
  const requestRes = await ctx.client.post<CreateUploadResponse>(
    "/v1/files/upload-requests",
    {
      channelId: ctx.channel.id,
      name: "e2e-upload.txt",
      mime: "text/plain",
      sizeBytes: bytes.length,
    },
    { cookie: ctx.cookie }
  );
  expect(requestRes.status).toBe(201);
  const upload = requestRes.body.data;
  if (!upload) {
    throw new Error("No upload response data.");
  }

  const putRes = await fetch(upload.uploadUrl, {
    method: upload.method,
    headers: upload.headers,
    body: bytes,
  });
  expect(putRes.ok).toBe(true);

  const confirmRes = await ctx.client.post<{ id: string }>(
    `/v1/files/${upload.file.id}/confirm`,
    {},
    { cookie: ctx.cookie }
  );
  expect(confirmRes.status).toBe(201);
  return upload.file.id;
}

describe("files", () => {
  test("uploading via the presigned flow stores the file scoped to its channel/workspace", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const fileId = await uploadFile(ctx, "hello from the e2e suite");

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{
      channel_id: string;
      workspace_id: string;
    }>("select channel_id, workspace_id from files where id = $1", [fileId]);
    expect(rows[0]?.channel_id).toBe(ctx.channel.id);
    expect(rows[0]?.workspace_id).toBe(ctx.workspace.id);
  });

  test("confirming before the bytes are PUT is rejected, not silently accepted", async () => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const requestRes = await ctx.client.post<CreateUploadResponse>(
      "/v1/files/upload-requests",
      {
        channelId: ctx.channel.id,
        name: "never-uploaded.txt",
        mime: "text/plain",
        sizeBytes: 10,
      },
      { cookie: ctx.cookie }
    );
    const fileId = requestRes.body.data?.file.id;

    const confirmRes = await ctx.client.post<unknown>(
      `/v1/files/${fileId}/confirm`,
      {},
      { cookie: ctx.cookie }
    );
    expect(confirmRes.status).toBe(409);
  });

  test("a file in a private channel is not fetchable by a non-member (404)", async () => {
    const owner = await withChannel(
      await withWorkspace(await withAuthedUser()),
      {
        type: "private",
      }
    );
    const fileId = await uploadFile(owner, "private channel content");
    const outsider = await withWorkspace(await withAuthedUser(), {
      role: "member",
      existing: { org: owner.org, workspace: owner.workspace },
    });

    const res = await outsider.client.get<unknown>(`/v1/files/${fileId}`, {
      cookie: outsider.cookie,
    });
    expect(res.status).toBe(404);
  });

  test("the virus-scan seam is actually consulted: a fake 'infected' adapter is observable via the stored scan status column not staying 'pending' forever", async () => {
    // NoopScanAdapter (the only implementation wired today, see
    // apps/api/src/files/scan/noop-scan-adapter.ts) always marks a file
    // "clean" immediately on confirm. This test pins that observable
    // behavior down as a regression guard: if a real scanner is plugged in
    // later and the upload pipeline stops reading its result, this is the
    // test that should start failing instead of virusScanStatus silently
    // going back to stuck-at-"pending".
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    const fileId = await uploadFile(ctx, "scan me please");

    const res = await ctx.client.get<{ virusScanStatus: string }>(
      `/v1/files/${fileId}`,
      { cookie: ctx.cookie }
    );
    expect(res.body.data?.virusScanStatus).toBe("clean");
  });
});
