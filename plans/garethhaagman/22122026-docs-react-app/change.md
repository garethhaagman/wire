# React docs site with an OpenAPI reference

**Date:** 22 December 2026
**Author:** garethhaagman
**Type:** feature

## Description of change

A React app replaces the Docsify docs site. The header links to the internal docs and to an API reference. The app builds the API reference from the committed OpenAPI spec. A signed-in reader can send requests from it. The site also has a changelog built from `plans/`, and an `llms.txt` file that links to every page as Markdown.

## Implementation details

- `apps/docs`, now a Vite, React and Tailwind app with the same setup as `apps/web`. It renders the README, `internal-docs/` and the API reference.
- `apps/docs/vite-plugin-content.ts`, serves an allowlist of raw files at `/content/*`. Page URLs keep their `.md` paths, so a separate prefix stops a refresh from showing plain text.
- `apps/docs/Dockerfile`, builds the app and serves it on port 3000. The port and the deployment config do not change.
- `packages/ui`, now owns the theme CSS, `applyTheme`, the icon registry and `BrandMark`. These moved from `apps/web` so that web, docs and Storybook share one copy.
- `packages/ui/.storybook`, uses the shared theme and provides the icon registry. Its duplicate theme generator is gone.
- `packages/eslint-config/react-app.js`, new shared lint rules for UI apps. `apps/web` and `apps/docs` both use it.
- `apps/web`, imports the moved code from `@wire/ui`. Its appearance does not change.
- `apps/api/src/common/openapi`, adds the response envelope, examples and errors to the exported spec. Responses from the API do not change.
- `apps/api` query decorators, now list only the options an endpoint reads. No endpoint reads `sort`, three read `search`, and only `list_channels` reads filters. The API still accepts the others.
- `apps/docs/src/lib/record-options.ts`, finds the list endpoint for each id in the spec. The request form uses it to offer the reader's own workspaces, channels and messages.
- `apps/docs/src/components/page-layout.tsx`, the one layout that every page uses. It draws the title, the text column, the side column and the footer. The changelog now has a sidebar like the other two sections.
- `apps/docs/src/components/account-controls.tsx`, shows a profile picture that opens a menu. The menu holds the theme choice and the log out button.
- `packages/ui/src/icon-pack.tsx`, gains a `github` icon for the header link.
- `DOCS_ORIGIN`, a new optional API setting. It lets the docs site sign in and send requests.
- `packages/ui`, gains the spotlight search parts and `PasswordInput`, moved from `apps/web`.
- `apps/mcp`, reads the data schema from inside the envelope.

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
- **Chosen:** examples built from the DTO fields at export, because the fields already have them. **Rejected:** examples written by hand for each endpoint, because they would go out of date.
- **Chosen:** sign-in with the API's own session cookie, because it needs no new kind of credential. Requests act on real data, so the form says so and never preselects what a DELETE removes.
- **Chosen:** optional filters start empty in the form, because a filter copied from an example can hide every result. The cURL example still shows them.
- **Chosen:** one layout that always keeps space for the side column, because the text then stays in the same place on every page. **Rejected:** a separate layout for endpoint pages, because the title and text moved between sections.
- **Chosen:** the "Sign in" and theme buttons stay in the header for a signed-out reader, because there is no profile picture to hold them.

## User input

The user asked for the overhaul, the switch, the OpenAPI source and design system reuse:

> "can we overhaul the internal docs site, instead have internal docs with a switch for external api doc reference which is loaded from the openapi spec. it should be in the design language of the main app reusing hte design system and should therfor eb e areact app."

The user asked for Storybook only if it was missing:

> "also to have storybook for our design system if we dont already"

The user required the same tooling and no duplicate code:

> "make sure strict typing is on we still have the lint, formatting etc that the other ui in this app. has and that we reuse the same sort of configuration and setup and that existing lint rules etc apply and we reuse design from the design package and dont recreate anything that can be reused"

The user then replaced the switch with header links:

> "also lets not have this be a switch, lets have a proper header with a link for the api reference"

The user asked for readable pages, examples and live requests:

> "also lets make the docs easier to read with syntax highlighting and pretty viewing. also lets make sure this api reference is generated from jsut the opneapi reference. include examples of the request and response (those should potenitally be in the openapi yaml already if not ) and if i log in to the site it lets me send requests."

The user asked for the layout of a docs site they like, `llms.txt` and the changelog:

> "incorporate styling elements (page layout, headers, effectively things that make this more readable, easeier to use etc, easily navigable). also autmoatically generate the llms.txt with the links for all the individual pages of the docs so that an agent can easily navigate the docs. like this for the docs site - including the changelog from out internal changelog on this repo"

The user corrected the method badges:

> "these labels should be the same width and centered text"

The user then corrected the endpoint pages and the request form:

> "we dont need to inline the example line if we show the ocmplete example on the right.remove these. also  on endpoints that require authentication indicate this more ssublty and in. adiferent place - also prettify example requests so they done overflow the container as they do now. send request should be better lcocated and we should prefill the request not show an empty modal. we should have dropdowns where there are clear enumu options for example and supported options"

The user asked for one layout, a GitHub link and an account menu:

> "remove the internal documentation banner from everywhere. force all pages in the app to share a common shared layout"

> "have a link to the github with the github icon in the header."

> "also instead of showing the user email in the corner have there be a profile picture in the top right with the pop out have the dark light selector and the log out button on it"
