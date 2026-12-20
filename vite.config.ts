import { defineConfig } from "vitest/config";

export default defineConfig(({ command }) => ({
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
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    environment: "node",
  },
}));
