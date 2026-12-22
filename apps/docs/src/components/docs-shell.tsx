import { Badge, BrandMark, Button, cn, Label, Switch } from "@wire/ui";
import { useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ApiSidebar } from "./api-sidebar.js";
import { InternalSidebar } from "./internal-sidebar.js";

const isApiPath = (pathname: string): boolean =>
  pathname === "/api" || pathname.startsWith("/api/");

export const DocsShell = (): React.JSX.Element => {
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();
  const isApi = isApiPath(pathname);

  // Where turning the switch back off returns to.
  const lastInternalPath = useRef("/");

  // Holds the page the menu was opened on, so following a link closes it.
  const [menuOpenOn, setMenuOpenOn] = useState<string | null>(null);
  const isMenuOpen = menuOpenOn === pathname;

  const handleApiToggle = (showApi: boolean): void => {
    if (showApi) {
      lastInternalPath.current = `${pathname}${hash}`;
      navigate("/api");
      return;
    }
    navigate(lastInternalPath.current);
  };

  return (
    <>
      <a
        className="bg-background text-foreground sr-only z-20 rounded-md p-2 text-sm focus:not-sr-only focus:absolute"
        href="#content"
      >
        Skip to content
      </a>
      <header className="border-border bg-background sticky top-0 z-10 flex h-14 items-center gap-3 border-b px-4">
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
        <Link
          className="flex items-center gap-2 text-sm font-semibold"
          to={isApi ? "/api" : "/"}
        >
          <BrandMark size="sm" />
          <span className="hidden sm:inline">Wire docs</span>
        </Link>
        {isApi ? null : <Badge variant="secondary">Internal</Badge>}
        <div className="ml-auto flex items-center gap-2">
          <Label htmlFor="api-reference-switch">API reference</Label>
          <Switch
            checked={isApi}
            id="api-reference-switch"
            onCheckedChange={handleApiToggle}
          />
        </div>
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
