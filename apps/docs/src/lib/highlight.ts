import type { HighlighterCore, LanguageInput } from "shiki/core";

const THEMES = { dark: "github-dark-default", light: "github-light-default" };

/** One loader per language, so a page only downloads the grammars it shows. */
const LANGUAGES: Record<string, LanguageInput> = {
  bash: () => import("shiki/langs/bash.mjs"),
  http: () => import("shiki/langs/http.mjs"),
  json: () => import("shiki/langs/json.mjs"),
  sh: () => import("shiki/langs/bash.mjs"),
  sql: () => import("shiki/langs/sql.mjs"),
  ts: () => import("shiki/langs/typescript.mjs"),
  typescript: () => import("shiki/langs/typescript.mjs"),
  yaml: () => import("shiki/langs/yaml.mjs"),
};

export interface CodeToken {
  content: string;
  /** Position in the source, which also makes a stable React key. */
  offset: number;
  /** A light and a dark color as CSS variables. globals.css picks one. */
  style: Record<string, string>;
}

export const canHighlight = (language: string): boolean =>
  language in LANGUAGES;

const createHighlighter = async (): Promise<HighlighterCore> => {
  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }] =
    await Promise.all([
      import("shiki/core"),
      import("shiki/engine/javascript"),
    ]);
  return createHighlighterCore({
    engine: createJavaScriptRegexEngine(),
    langs: [],
    themes: [
      import("shiki/themes/github-light-default.mjs"),
      import("shiki/themes/github-dark-default.mjs"),
    ],
  });
};

let highlighter: Promise<HighlighterCore> | undefined;

/** Splits code into colored tokens. Joined back together they equal `code`. */
export const highlight = async (
  code: string,
  language: string
): Promise<CodeToken[]> => {
  const grammar = LANGUAGES[language];
  if (!grammar) {
    return [{ content: code, offset: 0, style: {} }];
  }
  highlighter ??= createHighlighter();
  const shiki = await highlighter;
  await shiki.loadLanguage(grammar);
  const { tokens: lines } = shiki.codeToTokens(code, {
    defaultColor: false,
    lang: language,
    themes: THEMES,
  });

  const tokens: CodeToken[] = [];
  let offset = 0;
  const push = (content: string, style: Record<string, string>): void => {
    tokens.push({ content, offset, style });
    offset += content.length;
  };
  for (const [index, line] of lines.entries()) {
    if (index > 0) {
      push("\n", {});
    }
    for (const token of line) {
      push(token.content, token.htmlStyle ?? {});
    }
  }
  return tokens;
};
