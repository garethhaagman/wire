import { useLocation } from "react-router-dom";
import { Markdown } from "@/components/markdown.js";
import { PageLayout } from "@/components/page-layout.js";
import {
  PageError,
  PageLoading,
  PageNotFound,
} from "@/components/page-states.js";
import { useChangelog, useDoc } from "@/lib/content-queries.js";
import { contentUrlFor } from "@/lib/content-url.js";
import { bodyOf, titleOf } from "@/lib/markdown-text.js";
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
    <PageLayout
      {...adjacentPages(item.path, pages)}
      markdown={source}
      markdownUrl={contentUrlFor(item.path)}
      title={titleOf(source) ?? item.label}
      trail={trail}
    >
      <Markdown pagePath={item.path} source={bodyOf(source)} />
    </PageLayout>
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
        { label: "Documentation", path: "/" },
        ...(section ? [{ label: section.title }] : []),
      ]}
    />
  );
};

/** One full changelog record, or the longer plan beside it. */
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
  const designed = entries.find(({ design }) => design === pathname);
  if (designed) {
    return (
      <DocContent
        item={{ label: `${designed.title}: design`, path: pathname }}
        key={pathname}
        pages={[]}
        trail={[
          { label: "Changelog", path: "/changelog" },
          { label: designed.title, path: designed.path },
        ]}
      />
    );
  }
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
