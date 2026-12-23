import type { UseQueryResult } from "@tanstack/react-query";
import { useQuery } from "@tanstack/react-query";
import type { ChangelogEntry } from "./changelog.js";
import { contentUrlFor } from "./content-url.js";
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
  parseApiSpec(await fetchText("/content/documentation/api/openapi.yaml"));

const fetchChangelog = async (): Promise<ChangelogEntry[]> =>
  JSON.parse(await fetchText("/content/changelog.json")) as ChangelogEntry[];

export const useChangelog = (): UseQueryResult<ChangelogEntry[]> =>
  useQuery({
    queryKey: queryKeys.changelog.list(),
    queryFn: fetchChangelog,
  });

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
