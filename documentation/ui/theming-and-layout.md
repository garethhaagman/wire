# Theming, slots, and layouts

## Slots: the modularity boundary

A **slot** is a named mount point the app shell always knows how to render into: the primary nav rail, the channel sidebar, the message composer, and so on. The full set is the `SlotId` enum:

```typescript
type SlotId =
  | "nav.primary"
  | "nav.workspaceSwitcher"
  | "sidebar.channelList"
  | "topbar"
  | "composer"
  | "thread.panel"
  | "search.trigger"
  | "command.palette";
```

Config can arrange, resize, and reskin a slot, and pick which registered **variant** renders into it, but it cannot invent a new slot id, and it cannot make a required slot disappear. This is the concrete answer to "fully customizable, but a user can't break their own interface": the set of things that must exist somewhere never shrinks to zero, only their presentation does.

### Required slots

```typescript
const REQUIRED_SLOT_IDS = [
  "nav.primary",
  "sidebar.channelList",
  "composer",
] as const;
```

The resolver checks the active layout against this list after every merge. A custom layout missing a required slot gets that slot backfilled from the base layout's config, with a warning: never silently dropped, never a 500, never a blank pane where the composer should be. Everything in `SlotId` but not in `REQUIRED_SLOT_IDS` (e.g. `command.palette`) is genuinely optional: an org or user can place it, hide it (`placement: "hidden"`), or leave it unconfigured.

### Variants are a code-side registry, not config

```typescript
const registry: Partial<Record<SlotId, Record<string, SlotComponent>>> = {
  "nav.primary": { default: NavPrimaryDefault },
  "sidebar.channelList": { default: ChannelListDefault },
  topbar: { default: TopbarDefault },
  composer: { default: ComposerDefault, compact: ComposerCompact },
};
```

Config's `slot.variant` field is just a string key into this registry. Registering a new variant (a denser composer, a collapsed-by-default channel list) is additive: append an entry, existing configs are unaffected, and a config written against a newer app version that references a variant an older deployment hasn't registered yet falls back to `"default"` rather than failing to render. This is the same forward-compat posture as `extensions` in the schema (see [config-schema.md](./config-schema.md)), applied to "what renders" instead of "what value a field has."

## Layouts: more than one per org, admin can still pin one

A `Layout` is a named set of slot placements:

```typescript
interface Layout {
  id: string;
  name: string;
  description?: string;
  slots: Partial<
    Record<
      SlotId,
      {
        placement: SlotPlacement;
        variant: string;
        props: Record<string, unknown>;
      }
    >
  >;
}
```

`UiConfig.layouts` is an array, and `activeLayoutId` picks which one is live. Because `layouts` and `activeLayoutId` are ordinary overridable fields, a user can author and switch to their own custom layout the same way they'd change a color: there is no special "custom layout" mechanism distinct from the base mechanism. An org that wants to **enforce** one layout workspace-wide locks `activeLayoutId` (see [admin-policy.md](./admin-policy.md)), and can go further and lock `layouts` itself, which prevents even defining alternatives, not just switching to them.

`SlotPlacement` is `"sidebar-left" | "sidebar-right" | "top" | "bottom" | "floating" | "hidden"`, deliberately a small, layout-engine-agnostic set rather than pixel positions or grid coordinates, so a layout document stays meaningful across a future shell rewrite (flexbox today, something else later) as long as the placement vocabulary is still honored.

## Motion

`motion.enabled` is a global kill switch independent of any per-component animation a future feature might add: components are expected to check it (or the `data-motion` attribute `applyTheme()` sets on `<html>`) rather than hardcoding transitions. `respectReducedMotion: true` (default) means the OS-level `prefers-reduced-motion` always wins over an org/user's `motion.enabled: true`, never the reverse: accessibility preference is not something a theme is allowed to override.
