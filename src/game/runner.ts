import { GameClock } from '../core/clock';
import { BotPlayer, type Skill } from '../core/bot';
import type { Pattern } from '../core/pattern';
import { Sim, type Press, type SimConfig, type SimEvent } from '../core/sim';
import type { Action } from '../core/types';
import { drawHud, newHud, type HudState } from '../render/hud';
import { Scene, type SceneOptions } from '../render/scene';
import type { Theme } from '../render/backdrop';
import type { AudioEngine } from './audio';

export interface Session {
  config: SimConfig;
  theme: Theme;
  title: string;
  /** Speed of the whole round. The dojo and tutorial slow it down. */
  rate?: number;
  /** Let a bot play: the title screen demo. */
  demo?: Skill;
  /** Recorded best run to race against. Needs its own pattern copy. */
  ghost?: { pattern: Pattern; presses: readonly Press[]; offsetMs: number };
  showHud?: boolean;
  showScore?: boolean;
  bossName?: string | null;
  silent?: boolean;
  onEvent?(e: SimEvent, sim: Sim): void;
  onEnd?(sim: Sim, moments: Moment[]): void;
}

/** Something worth seeing again. */
export interface Moment {
  t: number;
  weight: number;
}

export const HITSTOP_MS = 88;
/** Frames looked at before deciding the picture is too sharp for this device. */
const JUDGE_FRAMES = 60;
const SLOW_FRAME_MS = 21;

/** Sharpness to use after seeing these frame gaps: one notch lower when most of them ran late. */
export function sharpness(now: number, gaps: readonly number[]): number {
  if (gaps.length < JUDGE_FRAMES) return now;
  const mid = [...gaps].sort((a, b) => a - b)[gaps.length >> 1]!;
  return mid > SLOW_FRAME_MS ? Math.max(1, now - 0.5) : now;
}

/** Joins the sim to the screen, the speakers and the clock. */
export class Runner {
  readonly scene: Scene;
  sim: Sim | null = null;
  /** Frame times in ms, for the performance check. */
  readonly frames: number[] = [];
  private session: Session | null = null;
  private clock = new GameClock(0);
  private bot: BotPlayer | null = null;
  private ghost: Sim | null = null;
  private hud: HudState = newHud('');
  private raf = 0;
  private lastPerf = 0;
  private lastT = 0;
  private moments: Moment[] = [];
  private later: { at: number; run: () => void }[] = [];
  private slowUntil = 0;
  private endAt: number | null = null;
  private w = 1;
  private h = 1;
  private paused = false;
  /** Pixel density cap. Drops on devices that cannot keep up. */
  private sharp = 2;
  private recent: number[] = [];

  constructor(private readonly canvas: HTMLCanvasElement, private readonly ctx: CanvasRenderingContext2D, private readonly audio: AudioEngine) {
    this.scene = new Scene(ctx);
  }

