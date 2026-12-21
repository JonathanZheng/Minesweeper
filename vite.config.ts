import { defineConfig } from "vitest/config";

import { loadEnv } from "vite";

export function publicConfig(env: Record<string, string>) {
  return {
    __SUPABASE_URL__: JSON.stringify(env.SUPABASE_URL ?? ""),
    __SUPABASE_KEY__: JSON.stringify(env.SUPABASE_PUBLISHABLE_KEY ?? ""),
  };
}

export default defineConfig(({ command, mode }) => ({
  define: publicConfig(loadEnv(mode, ".", ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"])),
  base: command === "build" ? "/Minesweeper/" : "/",
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        main: "index.html",
        audioLab: "labs/audio-lab.html",
        renderLab: "labs/render-lab.html",
        inputLab: "labs/input-lab.html",
        feelLab: "labs/feel-lab.html",
        perfLab: "labs/perf-lab.html",
      },
    },
  },
  test: {
    css: { include: /tokens\.css/ },
    include: ["tests/**/*.test.{ts,mjs}", "src/**/*.test.ts"],
    environment: "node",
  },
}));
