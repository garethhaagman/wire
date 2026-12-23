# Theming, slots, and layouts: implementation

The public model (slots, variants, layouts, motion) is in [documentation/ui/theming-and-layout.md](../../documentation/ui/theming-and-layout.md). This page covers how `apps/web` and `@wire/ui` render it. The slot registry lives in `apps/web/src/components/shell/slot-registry.tsx`, the `SlotId` enum in `packages/ui-config/src/slots.ts`, and the resolver is `resolveUiConfig()`.

## The shell is generic

`AppShell` (`apps/web/src/components/shell/app-shell.tsx`) has no knowledge of what a "channel list" or "composer" is beyond a slot id. It reads the active layout, groups configured slots by `placement`, and renders whatever `resolveSlotComponent(slotId, variant)` returns at each placement. Swapping `activeLayoutId` (a data change) rearranges the whole shell with no code change. This was verified directly: the same shell rendered against a second, hand-authored resolved config (different theme, different composer variant) with zero code differences, producing a visibly different app (dark palette, square corners, compact composer); see the PR this doc shipped alongside for the before/after.

## How resolution becomes pixels

1. `UiConfigProvider` (`apps/web/src/lib/ui-config/config-provider.tsx`) fetches `GET /v1/workspaces/:id/ui-config` via React Query and gets back one resolved `UiConfig`.
2. `applyTheme()` (`packages/ui/src/apply-theme.ts`) calls `toCssVariables()` (`@wire/ui-config`) to turn `theme.colors` into a flat `--role-name: value` map, and writes it onto `document.documentElement` along with `--radius`, `--font-sans`/`--font-mono`/`--ui-font-display` (the `font-display` utility), and `--ui-base-size`. `google` and `custom` font sources are fetched on first use (a Google Fonts stylesheet or a `FontFace`); the fallback stack renders until they arrive. Light/dark selection comes from `theme.mode` (`"light"` by default; `"system"` follows `prefers-color-scheme`); `ColorRoles` carries an optional `dark` value per role for this.
3. Tailwind's `@theme inline` block (`packages/ui/src/styles/theme.generated.css`, imported through `@wire/ui/theme.css` by every app and Storybook) maps `--color-primary` etc. to those same custom properties, so ordinary utility classes (`bg-primary`, `text-muted-foreground`) read the live, per-session theme: no component ever reads `UiConfig` directly for color. That file is generated from `colorRolesSchema` by `toTailwindThemeCss()` (`bun run gen:theme` in `packages/ui`); never edit it by hand. See "Drift guards" below.
4. `createIconRegistry(config.theme.iconPack)` builds the `Icon` component the rest of the tree calls via `useIcon()`: config says _which pack_ (`{kind: "lucide"}`), the registry (`packages/ui/src/icon-pack.tsx`) says what that pack actually renders. A `custom` pack resolves to an inline `<svg><use></svg>` against the org's own sprite sheet URL, so a self-hosted icon set needs no app rebuild either.
5. `AppShell` renders the active layout's slots as described above.

## No flash, no blank state

`UiConfigProvider` renders children against `baseUiConfig` immediately, before the fetch resolves: `config = data?.resolved ?? baseUiConfig`. There is no loading spinner gating the shell and no error boundary that can turn a failed config fetch into a blank page: a slow or failing API call just means the shell renders the shipped default theme until the real one arrives (or indefinitely, if the fetch never succeeds), never an unstyled or missing shell. This was the behavior confirmed when test-driving the shell with no backend running at all.

## Drift guards

The schema in `@wire/ui-config` is the single source of truth; everything that has to agree with it is either generated from it or checked against it in `bun run lint` / `bun run test`:

| Guard                                                            | Catches                                                                                                                                                                               |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check:generated` (part of `bun run lint`)                       | A color role added to/removed from `colorRolesSchema` without regenerating `theme.generated.css`, i.e. a role with no `bg-<role>` utility.                                            |
| `wire-ui/no-hardcoded-colors` (`packages/eslint-plugin-wire-ui`) | Palette classes (`bg-indigo-500`, `text-white`), arbitrary colors (`bg-[#fff]`), and color literals in `style={{…}}` in `apps/web/src`: anything that would ignore an org/user theme. |
| `SlotRegistry` type (`slot-registry.tsx`)                        | A required slot (`REQUIRED_SLOT_IDS`) without a registered `default` variant: a compile error, not a blank pane.                                                                      |
| `packages/ui-config/src/ui-config.test.ts`                       | `baseUiConfig` failing its own schema, a base layout missing a required slot, a dangling `activeLayoutId`, or a color role `toCssVariables`/`toTailwindThemeCss` doesn't emit.        |
