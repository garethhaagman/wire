import type { Pin } from "@wire/types";
import { apiFetch } from "@/lib/api-client.js";

export function addPin(channelId: string, messageId: string): Promise<Pin> {
  return apiFetch<Pin>(`/v1/channels/${channelId}/pins`, {
    method: "POST",
    body: JSON.stringify({ messageId }),
  });
}
