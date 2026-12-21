import { online, unavailable, unconfigured } from "../online";
import { createHistory, difficultyOf, historyRows, type Run } from "./history";
import { beatModeLabels } from "./labels";
import "./results.css";

const el = (id: string) => document.getElementById(id)!;
const history = createHistory();
const format = (n: number) => n.toLocaleString();
const time = (n: number) => Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");

const trophy =
  '<svg class="icon" role="img" aria-label="Personal best" viewBox="0 0 24 24"><path d="M7 4h10v6a5 5 0 1 1-10 0zM7 6H3q0 7 5 7m9-7h4q0 7-5 7m-4 2v5m-4 0h8"/></svg>';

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

export function setupHistory(start: () => void, selection: () => Pick<Run, "track" | "mode">, api = online) {
  const dialog = el("history") as HTMLDialogElement;
  const confirm = el("confirm-clear") as HTMLDialogElement;
  const levels = el("history-levels").querySelectorAll("button");
  let filter: NonNullable<Run["difficulty"]> | "all" = "all";
  let showingBests = false;
  let global = false;
  let daily = true;
  let request = 0;
  let difficulty: NonNullable<Run["difficulty"]> = "standard";

  async function showBoard(limit = 50) {
    const id = ++request;
    const selected = selection();
    const dailyDate = new Date().toISOString().slice(0, 10);
    el("global-daily").ariaPressed = String(daily);
    el("global-track").ariaPressed = String(!daily);
    el("board-title").textContent = daily ? "Daily · " + dailyDate + " UTC"
      : selected.track + " · " + beatModeLabels[selected.mode];
    const state = el("board-state");
    const body = el("board-rows");
    const own = el("board-own");
    const size = el("board-size");
    const resizing = document.activeElement === size;
    if (resizing) state.focus();
    own.hidden = size.hidden = true;
    own.textContent = "";
    body.replaceChildren();
    state.textContent = "Loading scores...";
    el("board-retry").hidden = el("board-table").hidden = true;
    try {
      const rows = await api.fetchBoard(daily ? { difficulty, dailyDate } : { difficulty, ...selected }, limit);
      if (id !== request) return;
      state.textContent = rows.length ? "" : "No runs on this board yet.";
      const player = rows.find(r => r.is_me && r.rank > limit);
      if (player) {
        own.textContent = `Your rank: ${format(player.rank)} · ${format(player.score)} points · ${format(player.cells)} cells · ${time(player.duration)}`;
        own.hidden = false;
      }
      const page = rows.filter(r => r.rank <= limit);
      size.hidden = limit === 50 ? page.length < 50 : page.length <= 50;
      size.textContent = limit === 50 ? "Show top 100" : "Show top 50";
      size.onclick = () => void showBoard(limit === 50 ? 100 : 50);
      for (const r of page) {
        const row = document.createElement("tr");
        row.classList.toggle("best", r.is_me);
        const values = [String(r.rank), r.name + (r.is_me ? " (you)" : ""), format(r.score), format(r.cells), time(r.duration)];
        values.forEach((value, i) => {
          const cell = document.createElement(i === 1 ? "th" : "td");
          if (i === 1) cell.scope = "row";
          cell.textContent = value;
          row.append(cell);
        });
        body.append(row);
      }
      el("board-table").hidden = !rows.length;
      el("board-table").scrollTop = 0;
      if (resizing && document.activeElement === state && page.length) el("board-table").focus();
    } catch (error) {
      if (id !== request) return;
      const missing = error instanceof Error && error.message === unconfigured;
      state.textContent = missing ? unconfigured : unavailable;
      el("board-retry").hidden = missing;
      if (resizing && document.activeElement === state && !missing) el("board-retry").focus();
    }
  }

  function render(bests = false, worldwide = false) {
    ++request;
    global = worldwide;
    el("recent").ariaPressed = String(!global && !bests);
    el("bests").ariaPressed = String(bests);
    el("global").ariaPressed = String(global);
    el("global-board").hidden = !global;
    for (const button of levels) {
      button.hidden = global && button.value === "all";
      button.ariaPressed = String(button.value === (global ? difficulty : filter));
    }
    showingBests = bests;

    const { recent, bests: records, mostCells, bestCombo } = history.value;
    el("empty").hidden = global || !!recent.length;
    el("local-chart").hidden = el("clear").hidden = global || !recent.length;
    el("table-wrap").hidden = el("no-runs").hidden = true;
    if (global) return void showBoard();
    if (!recent.length) return;
    el("high").textContent = format(Math.max(...records.map((r) => r.score)));
    el("combo-best").textContent = format(bestCombo);
    el("most").textContent = format(mostCells);
    el("plot").innerHTML = chart();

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
      const cell = (tag: "td" | "th", text: string) => {
        const c = document.createElement(tag);
        c.textContent = text;
        return c;
      };
      const mark = cell("td", "");
      if (best) mark.innerHTML = trophy;
      const name = cell("th", r.dailyDate ? trackLabel(r) : `${r.track} · ${levelLabel(r)}`);
      name.scope = "row";
      row.append(
        cell("td", String(r.number)),
        name,
        cell("td", beatModeLabels[r.mode]),
        cell("td", format(r.score)),
        cell("td", time(r.duration)),
        mark,
      );
      const date = document.createElement("small");
      date.textContent = r.dailyDate ? r.dailyDate + " UTC" : new Date(r.date).toLocaleDateString();
      name.append(date);
      body.append(row);
    }
    el("table-wrap").scrollTop = 0;
  }
  for (const button of levels) {
    button.onclick = () => {
      if (global) {
        difficulty = button.value as typeof difficulty;
        return render(false, true);
      }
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
  el("global").onclick = () => render(false, true);
  el("global-daily").onclick = () => { daily = true; void showBoard(); };
  el("global-track").onclick = () => { daily = false; void showBoard(); };
  el("board-retry").onclick = () => void showBoard();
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
