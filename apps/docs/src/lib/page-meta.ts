const SITE_NAME = "Wire docs";
const TRAILING_SLASHES = /\/+$/u;

/** The public address, when the build knows it. */
const siteUrl = (): string =>
  import.meta.env.VITE_SITE_URL?.replace(TRAILING_SLASHES, "") ||
  window.location.origin;

const setMeta = (
  attribute: "name" | "property",
  key: string,
  content: string
): void => {
  let tag = document.head.querySelector<HTMLMetaElement>(
    `meta[${attribute}="${key}"]`
  );
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.append(tag);
  }
  tag.content = content;
};

const setCanonical = (href: string): void => {
  let link = document.head.querySelector<HTMLLinkElement>(
    'link[rel="canonical"]'
  );
  if (!link) {
    link = document.createElement("link");
    link.rel = "canonical";
    document.head.append(link);
  }
  link.href = href;
};

/** What search engines and link previews show for the page on screen. */
export const setPageMeta = ({
  description,
  path,
  title,
}: {
  description: string;
  path: string;
  title: string;
}): void => {
  const fullTitle = `${title} | ${SITE_NAME}`;
  const url = `${siteUrl()}${path}`;
  setMeta("name", "description", description);
  setMeta("property", "og:title", fullTitle);
  setMeta("property", "og:description", description);
  setMeta("property", "og:url", url);
  setMeta("property", "og:type", "article");
  setMeta("name", "twitter:title", fullTitle);
  setMeta("name", "twitter:description", description);
  setCanonical(url);
};
