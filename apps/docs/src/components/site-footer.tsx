import { BrandMark, useIcon } from "@wire/ui";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { API_MARKDOWN_URL } from "@/lib/api-markdown.js";
import { REPO_URL } from "@/lib/doc-links.js";
import { HOME_ITEM, NAV_SECTIONS } from "@/lib/nav.js";

const LINK_CLASS =
  "text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm";

const FooterLink = ({
  children,
  to,
}: {
  children: ReactNode;
  to: string;
}): React.JSX.Element => (
  <li>
    <Link className={LINK_CLASS} to={to}>
      {children}
    </Link>
  </li>
);

/** Files the app does not route, such as raw Markdown, YAML and other sites. */
const FileLink = ({
  children,
  href,
}: {
  children: ReactNode;
  href: string;
}): React.JSX.Element => {
  const Icon = useIcon();
  return (
    <li>
      <a
        className={LINK_CLASS}
        href={href}
        rel="noopener noreferrer"
        target="_blank"
      >
        {children}
        <Icon className="size-3" name="external-link" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </li>
  );
};

const FooterColumn = ({
  children,
  className,
  title,
}: {
  children: ReactNode;
  className?: string;
  title: string;
}): React.JSX.Element => (
  <div>
    <h2 className="text-foreground mb-3 text-sm font-medium">{title}</h2>
    <ul className={className ?? "flex flex-col gap-2"}>{children}</ul>
  </div>
);

/** The end of every page: the logo and a link to each part of the site. */
export const SiteFooter = (): React.JSX.Element => (
  <footer className="border-border border-t px-4 pt-10 pb-8 sm:px-6">
    <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-3">
        <Link aria-label="Wire docs home" className="w-fit" to="/">
          <BrandMark size="sm" />
        </Link>
        <p className="text-muted-foreground max-w-60 text-sm">
          Communication for the AI era.
        </p>
      </div>
      <FooterColumn
        className="grid grid-cols-2 gap-x-6 gap-y-2"
        title="Documentation"
      >
        <FooterLink to={HOME_ITEM.path}>{HOME_ITEM.label}</FooterLink>
        {NAV_SECTIONS.map(({ items, title }) =>
          items[0] ? (
            <FooterLink key={title} to={items[0].path}>
              {title}
            </FooterLink>
          ) : null
        )}
      </FooterColumn>
      <FooterColumn title="API reference">
        <FooterLink to="/api">Overview</FooterLink>
        <FileLink href="/content/internal-docs/api/openapi.yaml">
          OpenAPI spec
        </FileLink>
        <FileLink href={API_MARKDOWN_URL}>As Markdown</FileLink>
      </FooterColumn>
      <FooterColumn title="Resources">
        <FooterLink to="/changelog">Changelog</FooterLink>
        <FileLink href="/llms.txt">llms.txt for agents</FileLink>
        <FileLink href={REPO_URL}>GitHub</FileLink>
      </FooterColumn>
    </div>
  </footer>
);
