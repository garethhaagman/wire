import {
  isChangelogDesign,
  isChangelogRecord,
  recordPagePath,
} from "./changelog.js";

export const REPO_URL = "https://github.com/garethhaagman/wire";
const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/iu;
const ORIGIN = "http://docs.local";

/**
 * Maps a link written for the repo on disk to where it lives on this site.
 * Links to files the site does not publish (source, skills) go to GitHub.
 */
export const resolveDocHref = (pagePath: string, href: string): string => {
  if (HAS_SCHEME.test(href) || href.startsWith("#")) {
    return href;
  }
  const { pathname, hash } = new URL(href, `${ORIGIN}${pagePath}`);
  if (pathname === "/README.md") {
    return `/${hash}`;
  }
  if (pathname === "/internal-docs/api/openapi.yaml") {
    return "/api";
  }
  const file = pathname.slice(1);
  if (isChangelogRecord(file)) {
    return `${recordPagePath(file)}${hash}`;
  }
  if (isChangelogDesign(file)) {
    return `${pathname}${hash}`;
  }
  if (!pathname.startsWith("/internal-docs/")) {
    return `${REPO_URL}/blob/main${pathname}${hash}`;
  }
  return pathname.endsWith("/")
    ? `${pathname}README.md${hash}`
    : `${pathname}${hash}`;
};
