// Static review controls. Beat motion lives entirely in CSS.
const root = document.documentElement;
const query = new URLSearchParams(location.search);
const all = selector => document.querySelectorAll(selector);
const byId = id => document.getElementById(id);

// Pass preferences along local links too, since file URLs can have isolated storage.
function save(key, value) {
  query.set(key, value);
  try { localStorage.setItem("sweep." + key, value); } catch { /* Private browsing */ }
}
function read(key, fallback) {
  if (query.has(key)) return query.get(key);
  try { return localStorage.getItem("sweep." + key) ?? fallback; } catch { return fallback; }
}
function syncLinks() {
  const params = new URLSearchParams(query);
  params.delete("cell");
  params.delete("zoom");
  for (const link of all("a[href]")) {
    if (link.pathname.split("/").pop().startsWith("warm-")) link.search = params.toString();
  }
}
function colour(name) {
  const selected = swatches.find(dot => dot.dataset.colour === name) ?? swatches[0];
  name = selected.dataset.colour;
  root.dataset.accent = name;
  byId("colour-name").textContent = selected.title;
  for (const dot of all("[data-colour]")) dot.setAttribute("aria-pressed", dot.dataset.colour === name);
  save("accent", name);
  syncLinks();
}
const palette = byId("palette");
const swatches = [...all("[data-colour]")];
const paletteButton = document.querySelector("[popovertarget=palette]");
palette.addEventListener("toggle", event => {
  if (event.newState === "open") palette.querySelector('[aria-pressed="true"]').focus();
});
palette.addEventListener("keydown", event => {
  const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 };
  if (!Object.hasOwn(offsets, event.key)) return;
  event.preventDefault();
  swatches[(swatches.indexOf(event.target) + offsets[event.key] + swatches.length) % swatches.length].focus();
});
for (const dot of swatches) dot.onclick = () => {
  colour(dot.dataset.colour);
  palette.hidePopover();
  paletteButton.focus();
  // Keep the file URL fallback current after navigating here with a previous accent.
  if (location.search) {
    const url = new URL(location.href);
    url.searchParams.set("accent", root.dataset.accent);
    history.replaceState(null, "", url);
  }
};
colour(read("accent", "ochre"));

for (const button of all("[data-show]")) button.onclick = () => byId(button.dataset.show).showModal();
for (const button of all("[data-close]")) button.onclick = () => button.closest("dialog").close();

const tracks = [
  ["Bedrock", 96, "D minor"], ["Prism", 118, "A Dorian"],
  ["Switchback", 140, "F# minor"], ["Tripwire", 160, "E Phrygian"]
];
let track = 1;
function audition(step) {
  track = (track + step + tracks.length) % tracks.length;
  const [name, bpm, key] = tracks[track];
  byId("track").textContent = name;
  byId("tempo").textContent = bpm + " BPM · " + key;
  root.style.setProperty("--beat-ms", 60000 / bpm + "ms");
}
if (byId("track")) audition(0);
for (const button of all("[data-step]")) button.onclick = () => audition(Number(button.dataset.step));
const modes = {
  Easy: "Play at your own pace with no timing penalty.",
  Medium: "Reveal on the beat to build a combo.",
  Hard: "Build combos and outrun the danger line."
};
for (const button of all(".segments button")) button.onclick = () => {
  for (const peer of button.parentNode.children) peer.setAttribute("aria-pressed", peer === button);
  if (byId("mode")) byId("mode").textContent = modes[button.textContent];
};

function motion() {
  root.dataset.reducedMotion = read("reduce", "false");
  for (const key of ["reduce", "speed", "shake"]) query.set(key, read(key, key === "speed" ? "100" : String(key === "shake")));
  syncLinks();
}
motion();
for (const control of all(".row input[name]")) {
  const toggle = control.type === "checkbox";
  const key = control.name;
  if (toggle) control.checked = read(key, String(control.checked)) === "true";
  else control.value = read(key, control.value);
  function display() {
    if (toggle) return;
    control.style.setProperty("--value", 100 * control.valueAsNumber / control.max + "%");
    control.nextElementSibling.value = control.value + (key === "timing" ? " ms" : "%");
  }
  display();
  control.oninput = () => {
    save(key, toggle ? control.checked : control.value);
    display();
    motion();
  };
}

for (const row of all("tr[data-run]")) {
  const point = document.querySelector('circle[data-run="' + row.dataset.run + '"]');
  row.onmouseenter = () => point.classList.add("active");
  row.onmouseleave = () => point.classList.remove("active");
}
