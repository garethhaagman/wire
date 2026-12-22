import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  cn,
  ScrollArea,
  useIcon,
} from "@wire/ui";
import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";

const ROW_CLASSES =
  "hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm focus-visible:ring-2 focus-visible:outline-none";

export const Sidebar = ({
  children,
  label,
}: {
  children: ReactNode;
  label: string;
}): React.JSX.Element => (
  <ScrollArea className="h-full">
    <nav aria-label={label} className="flex flex-col gap-6 px-3 py-6">
      {children}
    </nav>
  </ScrollArea>
);

export const SidebarSection = ({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}): React.JSX.Element => (
  <section>
    <h2 className="px-2 pb-1.5 text-sm font-semibold">{title}</h2>
    <ul>{children}</ul>
  </section>
);

/** A section that folds away, for lists too long to show all at once. */
export const SidebarGroup = ({
  children,
  isInitiallyOpen,
  title,
}: {
  children: ReactNode;
  isInitiallyOpen: boolean;
  title: string;
}): React.JSX.Element => {
  const Icon = useIcon();
  return (
    <li>
      <Collapsible defaultOpen={isInitiallyOpen}>
        <CollapsibleTrigger className={cn(ROW_CLASSES, "group font-medium")}>
          <span className="min-w-0 flex-1">{title}</span>
          <Icon
            className="text-muted-foreground size-4 transition-transform group-data-[state=open]:rotate-90"
            name="chevron-right"
          />
        </CollapsibleTrigger>
        <CollapsibleContent asChild>
          <ul className="pb-2">{children}</ul>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
};

export const SidebarLink = ({
  children,
  to,
}: {
  children: ReactNode;
  to: string;
}): React.JSX.Element => {
  const isActive = useLocation().pathname === to;
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (isActive) {
      linkRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [isActive]);

  return (
    <li>
      <Link
        aria-current={isActive ? "page" : undefined}
        className={cn(
          ROW_CLASSES,
          isActive
            ? "bg-accent text-accent-foreground font-medium"
            : "text-muted-foreground"
        )}
        ref={linkRef}
        to={to}
      >
        {children}
      </Link>
    </li>
  );
};

export const SidebarMessage = ({
  children,
}: {
  children: ReactNode;
}): React.JSX.Element => (
  <p className="text-muted-foreground px-2 text-xs" role="status">
    {children}
  </p>
);
