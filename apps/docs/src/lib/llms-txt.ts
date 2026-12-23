import { API_MARKDOWN_URL, operationMarkdownUrl } from "./api-markdown.js";
import type { ChangelogEntry } from "./changelog.js";
import { CHANGELOG_MARKDOWN_URL } from "./changelog.js";
import { contentUrlFor } from "./content-url.js";
import { summaryOf, titleOf } from "./markdown-text.js";
import type { NavItem } from "./nav.js";
import { HOME_ITEM, NAV_SECTIONS } from "./nav.js";
import type { ApiSpec } from "./openapi.js";

const INTRO = `# Wire docs

> Internal documentation, HTTP API reference and changelog for Wire, an API-first, AI-native team messaging platform.

Every link below is a Markdown file, except the OpenAPI spec, which is YAML.`;

const link = (title: string, url: string, description: string): string =>
  `- [${title}](${url})${description ? `: ${description}` : ""}`;

const section = (title: string, links: string[]): string =>
  `## ${title}\n\n${links.join("\n")}`;

/**
 * The site's index for agents, in the llmstxt.org format. The site itself needs
 * JavaScript, so this links to each page's Markdown and not to the page.
 */
export const buildLlmsTxt = ({
  changelog,
  readPage,
  spec,
}: {
  changelog: ChangelogEntry[];
  readPage: (pagePath: string) => string;
  spec: ApiSpec;
}): string => {
  const pageLink = ({ label, path }: NavItem): string => {
    const source = readPage(path);
    return link(
      titleOf(source) ?? label,
      contentUrlFor(path),
      summaryOf(source)
    );
  };
  const blocks = [
    INTRO,
    section("Start here", [
      pageLink(HOME_ITEM),
      link(
        "API overview",
        API_MARKDOWN_URL,
        "Base URL, authentication, response shape and a link to every endpoint."
      ),
      link(
        "Changelog",
        CHANGELOG_MARKDOWN_URL,
        "What changed and when, newest first, on one page."
      ),
      link(
        "OpenAPI spec",
        "/content/internal-docs/api/openapi.yaml",
        "The full HTTP API contract in one file."
      ),
    ]),
    ...NAV_SECTIONS.map(({ items, title }) =>
      section(title, items.map(pageLink))
    ),
    ...spec.groups.map(({ operations, tag }) =>
      section(
        `API reference: ${tag}`,
        operations.map(({ id, method, path, summary, title }) =>
          link(
            title,
            operationMarkdownUrl(id),
            `\`${method.toUpperCase()} ${path}\`${summary ? `. ${summary}` : ""}`
          )
        )
      )
    ),
    section(
      "Changelog",
      changelog.flatMap(({ date, design, path, summary, title }) => [
        link(title, contentUrlFor(path), `${date}. ${summaryOf(summary)}`),
        ...(design
          ? [link(`${title}: design`, contentUrlFor(design), "The full plan.")]
          : []),
      ])
    ),
  ];
  return `${blocks.join("\n\n")}\n`;
};
