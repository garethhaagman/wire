import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";
import {
  API_MARKDOWN_URL,
  apiOverviewMarkdown,
  operationMarkdown,
  operationMarkdownUrl,
} from "./src/lib/api-markdown.js";
import {
  CHANGELOG_MARKDOWN_URL,
  changelogMarkdown,
  isChangelogDesign,
  isChangelogRecord,
  newestFirst,
} from "./src/lib/changelog.js";
import {
  parseChangelogRecord,
  recordMarkdown,
  toChangelogEntry,
} from "./src/lib/changelog-record.js";
import { contentUrlFor } from "./src/lib/content-url.js";
import { buildLlmsTxt } from "./src/lib/llms-txt.js";
import { parseApiSpec } from "./src/lib/openapi.js";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DOCUMENTATION_DIR = resolve(REPO_ROOT, "documentation");
const CHANGELOG_DIR = resolve(REPO_ROOT, "plans");
const README = resolve(REPO_ROOT, "README.md");
const SPEC_FILE = "documentation/api/openapi.yaml";
const PUBLISHED_EXTENSION = /\.(?:md|yaml)$/u;

const readRepoFile = (file: string): string =>
  readFileSync(resolve(REPO_ROOT, file), "utf8");

/** Every file under a directory, as repo-relative POSIX paths. */
const listFiles = (directory: string): string[] =>
  readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      relative(REPO_ROOT, resolve(entry.parentPath, entry.name))
        .split(sep)
        .join("/")
    );

/**
 * Everything the site publishes besides the app, keyed by its path on the site.
 * Nothing outside this map is ever served, so a crafted URL cannot reach .env
 * files or source.
 */
export const buildSiteContent = async (): Promise<Map<string, string>> => {
  const planFiles = listFiles(CHANGELOG_DIR);
  const designs = new Set(planFiles.filter(isChangelogDesign));
  const repoFiles = [
    "README.md",
    ...listFiles(DOCUMENTATION_DIR).filter((file) =>
      PUBLISHED_EXTENSION.test(file)
    ),
    ...designs,
  ];
  const content = new Map(
    repoFiles.map((file) => [`content/${file}`, readRepoFile(file)])
  );

  const changelog = newestFirst(
    planFiles.filter(isChangelogRecord).map((file) => {
      const record = parseChangelogRecord(file, readRepoFile(file));
      const design = file.replace("change.yaml", "design.md");
      const hasDesign = designs.has(design);
      const entry = toChangelogEntry(
        file,
        record,
        hasDesign ? design : undefined
      );
      content.set(
        contentUrlFor(entry.path).slice(1),
        recordMarkdown(record, hasDesign)
      );
      return entry;
    })
  );
  content.set("content/changelog.json", JSON.stringify(changelog));
  content.set(CHANGELOG_MARKDOWN_URL.slice(1), changelogMarkdown(changelog));

  const spec = await parseApiSpec(readRepoFile(SPEC_FILE));
  content.set(API_MARKDOWN_URL.slice(1), apiOverviewMarkdown(spec));
  for (const operation of spec.groups.flatMap((group) => group.operations)) {
    content.set(
      operationMarkdownUrl(operation.id).slice(1),
      operationMarkdown(operation, spec)
    );
  }

  content.set(
    "llms.txt",
    buildLlmsTxt({
      changelog,
      readPage: (path) =>
        readRepoFile(path === "/" ? "README.md" : path.slice(1)),
      spec,
    })
  );
  return content;
};

/**
 * Publishes the repo's docs, changelog and OpenAPI spec under `/content/*`,
 * with a Markdown page per endpoint and `/llms.txt` generated from them: built
 * on request in dev, written into `dist` on build.
 *
 * The prefix keeps raw files apart from page routes. A page lives at
 * `/documentation/api/errors.md`, so serving the raw file at that same URL
 * would show plain text on every refresh.
 */
export const wireContentPlugin = (): Plugin => ({
  name: "wire-content",
  configureServer(server) {
    server.watcher.add([DOCUMENTATION_DIR, CHANGELOG_DIR, README]);
    server.watcher.on("change", (file) => {
      if (PUBLISHED_EXTENSION.test(file)) {
        server.ws.send({ type: "full-reload" });
      }
    });

    server.middlewares.use((req, res, next) => {
      const { pathname } = new URL(req.url ?? "/", "http://docs.local");
      if (!(pathname.startsWith("/content/") || pathname === "/llms.txt")) {
        next();
        return;
      }
      buildSiteContent()
        .then((content) => {
          const source = content.get(pathname.slice(1));
          res.statusCode = source === undefined ? 404 : 200;
          res.setHeader("Content-Type", "text/plain; charset=utf-8");
          res.end(source ?? "Not found");
        })
        .catch(next);
    });
  },
  configurePreviewServer(server) {
    // Without a charset, browsers guess one and can garble the Markdown.
    server.middlewares.use((req, res, next) => {
      const { pathname } = new URL(req.url ?? "/", "http://docs.local");
      const isMarkdown =
        pathname === "/llms.txt" ||
        (pathname.startsWith("/content/") && pathname.endsWith(".md"));
      if (isMarkdown) {
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
      }
      next();
    });
  },
  async generateBundle() {
    for (const [fileName, source] of await buildSiteContent()) {
      this.emitFile({ type: "asset", fileName, source });
    }
  },
});
