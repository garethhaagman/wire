import { cn, Input, ScrollArea, useIcon } from "@wire/ui";
import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";

export const Sidebar = ({
  children,
  label,
  onQueryChange,
  query,
  searchLabel,
}: {
  children: ReactNode;
  label: string;
  onQueryChange: (query: string) => void;
  query: string;
  searchLabel: string;
}): React.JSX.Element => {
  const Icon = useIcon();
  return (
    <div className="flex h-full flex-col">
      <div className="relative p-3">
        <Icon
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-6 size-4 -translate-y-1/2"
          name="search"
        />
        <Input
          aria-label={searchLabel}
          className="h-9 pl-9"
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={searchLabel}
          type="search"
          value={query}
        />
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <nav aria-label={label} className="flex flex-col gap-5 px-3 pb-8">
          {children}
        </nav>
      </ScrollArea>
    </div>
  );
};

export const SidebarSection = ({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}): React.JSX.Element => (
  <section>
    <h2 className="text-muted-foreground px-2 pb-1 text-xs font-medium">
      {title}
    </h2>
    <ul>{children}</ul>
  </section>
);

export const SidebarLink = ({
  children,
  to,
}: {
  children: ReactNode;
  to: string;
}): React.JSX.Element => (
  <li>
    <NavLink
      className={({ isActive }) =>
        cn(
          "hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring flex items-center gap-2 rounded-md px-2 py-1.5 text-sm focus-visible:ring-2 focus-visible:outline-none",
          isActive
            ? "bg-accent text-accent-foreground font-medium"
            : "text-muted-foreground"
        )
      }
      end
      to={to}
    >
      {children}
    </NavLink>
  </li>
);

export const SidebarMessage = ({
  children,
}: {
  children: ReactNode;
}): React.JSX.Element => (
  <p className="text-muted-foreground px-2 text-xs" role="status">
    {children}
  </p>
);
