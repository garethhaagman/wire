import * as Hairline from "@lucasmarkes/hairline/react";
import type { ReactNode } from "react";
import { cn } from "./cn.js";

/**
 * A curated subset of Hairline's 33 figures (github.com/lucasmarkes/hairline)
 * that map onto the empty states this product actually has: no messages, no
 * search results, no members, nothing locked down yet. Not every figure is
 * exposed here, only the ones with an obvious semantic fit - add to this map
 * as a new empty-state kind comes up, rather than letting call sites reach
 * into the full Hairline export set directly.
 */
const FIGURES = {
  basket: Hairline.Basket,
  plot: Hairline.Plot,
  drawer: Hairline.Drawer,
  query: Hairline.Query,
  terminal: Hairline.Terminal,
  patch: Hairline.Patch,
} as const;

export type EmptyStateFigure = keyof typeof FIGURES;

export interface EmptyStateProps {
  /** Typically a @wire/ui Button - the call to action that resolves the empty state (e.g. "Invite members"). */
  action?: ReactNode;
  className?: string;
  description?: ReactNode;
  /** Which Hairline figure to render centered above the copy. Defaults to "basket" (an empty container - the most generic "nothing here yet"). */
  figure?: EmptyStateFigure;
  title: string;
}

/**
 * The one sanctioned way to render a "nothing here yet" state: a list with no
 * items, a search with no results, a panel with nothing configured. Centers a
 * Hairline figure (an interactive isometric illustration, not a static icon -
 * it answers pointer movement and rests under prefers-reduced-motion on its
 * own) above a heading, optional description, and optional action.
 *
 * `--hairline-*` custom properties are set from this package's own theme
 * tokens so the figure reads correctly in both light and dark without any
 * extra wiring at the call site - see color-palette.md.
 */
export function EmptyState({
  figure = "basket",
  title,
  description,
  action,
  className,
}: EmptyStateProps): React.JSX.Element {
  const Figure = FIGURES[figure];

  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center",
        className
      )}
    >
      <div
        className={cn(
          "w-full max-w-40",
          "[--hairline-plate:var(--background)]",
          "[--hairline-hi:var(--foreground)]",
          "[--hairline-edge:var(--muted-foreground)]",
          "[--hairline-mid:var(--muted-foreground)]",
          "[--hairline-lo:var(--border)]"
        )}
      >
        <Figure aria-hidden="true" play />
      </div>
      <div className="flex max-w-sm flex-col gap-1">
        <p className="text-foreground text-sm font-medium">{title}</p>
        {description ? (
          <p className="text-muted-foreground text-sm">{description}</p>
        ) : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
