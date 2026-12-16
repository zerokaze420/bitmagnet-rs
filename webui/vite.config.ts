import fs from "node:fs";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

function preserveDistGitkeep(): Plugin {
  return {
    name: "preserve-dist-gitkeep",
    closeBundle() {
      const distDir = path.resolve(__dirname, "dist");
      fs.mkdirSync(distDir, { recursive: true });
      fs.writeFileSync(path.join(distDir, ".gitkeep"), "");
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), preserveDistGitkeep()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules/recharts") ||
            id.includes("node_modules/d3-")
          ) {
            return "charts";
          }
          if (id.includes("node_modules/@tanstack/")) {
            return "tanstack";
          }
          if (
            id.includes("node_modules/i18next") ||
            id.includes("node_modules/react-i18next")
          ) {
            return "i18n";
          }
          if (id.includes("node_modules/date-fns")) {
            return "dates";
          }
          if (
            id.includes("node_modules/@radix-ui/") ||
            id.includes("node_modules/lucide-react")
          ) {
            return "ui";
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 3334,
    proxy: {
      "/graphql": {
        target: "http://localhost:3333",
        changeOrigin: true,
      },
      "/auth": {
        target: "http://localhost:3333",
        changeOrigin: true,
      },
      "/feeds": {
        target: "http://localhost:3333",
        changeOrigin: true,
      },
    },
  },
});
