import { ENEMIES, duelistString, type MoveSpec, type Style } from './enemies';
import { MIN_GAP_MS, needFor } from './judge';
import { Rng } from './rng';
import type { Attack, EnemyKind, Foe, Side } from './types';

export interface BossDef {
  name: string;
  style: Style;
  /** Strikes in each string. */
  strikes: readonly [number, number];
}

export interface PatternOptions {
  seed: string;
  /** Round length in ms, or Infinity for a round that never runs dry. */
  duration: number;
  /** Intensity at the start and the end. 0 is calm, 1.2 is frantic. */
  from: number;
  to: number;
  /** For endless rounds: ms taken to climb from `from` to `to`. */
  climb?: number;
  /** Limit the enemy types. All basic types by default. */
  kinds?: readonly EnemyKind[];
  /** Moments (0 to 1 of the round) when a duelist steps in alone. */
  duelists?: readonly number[];
  boss?: BossDef;
  /** Most enemies on screen at once. */
  maxFoes?: number;
  /** Send everyone from one side. The title demo does this to keep off the menu. */
  only?: Side;
  /** Close the round with a marked final strike. */
  finale?: boolean;
}

/** Hits per second, spacing and crowd size at intensity x. */
export function pace(x: number): { rate: number; gap: number; crowd: number } {
  const k = Math.max(0, Math.min(1.25, x));
  return {
    rate: 1.15 + 1.75 * k,
    gap: Math.max(MIN_GAP_MS, Math.round(600 - 340 * k)),
    crowd: k < 0.2 ? 1 : k < 0.5 ? 2 : k < 0.85 ? 3 : 4,
  };
}

const APPROACH_MS = 420;
const EXIT_MS = 900;
const FIRST_HIT_MS = 1900;

export function other(side: Side): Side {
  return side === 'left' ? 'right' : 'left';
}

/**
 * Builds a round one enemy at a time from a seed. `ensure(t)` makes the plan
 * reach time t. The result does not depend on how often or in what size of
 * chunk you ask for it.
 */
export class Pattern {
  readonly foes: Foe[] = [];
  /** Sorted by hit time. */
  readonly attacks: Attack[] = [];
  readonly duration: number;
  private readonly rng: Rng;
  private readonly opt: PatternOptions;
  private cursor = FIRST_HIT_MS;
  private lastSide: Side = 'left';
  private pendingDuelists: number[];
  private closed = false;
  private nextId = 0;

  constructor(opt: PatternOptions) {
    this.opt = opt;
    this.duration = opt.duration;
    this.rng = new Rng(opt.seed);
    this.pendingDuelists = Number.isFinite(opt.duration)
      ? [...(opt.duelists ?? [])].sort((a, b) => a - b).map((p) => p * opt.duration)
      : [];
    if (Number.isFinite(opt.duration)) this.ensure(opt.duration);
  }

  get finite(): boolean {
    return Number.isFinite(this.duration);
  }

  intensity(t: number): number {
    const { from, to } = this.opt;
    const span = this.finite ? this.duration : (this.opt.climb ?? 120000);
    return from + (to - from) * Math.min(1, Math.max(0, t / span));
  }

  ensure(until: number): void {
    const limit = this.finite ? this.duration - (this.opt.finale ? 3300 : 1500) : Infinity;
    while (!this.closed && this.cursor < Math.min(until, limit)) this.addNext(limit);
    if (this.finite && this.cursor >= limit && !this.closed) {
      this.closed = true;
      if (this.opt.finale) this.addFinale();
    }
  }

