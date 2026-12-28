import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    server: {
      // next-auth imports bare "next/server" etc. subpaths. The installed
      // `next` package has no "exports" map, so Node's native ESM resolver
      // (used for externalized deps) can't add the .js extension the way
      // Vite's own resolver does. Force these deps through Vite's resolver
      // instead of loading them natively.
      deps: {
        inline: [/next-auth/, /@auth\//],
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "."),
    },
  },
});
