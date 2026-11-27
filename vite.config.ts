import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { nitro } from "nitro/vite";

const preset = process.env.NITRO_PRESET;
const nitroOptions =
  preset === "cloudflare-module"
    ? {
        preset: "cloudflare-module" as const,
        cloudflare: { nodeCompat: true, deployConfig: true },
      }
    : preset === "vercel"
      ? { preset: "vercel" as const }
      : preset === "node-server"
        ? { preset: "node-server" as const }
        : {};

export default defineConfig(({ command }) => ({
  plugins: [
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      server: { entry: "server" },
      importProtection: {
        behavior: "error",
        client: {
          files: ["**/server/**"],
          specifiers: ["server-only"],
        },
      },
    }),
    ...(command === "build" ? [nitro(nitroOptions)] : []),
    viteReact(),
    tailwindcss(),
  ],
  server: {
    host: true,
    port: 8080,
    strictPort: true,
  },
}));
