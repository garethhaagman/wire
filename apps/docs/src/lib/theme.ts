import { applyTheme } from "@wire/ui";
import type { AccentPresetId, UiConfig } from "@wire/ui-config";
import {
  ACCENT_PRESETS,
  baseUiConfig,
  isAccentPresetId,
} from "@wire/ui-config";
import { useSyncExternalStore } from "react";

export type ThemeMode = "dark" | "light";

/** What is applied: a chosen mode, or the shipped default, which can follow the system. */
type AppliedMode = UiConfig["theme"]["mode"];

const MODE_KEY = "wire-docs:theme:v1";
const ACCENT_KEY = "wire-docs:accent:v1";
const DEFAULT_ACCENT: AccentPresetId = "neutral";
const listeners = new Set<() => void>();

const readStorage = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    // Storage can be blocked. The shipped default then applies.
    return null;
  }
};

const writeStorage = (key: string, value: string): void => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // The choice then lasts until the page is reloaded.
  }
};

const savedMode = (): AppliedMode => {
  const value = readStorage(MODE_KEY);
  return value === "dark" || value === "light"
    ? value
    : baseUiConfig.theme.mode;
};

const savedAccent = (): AccentPresetId => {
  const value = readStorage(ACCENT_KEY);
  return isAccentPresetId(value) ? value : DEFAULT_ACCENT;
};

const isDark = (): boolean =>
  document.documentElement.classList.contains("dark");

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const apply = (mode: AppliedMode, accent: AccentPresetId): void => {
  const { theme } = baseUiConfig;
  applyTheme({
    ...baseUiConfig,
    theme: {
      ...theme,
      colors: { ...theme.colors, ...ACCENT_PRESETS[accent].colors },
      mode,
    },
  });
  for (const listener of listeners) {
    listener();
  }
};

/** Applies the shipped theme with the reader's saved mode and accent. */
export const applySavedTheme = (): void => apply(savedMode(), savedAccent());

export const setThemeMode = (mode: ThemeMode): void => {
  writeStorage(MODE_KEY, mode);
  apply(mode, savedAccent());
};

export const setAccent = (accent: AccentPresetId): void => {
  writeStorage(ACCENT_KEY, accent);
  apply(savedMode(), accent);
};

export const useIsDark = (): boolean => useSyncExternalStore(subscribe, isDark);

export const useAccent = (): AccentPresetId =>
  useSyncExternalStore(subscribe, savedAccent);
