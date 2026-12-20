// Diagnostic timestamps share the browser performance timeline with long tasks.
function enabled() {
  if (typeof window === "undefined") return false;
  if (new URLSearchParams(window.location.search).get("trace") === "input") return true;
  try { return window.localStorage.getItem("sweep.trace") === "1"; }
  catch { return false; }
}

export const tracing = enabled();

export function trace(label: string, detail = "", time?: number) {
  if (tracing) console.log(`[trace] t=${(time ?? performance.now()).toFixed(1)} ${label}${detail ? " " + detail : ""}`);
}

if (tracing) {
  document.addEventListener("visibilitychange", () => trace("visibilitychange", document.visibilityState));
  window.addEventListener("blur", () => trace("blur"));
  window.addEventListener("focus", () => trace("focus"));
  if (typeof PerformanceObserver !== "undefined" && PerformanceObserver.supportedEntryTypes?.includes("longtask")) {
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (entry.duration > 50) trace("longtask", `duration=${entry.duration}ms`, entry.startTime);
      }
    }).observe({ type: "longtask" });
  }
}
