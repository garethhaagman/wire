import { test as base } from "@playwright/test";
import type { AuthContext } from "../../../api/e2e/fixtures/auth.fixture.js";
import { withAuthedUser } from "../../../api/e2e/fixtures/auth.fixture.js";
import type { ChannelContext } from "../../../api/e2e/fixtures/channel.fixture.js";
import { withChannel } from "../../../api/e2e/fixtures/channel.fixture.js";
import type { TenancyContext } from "../../../api/e2e/fixtures/tenancy.fixture.js";
import { withWorkspace } from "../../../api/e2e/fixtures/tenancy.fixture.js";

const SESSION_COOKIE_NAME = "better-auth.session_token";

/**
 * Seeds a real org/workspace via apps/api/e2e's own fixtures (direct
 * repository writes, same precondition-vs-behavior-under-test split that
 * phase uses), then authenticates the browser context by setting the
 * session cookie directly, never by driving the login form: the UI under
 * test is whatever the spec is actually exercising, not its own setup.
 */
export const test = base.extend<{
  channelCtx: ChannelContext;
  workspaceCtx: TenancyContext;
}>({
  workspaceCtx: async ({ context, baseURL }, use) => {
    const ctx = await withWorkspace(await withAuthedUser());
    await addSessionCookie(context, baseURL, ctx);
    await use(ctx);
  },
  channelCtx: async ({ context, baseURL }, use) => {
    const ctx = await withChannel(await withWorkspace(await withAuthedUser()));
    await addSessionCookie(context, baseURL, ctx);
    await use(ctx);
  },
});

async function addSessionCookie(
  context: import("@playwright/test").BrowserContext,
  _baseURL: string | undefined,
  ctx: AuthContext
): Promise<void> {
  // Better Auth's session cookie is validated by apps/api
  // (BETTER_AUTH_URL), a different origin (different port) than the web
  // app Playwright navigates (baseURL). The browser only attaches a
  // cookie to requests matching the origin it was set for, so this must
  // target the API's origin, not the page's, or useSession()'s call to
  // apps/api never carries it and every "authenticated" test silently
  // behaves like a logged-out one.
  const apiUrl = new URL(
    process.env.BETTER_AUTH_URL ?? "http://localhost:3001"
  );
  const value = parseCookieValue(ctx.cookie);
  await context.addCookies([
    {
      name: SESSION_COOKIE_NAME,
      value,
      url: apiUrl.origin,
    },
  ]);
}

function parseCookieValue(setCookieFragment: string): string {
  const [pair] = setCookieFragment.split(";");
  const value = pair?.split("=")[1];
  if (!value) {
    throw new Error(
      `Could not parse a cookie value from "${setCookieFragment}".`
    );
  }
  return value;
}

export { expect } from "@playwright/test";
