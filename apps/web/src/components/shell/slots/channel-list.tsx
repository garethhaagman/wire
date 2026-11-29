import { Badge, Button, cn, ScrollArea } from "@wire/ui";
import { useChannels } from "@/features/channels/hooks.js";
import { useWorkspaceShell } from "@/features/workspace-shell/workspace-shell-context.js";
import { useUiConfig } from "@/lib/ui-config/config-provider.js";
import { useIcon } from "@/lib/ui-config/icon-pack.js";
import { CHANNEL_LIST_WIDTH_CLASS } from "../shell-layout.js";
import type { SlotProps } from "../slot-registry.js";

export function ChannelListDefault(_props: SlotProps): React.JSX.Element {
  const { config } = useUiConfig();
  const Icon = useIcon();
  const { workspaceId, activeChannelId, openChannel } = useWorkspaceShell();
  const { data, isLoading, isError } = useChannels(workspaceId, {
    filter: { joined: "true" },
    per_page: 100,
  });

  const channels = data?.items ?? [];

  return (
    <div
      className={cn(
        "border-border bg-muted flex h-full flex-col border-r px-3 py-4",
        CHANNEL_LIST_WIDTH_CLASS
      )}
    >
      <h2 className="text-foreground mb-3 px-1 text-sm font-semibold">
        {config.branding.productName}
      </h2>
      <ScrollArea className="min-h-0 flex-1">
        {/* Dense sidebar: terse copy, not EmptyState (figure is too large here). */}
        {isLoading ? (
          <p className="text-muted-foreground px-1 text-xs">Loading…</p>
        ) : null}
        {isError ? (
          <p className="text-destructive px-1 text-xs">
            Couldn&apos;t load channels.
          </p>
        ) : null}
        {!isLoading && channels.length === 0 ? (
          <p className="text-muted-foreground px-1 text-xs">No channels yet.</p>
        ) : null}
        <ul className="flex flex-col gap-0.5 pr-1">
          {channels.map((channel) => {
            const isActive = channel.id === activeChannelId;
            const hasUnread = Boolean(channel.unreadCount);
            return (
              <li key={channel.id}>
                <Button
                  aria-current={isActive ? "true" : undefined}
                  className={cn(
                    "text-muted-foreground w-full justify-start",
                    isActive && "bg-accent text-accent-foreground"
                  )}
                  onClick={() => openChannel(channel.id)}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  <Icon
                    className="h-4 w-4 shrink-0"
                    name={channel.type === "private" ? "lock" : "hash"}
                  />
                  <span
                    className={cn(
                      "truncate",
                      hasUnread && !isActive && "text-foreground font-semibold"
                    )}
                  >
                    {channel.name}
                  </span>
                  {hasUnread ? (
                    <Badge className="ml-auto">{channel.unreadCount}</Badge>
                  ) : null}
                </Button>
              </li>
            );
          })}
        </ul>
      </ScrollArea>
    </div>
  );
}
