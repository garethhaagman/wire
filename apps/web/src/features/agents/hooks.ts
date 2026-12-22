import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateAgentRequest, CreateAgentRunRequest } from "@wire/types";
import type { OffsetPageParams } from "@/lib/pagination.js";
import { queryKeys } from "@/lib/query-keys.js";
import {
  createAgent,
  listAgentRuns,
  listAgents,
  removeAgent,
  runAgent,
} from "./api.js";

export function useAgents(workspaceId: string, params: OffsetPageParams = {}) {
  return useQuery({
    queryKey: queryKeys.agents.list(workspaceId, params),
    queryFn: () => listAgents(workspaceId, params),
    enabled: Boolean(workspaceId),
  });
}

export function useCreateAgent(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAgentRequest) => createAgent(workspaceId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.agents.all(workspaceId),
      });
    },
  });
}

export function useRemoveAgent(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (agentId: string) => removeAgent(workspaceId, agentId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.agents.all(workspaceId),
      });
    },
  });
}

export function useRunAgent(workspaceId: string, agentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateAgentRunRequest) =>
      runAgent(workspaceId, agentId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.agents.runs(workspaceId, agentId),
      });
    },
  });
}

export function useAgentRuns(
  workspaceId: string,
  agentId: string | null,
  params: OffsetPageParams = {}
) {
  return useQuery({
    queryKey: queryKeys.agents.runList(workspaceId, agentId ?? "", params),
    queryFn: () => listAgentRuns(workspaceId, agentId as string, params),
    enabled: Boolean(workspaceId && agentId),
  });
}
