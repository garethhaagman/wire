import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { resolveDocHref } from "./doc-links.js";
import {
  adjacentPages,
  filterNavSections,
  findNavItem,
  NAV_SECTIONS,
} from "./nav.js";

const REPO_ROOT = resolve(import.meta.dir, "../../../..");
const MARKDOWN_LINK = /\]\((?<href>[^)\s]+)\)/gu;
const FENCED_CODE = /^```[\s\S]*?^```/gmu;

const internalDocs = readdirSync(resolve(REPO_ROOT, "internal-docs"), {
  recursive: true,
})
  .map((file) => `/internal-docs/${String(file)}`)
  .filter((path) => path.endsWith(".md"));

const RECORD_FILE = /\/change\.yaml$/u;
const RECORD_PAGE = /\/change\.md$/u;

const changelogFiles = readdirSync(resolve(REPO_ROOT, "plans"), {
  recursive: true,
})
  .map((file) => `/plans/${String(file)}`)
  .filter((path) => RECORD_FILE.test(path) || path.endsWith("/design.md"));

/** Records are YAML in the repo and pages at `change.md` on the site. */
const existsInRepo = (path: string): boolean =>
  existsSync(resolve(REPO_ROOT, `.${path}`)) ||
  (RECORD_PAGE.test(path) &&
    existsSync(
      resolve(REPO_ROOT, `.${path.replace(RECORD_PAGE, "/change.yaml")}`)
    ));

describe("nav", () => {
  test("lists every internal-docs page exactly once", () => {
    const paths = NAV_SECTIONS.flatMap(({ items }) =>
      items.map(({ path }) => path)
    );
    expect([...paths].sort()).toEqual([...internalDocs].sort());
  });

  test("filters by page label and by section title", () => {
    expect(filterNavSections("threat").flatMap(({ items }) => items)).toEqual([
      {
        label: "Threat model",
        path: "/internal-docs/security-compliance/threat-model.md",
      },
    ]);
    expect(filterNavSections("mcp")[0]?.items.length).toBe(4);
    expect(filterNavSections("no such page")).toEqual([]);
  });
});

test("pages link to the ones before and after them", () => {
  const [first, second] = NAV_SECTIONS[0]?.items ?? [];
  expect(adjacentPages("/")).toEqual({ next: first, previous: undefined });
  expect(adjacentPages(first?.path ?? "").next).toEqual(second);
  expect(adjacentPages("/missing")).toEqual({
    next: undefined,
    previous: undefined,
  });
});

describe("doc links", () => {
  test("resolves relative links against the page they are on", () => {
    expect(
      resolveDocHref("/internal-docs/api/README.md", "./errors.md#codes")
    ).toBe("/internal-docs/api/errors.md#codes");
    expect(resolveDocHref("/", "internal-docs/ui/")).toBe(
      "/internal-docs/ui/README.md"
    );
    expect(
      resolveDocHref("/internal-docs/ui/README.md", "../../README.md")
    ).toBe("/");
  });

  test("sends the spec to the API reference and unpublished files to GitHub", () => {
    expect(resolveDocHref("/internal-docs/api/README.md", "openapi.yaml")).toBe(
      "/api"
    );
    expect(resolveDocHref("/", "apps/api/src/main.ts")).toBe(
      "https://github.com/garethhaagman/wire/blob/main/apps/api/src/main.ts"
    );
  });

  test("leaves external and same-page links alone", () => {
    expect(resolveDocHref("/", "https://bun.sh")).toBe("https://bun.sh");
    expect(resolveDocHref("/", "#setup")).toBe("#setup");
  });

  test("every in-app link in the docs points at a page that exists", () => {
    const broken: string[] = [];
    for (const file of ["/", ...internalDocs, ...changelogFiles]) {
      const page = file.replace(RECORD_FILE, "/change.md");
      const source = readFileSync(
        resolve(REPO_ROOT, file === "/" ? "README.md" : `.${file}`),
        "utf8"
      ).replace(FENCED_CODE, "");
      for (const { groups } of source.matchAll(MARKDOWN_LINK)) {
        const target = resolveDocHref(page, groups?.href ?? "");
        const [path = ""] = target.split("#");
        const isInApp = path.startsWith("/") && path !== "/api";
        const isPublished = findNavItem(path) ?? existsInRepo(path);
        if (isInApp && !isPublished) {
          broken.push(`${page} -> ${groups?.href}`);
        }
      }
    }
    expect(broken).toEqual([]);
  });

  test("the published spec exists where the app fetches it", () => {
    expect(
      existsSync(resolve(REPO_ROOT, "internal-docs/api/openapi.yaml"))
    ).toBe(true);
  });
});
