import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query-keys.js";
import { addPin } from "./api.js";

export function useAddPin(channelId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => addPin(channelId, messageId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.pins.all(channelId),
      });
    },
  });
}
