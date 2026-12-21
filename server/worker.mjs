import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const checker = fileURLToPath(new URL("./dist/check.js", import.meta.url));

// Process one row at a time. Keep credentials out of the bounded child process.
for (let i = 0; i < 25; i++) {
  const { data: run, error } = await db.from("runs")
    .select("id,track,mode,difficulty,score,cells,combo,perfect,duration,replay")
    .eq("verification", "pending").order("created_at").order("id").limit(1).maybeSingle();
  if (error) throw error;
  if (!run) break;

  const child = spawnSync(process.execPath, ["--max-old-space-size=256", checker], {
    env: {}, input: JSON.stringify(run), encoding: "utf8", timeout: 15000, killSignal: "SIGKILL",
  });
  let verification = child.stdout?.trim();
  if (child.error?.code === "ETIMEDOUT" || child.signal === "SIGABRT") {
    console.warn("Replay exceeded resource budget", run.id);
    verification = "rejected";
  } else if (child.status !== 0 || !["verified", "rejected"].includes(verification)) {
    throw child.error ?? new Error(child.stderr || "Replay checker failed");
  }
  const result = await db.from("runs").update({ verification })
    .eq("id", run.id).eq("verification", "pending");
  if (result.error) throw result.error;
}
