import { defineConfig } from "vitest/config";

export default defineConfig(({ command }) => ({
  base: command === "build" ? "/Minesweeper/" : "/",
  build: {
    target: "es2022",
    rollupOptions: {
      input: {
        main: "index.html",
        audioLab: "audio-lab.html",
        renderLab: "render-lab.html",
        inputLab: "input-lab.html",
        feelLab: "feel-lab.html",
      },
    },
  },
  test: {
    include: ["tests/**/*.test.ts", "src/**/*.test.ts"],
    environment: "node",
  },
}));
