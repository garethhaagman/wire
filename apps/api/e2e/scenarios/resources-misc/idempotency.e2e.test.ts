import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { withWorkspace } from "../../fixtures/tenancy.fixture.js";
import { getTestEnvironment } from "../../support/environment.js";

describe("idempotency", () => {
  test("a retried POST with the same Idempotency-Key replays the original response, not a second resource", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const key = `e2e-idem-${Date.now()}`;

    const first = await owner.client.post<{ id: string }>(
      "/v1/workspaces",
      { name: "idempotent workspace", dataRegion: "us", orgId: owner.org.id },
      { cookie: owner.cookie, headers: { "Idempotency-Key": key } }
    );
    expect(first.status).toBe(201);
    const firstId = first.body.data?.id;

    const second = await owner.client.post<{ id: string }>(
      "/v1/workspaces",
      { name: "idempotent workspace", dataRegion: "us", orgId: owner.org.id },
      { cookie: owner.cookie, headers: { "Idempotency-Key": key } }
    );
    expect(second.status).toBe(201);
    expect(second.body.data?.id).toBe(firstId as string);

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{ count: string }>(
      "select count(*)::int as count from workspaces where org_id = $1 and name = $2",
      [owner.org.id, "idempotent workspace"]
    );
    expect(Number(rows[0]?.count)).toBe(1);
  });

  test("two concurrent requests with the same Idempotency-Key: one executes, the other gets 409 (never two resources)", async () => {
    const owner = await withWorkspace(await withAuthedUser());
    const key = `e2e-idem-concurrent-${Date.now()}`;

    const [a, b] = await Promise.all([
      owner.client.post<{ id: string }>(
        "/v1/workspaces",
        {
          name: "concurrent idem workspace",
          dataRegion: "us",
          orgId: owner.org.id,
        },
        { cookie: owner.cookie, headers: { "Idempotency-Key": key } }
      ),
      owner.client.post<unknown>(
        "/v1/workspaces",
        {
          name: "concurrent idem workspace",
          dataRegion: "us",
          orgId: owner.org.id,
        },
        { cookie: owner.cookie, headers: { "Idempotency-Key": key } }
      ),
    ]);
    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual([201, 409]);

    const env = await getTestEnvironment();
    const { rows } = await env.db.query<{ count: string }>(
      "select count(*)::int as count from workspaces where org_id = $1 and name = $2",
      [owner.org.id, "concurrent idem workspace"]
    );
    expect(Number(rows[0]?.count)).toBe(1);
  });

  test("a different Idempotency-Key creates a genuinely new resource, keys are not a global cache", async () => {
    const owner = await withWorkspace(await withAuthedUser());

    const first = await owner.client.post<{ id: string }>(
      "/v1/workspaces",
      { name: "ws one", dataRegion: "us", orgId: owner.org.id },
      {
        cookie: owner.cookie,
        headers: { "Idempotency-Key": `key-a-${Date.now()}` },
      }
    );
    const second = await owner.client.post<{ id: string }>(
      "/v1/workspaces",
      { name: "ws two", dataRegion: "us", orgId: owner.org.id },
      {
        cookie: owner.cookie,
        headers: { "Idempotency-Key": `key-b-${Date.now()}` },
      }
    );
    expect(first.body.data?.id).not.toBe(second.body.data?.id);
  });
});
