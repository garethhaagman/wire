import { useUiConfig } from "./config-provider.js";

/**
 * Sidebar collapse state lives under `extensions.sidebar` rather than a typed
 * schema field: it's new, user-specific UI state with no server-side meaning
 * beyond "remember this per user", exactly the case @wire/ui-config's
 * extensions.ts documents as the staging area for config that hasn't earned
 * a schema migration yet. It still rides the same base->org->user override
 * mechanism as every other preference (useUiConfig -> setUserOverride ->
 * PATCH /ui-config/me), so an org can still lock "extensions.sidebar" shut
 * via the normal lock mechanism if it ever wants to.
 */
interface SidebarExtension {
  collapsed?: boolean;
}

function readSidebarExtension(
  extensions: Record<string, unknown>
): SidebarExtension {
  const value = extensions.sidebar;
  return value && typeof value === "object" ? (value as SidebarExtension) : {};
}

export function useSidebarState(): {
  collapsed: boolean;
  toggleCollapsed: () => void;
} {
  const { config, setUserOverride } = useUiConfig();
  const collapsed = readSidebarExtension(config.extensions).collapsed ?? false;

  function toggleCollapsed(): void {
    setUserOverride({ extensions: { sidebar: { collapsed: !collapsed } } });
  }

  return { collapsed, toggleCollapsed };
}
