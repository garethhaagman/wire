import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const INTERNAL_DOCS_DIR = resolve(REPO_ROOT, "internal-docs");
const PUBLISHED_EXTENSION = /\.(?:md|yaml)$/u;
const CONTENT_PREFIX = "/content/";

/**
 * The full allowlist of repo files the site exposes, as repo-relative POSIX
 * paths. Nothing outside this list is ever served, so a crafted URL cannot
 * reach .env files or source.
 */
const listContentFiles = (): string[] => {
  const internalDocs = readdirSync(INTERNAL_DOCS_DIR, {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile() && PUBLISHED_EXTENSION.test(entry.name))
    .map((entry) =>
      relative(REPO_ROOT, resolve(entry.parentPath, entry.name))
        .split(sep)
        .join("/")
    );
  return ["README.md", ...internalDocs];
};

/**
 * Publishes the repo's README, internal-docs markdown, and OpenAPI spec under
 * `/content/*`: read from disk in dev, copied into `dist/content` on build.
 *
 * The prefix keeps raw files apart from page routes. A page lives at
 * `/internal-docs/api/errors.md`, so serving the raw file at that same URL
 * would show plain text on every refresh.
 */
export const wireContentPlugin = (): Plugin => ({
  name: "wire-content",
  configureServer(server) {
    server.watcher.add([INTERNAL_DOCS_DIR, resolve(REPO_ROOT, "README.md")]);
    server.watcher.on("change", (file) => {
      if (PUBLISHED_EXTENSION.test(file)) {
        server.ws.send({ type: "full-reload" });
      }
    });

    server.middlewares.use((req, res, next) => {
      const { pathname } = new URL(req.url ?? "/", "http://docs.local");
      if (!pathname.startsWith(CONTENT_PREFIX)) {
        next();
        return;
      }
      const file = pathname.slice(CONTENT_PREFIX.length);
      if (!listContentFiles().includes(file)) {
        res.statusCode = 404;
        res.end("Not found");
        return;
      }
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end(readFileSync(resolve(REPO_ROOT, file)));
    });
  },
  generateBundle() {
    for (const file of listContentFiles()) {
      this.emitFile({
        type: "asset",
        fileName: `content/${file}`,
        source: readFileSync(resolve(REPO_ROOT, file)),
      });
    }
  },
});
