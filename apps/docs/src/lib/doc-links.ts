const REPO_URL = "https://github.com/garethhaagman/wire/blob/main";
const HAS_SCHEME = /^[a-z][a-z\d+.-]*:/iu;
const ORIGIN = "http://docs.local";

/** The page at `/` renders the repo README; every other page path is a repo path. */
export const contentUrlFor = (pagePath: string): string =>
  pagePath === "/" ? "/content/README.md" : `/content${pagePath}`;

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
  if (!pathname.startsWith("/internal-docs/")) {
    return `${REPO_URL}${pathname}${hash}`;
  }
  return pathname.endsWith("/")
    ? `${pathname}README.md${hash}`
    : `${pathname}${hash}`;
};
