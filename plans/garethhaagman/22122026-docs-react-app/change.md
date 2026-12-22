# React docs site with an OpenAPI reference

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** feature

## Description of change

A React app replaces the Docsify docs site. The header links to the internal docs and to an API reference. The app builds the API reference from the committed OpenAPI spec.

## Implementation details

- `apps/docs`, now a Vite, React and Tailwind app with the same setup as `apps/web`. It renders the README, `internal-docs/` and the API reference.
- `apps/docs/vite-plugin-content.ts`, serves an allowlist of raw files at `/content/*`. Page URLs keep their `.md` paths, so a separate prefix stops a refresh from showing plain text.
- `apps/docs/Dockerfile`, builds the app and serves it on port 3000. The port and the deployment config do not change.
- `packages/ui`, now owns the theme CSS, `applyTheme`, the icon registry and `BrandMark`. These moved from `apps/web` so that web, docs and Storybook share one copy.
- `packages/ui/.storybook`, uses the shared theme and provides the icon registry. Its duplicate theme generator is gone.
- `packages/eslint-config/react-app.js`, new shared lint rules for UI apps. `apps/web` and `apps/docs` both use it.
- `apps/web`, imports the moved code from `@wire/ui`. Its appearance does not change.

## Trade-offs

- **Chosen:** a small API reference built from `@wire/ui` components, because it matches the main app and follows its theme.
- **Rejected:** a packaged OpenAPI viewer, because it brings its own design language and a second set of components.
- **Chosen:** header links for the two sections, because the user asked for them after a review of the first version.
- **Rejected:** a header switch, because the user asked to remove it.
- **Chosen:** shared theme and icon code in `@wire/ui`, because a second app now needs it.
- **Rejected:** copies of that code in `apps/docs`, because the copies would drift apart.
- **Chosen:** one deployment for both sections, because the current docs service already exists. The site must stay private, because a public site would expose the internal docs too.
- **Rejected:** a separate public API site, because nobody asked for public hosting yet.
- **Chosen:** the existing Storybook in `packages/ui`, because it already covers the design system.

## User input

The user asked for the overhaul, the switch, the OpenAPI source and design system reuse:

> "can we overhaul the internal docs site, instead have internal docs with a switch for external api doc reference which is loaded from the openapi spec. it should be in the design language of the main app reusing hte design system and should therfor eb e areact app."

The user asked for Storybook only if it was missing:

> "also to have storybook for our design system if we dont already"

The user required the same tooling and no duplicate code:

> "make sure strict typing is on we still have the lint, formatting etc that the other ui in this app. has and that we reuse the same sort of configuration and setup and that existing lint rules etc apply and we reuse design from the design package and dont recreate anything that can be reused"

The user then replaced the switch with header links:

> "also lets not have this be a switch, lets have a proper header with a link for the api reference"
