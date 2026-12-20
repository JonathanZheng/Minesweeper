import { createHistory, difficultyOf, historyRows, type Run } from "./history";
import { beatModeLabels } from "./labels";
import "./results.css";

const el = (id: string) => document.getElementById(id)!;
const history = createHistory();
const format = (n: number) => n.toLocaleString();
const time = (n: number) => Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");

function levelLabel(run: Run) {
  const level = difficultyOf(run);
  return level[0]!.toUpperCase() + level.slice(1);
}

function trackLabel(run: Run) {
  return run.dailyDate ? `Daily · ${levelLabel(run)} · ${run.track}` : run.track;
}

export function finish(run: Run) {
  el("record").hidden = !history.record(run);
  el("final-score").textContent = format(run.score);
  el("final-score").ariaLabel = "Final score " + format(run.score);
  el("final-track").textContent = trackLabel(run) + " · " + beatModeLabels[run.mode];
  el("stats").innerHTML = [
    ["Cells opened", format(run.cells)],
    ["Best combo", format(run.combo)],
    ["Perfect moves", format(run.perfect)],
    ["Time", time(run.duration)],
  ]
    .map(([name, value]) => `<div><dt>${name}</dt><dd>${value}</dd></div>`)
    .join("");
}

function chart() {
  const runs = history.value.recent.slice().reverse();
  const peak = Math.max(...runs.map((r) => r.score));
  const unit = 10 ** Math.max(0, Math.floor(Math.log10(peak / 4)));
  const step = Math.max(1, Math.ceil(peak / 4 / unit)) * unit;
  const points = runs.map((r, i) => ({
    x: runs.length === 1 ? 283 : 62 + (i * 450) / (runs.length - 1),
    y: 244 - (r.score * 50) / step,
    score: r.score,
    number: r.number,
  }));
  const top = points.find((p) => p.score === peak)!;
  const axis = new Intl.NumberFormat("en", { notation: "compact" });
  return `<svg class="chart" viewBox="0 0 530 286" role="img" aria-label="Scores, oldest first: ${runs.map((r) => r.score).join(", ")}">
    ${[0, 1, 2, 3, 4]
      .map(
        (i) => `<path stroke="var(--rule)" d="M62 ${244 - i * 50}H512"/>
      <text text-anchor="end" x="54" y="${249 - i * 50}">${axis.format(i * step)}</text>`,
      )
      .join("")}
    <text x="62" y="278">Run ${runs[0]!.number}</text>
    ${runs.length > 1 ? `<text text-anchor="end" x="512" y="278">Run ${runs.at(-1)!.number}</text>` : ""}
    <polyline points="${points.map((p) => p.x + "," + p.y).join(" ")}" fill="none" stroke="var(--accent)" stroke-width="2.5"/>
    ${points.map((p) => `<circle class="${p === top ? "active" : ""}" cx="${p.x}" cy="${p.y}" r="${p === top ? 6 : 3.5}"><title>Run ${p.number}, ${format(p.score)} points</title></circle>`).join("")}
    <text class="peak" text-anchor="middle" x="${Math.min(465, Math.max(100, top.x))}" y="${top.y - 17}">${format(peak)}</text>
  </svg>`;
}

export function setupHistory(start: () => void) {
  const dialog = el("history") as HTMLDialogElement;
  const confirm = el("confirm-clear") as HTMLDialogElement;
  const levels = el("history-levels").querySelectorAll("button");
  let filter: NonNullable<Run["difficulty"]> | "all" = "all";
  let showingBests = false;
  function render(bests = false) {
    showingBests = bests;
    for (const button of levels) button.ariaPressed = String(button.value === filter);
    const { recent, bests: records, mostCells, bestCombo } = history.value;
    el("empty").hidden = !!recent.length;
    el("history-data").hidden = el("clear").hidden = !recent.length;
    if (!recent.length) return;
    el("high").textContent = format(Math.max(...records.map((r) => r.score)));
    el("combo-best").textContent = format(bestCombo);
    el("most").textContent = format(mostCells);
    el("plot").innerHTML = chart();
    el("recent").ariaPressed = String(!bests);
    el("bests").ariaPressed = String(bests);
    const body = el("rows");
    body.replaceChildren();
    const rows = historyRows(history.value, bests, filter);
    el("table-wrap").hidden = !rows.length;
    el("no-runs").hidden = !!rows.length;
    el("no-runs").textContent = rows.length ? "" : `No ${filter[0]!.toUpperCase() + filter.slice(1)} runs yet.`;
    for (const r of rows) {
      const row = document.createElement("tr");
      const best = records.some((b) => b.number === r.number);
      row.classList.toggle("best", best);
      row.innerHTML = `<td>${r.number}</td><th scope="row"></th><td>${beatModeLabels[r.mode]}</td><td>${format(r.score)}</td><td>${time(r.duration)}</td>
        <td>${best ? '<svg class="icon" role="img" aria-label="Personal best" viewBox="0 0 24 24"><path d="M7 4h10v6a5 5 0 1 1-10 0zM7 6H3q0 7 5 7m9-7h4q0 7-5 7m-4 2v5m-4 0h8"/></svg>' : ""}</td>`;
      row.cells[1]!.textContent = r.dailyDate ? trackLabel(r) : `${r.track} · ${levelLabel(r)}`;
      const date = document.createElement("small");
      date.textContent = r.dailyDate ? r.dailyDate + " UTC" : new Date(r.date).toLocaleDateString();
      row.cells[1]!.append(date);
      body.append(row);
    }
    el("table-wrap").scrollTop = 0;
  }
  for (const button of levels) {
    button.onclick = () => {
      filter = button.value as typeof filter;
      render(showingBests);
    };
  }
  el("show-history").onclick = () => {
    filter = "all";
    render();
    dialog.showModal();
    dialog.scrollTop = 0;
  };
  el("recent").onclick = () => render();
  el("bests").onclick = () => render(true);
  el("history-back").onclick = () => dialog.close();
  el("history-start").onclick = () => {
    dialog.close();
    start();
  };
  el("clear").onclick = () => confirm.showModal();
  el("cancel-clear").onclick = () => confirm.close();
  el("erase").onclick = () => {
    history.clear();
    confirm.close();
    render();
    el("history-back").focus();
  };
}
