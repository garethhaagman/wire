import { Badge, BrandMark, Button, cn, useIcon } from "@wire/ui";
import type { ReactNode } from "react";
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { API_URL } from "@/lib/auth-client.js";
import { useApiSpec } from "@/lib/content-queries.js";
import { REPO_URL } from "@/lib/doc-links.js";
import { AccountControls } from "./account-controls.js";
import { ApiSidebar } from "./api-sidebar.js";
import { AppearanceMenu } from "./appearance-menu.js";
import { ChangelogSidebar } from "./changelog-sidebar.js";
import { DocsSearch } from "./docs-search.js";
import { InternalSidebar } from "./internal-sidebar.js";
import { SiteFooter } from "./site-footer.js";

type Area = "api" | "changelog" | "internal";

const areaOf = (pathname: string): Area => {
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return "api";
  }
  return pathname === "/changelog" || pathname.startsWith("/plans/")
    ? "changelog"
    : "internal";
};

const SIDEBARS: Record<Area, ReactNode> = {
  api: <ApiSidebar />,
  changelog: <ChangelogSidebar />,
  internal: <InternalSidebar />,
};

const HeaderTab = ({
  children,
  isActive,
  to,
}: {
  children: ReactNode;
  isActive: boolean;
  to: string;
}): React.JSX.Element => (
  <Link
    aria-current={isActive ? "true" : undefined}
    className={cn(
      "focus-visible:ring-ring -mb-px flex h-10 items-center border-b-2 text-sm whitespace-nowrap focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
      isActive
        ? "border-primary text-foreground font-medium"
        : "text-muted-foreground hover:text-foreground border-transparent"
    )}
    to={to}
  >
    {children}
  </Link>
);

export const DocsShell = (): React.JSX.Element => {
  const { pathname } = useLocation();
  const area = areaOf(pathname);
  const Icon = useIcon();
  const { data: spec } = useApiSpec();

  // Holds the page the menu was opened on, so following a link closes it.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const isMenuOpen = menuOpenOn === pathname;

  return (
    <>
      <a
        className="bg-background text-foreground sr-only z-20 rounded-md p-2 text-sm focus:not-sr-only focus:absolute"
        href="#content"
      >
        Skip to content
      </a>
      <header className="border-border bg-background sticky top-0 z-20 h-24 border-b px-3 sm:px-6">
        <div className="flex h-14 items-center gap-2 sm:gap-4">
          <Button
            aria-controls="docs-sidebar"
            aria-expanded={isMenuOpen}
            aria-label={isMenuOpen ? "Close navigation" : "Open navigation"}
            className="px-2 lg:hidden"
            onClick={() => setMenuOpenOn(isMenuOpen ? null : pathname)}
            size="sm"
            variant="ghost"
          >
            <Icon name={isMenuOpen ? "x" : "menu"} />
          </Button>
          <div className="flex shrink-0 items-center gap-2 lg:w-60">
            <Link
              className="flex items-center gap-2 text-sm font-semibold"
              to="/"
            >
              <BrandMark size="sm" />
              <span className="hidden sm:inline">Wire docs</span>
            </Link>
            {spec ? (
              <Link
                aria-label={`API version ${spec.version}`}
                className="focus-visible:ring-ring hidden rounded-md focus-visible:ring-2 focus-visible:outline-none sm:inline-flex"
                to="/api"
              >
                <Badge className="rounded-md" variant="outline">
                  v{spec.version}
                </Badge>
              </Link>
            ) : null}
          </div>
          <div className="flex flex-1 justify-end sm:justify-center">
            <DocsSearch />
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2 lg:min-w-60">
            <Button asChild className="px-2" size="sm" variant="ghost">
              <a
                aria-label="Wire on GitHub"
                href={REPO_URL}
                rel="noopener noreferrer"
                target="_blank"
              >
                <Icon name="github" />
              </a>
            </Button>
            {API_URL ? <AccountControls /> : <AppearanceMenu />}
          </div>
        </div>
        <nav aria-label="Main" className="flex gap-6 px-1">
          <HeaderTab isActive={area === "internal"} to="/">
            Documentation
          </HeaderTab>
          <HeaderTab isActive={area === "api"} to="/api">
            API reference
          </HeaderTab>
          <HeaderTab isActive={area === "changelog"} to="/changelog">
            Changelog
          </HeaderTab>
        </nav>
      </header>
      <div className="lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside
          className={cn(
            "border-border bg-background fixed inset-x-0 top-24 bottom-0 z-10 lg:sticky lg:block lg:h-[calc(100dvh-6rem)] lg:border-r",
            isMenuOpen ? "block" : "hidden"
          )}
          id="docs-sidebar"
        >
          {SIDEBARS[area]}
        </aside>
        <main
          className="mx-auto flex min-h-[calc(100dvh-6rem)] w-full max-w-7xl flex-col px-4 py-8 pb-16 focus:outline-none sm:px-8"
          id="content"
          tabIndex={-1}
        >
          <Outlet />
        </main>
      </div>
      <SiteFooter />
    </>
  );
};
