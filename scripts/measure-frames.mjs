import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "vite";

const MEAN_BUDGET_MS = 17;
const P99_BUDGET_MS = 20;

function option(name, fallback) {
  const prefix = `--${name}=`;
  const value = process.argv.find(arg => arg.startsWith(prefix))?.slice(prefix.length);
  return value ?? fallback;
}

const width = Number(option("width", 1440));
const height = Number(option("height", 900));
const dpr = Number(option("dpr", 2));
const frames = Number(option("frames", 240));
const warmup = Number(option("warmup", 30));
const json = process.argv.includes("--json");

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ];
  const found = candidates.find(path => path && existsSync(path));
  if (!found) throw new Error("No Chrome or Chromium found. Set CHROME_PATH to its executable.");
  return found;
}

async function launchChrome() {
  const profile = await mkdtemp(join(tmpdir(), "minesweeper-frame-"));
  const child = spawn(findChrome(), [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`,
    "--no-first-run", "--no-default-browser-check", "about:blank",
  ], { stdio: "ignore" });
  const portFile = join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100; i++) {
    try {
      const [port] = (await readFile(portFile, "utf8")).split("\n");
      if (port) return { child, profile, port: Number(port) };
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  child.kill();
  throw new Error("Chrome did not open a debugging port");
}

async function connect(port) {
  const response = await fetch(`http://127.0.0.1:${port}/json/version`);
  const { webSocketDebuggerUrl } = await response.json();
  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener("message", event => {
    const message = JSON.parse(event.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  });
  function send(method, params = {}, sessionId) {
    const messageId = ++id;
    return new Promise((resolve, reject) => {
      pending.set(messageId, { resolve, reject });
      ws.send(JSON.stringify({ id: messageId, method, params, sessionId }));
    });
  }
  return { ws, send };
}

const server = await createServer({
  root: process.cwd(), logLevel: "error",
  server: { host: "127.0.0.1", port: 0 },
});
let chrome;
let ws;
try {
  await server.listen();
  const base = server.resolvedUrls?.local[0];
  if (!base) throw new Error("Vite did not report a local URL");
  chrome = await launchChrome();
  const cdp = await connect(chrome.port);
  ws = cdp.ws;
  const { targetInfos } = await cdp.send("Target.getTargets");
  const page = targetInfos.find(target => target.type === "page");
  if (!page) throw new Error("Chrome opened no page target");
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId: page.targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: dpr, mobile: false }, sessionId);
  const url = `${base}labs/perf-lab.html?frames=${frames}&warmup=${warmup}`;
  await cdp.send("Page.navigate", { url }, sessionId);
  const evaluated = await cdp.send("Runtime.evaluate", {
    expression: `new Promise((resolve, reject) => {
      const start = performance.now();
      const timer = setInterval(() => {
        if (window.__frameBench) { clearInterval(timer); resolve(window.__frameBench); }
        else if (performance.now() - start > 30000) { clearInterval(timer); reject(new Error("Timed out waiting for frames")); }
      }, 100);
    })`,
    awaitPromise: true, returnByValue: true,
  }, sessionId);
  if (evaluated.exceptionDetails) throw new Error(evaluated.exceptionDetails.text);
  const result = evaluated.result.value;
  const passed = result.mean < MEAN_BUDGET_MS && result.p99 < P99_BUDGET_MS;
  if (json) {
    console.log(JSON.stringify({ ...result, budgets: { mean: MEAN_BUDGET_MS, p99: P99_BUDGET_MS }, passed }, null, 2));
  } else {
    console.log(`Frames at ${result.width}x${result.height} at ${result.devicePixelRatio}x: ${result.frames} samples`);
    console.log(`Mean ${result.mean.toFixed(2)} ms (${result.fps.toFixed(1)} fps), ` +
      `p50 ${result.p50.toFixed(2)} ms, p95 ${result.p95.toFixed(2)} ms, ` +
      `p99 ${result.p99.toFixed(2)} ms, max ${result.max.toFixed(2)} ms`);
    console.log(`Budget: mean under ${MEAN_BUDGET_MS} ms and p99 under ${P99_BUDGET_MS} ms: ${passed ? "pass" : "fail"}`);
  }
  if (!passed) process.exitCode = 1;
} finally {
  ws?.close();
  chrome?.child.kill();
  if (chrome) await rm(chrome.profile, { recursive: true, force: true });
  await server.close();
}