  resize(): void {
    const box = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, box.width);
    this.h = Math.max(1, box.height);
    // Past 2x the extra pixels cost frames and cannot be seen.
    const dpr = Math.min(this.sharp, globalThis.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.w * dpr);
    this.canvas.height = Math.round(this.h * dpr);
    this.scene.resize(this.w, this.h, dpr);
    if (this.paused) this.draw(this.lastT, 0, false);
  }

  setOptions(o: SceneOptions): void {
    this.scene.options = o;
  }

  start(session: Session): void {
    this.stop();
    this.session = session;
    this.sim = new Sim(session.config);
    this.bot = session.demo ? new BotPlayer(session.config.pattern, session.demo, 7) : null;
    this.ghost = session.ghost ? new Sim({ pattern: session.ghost.pattern, offsetMs: session.ghost.offsetMs }) : null;
    this.hud = newHud(session.title);
    this.hud.showScore = session.showScore ?? true;
    this.hud.bossName = session.bossName ?? null;
    this.hud.calm = this.scene.options.reducedMotion;
    this.moments = [];
    this.later = [];
    this.endAt = null;
    this.slowUntil = 0;
    this.lastT = 0;
    this.paused = false;
    this.scene.reset();
    this.scene.setTheme(session.theme);
    this.resize();
    this.audio.tick();
    const now = performance.now();
    this.lastPerf = now;
    this.clock = new GameClock(this.audio.clock.wall(now), 0, session.rate ?? 1);
    if (!session.silent) this.audio.startMusic();
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.audio.stopMusic();
    this.session = null;
  }

  get isPaused(): boolean {
    return this.paused;
  }

  get active(): boolean {
    return this.session !== null && this.endAt === null;
  }

  pause(): void {
    if (this.paused || !this.session) return;
    this.paused = true;
    this.clock.pause(this.audio.clock.wall(performance.now()));
    cancelAnimationFrame(this.raf);
    this.audio.stopMusic();
  }

  resume(): void {
    if (!this.paused || !this.session) return;
    this.paused = false;
    const now = performance.now();
    this.lastPerf = now;
    this.clock.resume(this.audio.clock.wall(now));
    if (!this.session.silent) this.audio.startMusic();
    this.raf = requestAnimationFrame(this.frame);
  }

  /** Change speed mid-round (dojo slider). */
  setRate(rate: number): void {
    if (this.session) this.session.rate = rate;
    this.clock.setRate(this.audio.clock.wall(performance.now()), rate);
  }

  /** Is a low attack or a hit from the other side coming soon? Lets touch input skip its wait. */
  lowSoon(): boolean {
    if (!this.sim) return false;
    return this.sim.live(this.sim.time, 420).some((a) => a.need === 'low');
  }

  /**
   * A press. `stamp` is the event's own time, not the time we got round to it,
   * so a busy frame cannot make a good press late.
   */
  press(action: Action, stamp: number): void {
    const sim = this.sim;
    if (!sim || !this.session || this.paused || this.bot || sim.over) return;
    const now = performance.now();
    // Some browsers stamp events on another clock. Do not trust wild values.
    const at = stamp > now - 250 && stamp <= now + 1 ? stamp : now;
    sim.press(action, this.clock.at(this.audio.clock.wall(at)));
    // Run it now rather than on the next frame: the clang should be instant.
    sim.step();
    this.consume();
  }

  private readonly frame = (perf: number): void => {
    if (!this.session) return;
    this.raf = requestAnimationFrame(this.frame);
    const now = performance.now();
    void perf;
    this.audio.tick();
    const dt = Math.min(0.05, Math.max(0, (now - this.lastPerf) / 1000));
    this.frames.push(now - this.lastPerf);
    if (this.frames.length > 600) this.frames.shift();
    // A long stall (tab hidden, laptop lid) must not swallow hits.
    if (now - this.lastPerf > 400) {
      const wall = this.audio.clock.wall(now);
      const lost = new GameClock(wall, this.lastT, this.session.rate ?? 1);
      this.clock = lost;
    }
    this.recent.push(now - this.lastPerf);
    this.lastPerf = now;
    if (this.recent.length >= JUDGE_FRAMES) {
      const next = sharpness(this.sharp, this.recent);
      this.recent = [];
      if (next < this.sharp) {
        this.sharp = next;
        if ((globalThis.devicePixelRatio || 1) > next) this.resize();
      }
    }
    this.update(now, dt);
  };

  private update(now: number, dt: number): void {
    const session = this.session!;
    const sim = this.sim!;
    const wall = this.audio.clock.wall(now);
    if (this.slowUntil > 0 && wall > this.slowUntil) {
      this.slowUntil = 0;
      this.clock.setRate(wall, session.rate ?? 1);
    }
    const t = this.clock.at(wall);
    if (this.bot) {
      while (!sim.over && sim.time + 5 <= t) {
        this.bot.feed(sim);
        sim.step();
      }
    } else sim.advance(t);
    this.warn(this.lastT, t);
    this.consume();
    if (this.session !== session) return;
    if (this.ghost && session.ghost) {
      this.ghost.replay(session.ghost.presses, t);
      this.ghost.drain();
      this.hud.ghost = this.ghost.score().total;
    }
    for (const l of this.later.filter((q) => q.at <= t)) l.run();
    this.later = this.later.filter((q) => q.at > t);
    this.lastT = t;
    this.draw(t, dt, this.clock.frozen(wall));
    if (!session.silent) this.audio.setHeat(sim.pattern.finite ? Math.min(1, sim.time / sim.pattern.duration) : Math.min(1, sim.pattern.intensity(sim.time) * 0.8), sim.combo);
    if (this.endAt !== null && wall > this.endAt) {
      const done = session.onEnd;
      const moments = this.moments;
      this.stop();
      done?.(sim, moments);
    }
  }

  private draw(t: number, dt: number, frozen: boolean): void {
    const sim = this.sim;
    if (!sim) return;
    this.scene.render(sim, t, dt, frozen);
    this.hud.now = performance.now();
    if (this.session?.showHud !== false) {
      const target = sim.score().total;
      this.hud.score += (target - this.hud.score) * Math.min(1, dt * 9);
      if (Math.abs(target - this.hud.score) < 1) this.hud.score = target;
      drawHud(this.ctx, this.w, this.h, sim, this.hud);
    }
  }

  /** Play glint sounds as they come up. */
  private warn(from: number, to: number): void {
    if (this.session?.silent || !this.sim) return;
    for (const a of this.sim.live(to, 2600)) {
      if (a.glint > from && a.glint <= to) this.audio.glint(a.move);
      for (const f of a.fakes) if (f > from && f <= to) this.audio.glint('fake');
    }
  }

  private consume(): void {
    const sim = this.sim!;
    const session = this.session!;
    for (const e of sim.drain()) {
      this.scene.handle(e, sim);
      if (!session.silent) this.sound(e);
      this.react(e, sim);
      session.onEvent?.(e, sim);
      if (this.session !== session) return;
    }
  }

  private sound(e: SimEvent): void {
    if (e.type === 'resolve') {
      if (e.outcome === 'perfect') this.audio.perfect(e.combo);
      else if (e.outcome === 'good') this.audio.good();
      else if (e.outcome === 'late') this.audio.late();
      else if (e.outcome === 'miss') this.audio.hit();
    } else if (e.type === 'mend') this.audio.mend();
    else if (e.type === 'counter') this.audio.counter(e.kill);
    else if (e.type === 'whiff') this.audio.whoosh(0.8);
    else if (e.type === 'dodge') this.audio.whoosh(1.2);
  }

  private react(e: SimEvent, sim: Sim): void {
    const wall = this.audio.clock.wall(performance.now());
    const hold = (ms: number): void => this.clock.freeze(wall, this.scene.options.reducedMotion ? ms * 0.5 : ms);
    const slow = (rate: number, ms: number): void => {
      this.clock.setRate(wall, rate * (this.session?.rate ?? 1));
      this.slowUntil = wall + ms;
    };
    if (e.type === 'resolve') {
      const before = this.hud.combo;
      if (e.combo !== before) {
        if (e.combo > before) this.hud.comboAt = performance.now();
        else {
          this.hud.broken = before;
          this.hud.brokenAt = performance.now();
        }
        this.hud.combo = e.combo;
      }
      if (e.outcome === 'perfect') hold(HITSTOP_MS + Math.min(28, e.combo));
      if (e.outcome === 'miss') {
        hold(70);
        this.hud.hurtAt = performance.now();
      }
      if (e.outcome === 'late') this.hud.hurtAt = performance.now();
      const worth = e.outcome === 'perfect' ? 3 + Math.min(4, e.combo / 10) : e.outcome === 'good' ? 1 : -2;
      this.moments.push({ t: e.t, weight: worth + (e.attack.final && worth > 0 ? 9 : 0) });
      if (e.attack.final && (e.outcome === 'perfect' || e.outcome === 'good') && !sim.over) {
        // The last strike of the round: time stretches, then one clean cut.
        slow(0.24, 1250);
        const a = e.attack;
        this.later.push({
          at: e.t + 130,
          run: () => {
            if (sim.downed.has(a.foe)) return;
            this.scene.finish(sim.pattern.foes[a.foe]!, a.side, this.lastT);
            if (!this.session?.silent) this.audio.finisher();
          },
        });
      }
    } else if (e.type === 'counter') {
      this.moments.push({ t: e.t, weight: e.kill ? 2.5 : 1.5 });
      if (e.kill) hold(42);
    } else if (e.type === 'whiff') {
      if (this.hud.combo > 0) {
        this.hud.broken = this.hud.combo;
        this.hud.brokenAt = performance.now();
      }
      this.hud.combo = 0;
      this.moments.push({ t: e.t, weight: -1 });
    } else if (e.type === 'broken') {
      this.moments.push({ t: e.t, weight: 12 });
      slow(0.2, 1500);
      hold(150);
      this.scene.finish(e.foe, e.foe.attacks[0]!.side, e.t);
      if (!this.session?.silent) this.audio.finisher();
    } else if (e.type === 'end') {
      const quick = this.session?.demo ? 200 : 0;
      if (e.survived) {
        this.later.push({ at: e.t + 260, run: () => this.scene.bow(this.lastT) });
        this.endAt = wall + (quick || (this.sim!.bossMax > 0 ? 2500 : 1100));
      } else {
        slow(0.3, 900);
        this.endAt = wall + (quick || 1700);
      }
    }
  }
}
