import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import { INTERNAL_PAGES } from "./src/lib/nav.js";
import { apiPages, parseApiSpec } from "./src/lib/openapi.js";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const PLANS_DIR = resolve(REPO_ROOT, "plans");
const SPEC_FILE = resolve(REPO_ROOT, "documentation/api/openapi.yaml");
const TRAILING_SLASHES = /\/+$/u;
const SITE_URL_META_BLOCK =
  /\s*<!-- site-url-meta -->[\s\S]*?<!-- end-site-url-meta -->/u;

const XML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "'": "&apos;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
};
const XML_SPECIAL = /[&'<>"]/gu;
const escapeXml = (text: string): string =>
  text.replace(XML_SPECIAL, (character) => XML_ESCAPES[character] ?? "");

/** Each changelog record's page, plus its design page when it has one. */
const changelogPages = (): string[] =>
  readdirSync(PLANS_DIR, { withFileTypes: true })
    .filter((author) => author.isDirectory())
    .flatMap((author) =>
      readdirSync(resolve(PLANS_DIR, author.name), { withFileTypes: true })
        .filter((record) => record.isDirectory())
        .flatMap((record) => {
          const folder = resolve(PLANS_DIR, author.name, record.name);
          const page = `/plans/${author.name}/${record.name}`;
          if (!existsSync(resolve(folder, "change.yaml"))) {
            return [];
          }
          return existsSync(resolve(folder, "design.md"))
            ? [`${page}/change.md`, `${page}/design.md`]
            : [`${page}/change.md`];
        })
    )
    .sort();

export const sitePaths = async (): Promise<string[]> => {
  const spec = await parseApiSpec(readFileSync(SPEC_FILE, "utf8"));
  return [
    ...INTERNAL_PAGES.map(({ path }) => path),
    ...apiPages(spec).map(({ path }) => path),
    "/changelog",
    ...changelogPages(),
  ];
};

export const buildSitemap = (siteUrl: string, paths: string[]): string => {
  const urls = paths.map(
    (path) => `  <url><loc>${escapeXml(`${siteUrl}${path}`)}</loc></url>`
  );
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
};

/**
 * The docs describe internal design, so crawlers are asked to stay out. A
 * sitemap needs full URLs, so robots.txt names one only when the site URL is known.
 */
export const buildRobotsTxt = (siteUrl: string | undefined): string =>
  [
    "# Wire docs are internal: please do not crawl or index them.",
    "User-agent: *",
    "Disallow: /",
    ...(siteUrl ? ["", `Sitemap: ${siteUrl}/sitemap.xml`] : []),
    "",
  ].join("\n");

const normaliseSiteUrl = (url: string | undefined): string | undefined =>
  url?.trim().replace(TRAILING_SLASHES, "") || undefined;

/**
 * Serves `/robots.txt` and `/sitemap.xml`, and writes them into the build.
 * `VITE_SITE_URL` gives the public address. Without it, the build leaves out
 * the sitemap and the canonical tags, because both need a full URL.
 */
export const wireSeoPlugin = (): Plugin => {
  let siteUrl: string | undefined;
  return {
    name: "wire-docs-seo",
    configResolved(config) {
      siteUrl = normaliseSiteUrl(config.env.VITE_SITE_URL);
    },
    transformIndexHtml(html) {
      return siteUrl
        ? html.replaceAll("__WIRE_SITE_URL__", siteUrl)
        : html.replace(SITE_URL_META_BLOCK, "");
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const { pathname } = new URL(req.url ?? "/", "http://docs.local");
        if (pathname !== "/robots.txt" && pathname !== "/sitemap.xml") {
          next();
          return;
        }
        // In development the sitemap uses the address the browser asked for.
        const origin = siteUrl ?? `http://${req.headers.host ?? "localhost"}`;
        if (pathname === "/robots.txt") {
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end(buildRobotsTxt(origin));
          return;
        }
        sitePaths()
          .then((paths) => {
            res.setHeader("Content-Type", "application/xml; charset=utf-8");
            res.end(buildSitemap(origin, paths));
          })
          .catch(next);
      });
    },
    async generateBundle() {
      this.emitFile({
        fileName: "robots.txt",
        source: buildRobotsTxt(siteUrl),
        type: "asset",
      });
      if (siteUrl) {
        this.emitFile({
          fileName: "sitemap.xml",
          source: buildSitemap(siteUrl, await sitePaths()),
          type: "asset",
        });
      }
    },
  };
};
