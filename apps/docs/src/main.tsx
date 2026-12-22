import { QueryClientProvider } from "@tanstack/react-query";
import { createIconRegistry, IconRegistryProvider } from "@wire/ui";
import { baseUiConfig } from "@wire/ui-config";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app.js";
import { queryClient } from "./lib/query-client.js";
import { applySavedTheme } from "./lib/theme.js";
import "./styles/globals.css";

const container = document.querySelector("#root");
if (!container) {
  throw new Error("#root element not found");
}

// No workspace here, so the site renders the shipped default theme.
applySavedTheme();
const iconRegistry = createIconRegistry(baseUiConfig.theme.iconPack);

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <IconRegistryProvider value={iconRegistry}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </IconRegistryProvider>
    </QueryClientProvider>
  </StrictMode>
);
