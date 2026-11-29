# Design system expansion and collapsible sidebar

**Date:** 29 November 2026
**Author:** garethhaagman
**Type:** feature

## Description of change

Expanded `@wire/ui` with themed Radix-based primitives and added two new lint rules to keep the design system consistent. Rebuilt the sidebar as a collapsible icon rail with a workspace switcher and a user profile menu. Fixed a bug where toggling sidebar collapse silently erased the user's saved dark/light mode. Made dark/light mode switch instantly instead of waiting on a server round-trip.

## Implementation details

- `packages/ui/src/`: added `select`, `dialog`, `dropdown-menu`, `avatar`, `switch`, `tooltip`, `collapsible`, `separator`, `badge`, `scroll-area`, `checkbox`, `radio-group`, `textarea`, each with a Storybook story, built on new `@radix-ui/react-*` dependencies and styled only with existing theme tokens (no new color roles or radius values needed).
- `packages/eslint-plugin-wire-ui/rules/no-native-form-controls.js`: new rule banning raw `<select>`/`<option>`/`<textarea>`/checkbox/radio inputs and direct Radix/headless-UI imports outside `packages/ui`, enabled in `apps/web/eslint.config.js`.
- `packages/eslint-plugin-wire-ui/rules/sentence-case-dropdown-labels.js`: new rule flagging Title Case or ALL CAPS static text inside `SelectItem`/`DropdownMenuItem`/`DropdownMenuLabel`/etc, with a sentence-case suggestion. Dynamic content (`{member.role}`) is ignored.
- `apps/web/src/features/members/components/members-panel.tsx`: swapped the one existing native `<select>` (member role picker) for the new `Select` component, the only violation the new lint rule caught.
- `apps/web/src/components/shell/slots/nav-primary.tsx`: rebuilt as a collapsible icon rail (icon-only <-> labeled widths), with a bottom-left avatar button opening a `Dialog` containing a Settings link and a dark/light `Switch`.
- `apps/web/src/components/shell/slots/workspace-switcher.tsx`: new component for the previously-unimplemented `nav.workspaceSwitcher` slot id in `packages/ui-config`; shows the current workspace's branding and a `DropdownMenu` to switch between workspaces. Registered in `slot-registry.tsx`; removed from `baseUiConfig`'s default layout slots map since it's composed directly inside `nav-primary.tsx` rather than mounted as an independent flex sibling.
- `apps/web/src/components/shell/slots/channel-list.tsx`: simplified back to a plain channel list (an earlier Developer/audit-log section was added then removed per user feedback mid-session).
- `packages/ui-config/src/resolve.ts`: exported the resolver's internal `deepMerge` helper (previously private), now reused by `apps/api`'s `UiConfigService.setUserLayer` to merge an incoming partial override into the existing stored layer before writing it, since the underlying DB write (`update members set ui_config_override = $2`) replaces the whole column, it never merges on its own.
- `apps/api/src/ui-config/`: added `GET /v1/workspaces/:id/ui-config/me` (returns the caller's raw stored override) and made `setUserLayer` deep-merge server-side; regenerated `internal-docs/api/openapi.yaml`.
- `apps/web/src/lib/ui-config/config-provider.tsx` + `apply-theme.ts`: `setThemeMode` now writes the new mode straight into the React Query cache (instant, no flash) while still PATCHing in the background for persistence across devices; `localStorage` is kept only as a pre-paint cache to avoid FOUC on the next load, not the source of truth.

## Trade-offs

- **Chosen:** merge the user's partial PATCH server-side (`setUserLayer` reads, merges, writes). **Rejected:** merging client-side before every PATCH call (what was implemented first), because the server already has the authoritative stored layer and merging there removes an entire class of "client sent a stale merge" races, at the cost of one extra DB read per PATCH, which this endpoint's traffic doesn't make meaningful.
- **Chosen:** instant, locally-applied theme mode (cache write + background PATCH) over waiting on the PATCH response. **Rejected:** staying fully server-round-trip-driven, because every color role already ships both light and dark values, so waiting on a network request to flip a CSS class is unnecessary latency the data model doesn't require.
- **Chosen:** compose the workspace switcher directly inside `nav-primary.tsx` rather than rendering `nav.workspaceSwitcher` as an independent flex sibling slot. **Rejected:** the literal "each slot renders separately" approach, because it produced two visually separate boxed columns instead of one cohesive rail; the registry entry is kept so a custom layout can still opt into mounting it independently later.
- **Chosen:** Radix primitives wrapped in Wire's own `cn()`/token-class convention over adopting shadcn's CLI/default styling wholesale. **Rejected:** copying shadcn's generated components as-is, because they hardcode Tailwind palette classes that would fail `wire-ui/no-hardcoded-colors` and bypass the org/user theming system entirely.

## User input

User-driven throughout, with several direction changes during implementation:

> "add in a lint rule to ban built in standard ui like this dropdown... install the base shadcn components we may want to use... use semantic colour and style tokens across the board... the sidebar and channels should be collapsible... there should be a user profile at the bottom left... the sidebar should also be expandable and there should be collapsible sections including a developer section which contains things like the audit log"

> "i meant that developer shoudl be an option in the sidebar not in the channels we dont want to mix concerns"

> "collapsing the sidebar causes the theme to change from what the user set" (bug report, root-caused to the PATCH-replaces-whole-layer behavior)

> "is the implementation of dark/light mode standard/normal ? isnt this usually a cookie or something it seems a lot to do a patch of the whole ui cinfig each time we change" -> "make it instant and we dont need to do a update the config should contain both a dark and light mode by default so no update is required"

> "add to the changelog" (dropdowns): "dropdowns like this should always be sentence case add a lint rule and fix."

The Developer/audit-log section was built, then removed by explicit user request ("remove developers section") once the sentence-case and collapse-scope questions clarified that Channels should never collapse/hide, only the icon rail should.
