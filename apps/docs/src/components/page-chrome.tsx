import { Button, useIcon } from "@wire/ui";
import { Link } from "react-router-dom";
import type { AdjacentPages, NavItem } from "@/lib/nav.js";
import { CopyButton } from "./copy-button.js";

/** The row above a page's title: where it sits, and ways to take it elsewhere. */
export const PageTopBar = ({
  markdown,
  markdownUrl,
  trail,
}: {
  /** The page as Markdown, for the copy button. */
  markdown: string;
  markdownUrl: string;
  /** The page's parents, outermost first. Those with a path are links. */
  trail: { label: string; path?: string }[];
}): React.JSX.Element => (
  <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <nav aria-label="Breadcrumb">
      <ol className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
        {trail.map(({ label, path }, index) => (
          <li className="flex items-center gap-2" key={label}>
            {index > 0 ? <span aria-hidden>/</span> : null}
            {path ? (
              <Link className="hover:text-foreground" to={path}>
                {label}
              </Link>
            ) : (
              <span>{label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
    <div className="flex items-center gap-2">
      <CopyButton label="Copy page" text={markdown} variant="outline" />
      <Button
        asChild
        className="text-muted-foreground h-7 px-2"
        size="sm"
        variant="ghost"
      >
        <a href={markdownUrl}>View as Markdown</a>
      </Button>
    </div>
  </div>
);

const AdjacentLink = ({
  direction,
  page,
}: {
  direction: "next" | "previous";
  page: NavItem;
}): React.JSX.Element => {
  const Icon = useIcon();
  const isNext = direction === "next";
  return (
    <Link
      className={`border-border hover:bg-accent focus-visible:ring-ring flex flex-col gap-1 rounded-lg border px-4 py-3 focus-visible:ring-2 focus-visible:outline-none ${isNext ? "items-end text-right sm:col-start-2" : "items-start"}`}
      rel={isNext ? "next" : "prev"}
      to={page.path}
    >
      <span className="text-muted-foreground flex items-center gap-1 text-xs">
        {isNext ? null : <Icon className="size-3" name="chevron-left" />}
        {isNext ? "Next" : "Previous"}
        {isNext ? <Icon className="size-3" name="chevron-right" /> : null}
      </span>
      <span className="text-sm font-medium">{page.label}</span>
    </Link>
  );
};

/** The end of a page: the pages either side of it, and the index for agents. */
export const PageFooter = ({
  next,
  previous,
}: Partial<AdjacentPages>): React.JSX.Element => (
  <footer className="mt-16">
    {next || previous ? (
      <nav aria-label="Nearby pages" className="grid gap-3 sm:grid-cols-2">
        {previous ? (
          <AdjacentLink direction="previous" page={previous} />
        ) : null}
        {next ? <AdjacentLink direction="next" page={next} /> : null}
      </nav>
    ) : null}
    <p className="border-border text-muted-foreground mt-8 border-t pt-4 text-xs">
      Agents can find every page as Markdown in{" "}
      <a
        className="hover:text-foreground underline underline-offset-4"
        href="/llms.txt"
      >
        llms.txt
      </a>
      .
    </p>
  </footer>
);
