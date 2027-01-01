import { ENEMIES } from '../core/enemies';
import { COUNTER_MS, DODGE_MS, type Sim, type SimEvent } from '../core/sim';
import type { Versus, VsEvent } from '../core/versus';
import type { Attack, EnemyKind, Foe, Side } from '../core/types';
import { paintBackdrop, type Theme } from './backdrop';
import {
  BRASS, INK, PAPER, RED, WHITE, brush, clamp01, crescent, easeIn, easeOut, lerp, makeSplat, noise,
  starPath, type Pt, type Splat,
} from './brush';
import { POSES, Ribbon, blend, boilFrame, drawFigure, tremble, type Look, type Pose, type PoseName } from './figure';

export interface SceneOptions {
  sash: string;
  steel: string;
  shake: boolean;
  reducedMotion: boolean;
  /** Adds direction marks to telegraphs and a second colour. */
  colorSafe: boolean;
}

export const DEFAULT_SCENE_OPTIONS: SceneOptions = {
  sash: RED, steel: WHITE, shake: true, reducedMotion: false, colorSafe: false,
};

const LOOKS: Record<EnemyKind, Look> = {
  slasher: { head: 'jackal', dye: '#2f55b5', trim: '#e0902a', weapon: 'katana', size: 0.96, bulk: 0.9 },
  heavy: { head: 'ox', dye: '#8a2f6f', trim: '#e6b04a', weapon: 'great', size: 1.2, bulk: 1.34 },
  feint: { head: 'fox', dye: '#e2691c', trim: '#ffe9c0', weapon: 'short', size: 0.94, bulk: 0.8 },
  sweeper: { head: 'croc', dye: '#3f8f35', trim: '#d8c53a', weapon: 'glaive', size: 0.98, bulk: 1 },
  archer: { head: 'hoopoe', dye: '#0f8d90', trim: '#e8742c', weapon: 'bow', size: 0.92, bulk: 0.82 },
  duelist: { head: 'lion', dye: '#b5641a', trim: '#8e1f2c', weapon: 'long', size: 1.08, bulk: 1.06 },
};
/** Every boss is its own puppet, not a bigger copy of someone else. */
const BOSS_LOOKS: Record<string, Look> = {
  'Pale Heron': { head: 'heron', dye: '#f3ecd6', trim: '#4f93a8', weapon: 'long', size: 1.16, bulk: 0.86 },
  'Ashen Bell': { head: 'bell', dye: '#8d7a68', trim: '#e6a53a', weapon: 'great', size: 1.18, bulk: 1.3 },
  'Hollow Reed': { head: 'reed', dye: '#efe2b4', trim: '#7f9330', weapon: 'glaive', size: 1.1, bulk: 0.82 },
  Stillwater: { head: 'moon', dye: '#8fb6e0', trim: '#2c3f9c', weapon: 'long', size: 1.2, bulk: 1.06 },
};
const bossLook = (name: string): Look => BOSS_LOOKS[name] ?? LOOKS.duelist;
const heroLook = (o: Pick<SceneOptions, 'sash' | 'steel'>): Look => ({ head: 'hero', dye: o.sash, trim: '#f3b73a', weapon: 'katana', size: 1, bulk: 1, steel: o.steel });

const POSE_FOR: Record<Attack['move'], { wind: PoseName; hit: PoseName }> = {
  slash: { wind: 'slashWind', hit: 'slashHit' },
  overhead: { wind: 'overWind', hit: 'overHit' },
  sweep: { wind: 'sweepWind', hit: 'sweepHit' },
  thrust: { wind: 'thrustWind', hit: 'thrustHit' },
  arrow: { wind: 'bowDraw', hit: 'bowLoose' },
};

interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; w: number; color: string; drop: boolean }
interface Burst { x: number; y: number; age: number; life: number; size: number; seed: number; kind: 'impact' | 'ring' | 'puff' }
interface Slash { x: number; y: number; r: number; a0: number; a1: number; w: number; age: number; life: number; color: string; squash: number }
interface Decal { splat: number; x: number; y: number; scale: number; rot: number; age: number; color: string }
interface Popup { text: string; x: number; y: number; age: number; size: number; color: string; life: number }
interface Loose { x: number; y: number; vx: number; vy: number; rot: number; spin: number; age: number }
interface Streak { x: number; y: number; len: number; w: number; age: number; life: number; vx: number }

type Act = 'ready' | 'parry' | 'low' | 'strike' | 'dodge' | 'hurt' | 'whiff' | 'whifflow' | 'dead' | 'bow';

const sign = (s: Side): 1 | -1 => (s === 'left' ? -1 : 1);

/** Where blades meet: chest height for high hits, shin height for low ones. */
const clashPoint = (a: Attack): Pt => [sign(a.side) * (a.need === 'low' ? 84 : 88), a.need === 'low' ? -40 : -138];

/** Draws the duel. Reads the sim, never changes it. */
export class Scene {
  options: SceneOptions;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private s = 1;
  private gy = 1;
  private cx = 1;
  private aside = false;
  private back: HTMLCanvasElement | null = null;
  private theme: Theme = 'hills';
  private splats: Splat[] = [];
  private sparks: Spark[] = [];
  private bursts: Burst[] = [];
  private slashes: Slash[] = [];
  private decals: Decal[] = [];
  private popups: Popup[] = [];
  private loose: Loose[] = [];
  private streaks: Streak[] = [];
  private readonly ribbon = new Ribbon(8, 12);
  private act: Act = 'ready';
  private actAt = -1e9;
  private face: 1 | -1 = 1;
  private shakeAmt = 0;
  private punch = 0;
  private punchDir = 0;
  private zoomHold = 0;
  private clock = 0;
  private seed = 1;
  private readonly duelActs: [{ pose: PoseName; at: number }, { pose: PoseName; at: number }] = [{ pose: 'ready', at: -1e9 }, { pose: 'ready', at: -1e9 }];
  private readonly duelRibbons = [new Ribbon(8, 12), new Ribbon(8, 12)] as const;
  private readonly fallen = new Map<number, number>();
  private readonly swung = new Set<number>();
  private readonly glinted = new Set<string>();

