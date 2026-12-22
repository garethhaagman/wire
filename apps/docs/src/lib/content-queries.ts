import type { UseQueryResult } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import { contentUrlFor } from "./doc-links.js";
import type { ApiSpec } from "./openapi.js";
import { parseApiSpec } from "./openapi.js";
import { queryKeys } from "./query-keys.js";

const fetchText = async (url: string): Promise<string> => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url} (${response.status})`);
  }
  return await response.text();
};

const fetchApiSpec = async (): Promise<ApiSpec> =>
  parseApiSpec(await fetchText("/content/internal-docs/api/openapi.yaml"));

export const useDoc = (pagePath: string): UseQueryResult<string> =>
  useQuery({
    queryKey: queryKeys.docs.detail(pagePath),
    queryFn: () => fetchText(contentUrlFor(pagePath)),
  });

export const useApiSpec = (): UseQueryResult<ApiSpec> =>
  useQuery({
    queryKey: queryKeys.apiSpec.detail(),
    queryFn: fetchApiSpec,
  });
