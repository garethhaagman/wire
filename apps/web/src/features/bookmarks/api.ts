import type { Bookmark } from "@wire/types";
import { apiFetch } from "@/lib/api-client.js";

export function addBookmark(
  workspaceId: string,
  messageId: string
): Promise<Bookmark> {
  return apiFetch<Bookmark>(`/v1/workspaces/${workspaceId}/bookmarks`, {
    method: "POST",
    body: JSON.stringify({ messageId }),
  });
}
