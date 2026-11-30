import {
  Avatar,
  AvatarFallback,
  Badge,
  Dialog,
  DialogContent,
  DialogTitle,
  getInitials,
  ScrollArea,
} from "@wire/ui";
import { useEffect, useMemo, useState } from "react";
import { useChannels } from "@/features/channels/hooks.js";
import { MemberProfileDialog } from "@/features/members/components/member-profile-dialog.js";
import { useMembers } from "@/features/members/hooks.js";
import { useWorkspaceShell } from "@/features/workspace-shell/workspace-shell-context.js";
import { useIcon } from "@/lib/ui-config/icon-pack.js";
import { useSearch } from "../hooks.js";

const SEARCH_DEBOUNCE_MS = 200;
const MAX_RESULTS_PER_GROUP = 5;

const MESSAGE_DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

interface SpotlightGroupProps {
  children: React.ReactNode;
  title: string;
}

function SpotlightGroup({
  title,
  children,
}: SpotlightGroupProps): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-muted-foreground px-2 text-xs font-semibold tracking-wide uppercase">
        {title}
      </p>
      <ul className="flex flex-col gap-0.5">{children}</ul>
    </div>
  );
}

function SpotlightResultRow({
  icon,
  label,
  description,
  onSelect,
}: {
  description?: string | undefined;
  icon: React.ReactNode;
  label: string;
  onSelect: () => void;
}): React.JSX.Element {
  return (
    <li>
      <button
        className="hover:bg-accent focus-visible:bg-accent flex w-full items-center gap-3 rounded-md px-2 py-2 text-left outline-none"
        onClick={onSelect}
        type="button"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center">
          {icon}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-foreground truncate text-sm font-medium">
            {label}
          </span>
          {description ? (
            <span className="text-muted-foreground truncate text-xs">
              {description}
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

export function SpotlightSearch({
  workspaceId,
}: {
  workspaceId: string;
}): React.JSX.Element {
  const Icon = useIcon();
  const { isSpotlightOpen, closeSpotlight, openChannel, openThread } =
    useWorkspaceShell();
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [profileMemberId, setProfileMemberId] = useState<string | null>(null);

  useEffect(() => {
    if (!isSpotlightOpen) {
      setQuery("");
      setDebouncedQuery("");
    }
  }, [isSpotlightOpen]);

  useEffect(() => {
    const timeout = setTimeout(
      () => setDebouncedQuery(query),
      SEARCH_DEBOUNCE_MS
    );
    return () => clearTimeout(timeout);
  }, [query]);

  const trimmedQuery = debouncedQuery.trim();
  const hasQuery = trimmedQuery.length > 0;

  const { data: channelsData } = useChannels(workspaceId, {
    filter: { joined: "true" },
    per_page: 100,
  });
  const { data: membersData } = useMembers(workspaceId, {
    search: trimmedQuery,
    per_page: MAX_RESULTS_PER_GROUP,
    enabled: hasQuery,
  });
  const { data: messagesData } = useSearch({
    workspaceId,
    query: trimmedQuery,
    perPage: MAX_RESULTS_PER_GROUP,
  });

  const matchingChannels = useMemo(() => {
    if (!hasQuery) {
      return [];
    }
    const needle = trimmedQuery.toLowerCase();
    return (channelsData?.items ?? [])
      .filter((channel) => channel.name.toLowerCase().includes(needle))
      .slice(0, MAX_RESULTS_PER_GROUP);
  }, [channelsData, hasQuery, trimmedQuery]);

  const members = hasQuery ? (membersData?.items ?? []) : [];
  const messages = hasQuery ? (messagesData?.items ?? []) : [];
  const hasResults =
    matchingChannels.length > 0 || members.length > 0 || messages.length > 0;

  function handleSelectChannel(channelId: string): void {
    openChannel(channelId);
    closeSpotlight();
  }

  function handleSelectMessage(
    channelId: string,
    threadRootId: string | null
  ): void {
    openChannel(channelId);
    if (threadRootId) {
      openThread(threadRootId);
    }
    closeSpotlight();
  }

  function handleSelectMember(memberId: string): void {
    setProfileMemberId(memberId);
    closeSpotlight();
  }

  return (
    <>
      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            closeSpotlight();
          }
        }}
        open={isSpotlightOpen}
      >
        <DialogContent
          className="top-[12%] left-1/2 w-full max-w-3xl -translate-x-1/2 -translate-y-0 gap-0 overflow-hidden p-0"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogTitle className="sr-only">Search</DialogTitle>
          <div className="border-border flex items-center gap-2 border-b px-4 py-3">
            <Icon
              className="text-muted-foreground h-4 w-4 shrink-0"
              name="search"
            />
            <input
              autoFocus
              className="placeholder:text-muted-foreground w-full bg-transparent text-base outline-none"
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search channels, people, and messages…"
              value={query}
            />
          </div>

          <ScrollArea className="max-h-96">
            <div className="flex flex-col gap-3 p-2">
              {hasQuery ? null : (
                <p className="text-muted-foreground px-2 py-6 text-center text-sm">
                  Start typing to search.
                </p>
              )}

              {hasQuery && !hasResults ? (
                <p className="text-muted-foreground px-2 py-6 text-center text-sm">
                  No results for &ldquo;{trimmedQuery}&rdquo;.
                </p>
              ) : null}

              {matchingChannels.length > 0 ? (
                <SpotlightGroup title="Channels">
                  {matchingChannels.map((channel) => (
                    <SpotlightResultRow
                      description={channel.topic ?? undefined}
                      icon={
                        <Icon
                          className="text-muted-foreground h-4 w-4"
                          name={channel.type === "private" ? "lock" : "hash"}
                        />
                      }
                      key={channel.id}
                      label={channel.name}
                      onSelect={() => handleSelectChannel(channel.id)}
                    />
                  ))}
                </SpotlightGroup>
              ) : null}

              {members.length > 0 ? (
                <SpotlightGroup title="People">
                  {members.map((member) => (
                    <SpotlightResultRow
                      description={member.email}
                      icon={
                        <Avatar className="h-7 w-7">
                          <AvatarFallback className="text-xs">
                            {getInitials(member.displayName)}
                          </AvatarFallback>
                        </Avatar>
                      }
                      key={member.id}
                      label={member.displayName}
                      onSelect={() => handleSelectMember(member.id)}
                    />
                  ))}
                </SpotlightGroup>
              ) : null}

              {messages.length > 0 ? (
                <SpotlightGroup title="Messages">
                  {messages.map((result) => (
                    <SpotlightResultRow
                      description={MESSAGE_DATE_FORMAT.format(
                        new Date(result.createdAt)
                      )}
                      icon={
                        <Icon
                          className="text-muted-foreground h-4 w-4"
                          name="message-square"
                        />
                      }
                      key={result.messageId}
                      label={stripHighlightTags(result.excerpt)}
                      onSelect={() =>
                        handleSelectMessage(
                          result.channelId,
                          result.threadRootId
                        )
                      }
                    />
                  ))}
                </SpotlightGroup>
              ) : null}
            </div>
          </ScrollArea>

          <div className="border-border bg-muted/50 text-muted-foreground flex items-center justify-between border-t px-4 py-2 text-xs">
            <span>Jump to a channel, person, or message</span>
            <Badge variant="outline">Esc to close</Badge>
          </div>
        </DialogContent>
      </Dialog>

      <MemberProfileDialog
        memberId={profileMemberId}
        onOpenChange={(open) => {
          if (!open) {
            setProfileMemberId(null);
          }
        }}
        workspaceId={workspaceId}
      />
    </>
  );
}

const HIGHLIGHT_TAG_PATTERN = /<\/?mark>/giu;

function stripHighlightTags(excerpt: string): string {
  return excerpt.replace(HIGHLIGHT_TAG_PATTERN, "");
}
