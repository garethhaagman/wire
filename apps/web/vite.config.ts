import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vite";
import { wireRoutesPlugin } from "./vite-plugin-routes.js";

const SITE_URL_META_BLOCK =
  /<!--\s*site-url-meta\s*-->[\s\S]*?<!--\s*end-site-url-meta\s*-->/u;
const TRAILING_SLASH = /\/$/u;

/**
 * Injects absolute canonical/og:url when VITE_SITE_URL is set; otherwise strips
 * those tags so local builds do not emit empty absolute URLs.
 */
const wireHtmlSeoPlugin = (): Plugin => ({
  name: "wire-html-seo",
  transformIndexHtml(html) {
    const siteUrl = (process.env.VITE_SITE_URL ?? "").replace(
      TRAILING_SLASH,
      ""
    );
    if (!siteUrl) {
      return html.replace(SITE_URL_META_BLOCK, "");
    }
    return html.replaceAll("__WIRE_SITE_URL__", siteUrl);
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), wireRoutesPlugin(), wireHtmlSeoPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    port: 5173,
    // The API's CORS/auth origin is pinned to :5173 (WEB_ORIGIN), so silently
    // falling back to :5174 would just break sign-in.
    strictPort: true,
    host: true,
  },
});
