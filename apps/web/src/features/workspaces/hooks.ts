import { useQuery } from "@tanstack/react-query";
import type { OffsetPageParams } from "@/lib/pagination.js";
import { queryKeys } from "@/lib/query-keys.js";
import { listWorkspaces } from "./api.js";

export function useWorkspaces(params: OffsetPageParams = {}) {
  return useQuery({
    queryKey: queryKeys.workspaces.list(params),
    queryFn: () => listWorkspaces(params),
  });
}
