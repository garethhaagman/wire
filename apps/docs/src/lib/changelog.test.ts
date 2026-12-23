import { describe, expect, test } from "bun:test";
import { filterChangelog, groupByMonth, newestFirst } from "./changelog.js";
import {
  parseChangelogRecord,
  recordMarkdown,
  toChangelogEntry,
} from "./changelog-record.js";

const record = (title: string, date = "2026-11-27"): string => `title: ${title}
date: ${date}
author: sam
type: architectural-decision
description: Requests are logged. See [the docs](../x.md).
implementation:
  - "\`apps/api\`, adds the logger"
trade_offs:
  - chosen: One interceptor for every route
  - rejected: Logging in each handler
user_input:
  - note: The user asked for logs.
  - quote: log everything
`;

const FOLDER_DATE = /^(?<day>\d{2})(?<month>\d{2})(?<year>\d{4})/u;

const entryFor = (folder: string, title: string) => {
  const file = `plans/sam/${folder}/change.yaml`;
  const { day, month, year } = FOLDER_DATE.exec(folder)?.groups ?? {};
  return toChangelogEntry(
    file,
    parseChangelogRecord(file, record(title, `${year}-${month}-${day}`)),
    undefined
  );
};

describe("parseChangelogRecord", () => {
  test("takes the page path from the file and only the description as summary", () => {
    expect(entryFor("27112026-logging", "Request logging")).toEqual({
      author: "sam",
      date: "2026-11-27",
      path: "/plans/sam/27112026-logging/change.md",
      summary: "Requests are logged. See [the docs](../x.md).",
      title: "Request logging",
      type: "architectural-decision",
    });
  });

  test("names each problem in a record that does not follow the template", () => {
    expect(() =>
      parseChangelogRecord("plans/sam/27112026-x/change.yaml", "title: Only")
    ).toThrow("plans/sam/27112026-x/change.yaml does not follow");
    expect(() =>
      parseChangelogRecord("plans/sam/27112026-x/change.yaml", record("X"))
    ).not.toThrow();
  });

  test("rejects a date or author that does not match the folder", () => {
    expect(() =>
      parseChangelogRecord("plans/sam/28112026-x/change.yaml", record("X"))
    ).toThrow("its folder does not");
    expect(() =>
      parseChangelogRecord("plans/kim/27112026-x/change.yaml", record("X"))
    ).toThrow("its folder does not");
  });

  test("rejects headings, which belong in design.md", () => {
    const source = record("X").replace(
      "description: Requests are logged.",
      "description: |-\n  ## Heading\n  Requests are logged."
    );
    expect(() =>
      parseChangelogRecord("plans/sam/27112026-x/change.yaml", source)
    ).toThrow("description: must not contain a heading");
  });
});

test("renders the record as a page with fixed headings", () => {
  const file = "plans/sam/27112026-x/change.yaml";
  const page = recordMarkdown(parseChangelogRecord(file, record("X")), true);
  expect(page).toContain("# X\n");
  expect(page).toContain("Read the [full design](design.md).");
  expect(page).toContain("- **Chosen:** One interceptor for every route");
  expect(page).toContain("- **Rejected:** Logging in each handler");
  expect(page).toContain('> "log everything"');
});

test("orders by date across months and groups by month", () => {
  const entries = newestFirst([
    entryFor("30112026-b", "B"),
    entryFor("01122026-c", "C"),
    entryFor("26112026-a", "A"),
  ]);
  expect(
    groupByMonth(entries).map(({ entries: inMonth, label }) => [
      label,
      inMonth.map(({ title }) => title),
    ])
  ).toEqual([
    ["December 2026", ["C"]],
    ["November 2026", ["B", "A"]],
  ]);
  expect(filterChangelog(entries, "c").length).toBe(3);
  expect(filterChangelog(entries, "nothing")).toEqual([]);
});
