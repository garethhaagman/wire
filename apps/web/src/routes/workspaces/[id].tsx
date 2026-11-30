import { EmptyState } from "@wire/ui";
import { useEffect } from "react";
import { useChannels } from "@/features/channels/hooks.js";
import { useWorkspaceShell } from "@/features/workspace-shell/workspace-shell-context.js";
import { useLastChannel } from "@/lib/ui-config/last-channel-state.js";

/**
 * Proof point for the config-driven shell: the entire nav/sidebar/topbar/
 * composer arrangement comes from the workspace's resolved UiConfig via
 * WorkspaceLayout, not from this component. See internal-docs/ui/ for the
 * full design. Only reachable transiently: on mount this redirects to the
 * last channel the user had open (or the first joined channel, if none was
 * recorded yet) so the app never idles on a channel-less state. The empty
 * state below is what renders in the gap before that redirect fires, and
 * permanently if the workspace genuinely has no channels yet.
 */
export default function WorkspaceRoute(): React.JSX.Element {
  const { workspaceId, openChannel } = useWorkspaceShell();
  const { lastChannelId } = useLastChannel(workspaceId);
  const { data } = useChannels(workspaceId, { filter: { joined: "true" } });
  const fallbackChannelId = data?.items[0]?.id ?? null;
  const targetChannelId = lastChannelId ?? fallbackChannelId;

  useEffect(() => {
    if (targetChannelId) {
      openChannel(targetChannelId);
    }
  }, [targetChannelId, openChannel]);

  return (
    <EmptyState
      description="Select a channel to get started."
      figure="terminal"
      title="No channel selected"
    />
  );
}
