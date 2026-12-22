import { cn } from "@wire/ui";
import type { RefObject } from "react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

const MIN_HEADINGS = 3;

/** Just below where a heading stops when its link is followed. */
const READING_LINE_PX = 120;

interface Heading {
  id: string;
  isNested: boolean;
  text: string;
}

/** The section at the top of the screen: the last heading above the reading line. */
const currentHeadingId = (elements: HTMLElement[]): string | undefined => {
  let [current] = elements;
  for (const element of elements) {
    if (element.getBoundingClientRect().top > READING_LINE_PX) {
      break;
    }
    current = element;
  }
  return current?.id;
};

/** Links to the sections of a page. Reads the rendered headings, so its links always match their ids. */
export const TableOfContents = ({
  contentRef,
}: {
  contentRef: RefObject<HTMLElement>;
}): React.JSX.Element | null => {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [activeId, setActiveId] = useState<string>();

  useEffect(() => {
    const elements = [
      ...(contentRef.current?.querySelectorAll<HTMLElement>("h2[id], h3[id]") ??
        []),
    ];
    setHeadings(
      elements.map((element) => ({
        id: element.id,
        isNested: element.tagName === "H3",
        text: element.textContent ?? "",
      }))
    );

    // Fires as a heading crosses the reading line, not on every scroll.
    const observer = new IntersectionObserver(
      () => setActiveId(currentHeadingId(elements)),
      { rootMargin: `-${READING_LINE_PX}px 0px 0px 0px`, threshold: [0, 1] }
    );
    for (const element of elements) {
      observer.observe(element);
    }
    return () => observer.disconnect();
  }, [contentRef]);

  if (headings.length < MIN_HEADINGS) {
    return null;
  }
  return (
    <nav
      aria-label="On this page"
      className="sticky top-24 hidden max-h-[calc(100dvh-6rem)] self-start overflow-y-auto py-8 xl:block"
    >
      <p className="text-sm font-medium">On this page</p>
      <ul className="border-border mt-3 border-l">
        {headings.map(({ id, isNested, text }) => (
          <li key={id}>
            <Link
              aria-current={id === activeId ? "location" : undefined}
              className={cn(
                "hover:text-foreground focus-visible:ring-ring -ml-px block border-l py-1 text-[0.8125rem] leading-5 focus-visible:ring-2 focus-visible:outline-none",
                isNested ? "pl-6" : "pl-3",
                id === activeId
                  ? "border-foreground text-foreground font-medium"
                  : "text-muted-foreground border-transparent"
              )}
              to={`#${id}`}
            >
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
};
