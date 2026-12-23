import {
  Button,
  SpotlightDialog,
  SpotlightGroup,
  SpotlightMessage,
  SpotlightResult,
  useIcon,
} from "@wire/ui";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { filterChangelog, formatEntryDate } from "@/lib/changelog.js";
import { useApiSpec, useChangelog } from "@/lib/content-queries.js";
import { filterNavSections } from "@/lib/nav.js";
import type { ApiOperation } from "@/lib/openapi.js";
import { filterApiGroups, operationPath } from "@/lib/openapi.js";
import { MethodBadge } from "./method-badge.js";
import { LoadingSpinner } from "./page-states.js";

const isTypingTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  target.closest(
    "input, textarea, select, [contenteditable], [role=dialog]"
  ) !== null;

const isSearchShortcut = (event: KeyboardEvent): boolean => {
  if (event.key.toLowerCase() === "k") {
    return event.metaKey || event.ctrlKey;
  }
  return event.key === "/" && !isTypingTarget(event.target);
};

/** Every channel endpoint has "channel" in its path, so names count for more. */
const titleMatchesFirst = (
  operations: ApiOperation[],
  query: string
): ApiOperation[] => {
  const needle = query.trim().toLowerCase();
  const rank = ({ title }: ApiOperation): number =>
    title.toLowerCase().includes(needle) ? 0 : 1;
  return [...operations].sort((a, b) => rank(a) - rank(b));
};

/** Mounted only while the dialog is open, so the spec loads on first use. */
const SearchResults = ({
  onSelect,
  query,
}: {
  onSelect: (path: string) => void;
  query: string;
}): React.JSX.Element => {
  const Icon = useIcon();
  const spec = useApiSpec();
  const changelog = useChangelog();

  if (query.trim() === "") {
    return <SpotlightMessage>Start typing to search.</SpotlightMessage>;
  }

  const sections = filterNavSections(query);
  const operations = titleMatchesFirst(
    filterApiGroups(spec.data?.groups ?? [], query).flatMap(
      (group) => group.operations
    ),
    query
  );
  const entries = filterChangelog(changelog.data ?? [], query);
  const hasResults = sections.length + operations.length + entries.length > 0;

  return (
    <>
      {operations.length > 0 ? (
        <SpotlightGroup title="API reference">
          {operations.map(({ id, method, path, title }) => (
            <SpotlightResult
              description={path}
              icon={<MethodBadge method={method} />}
              key={id}
              label={title}
              onSelect={() => onSelect(operationPath(id))}
            />
          ))}
        </SpotlightGroup>
      ) : null}
      {sections.length > 0 ? (
        <SpotlightGroup title="Documentation">
          {sections.flatMap((section) =>
            section.items.map(({ label, path }) => (
              <SpotlightResult
                description={section.title}
                icon={<Icon className="text-muted-foreground" name="file" />}
                key={path}
                label={label}
                onSelect={() => onSelect(path)}
              />
            ))
          )}
        </SpotlightGroup>
      ) : null}
      {entries.length > 0 ? (
        <SpotlightGroup title="Changelog">
          {entries.map(({ date, path, title }) => (
            <SpotlightResult
              description={formatEntryDate(date)}
              icon={<Icon className="text-muted-foreground" name="archive" />}
              key={path}
              label={title}
              onSelect={() => onSelect(path)}
            />
          ))}
        </SpotlightGroup>
      ) : null}
      {spec.isPending || changelog.isPending ? (
        <LoadingSpinner className="py-6" />
      ) : null}
      {spec.isError || changelog.isError ? (
        <SpotlightMessage>
          Some results did not load. Reload the page to try again.
        </SpotlightMessage>
      ) : null}
      {!hasResults && spec.isSuccess && changelog.isSuccess ? (
        <SpotlightMessage>
          No results for &ldquo;{query.trim()}&rdquo;.
        </SpotlightMessage>
      ) : null}
    </>
  );
};

/** Search across every page, endpoint and changelog entry. */
export const DocsSearch = (): React.JSX.Element => {
  const Icon = useIcon();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (isSearchShortcut(event)) {
        event.preventDefault();
        setIsOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleOpenChange = (open: boolean): void => {
    setIsOpen(open);
    if (!open) {
      setQuery("");
    }
  };

  return (
    <>
      <Button
        aria-keyshortcuts="/ Meta+K Control+K"
        aria-label="Search the docs"
        className="text-muted-foreground justify-start gap-2 px-2 font-normal sm:w-full sm:max-w-md sm:px-3"
        onClick={() => setIsOpen(true)}
        size="sm"
        variant="outline"
      >
        <Icon name="search" />
        <span className="hidden flex-1 text-left sm:inline">
          Search the docs
        </span>
        <kbd className="border-border hidden rounded border px-1.5 font-mono text-xs sm:inline">
          /
        </kbd>
      </Button>
      <SpotlightDialog
        hint="Jump to a page, endpoint or change"
        onOpenChange={handleOpenChange}
        onQueryChange={setQuery}
        open={isOpen}
        placeholder="Search pages, endpoints and changes"
        query={query}
      >
        <SearchResults
          onSelect={(path) => {
            handleOpenChange(false);
            navigate(path);
          }}
          query={query}
        />
      </SpotlightDialog>
    </>
  );
};
