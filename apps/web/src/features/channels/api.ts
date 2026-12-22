import type { Channel, ChannelMember, MarkReadRequest } from "@wire/types";
import { apiFetch, apiFetchEnvelope } from "@/lib/api-client.js";
import type { OffsetPage, OffsetPageParams } from "@/lib/pagination.js";
import { buildQueryString } from "@/lib/pagination.js";

export interface ListChannelsParams extends OffsetPageParams {
  filter?: {
    archived?: "true" | "false";
    joined?: "true" | "false";
    type?: Channel["type"];
  };
}

export async function listChannels(
  workspaceId: string,
  params: ListChannelsParams = {}
): Promise<OffsetPage<Channel>> {
  const qs = buildQueryString(params);
  const body = await apiFetchEnvelope<Channel[]>(
    `/v1/workspaces/${workspaceId}/channels${qs ? `?${qs}` : ""}`
  );
  return {
    items: body.data ?? [],
    pagination: body.meta.pagination ?? {
      page: 1,
      per_page: 20,
      total: 0,
      total_pages: 1,
    },
  };
}

export function getChannel(
  workspaceId: string,
  channelId: string
): Promise<Channel> {
  return apiFetch<Channel>(
    `/v1/workspaces/${workspaceId}/channels/${channelId}`
  );
}

export function markChannelRead(
  channelId: string,
  body: MarkReadRequest = {}
): Promise<ChannelMember> {
  return apiFetch<ChannelMember>(`/v1/channels/${channelId}/mark-read`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}
