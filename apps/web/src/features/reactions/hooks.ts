import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys.js";
import { addReaction, removeReaction } from "./api.js";

/**
 * `channelId` is only needed so the message list (which carries
 * denormalized `reactionCounts`) gets re-fetched alongside the reaction list.
 */
export function useToggleReaction(channelId: string, messageId: string) {
  const queryClient = useQueryClient();

  const invalidate = (): void => {
    void queryClient.invalidateQueries({
      queryKey: queryKeys.reactions.all(messageId),
    });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.messages.all(channelId),
    });
  };

  const add = useMutation({
    mutationFn: (emoji: string) => addReaction(messageId, emoji),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (emoji: string) => removeReaction(messageId, emoji),
    onSuccess: invalidate,
  });

  return { add, remove };
}
