import type { Decorator, Preview } from "@storybook/react-vite";
import { baseUiConfig } from "@wire/ui-config";
import { useEffect } from "react";
import { applyTheme } from "../src/apply-theme.js";
import { createIconRegistry, IconRegistryProvider } from "../src/icon-pack.js";
import "./tailwind.css";

const iconRegistry = createIconRegistry(baseUiConfig.theme.iconPack);

/**
 * Stories render against `baseUiConfig`, the same terminal fallback
 * `apps/web` renders before any org/user config has resolved (see
 * documentation/ui/theming-and-layout.md "No flash, no blank state"). This
 * keeps Storybook honest: it shows what every component looks like under the
 * shipped default theme, not a hand-tuned demo palette. Toggle light/dark via
 * the toolbar; it goes through the same applyTheme() the apps use.
 */
const withTheme: Decorator = (Story, context) => {
  const mode = context.globals.theme === "dark" ? "dark" : "light";
  useEffect(() => {
    applyTheme({
      ...baseUiConfig,
      theme: { ...baseUiConfig.theme, mode },
    });
  }, [mode]);
  return (
    <IconRegistryProvider value={iconRegistry}>
      <Story />
    </IconRegistryProvider>
  );
};

const preview: Preview = {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      name: "Theme",
      description: "Light/dark mode (baseUiConfig)",
      defaultValue: "light",
      toolbar: {
        icon: "mirror",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
      },
    },
  },
  parameters: {
    layout: "centered",
  },
};

export default preview;
