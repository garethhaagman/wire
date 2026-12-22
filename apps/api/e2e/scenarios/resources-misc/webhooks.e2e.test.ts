import { describe, expect, test } from "bun:test";
import {
  assertPublicHost,
  WebhookDeliveryError,
} from "../../../src/webhooks/url-safety.js";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";

describe("webhooks: registration and the secret", () => {
  test("creating a webhook endpoint returns the signing secret once", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const res = await owner.client.post<{ id: string; secret: string }>(
      `/v1/workspaces/${owner.workspace.id}/webhook-endpoints`,
      {
        url: "https://example.com/webhooks/wire",
        enabledEvents: ["message.created"],
      },
      { cookie: owner.cookie }
    );
    expect(res.status).toBe(201);
    expect(res.body.data?.secret).toBeDefined();
    expect(res.body.data?.secret ?? "").not.toBe("");
  });

  test("a subsequent GET of the same endpoint never includes the secret in the response body", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const created = await owner.client.post<{ id: string; secret: string }>(
      `/v1/workspaces/${owner.workspace.id}/webhook-endpoints`,
      {
        url: "https://example.com/webhooks/wire",
        enabledEvents: ["message.created"],
      },
      { cookie: owner.cookie }
    );
    const id = created.body.data?.id;

    const getRes = await owner.client.get<Record<string, unknown>>(
      `/v1/workspaces/${owner.workspace.id}/webhook-endpoints/${id}`,
      { cookie: owner.cookie }
    );
    expect(getRes.status).toBe(200);
    expect(getRes.body.data).not.toHaveProperty("secret");
    expect(JSON.stringify(getRes.body.data ?? {})).not.toContain(
      created.body.data?.secret
    );
  });

  test("listing webhook endpoints for the workspace never includes any secret either", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    await owner.client.post<unknown>(
      `/v1/workspaces/${owner.workspace.id}/webhook-endpoints`,
      {
        url: "https://example.com/webhooks/wire",
        enabledEvents: ["message.created"],
      },
      { cookie: owner.cookie }
    );

    const listRes = await owner.client.get<Record<string, unknown>[]>(
      `/v1/workspaces/${owner.workspace.id}/webhook-endpoints`,
      { cookie: owner.cookie }
    );
    expect(listRes.status).toBe(200);
    for (const endpoint of listRes.body.data ?? []) {
      expect(endpoint).not.toHaveProperty("secret");
    }
  });
});

/**
 * webhook-delivery.worker.ts gates the SSRF check behind
 * `env.NODE_ENV === "production"` (`this.checkSsrf`), so under NODE_ENV=test
 * (this whole suite) assertPublicHost is never actually called on the
 * delivery path, there's no way to exercise it end-to-end through the real
 * HTTP+worker flow in this environment. Testing the pure function directly
 * is still real coverage of the guard's actual logic (DNS-rebinding- and
 * metadata-endpoint-aware host checks), it just can't also prove the
 * worker wires it up, that wiring is this production-only `if` statement,
 * verified by reading the source above, not by a passing test here. Flagged
 * in the plan's Implementation status as a real, found gap: a scenario
 * that boots the worker with NODE_ENV=production to close this is a
 * legitimate follow-up, not done here since it also flips other
 * production-only behavior (e.g. requireEmailVerification) that would
 * need its own fixture path.
 */
describe("webhooks: SSRF guard (assertPublicHost), unit-level", () => {
  test("refuses a hostname that resolves to loopback", async () => {
    await expect(assertPublicHost("127.0.0.1")).rejects.toBeInstanceOf(
      WebhookDeliveryError
    );
  });

  test("refuses the cloud metadata address", async () => {
    await expect(assertPublicHost("169.254.169.254")).rejects.toBeInstanceOf(
      WebhookDeliveryError
    );
  });

  test("refuses a private RFC1918 address", async () => {
    await expect(assertPublicHost("10.0.0.5")).rejects.toBeInstanceOf(
      WebhookDeliveryError
    );
    await expect(assertPublicHost("192.168.1.1")).rejects.toBeInstanceOf(
      WebhookDeliveryError
    );
  });

  test("allows a public address", async () => {
    await expect(assertPublicHost("8.8.8.8")).resolves.toBeUndefined();
  });
});
