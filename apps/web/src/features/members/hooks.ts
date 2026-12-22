import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateMemberRequest, UpdateMemberRequest } from "@wire/types";
import type { OffsetPageParams } from "@/lib/pagination.js";
import { queryKeys } from "@/lib/query-keys.js";
import {
  createMember,
  getMe,
  getMember,
  listMembers,
  removeMember,
  updateMember,
} from "./api.js";

export function useMembers(
  workspaceId: string,
  params: OffsetPageParams & { enabled?: boolean } = {}
) {
  const { enabled = true, ...listParams } = params;
  return useQuery({
    queryKey: queryKeys.members.list(workspaceId, listParams),
    queryFn: () => listMembers(workspaceId, listParams),
    enabled: enabled && Boolean(workspaceId),
  });
}

export function useMember(workspaceId: string, memberId: string | null) {
  return useQuery({
    queryKey: queryKeys.members.detail(workspaceId, memberId ?? ""),
    queryFn: () => getMember(workspaceId, memberId as string),
    enabled: Boolean(workspaceId && memberId),
  });
}

export function useMe(workspaceId: string) {
  return useQuery({
    queryKey: queryKeys.members.me(workspaceId),
    queryFn: () => getMe(workspaceId),
    enabled: Boolean(workspaceId),
  });
}

export function useCreateMember(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateMemberRequest) => createMember(workspaceId, body),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.members.all(workspaceId),
      });
    },
  });
}

export function useUpdateMember(workspaceId: string, memberId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateMemberRequest) =>
      updateMember(workspaceId, memberId, body),
    onSuccess: (member) => {
      queryClient.setQueryData(
        queryKeys.members.detail(workspaceId, memberId),
        member
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.members.all(workspaceId),
      });
    },
  });
}

export function useRemoveMember(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => removeMember(workspaceId, memberId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.members.all(workspaceId),
      });
    },
  });
}
