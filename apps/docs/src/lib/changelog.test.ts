import { describe, expect, test } from "bun:test";
import {
  filterChangelog,
  groupByMonth,
  newestFirst,
  parseChangelogEntry,
} from "./changelog.js";

const record = (title: string): string => `# ${title}

**Date:** 27 November 2026
**Author:** sam
**Type:** architectural-decision

## Description of change

Requests are logged. See [the docs](../x.md).

## Implementation details

- api
`;

const entryFor = (folder: string, title: string) =>
  parseChangelogEntry(`plans/sam/${folder}/change.md`, record(title));

describe("parseChangelogEntry", () => {
  test("takes the date from the folder and only the description as summary", () => {
    expect(entryFor("27112026-logging", "Request logging")).toEqual({
      author: "sam",
      date: "2026-11-27",
      path: "/plans/sam/27112026-logging/change.md",
      summary: "Requests are logged. See [the docs](../x.md).",
      title: "Request logging",
      type: "Architecture",
    });
  });

  test("names a record that does not follow the template", () => {
    expect(() =>
      parseChangelogEntry("plans/sam/27112026-x/change.md", "# Title only")
    ).toThrow("plans/sam/27112026-x/change.md");
  });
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
