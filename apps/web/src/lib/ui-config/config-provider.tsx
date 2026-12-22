import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UiConfigResource } from "@wire/types";
import type { ThemeMode, UiConfig, UiConfigOverride } from "@wire/ui-config";
import { baseUiConfig } from "@wire/ui-config";
import type { ReactNode } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from "react";
import { apiFetch } from "@/lib/api-client.js";
import { queryKeys } from "@/lib/query-keys.js";
import { applyTheme } from "./apply-theme.js";
import { createIconRegistry, IconRegistryProvider } from "./icon-pack.js";

const THEME_MODE_STORAGE_KEY = "wire:theme-mode";

interface UiConfigContextValue {
  config: UiConfig;
  /** True while the first server resolve is in flight: config is the base default until then. */
  isResolving: boolean;
  /**
   * Light/dark/system via the same user-override path as other preferences
   * (respects org locks). localStorage is only a FOUC cache for the next load.
   */
  setThemeMode: (mode: ThemeMode) => void;
  setUserOverride: (override: UiConfigOverride) => void;
  warnings: string[];
}

const UiConfigContext = createContext<UiConfigContextValue | null>(null);

/**
 * Fetches the server-resolved config (base+org+user already merged, per
 * internal-docs/ui/config-schema.md "Resolution happens on the server") for
 * the active workspace and applies it. Renders children immediately against
 * `baseUiConfig` while the fetch is in flight (see
 * internal-docs/ui/theming-and-layout.md "No flash, no blank state"): the
 * shell is never unstyled, it just re-themes once the real config lands.
 */
export function UiConfigProvider({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}): React.JSX.Element {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.uiConfig.detail(workspaceId),
    queryFn: () =>
      apiFetch<UiConfigResource>(`/v1/workspaces/${workspaceId}/ui-config`),
  });

  const config = data?.resolved ?? baseUiConfig;
  const warnings = data?.warnings ?? [];

  useEffect(() => {
    applyTheme(config);
    if (config.theme.mode !== "system") {
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (): void => {
      applyTheme(config);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [config]);

  const mutation = useMutation({
    mutationFn: (override: UiConfigOverride) =>
      apiFetch<UiConfigResource>(`/v1/workspaces/${workspaceId}/ui-config/me`, {
        method: "PATCH",
        body: JSON.stringify({ override }),
      }),
    onSuccess: (resource) => {
      queryClient.setQueryData(
        queryKeys.uiConfig.detail(workspaceId),
        resource
      );
    },
  });

  const iconRegistry = useMemo(
    () => createIconRegistry(config.theme.iconPack),
    [config.theme.iconPack]
  );

  const setUserOverride = useCallback(
    (override: UiConfigOverride): void => {
      mutation.mutate(override);
    },
    [mutation.mutate]
  );

  const setThemeMode = useCallback(
    (mode: ThemeMode): void => {
      try {
        window.localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
      } catch {
        // Storage unavailable: preference still PATCHes for this session.
      }

      queryClient.setQueryData<UiConfigResource>(
        queryKeys.uiConfig.detail(workspaceId),
        (current) => {
          const resolved = current?.resolved ?? config;
          return {
            workspaceId,
            warnings: current?.warnings ?? warnings,
            resolved: {
              ...resolved,
              theme: { ...resolved.theme, mode },
            },
          };
        }
      );

      setUserOverride({ theme: { mode } });
    },
    [queryClient, workspaceId, config, warnings, setUserOverride]
  );

  const value: UiConfigContextValue = {
    config,
    warnings,
    isResolving: isLoading,
    setThemeMode,
    setUserOverride,
  };

  return (
    <UiConfigContext.Provider value={value}>
      <IconRegistryProvider value={iconRegistry}>
        {children}
      </IconRegistryProvider>
    </UiConfigContext.Provider>
  );
}

export function useUiConfig(): UiConfigContextValue {
  const ctx = useContext(UiConfigContext);
  if (!ctx) {
    throw new Error("useUiConfig must be used within UiConfigProvider");
  }
  return ctx;
}
