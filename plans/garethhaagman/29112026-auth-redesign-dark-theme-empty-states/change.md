# Auth screen redesign, dark-mode default, standard layouts, and EmptyState

**Date:** 29 November 2026
**Author:** garethhaagman
**Type:** feature

## Description of change

Redesigned the login and signup screens to match a supplied reference layout.
Replaced the auth background shader with a new "Plasma / Diamonds" pattern.
Made dark mode the app's default theme, with a working Light/Dark/System
picker in the account menu. Added two standard page layouts and a lint rule
that flags routes building their own custom page scaffold. Added an
`EmptyState` primitive built on Hairline's interactive illustrations, and
migrated existing ad-hoc "no data" placeholders to use it, including the
previously-missed "No channel selected" state.

## Implementation details

- `apps/web/src/components/auth/auth-shader.tsx`, swapped the fragment
  shader's shape/particle/palette from the prior "Waves / Bokeh / Tidepool"
  config to "Plasma / Diamonds", keeping the same reduction pattern, motion
  gating, and cleanup structure already in place.
- `apps/web/src/components/auth/auth-layout.tsx`, rebuilt as a fixed-dark left
  panel (independent of the app's light/dark/system setting, same precedent
  as the shader's own hardcoded illustration colors) with centered content,
  and a flush shader panel on the right with no padding or rounded corners.
- `apps/web/src/styles/globals.css`, added `.auth-panel` and two muted-text
  variants that repin the same CSS custom properties `applyTheme()` already
  writes (`--background`, `--foreground`, `--card`, etc.) to fixed dark
  values for everything nested inside, so `@wire/ui` primitives (`Button`,
  `Input`, `Label`) render correctly dark on the auth screen with zero
  component changes.
- `packages/ui-config/src/schema.ts` and `base-config.ts`, flipped
  `theme.mode`'s default from `"light"` to `"dark"`.
- `apps/web/src/components/shell/slots/nav-primary.tsx`, replaced the
  previous binary dark-mode `Switch` with a three-way Light/Dark/System
  control, wired to the existing `setThemeMode`/`useThemeMode` client-side
  persistence (unrelated in-flight work by another session later refined this
  into a `DropdownMenuRadioGroup` using shared `THEME_MODES` constants; the
  three-way behavior itself is what this change added).
- `apps/web/src/components/layouts/centered-card-layout.tsx` (new), the
  "centered card" standard layout, extracted from what `/workspaces` had
  hand-rolled. The other standard layout is the pre-existing workspace shell
  (`AppShell`/`WorkspaceLayout`), formalized by name rather than rebuilt.
- `apps/web/src/routes/workspaces/index.tsx`, migrated to
  `CenteredCardLayout`.
- `packages/eslint-plugin-wire-ui/rules/require-standard-layout.js` (new),
  flags a route file building its own top-level `min-h-dvh`/`min-h-screen`
  scaffold instead of composing `CenteredCardLayout`, `AuthLayout`,
  `AppShell`, or `WorkspaceLayout`. Registered in `apps/web/eslint.config.js`.
- `packages/ui/src/empty-state.tsx` (new), centers a Hairline figure
  (`@lucasmarkes/hairline`, added as a dependency of `packages/ui`) above a
  heading, optional description, and optional action. `--hairline-*` CSS
  custom properties are bound to Wire's own color tokens so the figure
  themes correctly in light and dark with no extra wiring at call sites.
- `packages/eslint-plugin-wire-ui/rules/use-empty-state.js` (new), flags a
  hand-rolled centered `div`/`p` whose text reads like an empty-state message
  (`"No X yet"`, `"Nothing here"`, or a `"Select/choose/pick a ..."` prompt).
  Scoped narrowly to the centered full-pane shape
  (`items-center`+`justify-center`) specifically to avoid false-positiving on
  legitimate compact inline list rows (e.g. `webhooks-panel.tsx`'s
  `<li>No endpoints yet.</li>`), which were checked by hand and left as-is.
- Migrated three genuine full-pane empty states to `EmptyState`:
  `features/messages/components/message-list.tsx` ("No messages yet"),
  `features/search/components/search-panel.tsx` ("No results"), and
  `routes/workspaces/[id].tsx` ("No channel selected", missed in the first
  pass, added after the user flagged the screenshot still showing plain
  text).

## Trade-offs

- **Chosen:** a fixed-dark auth panel achieved by repinning CSS custom
  properties on a `.auth-panel` scope, not a new set of auth-specific
  component variants. **Why:** `@wire/ui` primitives already read
  `--background`/`--foreground`/etc.; repinning those variables for one
  subtree reuses every primitive unmodified, whereas new variants would
  duplicate `Button`/`Input` styling and drift from the token system.
- **Chosen:** Hairline (`@lucasmarkes/hairline`) as a full npm dependency
  (interactive components), not vendored static SVGs. **Why:** the package is
  actually an interactive isometric illustration library (33 pointer-reactive
  figures with built-in reduced-motion and theme handling), not a flat icon
  set; vendoring static SVGs would have thrown away the part that made it
  worth using.
- **Chosen:** scope the `use-empty-state` lint rule to only the centered
  full-pane shape. **Rejected:** a broader "any string matching empty-state
  copy" rule. **Why:** an early broader draft would have flagged legitimate,
  correct compact empty rows inside dense list/table UIs (agents, webhooks,
  audit log, thread replies), which read worse as a full illustrated
  `EmptyState`; this was discovered by checking each of the 6 initial
  candidate call sites individually rather than migrating all of them
  mechanically.
- **Chosen:** figure selection for "No channel selected" was done by
  rendering several Hairline figures side-by-side in Storybook and comparing
  legibility at the actual render size, after two earlier guesses (`hub`,
  then `relay`) were rejected by the user as not fitting or too busy at
  small size. Landed on `terminal` (a window/panel shape, legible small).
  **Why:** picking by reading the figure's text description alone (as done
  initially) was unreliable; a visual side-by-side comparison was the only
  way to find a figure that was both semantically apt and legible at the
  ~170px render size the component uses.

## User input

Initial request (paraphrased): redesign the login screen to match a supplied
screenshot, without GitLab/GitHub sign-in buttons but the same copy, shader on
the right, replace the shader with a supplied Plasma/Diamonds HTML snippet.
Dark mode should be the default across the app but user-settable to dark,
light, or system. Empty states and two standard layouts should be automatic
and lint-enforced, reusing UI rather than custom implementations. Use Hairline
(github.com/lucasmarkes/hairline) icons centered in empty states.

Follow-up, verbatim: "ths should have a hairline" (with a screenshot showing
the "No channel selected" state still as plain text, missed in the first
pass). Then, in sequence: "more relevant hairline", "slightly smaller . use a
different hairline", "different", "sightly bigger", iterative refinement of
the figure choice and render size for that specific empty state, resolved by
visual comparison rather than further guessing.

> "we should also have empty states and standard layouts (2 of them) that are
> automaticaly applied and enforced with lint so we do not create pages that
> are custom we want to avoid cusotm implmentation as muc has possible and
> reuse ui as much as possible rather than reimplementing or recreating
> similar components."
