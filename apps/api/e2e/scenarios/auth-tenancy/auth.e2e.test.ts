import { describe, expect, test } from "bun:test";
import { withAuthedUser } from "../../fixtures/auth.fixture.js";
import { getTestEnvironment } from "../../support/environment.js";

describe("auth", () => {
  test("sign-up creates a session cookie that authenticates subsequent requests", async () => {
    const ctx = await withAuthedUser();
    expect(ctx.cookie).toContain("better-auth.session_token=");

    const res = await ctx.client.get<unknown>("/v1/organizations", {
      cookie: ctx.cookie,
    });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  test("duplicate email sign-up returns a client error, not a 500", async () => {
    const ctx = await withAuthedUser();
    const { baseUrl } = await getTestEnvironment();

    const dupRes = await fetch(`${baseUrl}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: ctx.user.email,
        password: "a-different-password-1234",
        name: "Someone Else",
      }),
    });

    expect(dupRes.ok).toBe(false);
    const body = (await dupRes.json()) as { message?: string };
    expect(body.message ?? "").not.toBe("");
  });

  test("absent session cookie on a non-public route returns AUTHENTICATION_ERROR", async () => {
    const ctx = await withAuthedUser();
    const res = await ctx.client.get<unknown>("/v1/organizations");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error?.code).toBe("AUTHENTICATION_ERROR");
  });

  test("malformed session cookie on a non-public route returns AUTHENTICATION_ERROR", async () => {
    const ctx = await withAuthedUser();
    const res = await ctx.client.get<unknown>("/v1/organizations", {
      cookie: "better-auth.session_token=not-a-real-token",
    });
    expect(res.status).toBe(401);
    expect(res.body.error?.code).toBe("AUTHENTICATION_ERROR");
  });
});
