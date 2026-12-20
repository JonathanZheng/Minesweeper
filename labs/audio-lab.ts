import type { SfxName } from "../src/contracts/audio";
import { createAudioEngine, MAX_QUANTISE_WAIT_SECONDS, TRACKS } from "../src/audio";

const element = (id: string) => document.getElementById(id)!;
const context = new AudioContext();
const analyser = context.createAnalyser();
analyser.connect(context.destination);
const engine = createAudioEngine(context, analyser);
const status = element("status");
const beats = [...element("beats").children];
const unlock = element("unlock") as HTMLButtonElement;
const start = element("start") as HTMLButtonElement;
const stop = element("stop") as HTMLButtonElement;
let selected = TRACKS[0]!;
let peak = 0;

function button(parent: string, label: string, action: () => void) {
  const node = document.createElement("button");
  node.textContent = label;
  node.onclick = action;
  element(parent).append(node);
  return node;
}

async function ready(action: () => void) {
  try {
    await engine.unlock();
    unlock.textContent = "Audio enabled";
    unlock.disabled = true;
    if (stop.disabled) status.textContent = "Ready";
    action();
  } catch (error) {
    status.textContent = String(error);
  }
}

function play() {
  peak = 0;
  engine.start();
  status.textContent = `Playing ${selected.name}`;
  start.disabled = true;
  stop.disabled = false;
}

function resetDisplay() {
  start.disabled = false;
  stop.disabled = true;
  status.textContent = unlock.disabled ? "Stopped" : "Audio locked";
  element("bar").textContent = "01";
  element("section").textContent = "Intro";
  beats.forEach(beat => beat.classList.remove("active"));
}

unlock.onclick = () => ready(() => {});
start.onclick = () => ready(play);
stop.onclick = () => {
  engine.stop();
  resetDisplay();
};
engine.clock.onSection(section => { element("section").textContent = section; });
engine.clock.onBeat(tick => {
  element("bar").textContent = String(tick.bar + 1).padStart(2, "0");
  beats.forEach((beat, i) => beat.classList.toggle("active", i === tick.beatInBar));
});

for (const track of TRACKS) {
  const node = button("tracks", track.name, async () => {
    if (selected === track) return;
    const playing = !stop.disabled;
    resetDisplay();
    selected = track;
    element("tracks").querySelector("[aria-pressed=true]")?.setAttribute("aria-pressed", "false");
    node.setAttribute("aria-pressed", "true");
    await engine.loadTrack(track);
    if (playing) play();
  });
  node.setAttribute("aria-pressed", String(selected === track));
  const info = document.createElement("small");
  info.textContent = `${track.bpm} BPM · ${track.key}`;
  node.append(info);
}

function slider(label: string, set: (value: number) => void, value = 80, unit: "%" | "ms" = "%") {
  const input = document.createElement("input");
  input.type = "range";
  input.max = unit === "ms" ? "200" : "100";
  input.value = String(value);
  input.id = label.replaceAll(" ", "-");
  const title = document.createElement("label");
  title.htmlFor = input.id;
  title.textContent = label;
  const output = document.createElement("output");
  title.append(output);
  const update = () => {
    output.value = input.value + (unit === "ms" ? " ms" : "%");
    set(input.valueAsNumber / (unit === "ms" ? 1000 : 100));
  };
  input.oninput = update;
  update();
  element("sliders").append(title, input);
}

slider("Intensity", engine.setIntensity, 70);
slider("Master", engine.setMasterVolume);
slider("Music", engine.setMusicVolume);
slider("Effects", engine.setSfxVolume);
slider("Max quantise wait", engine.setMaxQuantiseWait, MAX_QUANTISE_WAIT_SECONDS * 1000, "ms");
for (let value = 0; value <= 8; value++) {
  const note = button("notes", String(value), () => ready(() => engine.playSfx("reveal", { value })));
  note.setAttribute("aria-label", "Reveal " + value);
}
const labels: Record<Exclude<SfxName, "reveal">, string> = {
  cascade: "Cascade", flag: "Flag", unflag: "Unflag", chord: "Chord", mineHit: "Mine hit",
  lifeLost: "Life lost", comboUp: "Combo up", comboBreak: "Combo break", gameOver: "Game over",
  uiMove: "UI move", uiSelect: "UI select",
};
for (const name of Object.keys(labels) as (keyof typeof labels)[]) {
  button("effects", labels[name], () => ready(() => engine.playSfx(name)));
}

const canvas = document.querySelector("canvas")!;
const pen = canvas.getContext("2d")!;
const samples = new Float32Array(analyser.fftSize);
function draw() {
  analyser.getFloatTimeDomainData(samples);
  pen.clearRect(0, 0, canvas.width, canvas.height);
  pen.beginPath();
  samples.forEach((value, i) => {
    peak = Math.max(peak, Math.abs(value));
    pen.lineTo(canvas.width * i / samples.length, canvas.height * (1 - value) / 2);
  });
  pen.strokeStyle = "#93edbe";
  pen.lineWidth = 2;
  pen.stroke();
  element("peak").textContent = peak ? `Peak ${(20 * Math.log10(peak)).toFixed(1)} dBFS` : "Peak: silent";
  requestAnimationFrame(draw);
}
draw();
