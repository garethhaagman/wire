import { BrandMark, Button, cn } from "@wire/ui";
import type { ReactNode } from "react";
import { useState } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { ApiSidebar } from "./api-sidebar.js";
import { InternalSidebar } from "./internal-sidebar.js";

const isApiPath = (pathname: string): boolean =>
  pathname === "/api" || pathname.startsWith("/api/");

const HeaderLink = ({
  children,
  isActive,
  to,
}: {
  children: ReactNode;
  isActive: boolean;
  to: string;
}): React.JSX.Element => (
  <Button
    asChild
    className={cn(
      "px-2 sm:px-3",
      isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground"
    )}
    size="sm"
    variant="ghost"
  >
    <Link aria-current={isActive ? "true" : undefined} to={to}>
      {children}
    </Link>
  </Button>
);

export const DocsShell = (): React.JSX.Element => {
  const { pathname } = useLocation();
  const isApi = isApiPath(pathname);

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
      <header className="border-border bg-background sticky top-0 z-10 flex h-14 items-center gap-2 border-b px-3 sm:gap-3 sm:px-4">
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
        <Link className="flex items-center gap-2 text-sm font-semibold" to="/">
          <BrandMark size="sm" />
          <span className="hidden sm:inline">Wire docs</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1">
          <HeaderLink isActive={!isApi} to="/">
            Internal docs
          </HeaderLink>
          <HeaderLink isActive={isApi} to="/api">
            API reference
          </HeaderLink>
        </nav>
      </header>
      <div className="lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside
          className={cn(
            "border-border bg-background fixed inset-x-0 top-14 bottom-0 z-10 lg:sticky lg:block lg:h-[calc(100dvh-3.5rem)] lg:border-r",
            isMenuOpen ? "block" : "hidden"
          )}
          id="docs-sidebar"
        >
          {isApi ? <ApiSidebar /> : <InternalSidebar />}
        </aside>
        <main
          className="mx-auto flex w-full max-w-4xl flex-col px-4 py-8 focus:outline-none sm:px-8"
          id="content"
          tabIndex={-1}
        >
          {isApi ? null : (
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
