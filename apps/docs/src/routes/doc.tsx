import { useLocation } from "react-router-dom";
import { Markdown } from "@/components/markdown.js";
import {
  PageError,
  PageLoading,
  PageNotFound,
} from "@/components/page-states.js";
import { useDoc } from "@/lib/content-queries.js";
import type { NavItem } from "@/lib/nav.js";
import { findNavItem } from "@/lib/nav.js";
import { usePage } from "@/lib/use-page.js";

const DocContent = ({ item }: { item: NavItem }): React.JSX.Element => {
  const { data: source, isError, refetch } = useDoc(item.path);
  usePage(item.label, source !== undefined);

  if (isError) {
    return <PageError onRetry={refetch} />;
  }
  if (source === undefined) {
    return <PageLoading />;
  }
  return <Markdown pagePath={item.path} source={source} />;
};

const DocNotFound = (): React.JSX.Element => {
  usePage("Page not found", true);
  return <PageNotFound homeLabel="Go to the docs home" homePath="/" />;
};

export const DocPage = (): React.JSX.Element => {
  const { pathname } = useLocation();
  const item = findNavItem(pathname);
  return item ? <DocContent item={item} key={item.path} /> : <DocNotFound />;
};
