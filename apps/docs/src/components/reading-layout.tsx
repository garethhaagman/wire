import type { ReactNode } from "react";
import { useRef } from "react";
import { TableOfContents } from "./table-of-contents.js";

/** A readable column of text with links to its sections beside it on wide screens. */
export const ReadingLayout = ({
  children,
}: {
  children: ReactNode;
}): React.JSX.Element => {
  const contentRef = useRef<HTMLDivElement>(null);
  return (
    <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_13rem] xl:gap-12">
      <div className="mx-auto w-full max-w-3xl min-w-0" ref={contentRef}>
        {children}
      </div>
      <TableOfContents contentRef={contentRef} />
    </div>
  );
};
