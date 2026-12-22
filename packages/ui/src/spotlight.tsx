import type { ChangeEvent, KeyboardEvent, ReactNode } from "react";
import { useRef } from "react";
import { Badge } from "./badge.js";
import { Dialog, DialogContent, DialogTitle } from "./dialog.js";
import { useIcon } from "./icon-pack.js";
import { ScrollArea } from "./scroll-area.js";

const RESULT_SELECTOR = "[data-spotlight-result]";

/**
 * Search dialog that opens over the page. The caller owns the query and renders
 * its matches as SpotlightGroup and SpotlightResult. Up and down move between
 * results, and Enter in the search box opens the first one.
 */
export const SpotlightDialog = ({
  children,
  hint,
  onOpenChange,
  onQueryChange,
  open,
  placeholder,
  query,
}: {
  children: ReactNode;
  hint: string;
  onOpenChange: (open: boolean) => void;
  onQueryChange: (query: string) => void;
  open: boolean;
  placeholder: string;
  query: string;
}): React.JSX.Element => {
  const Icon = useIcon();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleChange = (event: ChangeEvent<HTMLInputElement>): void =>
    onQueryChange(event.target.value);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const results = [
      ...event.currentTarget.querySelectorAll<HTMLElement>(RESULT_SELECTOR),
    ];
    const isTyping = event.target === inputRef.current;
    if (event.key === "Enter" && isTyping && !event.nativeEvent.isComposing) {
      event.preventDefault();
      results[0]?.click();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    event.preventDefault();
    const { activeElement } = document;
    const current =
      activeElement instanceof HTMLElement
        ? results.indexOf(activeElement)
        : -1;
    const next = event.key === "ArrowDown" ? current + 1 : current - 1;
    if (next < 0) {
      inputRef.current?.focus();
      return;
    }
    results[next]?.focus();
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        aria-describedby={undefined}
        className="top-[12%] max-w-3xl translate-y-0 gap-0 overflow-hidden p-0"
        onKeyDown={handleKeyDown}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <div className="border-border flex items-center gap-2 border-b py-3 pr-12 pl-4">
          <Icon
            className="text-muted-foreground h-4 w-4 shrink-0"
            name="search"
          />
          <input
            aria-label={placeholder}
            className="placeholder:text-muted-foreground w-full bg-transparent text-base outline-none"
            onChange={handleChange}
            placeholder={placeholder}
            ref={inputRef}
            value={query}
          />
        </div>
        <ScrollArea className="[&>[data-radix-scroll-area-viewport]]:max-h-96">
          <div className="flex flex-col gap-3 p-2">{children}</div>
        </ScrollArea>
        <div className="border-border bg-muted/50 text-muted-foreground flex items-center justify-between border-t px-4 py-2 text-xs">
          <span>{hint}</span>
          <Badge variant="outline">Esc to close</Badge>
        </div>
      </DialogContent>
    </Dialog>
  );
};

/** A line shown in place of results: a prompt to type, or that nothing matched. */
export const SpotlightMessage = ({
  children,
}: {
  children: ReactNode;
}): React.JSX.Element => (
  <p
    className="text-muted-foreground px-2 py-6 text-center text-sm"
    role="status"
  >
    {children}
  </p>
);

export const SpotlightGroup = ({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}): React.JSX.Element => (
  <div className="flex flex-col gap-1">
    <p className="text-muted-foreground px-2 text-xs font-semibold tracking-wide uppercase">
      {title}
    </p>
    <ul className="flex flex-col gap-0.5">{children}</ul>
  </div>
);

export const SpotlightResult = ({
  description,
  icon,
  label,
  onSelect,
}: {
  description?: string | undefined;
  icon: ReactNode;
  label: string;
  onSelect: () => void;
}): React.JSX.Element => (
  <li>
    <button
      className="hover:bg-accent focus-visible:bg-accent flex w-full items-center gap-3 rounded-md px-2 py-2 text-left outline-none"
      data-spotlight-result=""
      onClick={onSelect}
      type="button"
    >
      <span className="flex h-8 min-w-8 shrink-0 items-center justify-center">
        {icon}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-foreground truncate text-sm font-medium">
          {label}
        </span>
        {description ? (
          <span className="text-muted-foreground truncate text-xs">
            {description}
          </span>
        ) : null}
      </span>
    </button>
  </li>
);
