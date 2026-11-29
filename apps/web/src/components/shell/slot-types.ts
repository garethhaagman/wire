import type { SlotId } from "@wire/ui-config";

export interface SlotProps {
  /** Arbitrary slot-local config from `layout.slots[id].props` (see slotConfigSchema). */
  props: Record<string, unknown>;
}

/**
 * Slots composed by a parent slot (not mounted as their own AppShell column).
 * Config still controls placement (esp. `hidden`), variant, and props: the
 * parent reads `layout.slots[id]` and renders via resolveSlotComponent.
 */
export const NESTED_SLOT_IDS = new Set<SlotId>(["nav.workspaceSwitcher"]);
