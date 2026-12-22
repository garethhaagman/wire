import { expect, test } from "bun:test";
import { NAV_SECTIONS } from "./src/lib/nav.js";
import { parseApiSpec } from "./src/lib/openapi.js";
import { buildSiteContent } from "./vite-plugin-content.js";

const MARKDOWN_LINK = /^- \[[^\]]+\]\((?<url>[^)]+)\)/gmu;

const content = await buildSiteContent();
const llmsTxt = content.get("llms.txt") ?? "";
const linked = [...llmsTxt.matchAll(MARKDOWN_LINK)].map(
  ({ groups }) => groups?.url ?? ""
);

test("every link in llms.txt is a file the site publishes", () => {
  expect(linked.filter((url) => !content.has(url.slice(1)))).toEqual([]);
});

test("llms.txt links every page, endpoint and changelog record once", async () => {
  const spec = await parseApiSpec(
    content.get("content/internal-docs/api/openapi.yaml") ?? ""
  );
  const expected = [
    "/content/README.md",
    "/content/api.md",
    "/content/changelog.md",
    "/content/internal-docs/api/openapi.yaml",
    ...NAV_SECTIONS.flatMap(({ items }) =>
      items.map(({ path }) => `/content${path}`)
    ),
    ...spec.groups.flatMap(({ operations }) =>
      operations.map(({ id }) => `/content/api/${id}.md`)
    ),
    ...[...content.keys()]
      .filter((file) => file.startsWith("content/plans/"))
      .map((file) => `/${file}`),
  ];
  expect([...linked].sort()).toEqual([...expected].sort());
});

test("an endpoint's Markdown has its fields, examples and errors", () => {
  const page = content.get("content/api/create_channel.md") ?? "";
  expect(page).toStartWith("# Create channel\n\n`POST /v1/workspaces/");
  expect(page).toContain("- `workspaceId` (string, required): In path.");
  expect(page).toContain("  - `memberCount` (number, required)");
  expect(page).toContain('"success": true');
  expect(page).toContain("- 422 `VALIDATION_ERROR`:");
});
