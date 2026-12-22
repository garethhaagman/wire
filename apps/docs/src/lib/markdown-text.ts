const FENCED_CODE = /^```[\s\S]*?^```/gmu;
const BLANK_LINE = /\n\s*\n/u;
const TITLE = /^# (?<title>.+)$/mu;
const NOT_PROSE = /^(?:[#>|<!-]|\*(?!\*)|\d+\.|\[!)/u;
const LINK = /!?\[(?<text>[^\]]*)\]\([^)]*\)/gu;
const EMPHASIS = /\*\*|`/gu;
const FIRST_SENTENCE = /^.+?[.!?](?=\s|$)/u;

const toPlainText = (markdown: string): string =>
  markdown
    .replace(LINK, "$<text>")
    .replace(EMPHASIS, "")
    .replace(/\s+/gu, " ")
    .trim();

/** The text of a page's `# Title`. */
export const titleOf = (markdown: string): string | undefined => {
  const title = TITLE.exec(markdown.replace(FENCED_CODE, ""))?.groups?.title;
  return title === undefined ? undefined : toPlainText(title);
};

/** The page below its `# Title`, for layouts that draw the title themselves. */
export const bodyOf = (markdown: string): string =>
  markdown.replace(TITLE, "").trimStart();

/** The first sentence of the first paragraph, as plain text. */
export const summaryOf = (markdown: string): string => {
  const paragraph = markdown
    .replace(FENCED_CODE, "")
    .split(BLANK_LINE)
    .map((block) => block.trim())
    .find((block) => block !== "" && !NOT_PROSE.test(block));
  const text = toPlainText(paragraph ?? "");
  return FIRST_SENTENCE.exec(text)?.[0] ?? text;
};
