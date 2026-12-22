import { useCallback } from "react";
import { useUiConfig } from "./config-provider.js";

/**
 * Remembers the last channel the user had open, per workspace, so reloading
 * or re-opening a workspace lands on it instead of an empty "no channel
 * selected" state. Lives under `extensions.lastChannel` for the same reason
 * sidebar-state.ts's collapse flag does: user-specific UI state with no
 * server-side meaning beyond "remember this per user", riding the normal
 * base->org->user override mechanism (useUiConfig -> setUserOverride -> PATCH
 * /ui-config/me) so an org can still lock it shut via the normal lock
 * mechanism if it ever wants to.
 */
interface LastChannelExtension {
  byWorkspaceId?: Record<string, string>;
}

function readLastChannelExtension(
  extensions: Record<string, unknown>
): LastChannelExtension {
  const value = extensions.lastChannel;
  return value && typeof value === "object"
    ? (value as LastChannelExtension)
    : {};
}

export function useLastChannel(workspaceId: string): {
  lastChannelId: string | null;
  setLastChannelId: (channelId: string) => void;
} {
  const { config, setUserOverride } = useUiConfig();
  const byWorkspaceId =
    readLastChannelExtension(config.extensions).byWorkspaceId ?? {};
  const lastChannelId = byWorkspaceId[workspaceId] ?? null;

  const setLastChannelId = useCallback(
    (channelId: string): void => {
      if (byWorkspaceId[workspaceId] === channelId) {
        return;
      }
      setUserOverride({
        extensions: {
          lastChannel: {
            byWorkspaceId: { ...byWorkspaceId, [workspaceId]: channelId },
          },
        },
      });
    },
    [byWorkspaceId, workspaceId, setUserOverride]
  );

  return { lastChannelId, setLastChannelId };
}
