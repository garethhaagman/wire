import { contentUrlFor } from "./content-url.js";
import { titleOf } from "./markdown-text.js";

/** One record from the repo's change log, written by the change-log skill. */
export interface ChangelogEntry {
  author: string;
  /** `YYYY-MM-DD`. */
  date: string;
  /** Also the record's path in the repo. */
  path: string;
  /** Markdown. */
  summary: string;
  title: string;
  type: string;
}

export interface ChangelogMonth {
  entries: ChangelogEntry[];
  id: string;
  label: string;
}

const RECORD_FILE =
  /^plans\/(?<author>[^/]+)\/(?<day>\d{2})(?<month>\d{2})(?<year>\d{4})-[^/]+\/change\.md$/u;
const TYPE = /^\*\*Type:\*\* (?<type>.+)$/mu;
const DESCRIPTION =
  /^## Description of change\n(?<description>[\s\S]*?)(?=^## |(?![\s\S]))/mu;

const TYPE_LABELS: Record<string, string> = {
  "architectural-decision": "Architecture",
  bugfix: "Bug fix",
  feature: "Feature",
};

const MONTH_FORMAT = new Intl.DateTimeFormat("en", {
  month: "long",
  timeZone: "UTC",
  year: "numeric",
});
const DAY_FORMAT = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export const isChangelogRecord = (file: string): boolean =>
  RECORD_FILE.test(file);

/** Fails on a record that does not follow the template, so the build names it. */
export const parseChangelogEntry = (
  file: string,
  source: string
): ChangelogEntry => {
  const name = RECORD_FILE.exec(file)?.groups;
  const title = titleOf(source);
  const summary = DESCRIPTION.exec(source)?.groups?.description?.trim();
  if (!(name && title && summary)) {
    throw new Error(
      `${file} does not follow .claude/skills/change-log/templates/change.md`
    );
  }
  const type = TYPE.exec(source)?.groups?.type?.trim() ?? "";
  return {
    author: name.author ?? "",
    date: `${name.year}-${name.month}-${name.day}`,
    path: `/${file}`,
    summary,
    title,
    type: TYPE_LABELS[type] ?? type,
  };
};

export const newestFirst = (entries: ChangelogEntry[]): ChangelogEntry[] =>
  [...entries].sort(
    (a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title)
  );

export const formatEntryDate = (date: string): string =>
  DAY_FORMAT.format(new Date(date));

/** The id of an entry's heading on the changelog page. */
export const entryAnchor = ({ path }: ChangelogEntry): string =>
  path.split("/").at(-2) ?? path;

/** Groups entries that are already newest first. */
export const groupByMonth = (entries: ChangelogEntry[]): ChangelogMonth[] => {
  const months = new Map<string, ChangelogMonth>();
  for (const entry of entries) {
    const id = entry.date.slice(0, 7);
    const month = months.get(id) ?? {
      entries: [],
      id,
      label: MONTH_FORMAT.format(new Date(entry.date)),
    };
    month.entries.push(entry);
    months.set(id, month);
  }
  return [...months.values()];
};

export const filterChangelog = (
  entries: ChangelogEntry[],
  query: string
): ChangelogEntry[] => {
  const needle = query.trim().toLowerCase();
  return entries.filter(({ summary, title }) =>
    `${title} ${summary}`.toLowerCase().includes(needle)
  );
};

export const CHANGELOG_MARKDOWN_URL = "/content/changelog.md";

export const changelogMarkdown = (entries: ChangelogEntry[]): string => {
  const records = entries.map(
    ({ date, path, summary, title }) =>
      `## ${date}: ${title}\n\n${summary}\n\n[Full record](${contentUrlFor(path)})`
  );
  return `${["# Changelog", ...records].join("\n\n")}\n`;
};
