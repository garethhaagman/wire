import type { ReactNode } from "react";
import type { Components, ExtraProps } from "react-markdown";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import { Link } from "react-router-dom";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { resolveDocHref } from "@/lib/doc-links.js";
import { MermaidDiagram } from "./mermaid-diagram.js";

const REMARK_PLUGINS = [remarkGfm];
const REHYPE_PLUGINS = [rehypeSlug];

/** The diagram source when a fenced block is ```mermaid, otherwise undefined. */
const mermaidSource = (node: ExtraProps["node"]): string | undefined => {
  const code = node?.children[0];
  if (code?.type !== "element") {
    return;
  }
  const { className } = code.properties;
  const [text] = code.children;
  return Array.isArray(className) &&
    className.includes("language-mermaid") &&
    text?.type === "text"
    ? text.value
    : undefined;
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
    >
      #
    </Link>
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
  pre: ({ children, node }) => {
    const source = mermaidSource(node);
    return source ? <MermaidDiagram source={source} /> : <pre>{children}</pre>;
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
