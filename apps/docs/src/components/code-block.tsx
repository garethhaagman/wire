import { useQuery } from "@tanstack/react-query";
import { cn } from "@wire/ui";
import type { ReactNode } from "react";
import type { CodeToken } from "@/lib/highlight.js";
import { canHighlight, highlight } from "@/lib/highlight.js";
import { queryKeys } from "@/lib/query-keys.js";
import { CopyButton } from "./copy-button.js";

const LANGUAGE_LABELS: Record<string, string> = {
  bash: "Shell",
  http: "HTTP",
  json: "JSON",
  sh: "Shell",
  sql: "SQL",
  text: "Text",
  ts: "TypeScript",
  typescript: "TypeScript",
  yaml: "YAML",
};

const HighlightedCode = ({
  tokens,
}: {
  tokens: CodeToken[];
}): React.JSX.Element => (
  <>
    {tokens.map((token) => (
      <span className="code-token" key={token.offset} style={token.style}>
        {token.content}
      </span>
    ))}
  </>
);

/** Kept apart from the code, so selecting the code never picks up the numbers. */
const LineNumbers = ({ code }: { code: string }): React.JSX.Element => (
  <span
    aria-hidden
    className="text-muted-foreground/60 shrink-0 pr-4 text-right select-none"
  >
    {code
      .split("\n")
      .map((_, index) => index + 1)
      .join("\n")}
  </span>
);

/** Highlighted code with a copy button. Shows plain text until the colors load. */
export const CodeBlock = ({
  className,
  code,
  hasLineNumbers = false,
  language,
  title,
}: {
  className?: string;
  code: string;
  hasLineNumbers?: boolean;
  language: string;
  title?: ReactNode;
}): React.JSX.Element => {
  const { data: tokens } = useQuery({
    enabled: canHighlight(language),
    queryFn: () => highlight(code, language),
    queryKey: queryKeys.code.highlighted(language, code),
  });
  const label = LANGUAGE_LABELS[language] ?? language;

  return (
    <figure className="border-border bg-card shrink-0 overflow-hidden rounded-lg border">
      <figcaption className="border-border bg-muted/50 flex min-h-10 items-center justify-between gap-2 border-b py-1 pr-1.5 pl-3 text-xs font-medium">
        <span className="flex min-w-0 items-center gap-2">
          {title ?? <span className="text-muted-foreground">{label}</span>}
        </span>
        <CopyButton text={code} />
      </figcaption>
      {/* Focusable so the keyboard can scroll long lines. */}
      <pre
        className={cn(
          "focus-visible:ring-ring flex overflow-auto p-4 font-mono text-[0.8125rem] leading-6 focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
          className
        )}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a scrollable region has to be reachable by keyboard
        tabIndex={0}
      >
        {hasLineNumbers ? <LineNumbers code={code} /> : null}
        <code className="min-w-0">
          {tokens ? <HighlightedCode tokens={tokens} /> : <span>{code}</span>}
        </code>
      </pre>
    </figure>
  );
};
