import type { Pattern } from '../core/pattern';
import { Sim, type Press, type SimConfig } from '../core/sim';
import { Scene, type SceneOptions } from '../render/scene';
import type { Theme } from '../render/backdrop';

export interface ReplayData {
  /** Must build a fresh pattern each time: endless ones grow as they play. */
  pattern(): Pattern;
  config: Omit<SimConfig, 'pattern'>;
  presses: readonly Press[];
  from: number;
  to: number;
  theme: Theme;
}

const RATE = 0.38;

/** Loops one stretch of a finished round in slow motion on its own small canvas. */
export class ReplayView {
  private raf = 0;
  private sim!: Sim;
  private scene: Scene;
  private t = 0;
  private last = 0;
  private hold = 0;

  constructor(private readonly canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, private readonly data: ReplayData, options: SceneOptions) {
    this.scene = new Scene(ctx, options);
    this.scene.setTheme(data.theme);
  }

  start(): void {
    const box = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = box.width || 480;
    const h = box.height || 270;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.scene.resize(w, h, dpr);
    this.rewind();
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private rewind(): void {
    this.sim = new Sim({ ...this.data.config, pattern: this.data.pattern() });
    this.sim.replay(this.data.presses, this.data.from);
    this.sim.drain();
    this.scene.reset();
    this.t = this.data.from;
  }

  private readonly frame = (): void => {
    this.raf = requestAnimationFrame(this.frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.hold = Math.max(0, this.hold - dt);
    if (this.hold === 0) this.t += dt * 1000 * RATE;
    this.sim.replay(this.data.presses, this.t);
    for (const e of this.sim.drain()) {
      this.scene.handle(e, this.sim);
      if (e.type === 'resolve' && e.outcome === 'perfect') this.hold = 0.16;
    }
    this.scene.render(this.sim, this.t, dt * 0.55, this.hold > 0);
    if (this.t > this.data.to) this.rewind();
  };
}
