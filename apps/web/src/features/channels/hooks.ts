import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { MarkReadRequest } from "@wire/types";
import { queryKeys } from "@/lib/query-keys.js";
import type { ListChannelsParams } from "./api.js";
import { getChannel, listChannels, markChannelRead } from "./api.js";

export function useChannels(
  workspaceId: string,
  params: ListChannelsParams = {}
) {
  return useQuery({
    queryKey: queryKeys.channels.list(workspaceId, params),
    queryFn: () => listChannels(workspaceId, params),
    enabled: Boolean(workspaceId),
  });
}

export function useChannel(workspaceId: string, channelId: string | null) {
  return useQuery({
    queryKey: queryKeys.channels.detail(workspaceId, channelId ?? ""),
    queryFn: () => getChannel(workspaceId, channelId as string),
    enabled: Boolean(workspaceId && channelId),
  });
}

export function useMarkChannelRead(workspaceId: string, channelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: MarkReadRequest = {}) =>
      markChannelRead(channelId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.channels.all(workspaceId),
      });
    },
  });
}
