import type { ReactNode } from "react";
import type { Components, ExtraProps } from "react-markdown";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import { Link } from "react-router-dom";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { resolveDocHref } from "@/lib/doc-links.js";
import { CodeBlock } from "./code-block.js";
import { MermaidDiagram } from "./mermaid-diagram.js";

const REMARK_PLUGINS = [remarkGfm];
const REHYPE_PLUGINS = [rehypeSlug];

const LANGUAGE_CLASS = /^language-(?<name>.+)$/u;

const ASSET_PREFIX = "../../../../";

/** Images under internal-docs/assets, bundled so the site serves them at hashed URLs. */
const DOC_ASSETS = new Map(
  Object.entries(
    import.meta.glob<string>(
      "../../../../internal-docs/assets/*.{gif,jpeg,jpg,png,svg,webp}",
      { eager: true, import: "default", query: "?url" }
    )
  ).map(([file, url]) => [`/${file.slice(ASSET_PREFIX.length)}`, url])
);

/** The text and language of a fenced code block. */
const fencedBlock = (
  node: ExtraProps["node"]
): { language: string; source: string } | undefined => {
  const code = node?.children[0];
  if (code?.type !== "element") {
    return;
  }
  const { className } = code.properties;
  const [text] = code.children;
  if (text?.type !== "text") {
    return;
  }
  const names = Array.isArray(className) ? className : [];
  const language = names
    .map((name) => LANGUAGE_CLASS.exec(String(name))?.groups?.name)
    .find((name) => name !== undefined);
  return { language: language ?? "text", source: text.value };
};

const HeadingAnchor = ({
  id,
}: {
  id: string | undefined;
}): React.JSX.Element | null =>
  id ? (
    <Link
      aria-label="Link to this section"
      className="heading-anchor"
      to={`#${id}`}
    />
  ) : null;

const MarkdownLink = ({
  children,
  href = "",
}: {
  children?: ReactNode;
  href?: string | undefined;
}): React.JSX.Element =>
  href.startsWith("/") || href.startsWith("#") ? (
    <Link to={href}>{children}</Link>
  ) : (
    <a href={href} rel="noopener noreferrer" target="_blank">
      {children}
    </a>
  );

const COMPONENTS: Components = {
  a: ({ children, href }) => (
    <MarkdownLink href={href}>{children}</MarkdownLink>
  ),
  h2: ({ children, id }) => (
    <h2 id={id}>
      {children}
      <HeadingAnchor id={id} />
    </h2>
  ),
  h3: ({ children, id }) => (
    <h3 id={id}>
      {children}
      <HeadingAnchor id={id} />
    </h3>
  ),
  h4: ({ children, id }) => (
    <h4 id={id}>
      {children}
      <HeadingAnchor id={id} />
    </h4>
  ),
  img: ({ alt, src }) => {
    const asset = src ? DOC_ASSETS.get(src) : undefined;
    return (
      // biome-ignore lint/correctness/useImageSize: Markdown images carry no dimensions; prose styles keep them within the column
      <img
        alt={alt ?? ""}
        className={asset ? "rounded-lg" : undefined}
        src={asset ?? src}
      />
    );
  },
  pre: ({ children, node }) => {
    const block = fencedBlock(node);
    if (!block) {
      return <pre>{children}</pre>;
    }
    return block.language === "mermaid" ? (
      <MermaidDiagram source={block.source} />
    ) : (
      <CodeBlock code={block.source.trimEnd()} language={block.language} />
    );
  },
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table>{children}</table>
    </div>
  ),
};

export const Markdown = ({
  pagePath,
  source,
}: {
  pagePath: string;
  source: string;
}): React.JSX.Element => (
  <article className="doc-prose">
    <ReactMarkdown
      components={COMPONENTS}
      rehypePlugins={REHYPE_PLUGINS}
      remarkPlugins={REMARK_PLUGINS}
      urlTransform={(url) => defaultUrlTransform(resolveDocHref(pagePath, url))}
    >
      {source}
    </ReactMarkdown>
  </article>
);