  constructor(private readonly ctx: CanvasRenderingContext2D, options: SceneOptions = DEFAULT_SCENE_OPTIONS) {
    this.options = options;
  }

  get scale(): number {
    return this.s;
  }

  resize(w: number, h: number, dpr: number): void {
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    const tall = h > w * 1.15;
    this.s = Math.min(h / 490, w / 610) * (this.aside ? (tall ? 0.8 : 0.72) : 1);
    // On the title page the stage is smaller, with the wordmark above and the menu hung on the drapes.
    this.gy = this.aside ? (tall ? h * 0.43 : h * 0.655) : tall ? h * 0.66 : h * 0.8;
    this.cx = w / 2;
    this.back = null;
  }

  setAside(on: boolean): void {
    if (this.aside === on) return;
    this.aside = on;
    this.resize(this.w, this.h, this.dpr);
  }

  /** Paper and scenery only, behind menu pages. */
  still(): void {
    if (!this.back) this.paintBack();
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.back) this.ctx.drawImage(this.back, 0, 0);
  }

  setTheme(theme: Theme): void {
    if (theme !== this.theme) this.back = null;
    this.theme = theme;
  }

  reset(): void {
    this.sparks = [];
    this.bursts = [];
    this.slashes = [];
    this.decals = [];
    this.popups = [];
    this.loose = [];
    this.streaks = [];
    this.act = 'ready';
    this.actAt = -1e9;
    this.shakeAmt = this.punch = this.zoomHold = 0;
    this.duelActs[0] = { pose: 'ready', at: -1e9 };
    this.duelActs[1] = { pose: 'ready', at: -1e9 };
    this.fallen.clear();
    this.swung.clear();
    this.glinted.clear();
  }

  /** Round finished: leave the hero standing in a calm pose. */
  bow(t: number): void {
    this.setAct('bow', t);
  }

  /** The big closing cut. */
  finish(foe: Foe, side: Side, t: number): void {
    this.fallen.set(foe.id, t);
    this.face = sign(side);
    this.setAct('strike', t);
    this.zoomHold = 1;
    this.strikeFx(side, true, foe.kind === 'archer');
  }

  handle(e: SimEvent, sim: Sim): void {
    switch (e.type) {
      case 'resolve':
        this.onResolve(e, sim);
        break;
      case 'counter':
        this.face = sign(e.side);
        this.setAct('strike', e.t);
        if (e.kill) this.fallen.set(e.foe.id, e.t);
        this.strikeFx(e.side, e.kill, e.foe.kind === 'archer');
        break;
      case 'whiff': {
        const x = e.action === 'low' ? this.face * 40 : sign(e.action as Side) * 60;
        if (e.action !== 'low') this.face = sign(e.action as Side);
        this.setAct(e.action === 'low' ? 'whifflow' : 'whiff', e.t);
        this.pop(e.baited ? 'fooled' : e.early ? 'too soon' : 'empty', x, -236, 25, '#6a2a1c', 0.6);
        break;
      }
      case 'mend':
        this.bursts.push({ x: 0, y: -120, age: 0, life: 0.6, size: 210, seed: this.seed++, kind: 'ring' });
        this.pop('lamp relit', 0, -262, 32, INK, 0.9);
        break;
      case 'dodge':
        this.setAct('dodge', e.t);
        for (let i = 0; i < 7; i++) this.streaks.push({ x: this.face * -20, y: -20 - i * 24, len: 110 + 40 * noise(i), w: 5, age: 0, life: 0.26, vx: -this.face * 380 });
        break;
      default:
        break;
    }
  }

  private onResolve(e: Extract<SimEvent, { type: 'resolve' }>, sim: Sim): void {
    const a = e.attack;
    const dir = sign(a.side);
    const [x, y] = clashPoint(a);
    if (e.outcome === 'perfect' || e.outcome === 'good' || e.outcome === 'late') {
      this.face = dir;
      this.setAct(a.need === 'low' ? 'low' : 'parry', e.t);
    }
    const calm = this.options.reducedMotion;
    if (a.move === 'arrow' && e.outcome !== 'miss' && e.outcome !== 'dodged') {
      this.loose.push({ x, y, vx: dir * 210, vy: -520, rot: 0, spin: dir * 17, age: 0 });
    }
    switch (e.outcome) {
      case 'perfect': {
        const heat = Math.min(1, e.combo / 30);
        this.bursts.push({ x, y, age: 0, life: 0.17, size: 118 + 42 * heat, seed: this.seed++, kind: 'impact' });
        this.bursts.push({ x, y, age: 0, life: 0.42, size: 170 + 70 * heat, seed: this.seed++, kind: 'ring' });
        this.spray(x, y, dir, 22 + Math.round(16 * heat), 1);
        this.stain(x + dir * 46, y - 8, 0.85 + 0.45 * heat, INK, dir);
        this.punch = 1;
        this.punchDir = dir;
        if (!calm) this.shakeAmt = Math.max(this.shakeAmt, 7 + 5 * heat);
        this.pop('Perfect', x + dir * 98, y - 112, 36 + 7 * heat, INK, 0.55);
        break;
      }
      case 'good':
        this.bursts.push({ x, y, age: 0, life: 0.2, size: 62, seed: this.seed++, kind: 'ring' });
        this.spray(x, y, dir, 8, 0.6);
        this.pop('good', x + dir * 26, y - 78, 27, '#5a1d1a', 0.5);
        if (!calm) this.shakeAmt = Math.max(this.shakeAmt, 3);
        break;
      case 'late':
        this.spray(x * 0.6, y, -dir as 1 | -1, 7, 0.6);
        this.pop('late, chipped', x, y - 86, 26, RED, 0.7);
        if (!calm) this.shakeAmt = Math.max(this.shakeAmt, 6);
        break;
      case 'miss':
        this.setAct(sim.tally.hp <= 0 ? 'dead' : 'hurt', e.t);
        this.face = dir;
        this.stain(-dir * 40, y * 0.8, 1, this.options.sash, -dir as 1 | -1);
        this.spray(0, y, -dir as 1 | -1, 14, 0.8, this.options.sash);
        this.pop('hit', 0, -240, 40, RED, 0.7);
        if (!calm) this.shakeAmt = 16;
        break;
      case 'dodged':
        this.pop('dodged', 0, -236, 25, '#5a1d1a', 0.55);
        break;
    }
  }

  private setAct(a: Act, t: number): void {
    this.act = a;
    this.actAt = t;
  }

  private strikeFx(side: Side, kill: boolean, far: boolean): void {
    const d = sign(side);
    const a0 = d > 0 ? -2.5 : -0.64;
    const a1 = d > 0 ? 0.75 : -3.9;
    this.slashes.push({ x: d * 58, y: -112, r: 168, a0, a1, w: 58, age: 0, life: 0.24, color: WHITE, squash: 0.82 });
    this.slashes.push({ x: d * 60, y: -112, r: 156, a0, a1, w: 26, age: 0, life: 0.2, color: this.options.sash, squash: 0.82 });
    if (far) this.streaks.push({ x: d * 130, y: -130, len: 190, w: 15, age: 0, life: 0.3, vx: d * 1500 });
    const tx = far ? d * this.archerX() : d * 176;
    if (kill) {
      this.stain(tx + d * 40, -118, 1.5, INK, d);
      this.stain(tx + d * 74, -4, 0.9, INK, d);
      this.spray(tx, -120, d, 20, 1.1, INK);
      this.punch = Math.max(this.punch, 0.8);
      this.punchDir = d;
    } else this.spray(tx, -120, d, 10, 0.8, INK);
  }

  private spray(x: number, y: number, dir: number, n: number, power: number, tint?: string): void {
    const count = this.options.reducedMotion ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const u = noise(this.seed++ * 1.37);
      const v = Math.abs(noise(this.seed++ * 2.11));
      const a = u * 1.5 - 0.35;
      const sp = (260 + 900 * v) * power;
      const color = tint ?? (i % 3 === 0 ? RED : i % 3 === 1 ? INK : WHITE);
      // Start already flung out, so the frozen frame shows the burst.
      const out = 22 + 70 * v * power;
      const ox = Math.cos(a) * out * (i % 5 === 0 ? -dir : dir);
      this.sparks.push({ x: x + ox, y: y + Math.sin(a) * out, vx: Math.cos(a) * sp * (i % 5 === 0 ? -dir : dir), vy: Math.sin(a) * sp - 130, age: 0, life: 0.2 + 0.34 * v, w: 4 + 7 * v, color, drop: i % 4 === 0 });
    }
    if (this.sparks.length > 260) this.sparks.splice(0, this.sparks.length - 260);
  }

  private stain(x: number, y: number, scale: number, color: string, dir: number): void {
    const splat = (dir < 0 ? 0 : 4) + (this.seed++ % 4);
    this.decals.push({ splat, x, y, scale, rot: noise(this.seed) * 0.4, age: 0, color });
    if (this.decals.length > 16) this.decals.shift();
  }

  private pop(text: string, x: number, y: number, size: number, color: string, life: number): void {
    const lim = this.half() - 70;
    this.popups.push({ text, x: Math.max(-lim, Math.min(lim, x)), y, age: 0, size, color, life });
    if (this.popups.length > 5) this.popups.shift();
  }

  /** World units from the hero to the nearer side of the screen. */
  private half(): number {
    return Math.min(this.cx, this.w - this.cx) / this.s;
  }

  private archerX(): number {
    return Math.min(395, this.half() - 46);
  }

  /** `t` is round time and may run on after the round ends. `dt` is real seconds. */
  render(sim: Sim, t: number, dt: number, frozen: boolean): void {
    const { ctx } = this;
    const step = frozen ? dt * 0.22 : dt;
    this.clock += step * 1000;
    if (!this.back) this.paintBack();
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    // Camera: a quick push toward the clash, then settle.
    if (!frozen) {
      this.punch = Math.max(0, this.punch - dt * 5.5);
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * (28 + this.shakeAmt * 4));
      this.zoomHold = Math.max(0, this.zoomHold - dt * 0.42);
    }
    const calm = this.options.reducedMotion;
    const push = calm ? 0 : this.punch * this.punch;
    const zoom = 1 + 0.055 * push + (calm ? 0 : 0.17 * easeOut(this.zoomHold * 1.4));
    const shake = this.options.shake && !calm ? this.shakeAmt : 0;
    const sx = noise(this.clock * 0.071) * shake + this.punchDir * 13 * push;
    const sy = noise(this.clock * 0.093 + 9) * shake * 0.7;
    const cx = this.cx - sx * this.s;
    const cy = this.gy - sy * this.s;
    const k = this.s * zoom * this.dpr;
    const lift = (zoom - 1) * 120 * this.s;

    if (this.back) {
      const z = 1 + (zoom - 1) * 0.5;
      const bw = this.w * this.dpr;
      const bh = this.h * this.dpr;
      ctx.drawImage(this.back, (bw - bw * z * 1.03) / 2 - sx * this.s * this.dpr * 0.4, (bh - bh * z * 1.03) * 0.72 - sy * this.s * this.dpr * 0.4, bw * z * 1.03, bh * z * 1.03);
    }
    ctx.setTransform(k, 0, 0, k, cx * this.dpr, (cy + lift) * this.dpr);
    const boil = calm ? 0 : boilFrame(this.clock);

    this.drawDecals(step);
    this.drawBursts(step);
    const foes = this.visibleFoes(sim, t);
    for (const f of foes) if (ENEMIES[f.kind].lane === 'far') this.drawFoe(sim, f, t, boil);
    for (const f of foes) if (ENEMIES[f.kind].lane === 'near') this.drawFoe(sim, f, t, boil);
    this.drawHero(sim, t, step, boil);
    this.drawArrows(sim, t);
    this.drawSlashes(step);
    this.drawTelegraphs(sim, t);
    this.drawParticles(step);
    this.drawOpenings(sim, t);
    this.drawPopups(step);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  /** Two-player duel. Seat 0 stands on the left in dyed hide, seat 1 on the right in grey. */
  renderVersus(v: Versus, t: number, dt: number, frozen: boolean, sashes: readonly [string, string]): void {
    const { ctx } = this;
    const step = frozen ? dt * 0.22 : dt;
    this.clock += step * 1000;
    if (!this.back) this.paintBack();
    if (!frozen) this.shakeAmt = Math.max(0, this.shakeAmt - dt * (28 + this.shakeAmt * 4));
    const shake = this.options.shake && !this.options.reducedMotion ? this.shakeAmt : 0;
    const sx = noise(this.clock * 0.071) * shake;
    this.still();
    const k = this.s * this.dpr;
    ctx.setTransform(k, 0, 0, k, (this.cx + sx * this.s) * this.dpr, this.gy * this.dpr);
    const boil = this.options.reducedMotion ? 0 : boilFrame(this.clock);
    this.drawDecals(step);
    this.drawBursts(step);
    const hot = this.options.colorSafe ? '#0a5fd6' : RED;
    for (const seat of [0, 1] as const) {
      const f = v.fighters[seat];
      const act = this.duelActs[seat];
      const d = seat === 0 ? 1 : -1;
      const el = t - act.at;
      let p: Pose = POSES.ready;
      let x = -d * 96;
      if (f.strike) {
        const s = f.strike;
        const swing = easeIn((t - (s.impact - 95)) / 95);
        const poses = s.height === 'low' ? { a: POSES.sweepWind, b: POSES.sweepHit } : { a: POSES.slashWind, b: POSES.slashHit };
        p = blend(blend(POSES.ready, poses.a, easeOut((t - s.start) / 210)), poses.b, swing);
        x += d * 22 * swing;
      } else if (el < 420) {
        const pose = POSES[act.pose];
        p = blend(pose, POSES.ready, easeOut((el - 170) / 230));
        if (act.pose === 'hurt' || act.pose === 'stagger') x -= d * 24 * (1 - clamp01(el / 400));
      }
      if (v.over && f.lives <= 0) p = blend(POSES.hurt, POSES.kneel, easeOut((el - 200) / 300));
      const white = seat === 0;
      const look: Look = { head: white ? 'hero' : 'rival', dye: sashes[seat], trim: white ? '#f3b73a' : '#e9dcc0', weapon: 'katana', size: 1, bulk: 1 };
      const rib = this.duelRibbons[seat];
      rib.update(x - d * 15, -p.hip[1] - 5, step, -d, this.clock / 1000);
      rib.draw(ctx, sashes[seat], 12);
      drawFigure(ctx, x, 0, d, p, look, boil);
      if (f.strike && t >= f.strike.glint) {
        const s = f.strike;
        const low = s.height === 'low';
        const u = clamp01((t - s.glint) / (s.impact - s.glint));
        const r = 28 * (1 + 1.1 * Math.max(0, 1 - (t - s.glint) / 130));
        ctx.beginPath();
        starPath(ctx, x - d * 44, low ? -44 : -236, r * 1.3, r * 0.3, 4, u);
        ctx.lineWidth = 6;
        ctx.strokeStyle = PAPER;
        ctx.stroke();
        ctx.fillStyle = hot;
        ctx.fill();
        if (t < s.impact + 60) {
          const mark = { need: low ? 'low' : 'left', move: low ? 'sweep' : 'slash' } as const;
          const y = low ? -40 : -138;
          const rad = 19 + 98 * Math.max(0, 1 - u);
          this.mark(mark, d * 24, y, 19, INK, 4.5);
          this.mark(mark, d * 24, y, rad, PAPER, 10);
          this.mark(mark, d * 24, y, rad, hot, 5);
        }
      }
    }
    this.drawSlashes(step);
    this.drawParticles(step);
    this.drawPopups(step);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  handleVersus(e: VsEvent, t: number): void {
    const seatDir = (s: 0 | 1): 1 | -1 => (s === 0 ? 1 : -1);
    if (e.type === 'parry') {
      const d = seatDir(e.seat);
      const y = e.height === 'low' ? -40 : -138;
      this.duelActs[e.seat] = { pose: e.height === 'low' ? 'parryLow' : 'parryHigh', at: t };
      this.duelActs[e.seat === 0 ? 1 : 0] = { pose: e.grade === 'perfect' ? 'stagger' : 'blocked', at: t };
      if (e.grade === 'perfect') {
        this.bursts.push({ x: 0, y, age: 0, life: 0.17, size: 126, seed: this.seed++, kind: 'impact' });
        this.spray(0, y, d, 26, 1);
        this.stain(d * 40, y, 0.9, INK, d);
        this.shakeAmt = 9;
      } else this.spray(0, y, d, 9, 0.6);
      this.bursts.push({ x: 0, y, age: 0, life: 0.4, size: e.grade === 'perfect' ? 190 : 70, seed: this.seed++, kind: 'ring' });
      this.pop(e.grade === 'perfect' ? 'Perfect' : 'good', 0, y - 112, e.grade === 'perfect' ? 40 : 27, INK, 0.6);
    } else if (e.type === 'hit') {
      const d = seatDir(e.seat);
      this.duelActs[e.seat] = { pose: 'hurt', at: t };
      this.duelActs[e.seat === 0 ? 1 : 0] = { pose: e.height === 'low' ? 'sweepHit' : 'slashHit', at: t };
      this.stain(-d * 120, -110, 1.1, e.seat === 0 ? RED : INK, -d);
      this.spray(-d * 90, -110, -d, 16, 0.9);
      this.shakeAmt = 14;
      this.pop('hit', -d * 100, -246, 38, RED, 0.7);
    } else if (e.type === 'whiff') {
      this.duelActs[e.seat] = { pose: 'parryHigh', at: t - 120 };
      this.pop('empty', -seatDir(e.seat) * 110, -240, 25, '#6a2a1c', 0.5);
    } else if (e.type === 'feint') {
      this.pop('feint', -seatDir(e.seat) * 110, -240, 25, '#6a2a1c', 0.5);
    }
  }

  private paintBack(): void {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(this.w * this.dpr));
    c.height = Math.max(1, Math.round(this.h * this.dpr));
    const b = c.getContext('2d');
    if (!b) return;
    b.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    paintBackdrop(b, this.w, this.h, this.gy, this.s, this.theme, this.aside && this.h <= this.w * 1.15 ? 0.235 : 0.04);
    this.back = c;
    if (this.splats.length === 0) for (let i = 0; i < 8; i++) this.splats.push(makeSplat(i * 17 + 3, i < 4 ? -1 : 1));
  }

  private visibleFoes(sim: Sim, t: number): Foe[] {
    const out: Foe[] = [];
    for (let i = sim.pattern.foes.length - 1; i >= 0; i--) {
      const f = sim.pattern.foes[i]!;
      if (t >= f.enter && t < f.leave + 400) out.push(f);
      if (f.enter < t - 40000) break;
    }
    return out;
  }

  private drawFoe(sim: Sim, f: Foe, t: number, boil: number): void {
    const { ctx } = this;
    const look = f.boss ? bossLook(f.boss) : LOOKS[f.kind];
    const far = ENEMIES[f.kind].lane === 'far';
    const edge = Math.max(this.cx, this.w - this.cx) / this.s + 150;
    const post = far ? this.archerX() : f.kind === 'heavy' ? 222 : 206;

    // Pick the strike this foe is busy with.
    let cur = f.attacks[f.attacks.length - 1]!;
    let prev: Attack | null = null;
    for (const a of f.attacks) {
      const r = sim.results.get(a.id);
      if (!r || t < Math.min(r.t + 190, a.impact + 260)) {
        cur = a;
        break;
      }
      prev = a;
    }
    const res = sim.results.get(cur.id);
    const lastRes = sim.results.get(f.attacks[f.attacks.length - 1]!.id);
    const side = sign(cur.side);
    let dir = -side as 1 | -1;
    let x = side * post;
    let y = 0;
    let p: Pose = far ? POSES.bowIdle : POSES.guard;
    let alpha = 1;
    const { wind, hit } = POSE_FOR[cur.move];
    const down = this.fallen.get(f.id) ?? sim.downed.get(f.id);

    if (down !== undefined && t >= down) {
      const u = (t - down) / 520;
      if (u >= 1) return;
      x = side * (post - 26 + 60 * easeOut(u));
      p = blend(POSES.stagger, POSES.fallen, easeIn(u * 1.25));
      this.drawCut(f, x, dir, p, look, u, boil);
      return;
    }
    const first = f.attacks[0]!;
    if (t < first.windup) {
      // Charge in from off the paper.
      const u = clamp01((t - f.enter) / (first.windup - f.enter));
      x = side * lerp(edge, post, easeOut(u));
      p = blend(POSES.run, p, clamp01((u - 0.55) / 0.45));
      y = -Math.abs(Math.sin(u * 9)) * 7 * (1 - u);
      if (u < 0.7) this.rush(x, side, 1 - u);
    } else if (prev && prev.side !== cur.side && t < cur.windup + 240) {
      // Dash across to the other side.
      const u = clamp01((t - cur.windup + 40) / 260);
      x = lerp(-side * post, side * post, easeOut(u));
      p = POSES.run;
      dir = side as 1 | -1;
      if (u >= 1) dir = -side as 1 | -1;
      this.rush(x, -side, 1 - u);
    }
    if (t >= cur.windup && !(prev && prev.side !== cur.side && t < cur.windup + 240)) {
      const settle = clamp01((t - cur.windup) / Math.min(260, (cur.impact - cur.windup) * 0.45));
      const swing = far ? clamp01((t - cur.glint) / 60) : easeIn((t - (cur.impact - 95)) / 95);
      p = blend(prev ? POSES.guard : p, POSES[wind], easeOut(settle));
      const near = cur.move === 'thrust' ? 34 : cur.move === 'sweep' ? 30 : 42;
      if (!far) x -= side * near * swing;
      // Fakes: a short jerk that goes nowhere.
      for (const fk of cur.fakes) {
        const u = (t - fk) / 240;
        if (u > 0 && u < 1) {
          const j = Math.sin(u * Math.PI);
          p = blend(p, POSES[hit], 0.3 * j);
          x -= side * 13 * j;
        }
      }
      if (swing <= 0 && t < cur.glint) p = shiftPose(p, tremble(t, 1.4 * settle));
      p = blend(p, POSES[hit], swing);
      if (!far && swing > 0.1 && !this.swung.has(cur.id)) {
        this.swung.add(cur.id);
        this.enemySlash(cur, x);
      }
    }
    if (res && t >= res.t) {
      const u = (t - res.t) / 190;
      if (res.outcome === 'perfect' && !far) {
        p = blend(POSES[hit], POSES.stagger, easeOut(u * 3));
        x = side * (post - 30 + 42 * easeOut(u * 2));
      } else if ((res.outcome === 'good' || res.outcome === 'late') && !far) {
        p = blend(POSES[hit], POSES.blocked, easeOut(u * 2.4));
        x = side * (post - 34 + 16 * easeOut(u * 2));
      } else if (!far) {
        p = POSES[hit];
        x = side * (post - 46);
      }
      const done = lastRes && cur.index === f.attacks.length - 1;
      if (done) {
        // Hold while the opening lasts, then hop back into the mist.
        const open = res.outcome === 'perfect' ? COUNTER_MS * 0.72 : 190;
        const v = (t - lastRes.t - open) / 330;
        if (v > 0) {
          if (v >= 1) return;
          x = side * lerp(Math.abs(x), post + 190, easeIn(v * 0.9));
          y = -46 * Math.sin(clamp01(v) * Math.PI);
          p = blend(p, POSES.run, clamp01(v * 3));
          alpha = 1 - v * v;
        } else if (res.outcome === 'perfect' && !far) p = shiftPose(POSES.stagger, tremble(t, 2.2));
      } else if (u > 1) p = blend(res.outcome === 'perfect' && !far ? POSES.stagger : p, far ? POSES.bowIdle : POSES.guard, clamp01((u - 1) * 2));
    }
    ctx.globalAlpha = alpha;
    drawFigure(ctx, x, y, dir, p, look, boil);
    ctx.globalAlpha = 1;
  }

  /** A felled foe slides apart along the cut and soaks into the paper. */
  private drawCut(f: Foe, x: number, dir: 1 | -1, p: Pose, look: Look, u: number, boil: number): void {
    const { ctx } = this;
    const cy = -112 * look.size;
    const slip = 34 * easeOut(u);
    ctx.globalAlpha = 1 - easeIn(u);
    for (const half of [-1, 1] as const) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x - 260, cy + 60 * dir);
      ctx.lineTo(x + 260, cy - 60 * dir);
      ctx.lineTo(x + 260, cy + half * 420);
      ctx.lineTo(x - 260, cy + half * 420);
      ctx.closePath();
      ctx.clip();
      ctx.translate(-half * dir * slip, half * slip * 0.28);
      drawFigure(ctx, x, 0, dir, p, look, boil + f.id);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private rush(x: number, side: number, power: number): void {
    const { ctx } = this;
    if (this.options.reducedMotion) return;
    for (let i = 0; i < 6; i++) {
      const y = -28 - i * 27;
      const len = (70 + 80 * Math.abs(noise(i * 3.3 + Math.floor(this.clock / 50)))) * power;
      brush(ctx, [[x + side * (34), y], [x + side * (34 + len), y + 2]], [6, 4, 0.4], 'rgba(40,10,18,0.55)', 0.6, i);
    }
  }

  private enemySlash(a: Attack, x: number): void {
    const d = sign(a.side);
    if (a.move === 'sweep') {
      this.slashes.push({ x: x * 0.9, y: -40, r: 118, a0: d > 0 ? 0.2 : Math.PI - 0.2, a1: d > 0 ? Math.PI + 0.25 : -0.25, w: 30, age: 0, life: 0.19, color: INK, squash: 0.36 });
    } else if (a.move === 'thrust') {
      this.streaks.push({ x: x - d * 60, y: -128, len: 130, w: 11, age: 0, life: 0.15, vx: -d * 260 });
    } else {
      const r = a.move === 'overhead' ? 176 : 142;
      this.slashes.push({ x: x + d * 8, y: a.move === 'overhead' ? -122 : -116, r, a0: d > 0 ? -0.9 : -2.24, a1: d > 0 ? -3.5 : 0.36, w: a.move === 'overhead' ? 50 : 32, age: 0, life: 0.18, color: INK, squash: 1 });
    }
  }

  private drawHero(sim: Sim, t: number, dt: number, boil: number): void {
    const { ctx } = this;
    const el = t - this.actAt;
    let p: Pose = POSES.ready;
    let x = 0;
    let y = 0;
    const back = (from: Pose, hold: number, out: number): Pose => blend(from, POSES.ready, easeOut((el - hold) / out));
    if (this.act === 'ready' || el > 700) {
      const next = sim.live(t, 1100)[0];
      if (next && el > 200) this.face = sign(next.side);
    }
    const breathe = Math.sin(this.clock / 420) * 1.6;
    switch (this.act) {
      case 'parry':
        p = back(POSES.parryHigh, 150, 190);
        x = -this.face * 9 * (1 - clamp01(el / 260));
        break;
      case 'low':
        p = back(POSES.parryLow, 160, 210);
        x = -this.face * 7 * (1 - clamp01(el / 260));
        break;
      case 'strike':
        p = el < 45 ? blend(POSES.strikeWind, POSES.strike, el / 45) : back(POSES.strike, 210, 210);
        x = this.face * 48 * (el < 45 ? el / 45 : 1 - easeOut((el - 200) / 230));
        break;
      case 'whiff':
        p = back(blend(POSES.parryHigh, POSES.strike, 0.45), 110, 150);
        break;
      case 'whifflow':
        p = back(POSES.parryLow, 110, 150);
        break;
      case 'dodge': {
        const u = clamp01(el / DODGE_MS);
        p = back(POSES.dodge, 190, 150);
        x = -this.face * 46 * Math.sin(u * Math.PI);
        y = -30 * Math.sin(u * Math.PI);
        break;
      }
      case 'hurt':
        p = back(POSES.hurt, 200, 260);
        x = -this.face * 26 * (1 - clamp01(el / 420));
        break;
      case 'dead':
        p = blend(POSES.hurt, el > 260 ? POSES.kneel : POSES.hurt, easeOut((el - 260) / 300));
        break;
      case 'bow':
        p = blend(POSES.ready, POSES.sheathe, easeOut(el / 500));
        break;
      default:
        break;
    }
    if (this.act === 'ready' || el > 500) p = shiftPose(p, breathe);
    const look = heroLook(this.options);
    const waist: Pt = [x - this.face * 15, y - p.hip[1] - 5];
    this.ribbon.update(waist[0], waist[1], this.options.reducedMotion ? dt * 0.4 : dt, -this.face, this.clock / 1000);
    this.ribbon.draw(ctx, this.options.sash, 12);
    drawFigure(ctx, x, y, this.face, p, look, boil);
  }

  private drawArrows(sim: Sim, t: number): void {
    const { ctx } = this;
    for (const a of sim.live(t, 1200)) {
      if (a.move !== 'arrow' || t < a.glint) continue;
      const d = sign(a.side);
      const [cx, cy] = clashPoint(a);
      const u = (t - a.glint) / (a.impact - a.glint);
      const from = d * (this.archerX() - 50);
      const x = lerp(from, cx, u);
      const y = lerp(-138, cy, clamp01(u)) - 10 * Math.sin(clamp01(u) * Math.PI);
      brush(ctx, [[x + d * 24, y], [x + d * 130 * clamp01(u * 3), y]], [6, 3, 0.4], 'rgba(40,10,18,0.35)', 0.5, 2);
      this.arrow(x, y, d > 0 ? Math.PI : 0);
    }
    for (const l of this.loose) this.arrow(l.x, l.y, l.rot);
  }

  private arrow(x: number, y: number, rot: number): void {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.rect(-46, -2.4, 78, 4.8);
    ctx.moveTo(50, 0);
    ctx.lineTo(28, -9);
    ctx.lineTo(28, 9);
    ctx.closePath();
    ctx.moveTo(-52, -9);
    ctx.lineTo(-34, 0);
    ctx.lineTo(-52, 9);
    ctx.lineTo(-44, 0);
    ctx.closePath();
    ctx.lineWidth = 4;
    ctx.strokeStyle = PAPER;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fill();
    ctx.restore();
  }

  /** The glint on the blade and the closing ring that meets it. */
  private drawTelegraphs(sim: Sim, t: number): void {
    const { ctx } = this;
    const hot = this.options.colorSafe ? '#0a5fd6' : RED;
    for (const a of sim.live(t, 2600)) {
      const d = sign(a.side);
      const far = a.move === 'arrow';
      const gx = far ? d * (this.archerX() - 40) : d * (a.move === 'overhead' ? 238 : a.move === 'sweep' ? 236 : a.move === 'thrust' ? 214 : 250);
      const gy = far ? -146 : a.move === 'overhead' ? -318 : a.move === 'sweep' ? -44 : a.move === 'thrust' ? -132 : -226;
      const lim = this.half() - 26;
      const px = Math.max(-lim, Math.min(lim, gx));
      for (const f of a.fakes) {
        const u = (t - f) / 210;
        if (u > 0 && u < 1) {
          // Hollow and round-shouldered: nothing follows this one.
          const r = 32 * Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.75);
          ctx.beginPath();
          starPath(ctx, px, gy, r, r * 0.42, 4, Math.PI / 4);
          ctx.lineWidth = 7;
          ctx.strokeStyle = PAPER;
          ctx.stroke();
          ctx.lineWidth = 3.4;
          ctx.strokeStyle = INK;
          ctx.stroke();
        }
      }
      if (t < a.glint) continue;
      const u = clamp01((t - a.glint) / (a.impact - a.glint));
      const left = a.impact - t;
      const flash = 1 + 1.1 * Math.max(0, 1 - (t - a.glint) / 130);
      if (left > -30) {
        const r = 30 * flash;
        const rot = this.options.reducedMotion ? 0 : u * 0.9;
        ctx.beginPath();
        starPath(ctx, px, gy, r * 1.35, r * 0.3, 4, rot);
        ctx.lineJoin = 'miter';
        ctx.lineWidth = 6;
        ctx.strokeStyle = PAPER;
        ctx.stroke();
        ctx.fillStyle = hot;
        ctx.fill();
        ctx.beginPath();
        starPath(ctx, px, gy, r * 0.62, r * 0.17, 4, rot);
        ctx.fillStyle = WHITE;
        ctx.fill();
      }
      if (left < -90) continue;
      const [cx, cy] = clashPoint(a);
      const target = 19;
      const rad = target + 98 * Math.max(0, left / (a.impact - a.glint));
      const soft = left < 0 ? 1 + left / 90 : 1;
      ctx.globalAlpha = soft;
      this.mark(a, cx, cy, target, PAPER, 9);
      this.mark(a, cx, cy, target, INK, 4.5);
      this.mark(a, cx, cy, rad, PAPER, 10);
      this.mark(a, cx, cy, rad, hot, 3.6 + 3.4 * u);
      if (this.options.colorSafe) this.pointer(a, cx, cy);
      ctx.globalAlpha = 1;
    }
  }

  /** Telegraph shapes: circle for high, flat bar-ended oval for low, diamond for arrows. */
  private mark(a: Pick<Attack, 'need' | 'move'>, x: number, y: number, r: number, color: string, w: number): void {
    const { ctx } = this;
    ctx.beginPath();
    if (a.need === 'low') {
      ctx.moveTo(x - r * 1.05, y - r * 0.4);
      ctx.lineTo(x + r * 1.05, y - r * 0.4);
      ctx.lineTo(x, y + r * 0.62);
      ctx.closePath();
    } else if (a.move === 'arrow') {
      ctx.moveTo(x, y - r * 1.15);
      ctx.lineTo(x + r * 1.15, y);
      ctx.lineTo(x, y + r * 1.15);
      ctx.lineTo(x - r * 1.15, y);
      ctx.closePath();
    } else ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.lineJoin = 'round';
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  }

  private pointer(a: Attack, x: number, y: number): void {
    const { ctx } = this;
    const d = sign(a.side);
    ctx.beginPath();
    if (a.need === 'low') {
      ctx.moveTo(x - 10, y - 7);
      ctx.lineTo(x + 10, y - 7);
      ctx.lineTo(x, y + 8);
    } else {
      ctx.moveTo(x + d * 10, y);
      ctx.lineTo(x - d * 6, y - 10);
      ctx.lineTo(x - d * 6, y + 10);
    }
    ctx.closePath();
    ctx.fillStyle = INK;
    ctx.fill();
  }

  /** The strike-back prompt: a brush cut across the staggered foe. */
  private drawOpenings(sim: Sim, t: number): void {
    const { ctx } = this;
    for (const side of ['left', 'right'] as const) {
      const o = sim.openings[side];
      if (!o || t > o.until || sim.over) continue;
      const since = t - (o.until - COUNTER_MS);
      if (since < 60) continue;
      const foe = sim.pattern.foes[o.foe]!;
      const d = sign(side);
      const x = foe.kind === 'archer' ? d * this.archerX() : d * 214;
      const u = 1 - since / COUNTER_MS;
      const w = 9 * u + 2;
      const grow = easeOut((since - 60) / 110);
      const len = 46 * grow;
      brush(ctx, [[x + d * len, -112 - len], [x - d * len, -112 + len]], [1, w + 6, 1], PAPER, 0, 1);
      brush(ctx, [[x + d * len, -112 - len], [x - d * len, -112 + len]], [0.5, w, 0.5], this.options.colorSafe ? INK : RED, 0.4, 1);
    }
  }

  private drawDecals(dt: number): void {
    const { ctx } = this;
    for (const d of this.decals) d.age += dt;
    this.decals = this.decals.filter((d) => d.age < 5);
    for (const d of this.decals) {
      const s = d.scale * (0.55 + 0.45 * easeOut(d.age / 0.09));
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.scale(s, s);
      ctx.globalAlpha = 0.86 * (1 - easeIn(d.age / 5)) * (d.age > 0.5 ? lerp(1, 0.34, clamp01((d.age - 0.5) / 1.2)) : 1);
      ctx.fillStyle = d.color;
      const splat = this.splats[d.splat];
      if (splat) ctx.fill(splat.path);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  private drawBursts(dt: number): void {
    const { ctx } = this;
    for (const b of this.bursts) b.age += dt;
    this.bursts = this.bursts.filter((b) => b.age < b.life);
    for (const b of this.bursts) {
      const u = b.age / b.life;
      if (b.kind === 'impact') {
        const r = b.size * (0.72 + 0.45 * easeOut(u * 2.2));
        ctx.globalAlpha = 1 - easeIn(u);
        // The lamp flares through the cloth, then a sun of cut rays.
        const flare = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, r * 2.1);
        flare.addColorStop(0, 'rgba(255,252,232,.95)');
        flare.addColorStop(0.4, 'rgba(255,236,170,.6)');
        flare.addColorStop(1, 'rgba(255,220,130,0)');
        ctx.fillStyle = flare;
        ctx.fillRect(b.x - r * 2.1, b.y - r * 2.1, r * 4.2, r * 4.2);
        for (const [len, wide, color] of [[1.25, 0.5, INK], [1.12, 0.44, BRASS], [0.7, 0.36, WHITE]] as const) {
          ctx.beginPath();
          starPath(ctx, b.x, b.y, r * len, r * wide, 16, b.seed * 0.1);
          ctx.fillStyle = color;
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        const r = b.size * easeOut(u);
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.lineWidth = 13 * (1 - u);
        ctx.strokeStyle = WHITE;
        ctx.stroke();
      }
    }
  }

  private drawSlashes(dt: number): void {
    const { ctx } = this;
    for (const s of this.slashes) s.age += dt;
    this.slashes = this.slashes.filter((s) => s.age < s.life);
    for (const s of this.slashes) {
      const u = s.age / s.life;
      const head = lerp(s.a0, s.a1, easeOut(u * 3.2));
      const tail = lerp(s.a0, s.a1, easeIn(clamp01(u * 1.05)));
      crescent(ctx, s.x, s.y, s.r, tail, head, s.w * (1 - u * 0.75), s.color, s.squash);
    }
  }

  private drawParticles(dt: number): void {
    const { ctx } = this;
    for (const s of this.streaks) {
      s.age += dt;
      s.x += s.vx * dt;
      const u = clamp01(s.age / s.life);
      const d = Math.sign(s.vx) || 1;
      brush(ctx, [[s.x, s.y], [s.x - d * s.len * (1 - u * 0.5), s.y]], [0.5, s.w * (1 - u), 0.4], INK, 0.6, 3);
    }
    this.streaks = this.streaks.filter((s) => s.age < s.life);
    for (const l of this.loose) {
      l.age += dt;
      l.vy += 1500 * dt;
      l.x += l.vx * dt;
      l.y += l.vy * dt;
      l.rot += l.spin * dt;
    }
    this.loose = this.loose.filter((l) => l.age < 0.9);
    for (const p of this.sparks) {
      p.age += dt;
      p.vy += (p.drop ? 1700 : 600) * dt;
      p.vx *= 1 - 2.2 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const u = clamp01(p.age / p.life);
      const sp = Math.hypot(p.vx, p.vy) || 1;
      const len = p.drop ? 3 : Math.min(74, sp * 0.075) * (1 - u * 0.5);
      const nx = p.vx / sp;
      const ny = p.vy / sp;
      const w = p.w * (1 - u);
      ctx.beginPath();
      if (p.drop) ctx.arc(p.x, p.y, w * 0.9, 0, Math.PI * 2);
      else {
        ctx.moveTo(p.x + nx * len * 0.4, p.y + ny * len * 0.4);
        ctx.lineTo(p.x - ny * w * 0.5, p.y + nx * w * 0.5);
        ctx.lineTo(p.x - nx * len, p.y - ny * len);
        ctx.lineTo(p.x + ny * w * 0.5, p.y - nx * w * 0.5);
        ctx.closePath();
      }
      if (p.color === WHITE) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
      ctx.fillStyle = p.color;
      ctx.fill();
    }
    this.sparks = this.sparks.filter((p) => p.age < p.life);
  }

  private drawPopups(dt: number): void {
    const { ctx } = this;
    for (const p of this.popups) p.age += dt;
    this.popups = this.popups.filter((p) => p.age < p.life);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.popups) {
      const u = p.age / p.life;
      const pop = 1 + 0.55 * (1 - easeOut(p.age / 0.11));
      ctx.save();
      ctx.translate(p.x, p.y - 26 * easeOut(u));
      ctx.rotate(-0.06);
      ctx.scale(pop, pop);
      ctx.globalAlpha = 1 - easeIn(u);
      ctx.font = `${p.size}px Rakkas, serif`;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7;
      ctx.strokeStyle = PAPER;
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

function shiftPose(p: Pose, dy: number): Pose {
  const m = (q: Pt, k: number): Pt => [q[0] + dy * 0.25 * k, q[1] + dy * k];
  return { ...p, hip: m(p.hip, 0.5), chest: m(p.chest, 0.9), head: m(p.head, 1), handF: m(p.handF, 1), handB: m(p.handB, 1) };
}

/** Draw one enemy standing still, for the dojo, help and campaign pages. */
export function drawPortrait(ctx: CanvasRenderingContext2D, w: number, h: number, who: EnemyKind | 'hero' | 'boss', opts: SceneOptions, dir: 1 | -1 = -1): void {
  const look = who === 'hero' ? heroLook(opts) : who === 'boss' ? bossLook('Stillwater') : LOOKS[who];
  const p: PoseName = who === 'hero' ? 'parryHigh' : who === 'archer' ? 'bowDraw' : who === 'sweeper' ? 'sweepWind' : who === 'heavy' ? 'overWind' : who === 'feint' ? 'thrustWind' : 'guard';
  const tall = who === 'heavy' ? 375 : who === 'sweeper' ? 200 : 276;
  const s = Math.min(h / tall, w / 235);
  // A scrap of lit cloth, so the puppet reads as a shadow here too.
  const lit = ctx.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h * 0.5, Math.max(w, h) * 0.62);
  lit.addColorStop(0, '#ffe9a6');
  lit.addColorStop(0.55, '#f3b147');
  lit.addColorStop(1, '#a8431c');
  ctx.fillStyle = lit;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  ctx.translate(w / 2, h - 8 * s);
  ctx.scale(s, s);
  drawFigure(ctx, 0, 0, dir, POSES[p], look, 1);
  if (who === 'hero') brush(ctx, [[-14 * dir, -92], [-60 * dir, -80], [-104 * dir, -96]], [12, 12, 3], opts.sash, 0.5, 2);
  ctx.restore();
}

