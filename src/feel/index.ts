import type { GameEvent } from "../contracts/events";
import type { FeelLayer, ShakeRequest } from "../contracts/render";
import type { Cell } from "../contracts/board";
import { tokens } from "../ui/tokens";

export interface FeelSettings {
  shakeEnabled: boolean;
  animationSpeed: number;
  reducedMotion: boolean;
}

export interface ShakeStyle {
  readonly name?: string;
  /** Oscillations over the shake duration. */
  readonly frequency: number;
  /** Swing angle drift per radian of phase. */
  readonly drift: number;
  readonly strength: number;
  readonly duration: number;
}

export const defaultShakeStyle: ShakeStyle = {
  name: "default", frequency: 3, drift: 0.63, strength: 1, duration: 1,
};

export const impacts = {
  mine: { strength: .09, durationMs: 220 },
  cascade: { strength: .045, durationMs: 160 },
  life: { strength: .07, durationMs: 190, angle: Math.PI / 2 },
  over: { strength: .096, durationMs: 240 },
  chord: { strength: .025, durationMs: 110 },
} satisfies Record<string, ShakeRequest>;

export class Feel implements FeelLayer {
  private options = { shakeEnabled: true, animationSpeed: 1, reducedMotion: false };
  get settings(): Readonly<FeelSettings> { return this.options; }
  private shakeStyle: ShakeStyle = defaultShakeStyle;
  private turn = { frequency: defaultShakeStyle.frequency, drift: defaultShakeStyle.drift };
  private impact?: ShakeRequest;
  private start = 0;
  private pulseAt = -Infinity;
  private peak = 0;
  private perfectAt = -Infinity;
  private flashAt = -Infinity;
  private lastFlash = -Infinity;
  private duration = 1;
  private paused = false;
  x = 0;
  y = 0;
  light = 0;
  wash = 0;
  color: string = tokens.color.burst;
  readonly particles = Array.from({ length: 32 }, () => ({
    born: -Infinity, x: 0, y: 0, vx: 0, vy: 0, alpha: 0, color: "",
  }));

  constructor(private now: () => number) {}

  configure(next: Partial<FeelSettings>) {
    const speed = next.animationSpeed ?? this.options.animationSpeed;
    this.options = { ...this.options, ...next,
      animationSpeed: Number.isFinite(speed) ? Math.max(.5, Math.min(1.5, speed)) : 1 };
    if (this.options.reducedMotion) this.cancel();
    if (!this.options.shakeEnabled) this.stopShake();
  }

  setReducedMotion(reducedMotion: boolean) { this.configure({ reducedMotion }); }

  setShakeStyle(style: ShakeStyle) {
    this.shakeStyle = {
      name: style.name,
      frequency: Number.isFinite(style.frequency) && style.frequency > 0
        ? style.frequency : defaultShakeStyle.frequency,
      drift: Number.isFinite(style.drift) ? style.drift : defaultShakeStyle.drift,
      strength: Number.isFinite(style.strength) && style.strength >= 0
        ? style.strength : defaultShakeStyle.strength,
      duration: Number.isFinite(style.duration) && style.duration > 0
        ? style.duration : defaultShakeStyle.duration,
    };
  }

  private stopShake() {
    this.impact = undefined;
    this.x = this.y = 0;
  }

  cancel() {
    this.stopShake();
    this.flashAt = this.pulseAt = this.perfectAt = -Infinity;
    this.light = this.wash = 0;
    for (const p of this.particles) {
      p.alpha = 0;
      p.born = -Infinity;
    }
  }

  shake(request: ShakeRequest) {
    if (this.paused || !this.options.shakeEnabled || this.options.reducedMotion || request.durationMs <= 0) return;
    this.impact = {
      ...request,
      strength: request.strength * this.shakeStyle.strength,
      durationMs: request.durationMs * this.shakeStyle.duration,
    };
    this.turn = { frequency: this.shakeStyle.frequency, drift: this.shakeStyle.drift };
    this.start = this.now();
  }

  pulse(strength: number, at = this.now()) {
    if (this.paused || this.options.reducedMotion) return;
    this.peak = Math.min(1, Math.max(0, strength));
    this.pulseAt = at;
  }

  flash(color: string, durationMs: number) {
    const at = this.now();
    if (this.paused || this.options.reducedMotion || at - this.lastFlash <= 1 / 3 || durationMs <= 0) return;
    this.flashAt = this.lastFlash = at;
    this.color = color;
    this.duration = durationMs;
  }

  private burst(cell: Cell, mine: boolean) {
    if (this.options.reducedMotion) return;
    const born = this.now();
    let count = mine ? 16 : 10;
    for (const p of this.particles) {
      if (p.born !== -Infinity) continue;
      const angle = Math.random() * Math.PI * 2;
      const radius = .7 + Math.random() * 1.4;
      p.born = born;
      p.x = cell.x;
      p.y = cell.y;
      p.vx = radius * Math.cos(angle);
      p.vy = radius * Math.sin(angle);
      p.color = count % 3 === 0 ? tokens.color.ink : mine ? tokens.color.burst : tokens.color.accent;
      if (!--count) break;
    }
  }

  event(e: GameEvent, perfect = 0) {
    if (e.type === "paused") {
      this.paused = e.paused;
      this.cancel();
    }
    if (this.paused) return;
    switch (e.type) {
      case "beat":
        // An early perfect input can precede its beat notification.
        this.pulse(Math.abs(e.tick.audioTime - this.perfectAt) <= .045 ? 1 :
          e.tick.beatInBar === 0 ? .75 : .42, e.tick.audioTime);
        break;
      case "mineHit":
        this.shake(impacts.mine);
        this.flash(tokens.color.burst, 180);
        this.burst(e.cell, true);
        break;
      case "gameOver":
        this.shake(impacts.over);
        break;
      case "comboChanged":
        if (perfect > 0 && perfect % 4 === 0) this.flash(tokens.color.accent, 160);
        break;
      case "chord":
      case "reveal":
        if (e.timing.grade === "perfect") {
          this.perfectAt = this.now();
          this.pulse(1, this.perfectAt);
          if (e.type === "chord") this.shake(impacts.chord);
        }
        if (e.opened >= 12) this.shake(impacts.cascade);
        if (e.opened >= 12 || (e.type === "reveal" && e.cascade)) this.burst(e.cell, false);
    }
  }

  sample(size: number) {
    const now = this.now();
    const speed = this.options.animationSpeed * 1000;
    const hit = this.impact;
    if (hit) {
      const t = (now - this.start) * speed / hit.durationMs;
      if (t >= 1) this.stopShake();
      else {
        const distance = size * hit.strength * (1 - t) ** 2;
        const phase = t * Math.PI * 2 * this.turn.frequency;
        const angle = hit.angle ?? phase * this.turn.drift;
        this.x = distance * Math.cos(phase) * Math.cos(angle);
        this.y = distance * Math.cos(phase) * Math.sin(angle);
      }
    }
    this.light = now < this.pulseAt ? 0 : this.peak * Math.max(0, 1 - (now - this.pulseAt) * speed / 180);
    this.wash = Math.max(0, 1 - (now - this.flashAt) * speed / this.duration);
    if (now >= this.pulseAt && !this.light) this.pulseAt = -Infinity;
    if (!this.wash) this.flashAt = -Infinity;
    for (const p of this.particles) {
      if (p.born === -Infinity) continue;
      p.alpha = Math.max(0, 1 - (now - p.born) * speed / 420);
      if (!p.alpha) p.born = -Infinity;
    }
  }
}
