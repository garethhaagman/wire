import {
  Avatar,
  AvatarFallback,
  getInitials,
  SpotlightDialog,
  SpotlightGroup,
  SpotlightMessage,
  SpotlightResult,
  useIcon,
} from "@wire/ui";
import { useEffect, useMemo, useState } from "react";
import { useChannels } from "@/features/channels/hooks.js";
import { MemberProfileDialog } from "@/features/members/components/member-profile-dialog.js";
import { useMembers } from "@/features/members/hooks.js";
import { useWorkspaceShell } from "@/features/workspace-shell/workspace-shell-context.js";
import { useSearch } from "../hooks.js";

const SEARCH_DEBOUNCE_MS = 200;
const MAX_RESULTS_PER_GROUP = 5;

const MESSAGE_DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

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
      <SpotlightDialog
        hint="Jump to a channel, person, or message"
        onOpenChange={(open) => {
          if (!open) {
            closeSpotlight();
          }
        }}
        onQueryChange={setQuery}
        open={isSpotlightOpen}
        placeholder="Search channels, people, and messages…"
        query={query}
      >
        {hasQuery ? null : (
          <SpotlightMessage>Start typing to search.</SpotlightMessage>
        )}

        {hasQuery && !hasResults ? (
          <SpotlightMessage>
            No results for &ldquo;{trimmedQuery}&rdquo;.
          </SpotlightMessage>
        ) : null}

        {matchingChannels.length > 0 ? (
          <SpotlightGroup title="Channels">
            {matchingChannels.map((channel) => (
              <SpotlightResult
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
              <SpotlightResult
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
              <SpotlightResult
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
                  handleSelectMessage(result.channelId, result.threadRootId)
                }
              />
            ))}
          </SpotlightGroup>
        ) : null}
      </SpotlightDialog>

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
