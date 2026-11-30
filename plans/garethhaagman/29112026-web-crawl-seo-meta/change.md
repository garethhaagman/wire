# Web crawl SEO meta and machine-readable discovery

**Date:** 29 November 2026
**Author:** garethhaagman
**Type:** feature

## Description of change

The web app shell now exposes crawl-friendly metadata and discovery files.
Search engines and LLM agents can learn what Wire is without executing the SPA.
Authenticated workspace routes stay disallowed for indexing.

## Implementation details

- `apps/web/index.html`, richer title, description, robots, Open Graph, Twitter, theme, JSON-LD, noscript fallback, and `llms.txt` link relations
- `apps/web/public/robots.txt`, allow public auth routes and discovery files; disallow `/workspaces/`
- `apps/web/public/llms.txt`, product overview plus links to raw GitHub docs for agents
- `apps/web/public/favicon.svg` and `site.webmanifest`, brand mark and PWA-style metadata
- `apps/web/vite.config.ts`, injects canonical/`og:url` when `VITE_SITE_URL` is set; strips those tags otherwise
- `apps/web/.env.example`, documents optional `VITE_SITE_URL`

## Trade-offs

- **Chosen:** Static shell meta + `robots.txt` + `llms.txt` in Vite `public/`, because this is an SPA with no SSR and public content is only the auth shell. Absolute URL tags are optional via `VITE_SITE_URL` so local builds do not emit empty canonicals.
- **Rejected:** Full SSR/prerender for SEO, too heavy for the current auth-gated app surface. Rejected shipping a hardcoded production domain or `og:image`, no stable public origin or share image asset yet.
- **Rejected:** `sitemap.xml` without a known absolute origin, sitemap locs must be absolute URLs.

## User input

User asked to optimise crawlability with robots, llms, and meta tags:

> "can you optimise the index.html for being crawled have robots.txt llms.txt also meta tags etc"
