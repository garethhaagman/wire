# Shell UI reuse and user-override merge

**Date:** 29 November 2026
**Author:** garethhaagman
**Type:** architectural-decision

## Description of change

Hardened the new shell/nav UI so it reuses `@wire/ui` primitives and the
UiConfig override path. Theme mode and sidebar prefs now share one merge
model. Nested slots stay config-driven without becoming extra AppShell columns.

## Implementation details

- `apps/api/.../ui-config.service.ts`, PATCH `/ui-config/me` deep-merges the
  incoming partial into the stored user layer so clients can send one field
- `apps/web/.../config-provider.tsx`, theme mode goes through `setUserOverride`
  (optimistic cache + FOUC localStorage mirror); listens for OS scheme changes
  when mode is `system`
- `packages/ui-config`, restored `nav.workspaceSwitcher` in base layout;
  exported `THEME_MODES` / labels; AppShell skips `NESTED_SLOT_IDS` while
  NavPrimary composes the switcher from slot config
- `packages/ui`, Button `asChild`, DropdownMenu radio/checkbox items; Badge /
  EmptyState drop arbitrary pixel sizes
- Shell call sites, account menu is DropdownMenu (not Dialog); NavItem /
  channel rows use Button; shared `WorkspaceMark`; named width constants;
  auth muted colors read theme vars; workspaces empty uses EmptyState

## Trade-offs

- **Chosen:** Server-side deep-merge on user PATCH. Clients must not be forced
  to GET-then-merge before every preference write.
- **Rejected:** Keep client-only merge via GET `/me`. Any other client that
  forgets the merge silently wipes prefs.
- **Chosen:** Nested slot composition (`NESTED_SLOT_IDS`) so the switcher stays
  inside the nav rail while config can still hide/swap it.
- **Rejected:** Mount switcher as a sibling `sidebar-left` column. That would
  split the rail into two flex children and break the visual design.
- **Chosen:** Theme mode as a typed UiConfig override (same path as sidebar).
  Org locks and resolved-config-as-truth stay intact.
- **Rejected:** localStorage-only theme mode. It bypassed locks and cross-device
  sync for the preference users change most.

## User input

User asked to fix every finding from the practice review:

> "fix them all"
