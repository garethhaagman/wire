import type { ColorRoles } from "./primitives.js";

export type AccentPresetId = "blue" | "green" | "neutral" | "orange" | "violet";

export interface AccentPreset {
  /** Roles the preset replaces. Neutral replaces none, so the theme's own colors show. */
  colors: Partial<Pick<ColorRoles, "primary" | "primaryForeground" | "ring">>;
  label: string;
}

const onAccent = { light: "#ffffff", dark: "#0d0d0c" };

/** Named accent colors a reader can pick, applied over the resolved theme. */
export const ACCENT_PRESETS: Record<AccentPresetId, AccentPreset> = {
  neutral: { label: "Neutral", colors: {} },
  blue: {
    label: "Blue",
    colors: {
      primary: { light: "#2058c9", dark: "#6ea0f5" },
      primaryForeground: onAccent,
      ring: { light: "#2058c9", dark: "#6ea0f5" },
    },
  },
  violet: {
    label: "Violet",
    colors: {
      primary: { light: "#6a3fd1", dark: "#a98bf5" },
      primaryForeground: onAccent,
      ring: { light: "#6a3fd1", dark: "#a98bf5" },
    },
  },
  green: {
    label: "Green",
    colors: {
      primary: { light: "#1f7a3d", dark: "#5cc98a" },
      primaryForeground: onAccent,
      ring: { light: "#1f7a3d", dark: "#5cc98a" },
    },
  },
  orange: {
    label: "Orange",
    colors: {
      primary: { light: "#b8520e", dark: "#f08c4a" },
      primaryForeground: onAccent,
      ring: { light: "#b8520e", dark: "#f08c4a" },
    },
  },
};

export const ACCENT_PRESET_IDS = Object.keys(
  ACCENT_PRESETS
) as AccentPresetId[];

export const isAccentPresetId = (value: unknown): value is AccentPresetId =>
  typeof value === "string" && Object.hasOwn(ACCENT_PRESETS, value);
