import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys.js";
import { uploadFile } from "./api.js";

export function useUploadFile(channelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => uploadFile(channelId, file),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.files.all(channelId),
      });
    },
  });
}
