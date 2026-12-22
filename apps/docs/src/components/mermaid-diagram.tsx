import { useEffect, useRef, useState } from "react";

/** Mermaid computes shades from its theme colors, so it needs real values, not `var(--card)`. */
const readThemeVariables = (): Record<string, string> => {
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string): string => styles.getPropertyValue(name).trim();
  return {
    background: token("--background"),
    fontFamily: token("--font-sans"),
    lineColor: token("--muted-foreground"),
    primaryBorderColor: token("--border"),
    primaryColor: token("--card"),
    primaryTextColor: token("--foreground"),
    secondaryColor: token("--secondary"),
    tertiaryColor: token("--muted"),
  };
};

const renderInto = async (
  container: HTMLElement,
  source: string,
  isCurrent: () => boolean
): Promise<void> => {
  // Large, and only two pages have diagrams.
  const { default: mermaid } = await import("mermaid");
  if (!isCurrent()) {
    return;
  }
  mermaid.initialize({
    startOnLoad: false,
    theme: "base",
    themeVariables: readThemeVariables(),
  });
  container.textContent = source;
  delete container.dataset.processed;
  await mermaid.run({ nodes: [container] });
};

export const MermaidDiagram = ({
  source,
}: {
  source: string;
}): React.JSX.Element => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    let isCurrent = true;
    renderInto(container, source, () => isCurrent).catch(() => {
      if (isCurrent) {
        setHasFailed(true);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [source]);

  if (hasFailed) {
    return (
      <pre>
        <code>{source}</code>
      </pre>
    );
  }
  return (
    <div
      className="border-border bg-card overflow-x-auto rounded-lg border p-4"
      ref={containerRef}
    />
  );
};
