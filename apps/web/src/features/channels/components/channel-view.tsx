import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { MessageList } from "@/features/messages/components/message-list.js";
import { ThreadPanel } from "@/features/messages/components/thread-panel.js";
import { useLastChannel } from "@/lib/ui-config/last-channel-state.js";
import { useMarkChannelRead } from "../hooks.js";

export function ChannelView({
  workspaceId,
  channelId,
  threadRootId,
}: {
  channelId: string;
  threadRootId?: string;
  workspaceId: string;
}): React.JSX.Element {
  const navigate = useNavigate();
  const { mutate: markChannelRead } = useMarkChannelRead(
    workspaceId,
    channelId
  );
  const { setLastChannelId } = useLastChannel(workspaceId);
  // setLastChannelId's own identity changes whenever the underlying
  // ui-config query data changes, including as a direct result of calling
  // it (it PATCHes, which updates the query, which recreates this
  // callback). Keying the effect on `setLastChannelId` therefore re-runs
  // it on every config update, not just on a genuine channel switch. A ref
  // scoped to "last channelId actually persisted" decouples this from that
  // reference churn.
  const persistedChannelIdRef = useRef<string | null>(null);

  useEffect(() => {
    markChannelRead({});
  }, [markChannelRead]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: setLastChannelId is intentionally excluded, see persistedChannelIdRef's comment above
  useEffect(() => {
    if (persistedChannelIdRef.current === channelId) {
      return;
    }
    persistedChannelIdRef.current = channelId;
    setLastChannelId(channelId);
  }, [channelId]);

  return (
    <div className="flex min-h-0 flex-1">
      <MessageList
        channelId={channelId}
        onOpenThread={(rootId) =>
          navigate(
            `/workspaces/${workspaceId}/channels/${channelId}/threads/${rootId}`
          )
        }
        workspaceId={workspaceId}
      />
      {threadRootId ? (
        <ThreadPanel
          channelId={channelId}
          onClose={() =>
            navigate(`/workspaces/${workspaceId}/channels/${channelId}`)
          }
          threadRootId={threadRootId}
          workspaceId={workspaceId}
        />
      ) : null}
    </div>
  );
}
