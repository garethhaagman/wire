import { apiFetch } from "@/lib/api-client.js";

export function sendTyping(
  channelId: string,
  threadRootId?: string
): Promise<null> {
  return apiFetch<null>(`/v1/channels/${channelId}/typing`, {
    method: "POST",
    body: JSON.stringify(threadRootId ? { threadRootId } : {}),
  });
}
