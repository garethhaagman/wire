import { expect, test } from "../support/fixtures.js";

test.describe("messaging", () => {
  test("sending a message through the composer renders it in the channel", async ({
    page,
    channelCtx,
  }) => {
    await page.goto(`/workspaces/${channelCtx.workspace.id}`);
    await page.getByRole("button", { name: channelCtx.channel.name }).click();

    const marker = `hello from playwright ${Date.now()}`;
    await page.getByRole("textbox", { name: "Message" }).fill(marker);
    await page.getByRole("button", { name: "Send message" }).click();

    await expect(page.getByText(marker)).toBeVisible();
    // The composer clears after a successful send, confirming the
    // optimistic-send path actually completed rather than the text just
    // sitting unsent in the input.
    await expect(page.getByRole("textbox", { name: "Message" })).toHaveValue(
      ""
    );
  });

  test("reacting to a message updates the rendered reaction", async ({
    page,
    channelCtx,
  }) => {
    await page.goto(`/workspaces/${channelCtx.workspace.id}`);
    await page.getByRole("button", { name: channelCtx.channel.name }).click();

    const marker = `react to this ${Date.now()}`;
    await page.getByRole("textbox", { name: "Message" }).fill(marker);
    await page.getByRole("button", { name: "Send message" }).click();
    await expect(page.getByText(marker)).toBeVisible();

    const message = page.locator("div.group", { hasText: marker }).first();
    await message.getByLabel("Add reaction").click();
    await page.getByLabel("React with 👍").click();

    // Phase 1's reactions-threads shard already covers the add-reaction
    // business logic (counts, dedup) at the API level; this confirms the
    // rendered reaction actually shows up on the message after the click,
    // the one thing only a browser test can show.
    await expect(message.getByText("👍")).toBeVisible();
  });
});