  private addNext(limit: number): void {
    const x = this.intensity(this.cursor);
    const { rate, gap, crowd } = pace(x);
    const boss = this.opt.boss;
    if (boss) {
      const specs = duelistString(this.rng, x, this.rng.int(boss.strikes[0], boss.strikes[1]), boss.style);
      this.place('duelist', specs, this.pickSide(), Math.max(this.cursor, this.clearTime() + 500), boss.name, limit);
      this.cursor = this.clearTime() + 500;
      return;
    }
    const due = this.pendingDuelists[0];
    if (due !== undefined && this.cursor >= due) {
      this.pendingDuelists.shift();
      const specs = ENEMIES.duelist.string(this.rng, x);
      this.place('duelist', specs, this.pickSide(), this.clearTime() + 1250, null, limit);
      this.cursor = this.clearTime() + 700;
      return;
    }
    const kinds = this.opt.kinds ?? (['slasher', 'heavy', 'feint', 'sweeper', 'archer'] as const);
    const kind = this.rng.weighted(kinds.map((k) => [k, Math.max(0.01, ENEMIES[k].weight(x))] as const));
    const specs = ENEMIES[kind].string(this.rng, x);
    const side = this.pickSide();
    const breath = kind === 'duelist' ? 700 : 0;
    const start = this.fit(kind, specs, side, this.cursor + breath, gap, Math.min(crowd, this.opt.maxFoes ?? 9));
    if (start > limit) {
      this.cursor = limit;
      return;
    }
    this.place(kind, specs, side, start, null, limit);
    // The opening seconds leave more room, so nobody falls before they have settled in.
    const settle = 1 + 1.1 * Math.max(0, 1 - this.cursor / 9000);
    this.cursor = start + Math.round(((specs.length * 1000) / rate) * settle * this.rng.range(0.8, 1.2)) + breath;
  }

  private pickSide(): Side {
    if (this.opt.only) return this.opt.only;
    this.lastSide = this.rng.chance(0.62) ? other(this.lastSide) : this.lastSide;
    return this.lastSide;
  }

  /** Time after which nothing is planned. */
  private clearTime(): number {
    const last = this.attacks[this.attacks.length - 1];
    return last ? last.impact : 0;
  }

  private times(specs: readonly MoveSpec[], first: number): number[] {
    let t = first;
    return specs.map((s, i) => (t = i === 0 ? first : t + s.gap));
  }

  /** Earliest first-hit time that leaves room for every strike. */
  private fit(kind: EnemyKind, specs: MoveSpec[], side: Side, from: number, gap: number, crowd: number): number {
    const lane = ENEMIES[kind].lane;
    for (let first = from; ; first += 20) {
      const times = this.times(specs, first);
      const enter = first - specs[0]!.windup - APPROACH_MS;
      if (enter < 0) continue;
      const leave = times[times.length - 1]! + EXIT_MS;
      let near = 0;
      let blocked = false;
      for (let i = this.foes.length - 1; i >= 0 && i >= this.foes.length - 10; i--) {
        const f = this.foes[i]!;
        if (f.leave - 700 <= enter || f.enter >= leave - 700) continue;
        near++;
        if (f.kind === 'duelist' || kind === 'duelist') blocked = true;
        if (f.side === side && ENEMIES[f.kind].lane === lane) blocked = true;
      }
      if (blocked || near >= crowd) continue;
      if (times.every((t) => this.roomAt(t, gap))) return first;
    }
  }

  private roomAt(t: number, gap: number): boolean {
    for (let i = this.attacks.length - 1; i >= 0; i--) {
      const d = this.attacks[i]!.impact - t;
      if (Math.abs(d) < gap) return false;
      if (d < -4000) break;
    }
    return true;
  }

  private place(kind: EnemyKind, specs: MoveSpec[], side: Side, first: number, boss: string | null, limit: number, final = false): void {
    const start = Math.max(first, specs[0]!.windup + APPROACH_MS);
    const id = this.foes.length;
    const attacks: Attack[] = [];
    let at = side;
    const times = this.times(specs, start);
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i]!;
      const impact = times[i]!;
      if (impact > limit && i > 0) break;
      if (s.cross) at = other(at);
      attacks.push({
        id: this.nextId++,
        foe: id,
        index: i,
        side: at,
        move: s.move,
        need: needFor(s.move, at),
        windup: impact - s.windup,
        glint: impact - s.lead,
        impact,
        fakes: (s.fakes ?? []).map((f) => impact - f),
        final: final && i === specs.length - 1,
      });
    }
    this.foes.push({
      id,
      kind,
      side,
      enter: attacks[0]!.windup - APPROACH_MS,
      leave: attacks[attacks.length - 1]!.impact + EXIT_MS,
      attacks,
      boss,
    });
    for (const a of attacks) {
      let i = this.attacks.length;
      while (i > 0 && this.attacks[i - 1]!.impact > a.impact) i--;
      this.attacks.splice(i, 0, a);
    }
  }

  private addFinale(): void {
    const t = Math.max(this.duration - 1400, this.clearTime() + 900);
    this.place('heavy', [{ move: 'overhead', gap: 0, windup: 1300, lead: 520 }], this.pickSide(), t, null, Infinity, true);
  }
}
