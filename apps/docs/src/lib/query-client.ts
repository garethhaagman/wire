import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Content only changes with a new build, so one fetch per page load is enough.
      staleTime: Number.POSITIVE_INFINITY,
      retry: 1,
    },
  },
});
