import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys.js";
import { addBookmark } from "./api.js";

export function useAddBookmark(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => addBookmark(workspaceId, messageId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.bookmarks.all(workspaceId),
      });
    },
  });
}
