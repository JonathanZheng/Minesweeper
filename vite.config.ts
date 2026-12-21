import { defineConfig } from "vitest/config";

import { loadEnv, type Plugin } from "vite";

export function publicConfig(env: Record<string, string>) {
  return {
    __SUPABASE_URL__: JSON.stringify(env.SUPABASE_URL ?? ""),
    __SUPABASE_KEY__: JSON.stringify(env.SUPABASE_PUBLISHABLE_KEY ?? ""),
  };
}

// Fills the %CSP% placeholder in the page meta tag. The Supabase origin and the
// hash of the inline theme script are only known at build time. Dev also needs
// inline scripts and a websocket for Vite HMR.
export function cspPlugin(supabaseUrl: string, dev: boolean): Plugin {
  return {
    name: "csp",
    enforce: "post",
    async transformIndexHtml(html) {
      const hashes = await Promise.all(
        [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(async (m) => {
          const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m[1]));
          return `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`;
        }),
      );
      const origin = supabaseUrl ? new URL(supabaseUrl).origin : "";
      const policy = [
        "default-src 'self'",
        `script-src 'self' ${dev ? "'unsafe-inline'" : hashes.join(" ")}`.trim(),
        "style-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        `connect-src 'self' ${origin} ${dev ? "ws://localhost:* ws://127.0.0.1:*" : ""}`.trim(),
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join("; ");
      return html.replace("%CSP%", policy);
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  define: publicConfig(loadEnv(mode, ".", ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"])),
  plugins: [cspPlugin(loadEnv(mode, ".", "SUPABASE_URL").SUPABASE_URL ?? "", command === "serve")],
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
