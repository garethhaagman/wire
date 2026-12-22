import { BrandMark, Button, cn } from "@wire/ui";
import type { ReactNode } from "react";
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { API_URL } from "@/lib/auth-client.js";
import { AccountControls } from "./account-controls.js";
import { ApiSidebar } from "./api-sidebar.js";
import { DocsSearch } from "./docs-search.js";
import { InternalSidebar } from "./internal-sidebar.js";
import { ThemeToggle } from "./theme-toggle.js";

type Area = "api" | "changelog" | "internal";

const areaOf = (pathname: string): Area => {
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return "api";
  }
  return pathname === "/changelog" || pathname.startsWith("/plans/")
    ? "changelog"
    : "internal";
};

/** The changelog has none: its own contents list is the way around it. */
const SIDEBARS: Record<Area, ReactNode> = {
  api: <ApiSidebar />,
  changelog: null,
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
        ? "border-foreground text-foreground font-medium"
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
  const sidebar = SIDEBARS[area];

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
      <header className="border-border bg-background sticky top-0 z-10 h-24 border-b px-3 sm:px-6">
        <div className="flex h-14 items-center gap-2 sm:gap-4">
          {sidebar ? (
            <Button
              aria-controls="docs-sidebar"
              aria-expanded={isMenuOpen}
              className="lg:hidden"
              onClick={() => setMenuOpenOn(isMenuOpen ? null : pathname)}
              size="sm"
              variant="outline"
            >
              Menu
            </Button>
          ) : null}
          <Link
            className="flex shrink-0 items-center gap-2 text-sm font-semibold lg:w-60"
            to="/"
          >
            <BrandMark size="sm" />
            <span className="hidden sm:inline">Wire docs</span>
          </Link>
          <div className="flex flex-1 justify-end sm:justify-center">
            <DocsSearch />
          </div>
          <div className="flex shrink-0 items-center justify-end gap-2 lg:min-w-60">
            {API_URL ? <AccountControls /> : null}
            <ThemeToggle />
          </div>
        </div>
        <nav aria-label="Main" className="flex gap-6 px-1">
          <HeaderTab isActive={area === "internal"} to="/">
            Internal docs
          </HeaderTab>
          <HeaderTab isActive={area === "api"} to="/api">
            API reference
          </HeaderTab>
          <HeaderTab isActive={area === "changelog"} to="/changelog">
            Changelog
          </HeaderTab>
        </nav>
      </header>
      <div
        className={cn(sidebar && "lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]")}
      >
        {sidebar ? (
          <aside
            className={cn(
              "border-border bg-background fixed inset-x-0 top-24 bottom-0 z-10 lg:sticky lg:block lg:h-[calc(100dvh-6rem)] lg:border-r",
              isMenuOpen ? "block" : "hidden"
            )}
            id="docs-sidebar"
          >
            {sidebar}
          </aside>
        ) : null}
        <main
          className="mx-auto flex w-full max-w-7xl flex-col px-4 py-8 focus:outline-none sm:px-8"
          id="content"
          tabIndex={-1}
        >
          {area === "api" ? null : (
            <p className="border-border bg-muted text-muted-foreground mb-8 rounded-md border px-3 py-2 text-xs">
              Internal documentation. Do not share it outside the team.
            </p>
          )}
          <Outlet />
        </main>
      </div>
    </>
  );
};
