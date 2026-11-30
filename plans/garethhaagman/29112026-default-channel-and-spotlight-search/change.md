# Default channel selection + spotlight search

**Date:** 29 November 2026
**Author:** garethhaagman
**Type:** feature

## Description of change

The app always landed on "no channel selected" after login or reload. Now it
redirects to the user's last-opened channel, or the first joined channel if
none was recorded yet. The topbar search icon became a thin inline search bar
that opens a spotlight-style command palette on click or Cmd/Ctrl+K. The
spotlight searches channels, people, and messages together, and can jump to a
channel, a message's thread, or a person's profile.

## Implementation details

- `lib/ui-config/last-channel-state.ts` (new), stores the last-opened channel
  per workspace under `extensions.lastChannel.byWorkspaceId`, same
  base-to-org-to-user override mechanism as `sidebar-state.ts`'s collapse flag.
- `features/channels/components/channel-view.tsx`, records the active channel
  into that state on mount, alongside the existing mark-as-read effect.
- `routes/workspaces/[id].tsx`, on mount, redirects to the last-recorded
  channel, falling back to the first joined channel, instead of only
  rendering an empty state.
- `features/workspace-shell/workspace-shell-context.tsx`, added
  `isSpotlightOpen`/`closeSpotlight` and a global Cmd/Ctrl+K listener;
  `openSearch` now toggles the spotlight instead of navigating to
  `/workspaces/:id/search`.
- `features/search/components/spotlight-search.tsx` (new), a `Dialog`
  positioned near the top of the viewport. Combines three sources: joined
  channels filtered client-side (list is already small and cached), members
  via the existing `?search=` server filter, and messages via the existing
  `/v1/search` endpoint.
- `features/members/components/member-profile-dialog.tsx` (new), a minimal
  profile dialog (name, email, role) opened from a spotlight person result;
  there was no profile destination in the app before this.
- `components/shell/slots/topbar.tsx`, replaced the icon-only search button
  with a thin inline search trigger showing a `⌘K` hint.
- `features/workspace-shell/workspace-layout.tsx`, mounts `SpotlightSearch`
  once per workspace so Cmd/Ctrl+K works from any route, not just while the
  topbar is on screen.

The `/workspaces/:id/search` route and its `SearchPanel` component are
unchanged and still reachable directly; nothing links to them anymore since
`openSearch` now opens the spotlight.

## Trade-offs

- **Chosen:** reuse the existing `Dialog` primitive from `@wire/ui` with a
  repositioned `DialogContent` (top-anchored instead of centered), rather than
  building a new modal primitive or porting the user-supplied Next.js/shadcn
  component verbatim. The supplied component assumed a plain Tailwind/shadcn
  setup with no token system; porting it as-is would have hardcoded colors
  and bypassed `@wire/ui-config` theming, which `wire-ui/no-hardcoded-colors`
  and this repo's design-system skill both rule out.
- **Chosen:** client-side filtering for channel results instead of a new
  server-side channel search endpoint. Channel lists are already fetched in
  full for the sidebar and are small per workspace; adding a `search` query
  param to the channels controller was unnecessary surface area for this.
- **Chosen:** a new minimal member-profile dialog over skipping the "jump to
  profile" requirement, since no profile destination existed anywhere in the
  app yet. Confirmed with the user rather than guessing.
- **Rejected:** keeping `openSearch` as a route navigation to a full-page
  search view, because the requirement was specifically an inline/spotlight
  interaction pattern, not a dedicated page.

## User input

The user asked for three things: (1) always default to the last-selected
channel, never leave it unselected; (2) an inline thin search bar at the top
that expands into a Cmd/Ctrl+K spotlight, returning channel, people, and
message results with the ability to jump to a thread or a user's profile; (3)
a visual reference screenshot for the spotlight's look or layout. The user
also pasted a generic "integrate this shadcn/Next.js component" instruction
set with a literal `apple-spotlight.tsx`, but this codebase is Vite + React
Router with its own `@wire/ui` design-system package, not Next.js/shadcn, so
that literal component was not used; the spotlight was built natively against
existing primitives instead.

When asked what clicking a person result should do, given no profile page
existed yet, the user chose: "Open a new member profile panel (Recommended)".

## Follow-up fixes (same day, post-review)

The user reviewed the first pass against screenshots and flagged four
problems, fixed in the same change:

- **Spotlight too narrow.** Widened `DialogContent` from `max-w-xl` to
  `max-w-3xl` in `spotlight-search.tsx`.
- **People showed up with no query typed.** The initial fix
  (`useMembers(..., { enabled: hasQuery })`) only suppressed the _fetch_;
  React Query still serves whatever's cached for that query key while
  disabled, so a previously-cached empty-search result kept rendering. Fixed
  by gating `members`/`messages` directly at the read site in
  `spotlight-search.tsx` (`hasQuery ? data?.items ?? [] : []`), independent of
  cache state. `features/members/hooks.ts`'s `useMembers` also gained a real
  `enabled` option (mirroring `useSearch`'s existing pattern) so the fetch
  itself stays suppressed too.
- **Horizontal scrollbar in the message list.** `MessageList`'s root was
  `flex-1` without `min-w-0`; a flex item's default `min-width: auto` means it
  won't shrink below its content's intrinsic width, so a long unbroken
  message body (e.g. a URL) forced the row wider than the channel+thread-panel
  layout, producing a sideways scrollbar. Fixed by adding `min-w-0` to
  `message-list.tsx`'s container and `break-words` to the message body text in
  `message-item.tsx`.
- **Em dashes in user-visible UI text.** Two were found: the topbar's channel
  topic separator (`, {topic}` to `({topic})` in `topbar.tsx`) and the
  webhook signing-secret notice (`webhooks-panel.tsx`). Both predate this
  change but were only caught now.

### Lint rule gap found and fixed

The topbar em dash should have been caught by the existing
`wire/no-em-dash` ESLint rule (`packages/eslint-config/rules/no-em-dash.js`),
which already checks string literals, template literals, and comments. It
wasn't, because JSX text children are `JSXText` AST nodes, a case the rule
never visited. Extended the rule with a `JSXText` handler. Verified against a
scratch component and confirmed the existing ~90 pre-existing em-dash
instances repo-wide are all in code comments (not UI strings), so this
extension did not surface any new violations beyond the two already fixed by
hand.

No user input on the lint-rule extension specifically beyond "extend the
existing lint rule"; the JSXText gap and its scope (comments vs. UI strings)
were investigated and decided autonomously.
