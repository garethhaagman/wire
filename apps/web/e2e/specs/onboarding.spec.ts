import { expect, test } from "../support/fixtures.js";

const LOGIN_URL_PATTERN = /\/login/u;

test.describe("onboarding", () => {
  test("a seeded, authenticated session lands in the workspace shell with its #general channel visible", async ({
    page,
    workspaceCtx,
  }) => {
    await page.goto(`/workspaces/${workspaceCtx.workspace.id}`);

    await expect(page.getByRole("button", { name: "general" })).toBeVisible();
  });

  test("an unauthenticated visitor to a workspace route is redirected to login", async ({
    page,
    workspaceCtx,
  }) => {
    // Fresh, cookie-less context: workspaceCtx only seeds data, this test
    // deliberately clears the cookie the fixture just set to assert the
    // logged-out path.
    await page.context().clearCookies();
    await page.goto(`/workspaces/${workspaceCtx.workspace.id}`);
    await expect(page).toHaveURL(LOGIN_URL_PATTERN);
  });
});
