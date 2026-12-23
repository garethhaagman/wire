import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { bodyOf, summaryOf } from "@/lib/markdown-text.js";
import type { AdjacentPages } from "@/lib/nav.js";
import { setPageMeta } from "@/lib/page-meta.js";
import { PageFooter, PageTopBar } from "./page-chrome.js";
import { TableOfContents } from "./table-of-contents.js";

/**
 * The one layout every page uses, so the title, text and side column stay in
 * the same place from page to page. The side column lists the page's sections
 * unless the page has something of its own to put there.
 */
export const PageLayout = ({
  badge,
  children,
  description,
  headerExtra,
  markdown,
  markdownUrl,
  next,
  previous,
  side,
  title,
  trail,
}: Partial<AdjacentPages> & {
  /** Sits beside the title. */
  badge?: ReactNode;
  children: ReactNode;
  description?: string | undefined;
  /** Sits under the title, across both columns. */
  headerExtra?: ReactNode;
  /** The page as Markdown, for the copy button. */
  markdown: string;
  markdownUrl: string;
  side?: ReactNode;
  title: string;
  /** The page's parents, outermost first. Those with a path are links. */
  trail: { label: string; path?: string }[];
}): React.JSX.Element => {
  const contentRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const summary = description || summaryOf(bodyOf(markdown)) || title;

  useEffect(() => {
    setPageMeta({ description: summary, path: pathname, title });
  }, [pathname, summary, title]);
  return (
    <div className="mx-auto w-full max-w-3xl xl:max-w-none">
      <PageTopBar markdown={markdown} markdownUrl={markdownUrl} trail={trail} />
      <header className="mb-8">
        <div className="flex items-center gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {badge}
        </div>
        {description ? (
          <p className="text-muted-foreground mt-3 text-[0.9375rem]">
            {description}
          </p>
        ) : null}
        {headerExtra ? <div className="mt-5">{headerExtra}</div> : null}
      </header>
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0" ref={contentRef}>
          {children}
        </div>
        <div className="min-w-0 xl:sticky xl:top-32 xl:max-h-[calc(100dvh-10rem)] xl:self-start xl:overflow-y-auto">
          {side ?? <TableOfContents contentRef={contentRef} />}
        </div>
      </div>
      <PageFooter next={next} previous={previous} />
    </div>
  );
};
