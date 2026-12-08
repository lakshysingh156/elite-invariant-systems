import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

/**
 * Static demo build: no server functions, no Supabase, no Node runtime.
 * The app compiles against the in-memory demo store and ships as a SPA shell.
 */
export default defineConfig({
  // The demo has no backend: keep local VITE_* Supabase configuration out of the bundle.
  envPrefix: "DEMO_",
  define: {
    "import.meta.env.VITE_DEMO_SITE": JSON.stringify("true"),
  },
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      server: { entry: "server" },
      spa: {
        enabled: true,
        maskPath: "/",
        prerender: { crawlLinks: false },
      },
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
        },
      },
    }),
    viteReact(),
    tailwindcss(),
  ],
});
