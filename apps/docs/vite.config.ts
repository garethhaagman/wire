import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { wireContentPlugin } from "./vite-plugin-content.js";
import { wireSeoPlugin } from "./vite-plugin-seo.js";

export default defineConfig({
  plugins: [react(), tailwindcss(), wireContentPlugin(), wireSeoPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: { port: 3000, strictPort: true, host: true },
  // The container serves the built site with `vite preview`. It only holds
  // static files, so any hostname pointed at it is fine.
  preview: { port: 3000, strictPort: true, host: true, allowedHosts: true },
});
