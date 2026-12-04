import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

// Client-only SPA. In development, /api is proxied to the Node backend so the session cookie
// stays same-origin (SameSite=Strict); in production the backend serves `dist/` itself.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = env["API_PROXY_TARGET"] || "http://127.0.0.1:4000";
  return {
    plugins: [
      // Must come before react(): generates src/routeTree.gen.ts from src/routes.
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      tailwindcss(),
      tsConfigPaths({ projects: ["./tsconfig.json"] }),
    ],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        // No changeOrigin: the backend's CSRF check compares Origin with the Host it sees.
        "/api": { target: apiTarget },
      },
    },
    preview: {
      port: 4173,
      proxy: { "/api": { target: apiTarget } },
    },
    build: {
      sourcemap: false,
      target: "es2022",
    },
  };
});
