import { parse } from "yaml";
import { z } from "zod";
import type { ChangelogEntry } from "./changelog.js";
import {
  isChangelogRecord,
  RECORD_TYPES,
  recordPagePath,
} from "./changelog.js";

const TEMPLATE = ".claude/skills/change-log/templates/change.yaml";
const FOLDER =
  /^plans\/(?<author>[^/]+)\/(?<day>\d{2})(?<month>\d{2})(?<year>\d{4})-/u;
const HEADING_OR_CODE_BLOCK = /^\s*(?:#{1,6}\s|```|~~~)/mu;
const LINE_BREAK = /\n/gu;
const EM_DASH = String.fromCodePoint(0x20_14);

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

/** Inline Markdown and lists. Nothing that could break out of its section. */
const text = z
  .string()
  .trim()
  .min(1, "must not be empty")
  .refine((value) => !HEADING_OR_CODE_BLOCK.test(value), {
    message: "must not contain a heading or a code block, use design.md",
  })
  .refine((value) => !value.includes(EM_DASH), {
    message: "must not contain an em dash",
  });

const line = text.refine((value) => !value.includes("\n"), {
  message: "must be one line",
});

const hasOneKey = (item: Record<string, unknown>): boolean =>
  Object.values(item).filter((value) => value !== undefined).length === 1;

const recordSchema = z.strictObject({
  title: line,
  date: z.string().date("must be a real date, as YYYY-MM-DD"),
  author: line,
  type: z.enum(RECORD_TYPES),
  description: text,
  implementation: z.array(text).min(1),
  trade_offs: z
    .array(
      z
        .strictObject({ chosen: text.optional(), rejected: text.optional() })
        .refine(hasOneKey, "must have either `chosen` or `rejected`")
    )
    .min(1),
  user_input: z
    .array(
      z
        .strictObject({ note: text.optional(), quote: text.optional() })
        .refine(hasOneKey, "must have either `note` or `quote`")
    )
    .min(1),
  notes: z
    .array(z.strictObject({ title: line, body: text }))
    .min(1)
    .optional(),
});

type ChangelogRecord = z.infer<typeof recordSchema>;

const parseYaml = (file: string, source: string): unknown => {
  try {
    return parse(source);
  } catch (error) {
    throw new Error(`${file} is not valid YAML`, { cause: error });
  }
};

/** Fails on a record that does not follow the template, and names each problem. */
export const parseChangelogRecord = (
  file: string,
  source: string
): ChangelogRecord => {
  const folder = FOLDER.exec(file)?.groups;
  if (!(folder && isChangelogRecord(file))) {
    throw new Error(
      `${file} must be plans/<git-username>/<ddmmyyyy>-<name>/change.yaml`
    );
  }
  const result = recordSchema.safeParse(parseYaml(file, source));
  if (!result.success) {
    const problems = result.error.issues.map(
      ({ message, path }) => `  ${path.join(".") || "record"}: ${message}`
    );
    throw new Error(
      `${file} does not follow ${TEMPLATE}\n${problems.join("\n")}`
    );
  }
  const { author, date } = result.data;
  if (date !== `${folder.year}-${folder.month}-${folder.day}`) {
    throw new Error(`${file} has the date ${date}, but its folder does not`);
  }
  if (author !== folder.author) {
    throw new Error(
      `${file} has the author ${author}, but its folder does not`
    );
  }
  return result.data;
};

export const toChangelogEntry = (
  file: string,
  { author, date, description, title, type }: ChangelogRecord,
  design: string | undefined
): ChangelogEntry => ({
  author,
  date,
  ...(design === undefined ? {} : { design: `/${design}` }),
  path: recordPagePath(file),
  summary: description,
  title,
  type,
});

const bullet = (value: string): string =>
  `- ${value.replace(LINE_BREAK, "\n  ")}`;

const blockquote = (value: string): string =>
  `> "${value.replace(LINE_BREAK, "\n> ")}"`;

/** The record as a page. Its headings come from here, never from the author. */
export const recordMarkdown = (
  record: ChangelogRecord,
  hasDesign: boolean
): string => {
  const sections = [
    `# ${record.title}`,
    `**Date:** ${DATE_FORMAT.format(new Date(record.date))}  \n**Author:** ${record.author}  \n**Type:** ${record.type}`,
    "## Description of change",
    record.description,
    ...(hasDesign ? ["Read the [full design](design.md)."] : []),
    "## Implementation details",
    record.implementation.map(bullet).join("\n"),
    "## Trade-offs",
    record.trade_offs
      .map(({ chosen, rejected }) =>
        bullet(
          chosen === undefined
            ? `**Rejected:** ${rejected}`
            : `**Chosen:** ${chosen}`
        )
      )
      .join("\n"),
    ...(record.notes ?? []).flatMap(({ body, title }) => [`## ${title}`, body]),
    "## User input",
    ...record.user_input.map(({ note, quote }) =>
      quote === undefined ? (note ?? "") : blockquote(quote)
    ),
  ];
  return `${sections.join("\n\n")}\n`;
};
