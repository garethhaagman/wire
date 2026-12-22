import { useLocation } from "react-router-dom";
import { Markdown } from "@/components/markdown.js";
import { PageFooter, PageTopBar } from "@/components/page-chrome.js";
import {
  PageError,
  PageLoading,
  PageNotFound,
} from "@/components/page-states.js";
import { ReadingLayout } from "@/components/reading-layout.js";
import { useChangelog, useDoc } from "@/lib/content-queries.js";
import { contentUrlFor } from "@/lib/content-url.js";
import type { NavItem } from "@/lib/nav.js";
import {
  adjacentPages,
  findNavItem,
  findNavSection,
  INTERNAL_PAGES,
} from "@/lib/nav.js";
import { usePage } from "@/lib/use-page.js";

const DocContent = ({
  item,
  pages,
  trail,
}: {
  item: NavItem;
  /** The reading order this page belongs to. */
  pages: NavItem[];
  trail: { label: string; path?: string }[];
}): React.JSX.Element => {
  const { data: source, isError, refetch } = useDoc(item.path);
  usePage(item.label, source !== undefined);

  if (isError) {
    return <PageError onRetry={refetch} />;
  }
  if (source === undefined) {
    return <PageLoading />;
  }
  return (
    <ReadingLayout>
      <PageTopBar
        markdown={source}
        markdownUrl={contentUrlFor(item.path)}
        trail={trail}
      />
      <Markdown pagePath={item.path} source={source} />
      <PageFooter {...adjacentPages(item.path, pages)} />
    </ReadingLayout>
  );
};

const DocNotFound = (): React.JSX.Element => {
  usePage("Page not found", true);
  return <PageNotFound homeLabel="Go to the docs home" homePath="/" />;
};

export const DocPage = (): React.JSX.Element => {
  const { pathname } = useLocation();
  const item = findNavItem(pathname);
  if (!item) {
    return <DocNotFound />;
  }
  const section = findNavSection(pathname);
  return (
    <DocContent
      item={item}
      key={item.path}
      pages={INTERNAL_PAGES}
      trail={[
        { label: "Internal docs", path: "/" },
        ...(section ? [{ label: section.title }] : []),
      ]}
    />
  );
};

/** One full changelog record. */
export const ChangelogRecordPage = (): React.JSX.Element => {
  const { pathname } = useLocation();
  const { data: entries, isError, refetch } = useChangelog();

  if (isError) {
    return <PageError onRetry={refetch} />;
  }
  if (!entries) {
    return <PageLoading />;
  }
  const pages = entries.map(({ path, title }) => ({ label: title, path }));
  const item = pages.find(({ path }) => path === pathname);
  return item ? (
    <DocContent
      item={item}
      key={item.path}
      pages={pages}
      trail={[{ label: "Changelog", path: "/changelog" }]}
    />
  ) : (
    <DocNotFound />
  );
};
