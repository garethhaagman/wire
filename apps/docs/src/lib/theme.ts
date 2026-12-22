import { applyTheme } from "@wire/ui";
import { baseUiConfig } from "@wire/ui-config";
import { useSyncExternalStore } from "react";

export type ThemeMode = "dark" | "light";

const STORAGE_KEY = "wire-docs:theme:v1";
const listeners = new Set<() => void>();

const savedMode = (): ThemeMode | undefined => {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "dark" || value === "light" ? value : undefined;
  } catch {
    // Storage can be blocked. The shipped default still applies.
  }
};

const isDark = (): boolean =>
  document.documentElement.classList.contains("dark");

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Applies the shipped theme in the reader's saved mode, or its default one. */
export const applySavedTheme = (): void => {
  const mode = savedMode() ?? baseUiConfig.theme.mode;
  applyTheme({ ...baseUiConfig, theme: { ...baseUiConfig.theme, mode } });
};

export const setThemeMode = (mode: ThemeMode): void => {
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // The choice then lasts until the page is reloaded.
  }
  applyTheme({ ...baseUiConfig, theme: { ...baseUiConfig.theme, mode } });
  for (const listener of listeners) {
    listener();
  }
};

export const useIsDark = (): boolean => useSyncExternalStore(subscribe, isDark);
