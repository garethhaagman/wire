/** The page at `/` renders the repo README; every other page path is a repo path. */
export const contentUrlFor = (pagePath: string): string =>
  pagePath === "/" ? "/content/README.md" : `/content${pagePath}`;
