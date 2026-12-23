import { contentUrlFor } from "./content-url.js";

/** One record from the repo's change log, written by the change-log skill. */
export interface ChangelogEntry {
  author: string;
  /** `YYYY-MM-DD`. */
  date: string;
  /** The page of the longer plan, when there is one. */
  design?: string;
  path: string;
  /** Markdown. */
  summary: string;
  title: string;
  type: (typeof RECORD_TYPES)[number];
}

interface ChangelogMonth {
  entries: ChangelogEntry[];
  id: string;
  label: string;
}

const RECORD_FILE = /^plans\/[^/]+\/\d{8}-[^/]+\/change\.yaml$/u;
const DESIGN_FILE = /^plans\/[^/]+\/\d{8}-[^/]+\/design\.md$/u;
const YAML_EXTENSION = /\.yaml$/u;

export const RECORD_TYPES = ["architectural-decision", "feature"] as const;

const TYPE_LABELS: Record<ChangelogEntry["type"], string> = {
  "architectural-decision": "Architecture",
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

/** A longer plan that sits beside its record. */
export const isChangelogDesign = (file: string): boolean =>
  DESIGN_FILE.test(file);

/** Records are YAML in the repo and Markdown on the site. */
export const recordPagePath = (file: string): string =>
  `/${file.replace(YAML_EXTENSION, ".md")}`;

export const entryTypeLabel = ({ type }: ChangelogEntry): string =>
  TYPE_LABELS[type];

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
