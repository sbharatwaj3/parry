import { GOOD_EARLY_MS, LATE_MS, STEP_MS, correctedTime, judge } from './judge';
import type { Pattern } from './pattern';
import {
  CHIP_UNITS, FULL_HP, HEART_UNITS, emptyTally, endlessScore, parryPoints, roundScore,
  type ScoreParts, type Tally,
} from './score';
import type { Action, Attack, Foe, Outcome, Side } from './types';

/** How long after a perfect parry you can strike back. */
export const COUNTER_MS = 650;
/** Swinging at nothing leaves you open for this long. */
export const WHIFF_LOCK_MS = 230;
/** Wrong key on a real attack: a short fumble, so there is time to correct it. */
export const FUMBLE_MS = 90;
/** After a hit, nothing else can take a heart for this long. One slip is one heart. */
export const MERCY_MS = 1000;
/** This many clean blocks in a row win a lost heart back. */
export const MEND_BLOCKS = 10;
export const DODGE_MS = 300;
export const DODGE_COOLDOWN_MS = 1400;
/** Extra taps right after a parry are forgiven. */
const FORGIVE_MS = 110;
/** One hopeful counter swing after a good (not perfect) parry is forgiven too. */
const HOPEFUL_MS = 420;

export interface SimConfig {
  pattern: Pattern;
  /** Player calibration in ms. Positive means their presses land late. */
  offsetMs?: number;
  /** Extra wait before calling a miss, for touch input that needs a moment to read. */
  graceMs?: number;
  /** No damage: dojo and tutorial. */
  safe?: boolean;
  startHp?: number;
  /** Boss posture. The round is won when it reaches zero. */
  bossHp?: number;
}

/** One press, kept so a round can be replayed exactly. */
export interface Press {
  /** Step number when it was applied. */
  tick: number;
  /** Press time before calibration. */
  at: number;
  action: Action;
}

export type SimEvent =
  | { type: 'resolve'; t: number; attack: Attack; outcome: Outcome; delta: number; combo: number; points: number }
  | { type: 'counter'; t: number; foe: Foe; side: Side; kill: boolean; combo: number }
  | { type: 'whiff'; t: number; action: Action; early: boolean; baited: boolean; lostCombo: number }
  | { type: 'mend'; t: number }
  | { type: 'dodge'; t: number }
  | { type: 'broken'; t: number; foe: Foe }
  | { type: 'end'; t: number; survived: boolean };

export interface CounterWindow {
  foe: number;
  attack: number;
  until: number;
}

export interface Resolution {
  outcome: Outcome;
  t: number;
  delta: number;
}

/**
 * The whole duel as a fixed-step timeline. No DOM, no clock, no randomness:
 * the same pattern and the same presses always give the same round.
 */
export class Sim {
  readonly pattern: Pattern;
  readonly tally: Tally;
  readonly presses: Press[] = [];
  /** Result per attack id. */
  readonly results = new Map<number, Resolution>();
  /** Foes cut down by a counter, with the time it happened. */
  readonly downed = new Map<number, number>();
  readonly openings: Record<Side, CounterWindow | null> = { left: null, right: null };
  readonly bossMax: number;
  time = 0;
  combo = 0;
  over = false;
  bossHp: number;
  dodgeFrom = -1e9;
  lockedUntil = -1e9;
  private readonly offset: number;
  private readonly grace: number;
  private readonly safe: boolean;
  private readonly startHp: number;
  private tick = 0;
  private queue: Press[] = [];
  private events: SimEvent[] = [];
  private head = 0;
  /** Clean blocks since the last hit, whiff aside. */
  steady = 0;
  private mercyUntil = -1e9;
  private lastSuccess = -1e9;
  private hopefulUntil = -1e9;
  private lastWhiff: { t: number; combo: number } | null = null;

  constructor(cfg: SimConfig) {
    this.pattern = cfg.pattern;
    this.offset = cfg.offsetMs ?? 0;
    this.grace = Math.max(0, this.offset) + (cfg.graceMs ?? 10);
    this.safe = cfg.safe ?? false;
    this.tally = emptyTally();
    this.startHp = cfg.startHp ?? FULL_HP;
    this.tally.hp = this.startHp;
    this.bossMax = cfg.bossHp ?? 0;
    this.bossHp = this.bossMax;
  }

  /** Time the round is due to finish on its own. */
  get endTime(): number {
    if (!this.pattern.finite) return Infinity;
    const last = this.pattern.attacks[this.pattern.attacks.length - 1];
    return Math.max(this.pattern.duration, last ? last.impact + LATE_MS + 300 : 0);
  }

  get dodging(): boolean {
    return this.time < this.dodgeFrom + DODGE_MS;
  }

  /** Queue a press made at round time `at` (before calibration). */
  press(action: Action, at: number): void {
    if (!this.over) this.queue.push({ tick: this.tick, at, action });
  }

  /** Run whole steps up to `t`. */
  advance(t: number): void {
    while (!this.over && this.time + STEP_MS <= t) this.step();
  }

  /** Feed a recorded round back in. */
  replay(presses: readonly Press[], until: number): void {
    let i = presses.findIndex((p) => p.tick >= this.tick);
    if (i < 0) i = presses.length;
    while (!this.over && this.time + STEP_MS <= until) {
      while (i < presses.length && presses[i]!.tick <= this.tick) {
        this.press(presses[i]!.action, presses[i]!.at);
        i++;
      }
      this.step();
    }
  }

  step(): void {
    if (this.over) return;
    this.pattern.ensure(this.time + 9000);
    if (this.queue.length > 0) {
      const batch = this.queue;
      this.queue = [];
      for (const p of batch) {
        this.presses.push(p);
        this.apply(p.action, correctedTime(p.at, this.offset));
        if (this.over) return;
      }
    }
    this.time += STEP_MS;
    this.tick++;
    this.tally.timeMs = this.time;
    this.expire();
    if (!this.over && this.time >= this.endTime) this.finish(this.bossMax === 0);
  }

  /** Take everything that happened since the last call. */
  drain(): SimEvent[] {
    if (this.events.length === 0) return this.events;
    const out = this.events;
    this.events = [];
    return out;
  }

  score(): ScoreParts {
    if (!this.pattern.finite && this.bossMax === 0) return endlessScore(this.tally);
    if (this.bossMax > 0) {
      const t = this.tally;
      const seen = t.perfect + t.good + t.late + t.miss + t.dodged;
      // A boss can fall early, so grade the strikes that were actually thrown.
      const progress = 1 - this.bossHp / this.bossMax;
      return roundScore(t, Math.max(8, Math.ceil(seen / Math.max(0.05, progress))), this.time / Math.max(0.05, progress));
    }
    return roundScore(this.tally, this.pattern.attacks.length, this.pattern.duration);
  }

  /** Attacks that can still be answered, oldest first. */
  live(t: number, ahead: number): Attack[] {
    const out: Attack[] = [];
    for (let i = this.head; i < this.pattern.attacks.length; i++) {
      const a = this.pattern.attacks[i]!;
      if (a.impact > t + ahead) break;
      if (!this.results.has(a.id)) out.push(a);
    }
    return out;
  }

  private apply(action: Action, t: number): void {
    if (action === 'dodge') {
      this.startDodge(t);
      return;
    }
    if (t < this.lockedUntil || t < this.dodgeFrom + DODGE_MS) return;
    let best: Attack | null = null;
    let wrong = false;
    let tooEarly = false;
    let baited = false;
    for (const a of this.live(t, 1600)) {
      const d = t - a.impact;
      if (a.need === action) {
        if (judge(d) && (!best || Math.abs(d) < Math.abs(t - best.impact))) best = a;
        if (d < -GOOD_EARLY_MS && t >= a.windup) tooEarly = true;
        if (a.fakes.some((f) => t >= f && t < f + 420 && t < a.glint + 60)) baited = true;
      } else if (judge(d)) wrong = true;
    }
    if (best) {
      const delta = t - best.impact;
      this.resolve(best, judge(delta)!, delta, t);
      return;
    }
    if (action !== 'low') {
      const open = this.openings[action];
      if (open && t <= open.until) {
        this.counter(action, open, t);
        return;
      }
    }
    if (t < this.lastSuccess + FORGIVE_MS) return;
    if (t < this.hopefulUntil) {
      this.hopefulUntil = -1e9;
      return;
    }
    this.lastWhiff = { t, combo: this.combo };
    this.lockedUntil = t + (wrong ? FUMBLE_MS : WHIFF_LOCK_MS);
    this.tally.whiffs++;
    this.events.push({ type: 'whiff', t, action, early: tooEarly && !wrong, baited, lostCombo: this.combo });
    this.combo = 0;
  }

  private startDodge(t: number): void {
    if (t < this.dodgeFrom + DODGE_COOLDOWN_MS) return;
    // Two thumbs never land at once. If the first one swung at air, take that back.
    if (this.lastWhiff && t - this.lastWhiff.t < 90) {
      this.combo = this.lastWhiff.combo;
      this.tally.whiffs--;
      this.lastWhiff = null;
    }
    this.dodgeFrom = t;
    this.lockedUntil = -1e9;
    this.events.push({ type: 'dodge', t });
  }

  private resolve(a: Attack, outcome: Outcome, delta: number, t: number): void {
    const tally = this.tally;
    tally[outcome]++;
    this.results.set(a.id, { outcome, t, delta });
    if (outcome === 'perfect') this.combo++;
    else if (outcome === 'late' || outcome === 'miss') this.combo = 0;
    if (this.combo > tally.bestCombo) tally.bestCombo = this.combo;
    const points = parryPoints(outcome, this.combo);
    tally.points += points;
    if (outcome === 'perfect' || outcome === 'good') this.lastSuccess = t;
    if (outcome === 'good') this.hopefulUntil = t + HOPEFUL_MS;
    if (outcome === 'perfect') {
      this.openings[a.side] = { foe: a.foe, attack: a.id, until: t + COUNTER_MS };
    }
    this.events.push({ type: 'resolve', t, attack: a, outcome, delta, combo: this.combo, points });
    if (outcome === 'perfect' || outcome === 'good') this.mend(t);
    else if (outcome !== 'dodged') this.steady = 0;
    const damage = a.impact < this.mercyUntil ? 0 : outcome === 'miss' ? HEART_UNITS : outcome === 'late' ? CHIP_UNITS : 0;
    if (outcome === 'miss' && damage > 0) this.mercyUntil = a.impact + MERCY_MS;
    if (damage > 0) {
      tally.damage += damage;
      if (!this.safe) {
        tally.hp = Math.max(0, tally.hp - damage);
        if (tally.hp === 0) {
          this.finish(false);
          return;
        }
      }
    }
    if (outcome === 'perfect') this.hurtBoss(2, a.foe, t);
    else if (outcome === 'good') this.hurtBoss(1, a.foe, t);
  }

  private mend(t: number): void {
    if (this.tally.hp >= this.startHp) return;
    if (++this.steady < MEND_BLOCKS) return;
    this.steady = 0;
    this.tally.hp = Math.min(this.startHp, this.tally.hp + HEART_UNITS);
    this.events.push({ type: 'mend', t });
  }

  private counter(side: Side, open: CounterWindow, t: number): void {
    const foe = this.pattern.foes[open.foe]!;
    this.openings[side] = null;
    this.tally.counters++;
    this.lastSuccess = t;
    const kill = foe.attacks.every((a) => this.results.has(a.id));
    if (kill) this.downed.set(foe.id, t);
    this.events.push({ type: 'counter', t, foe, side, kill, combo: this.combo });
    this.hurtBoss(1, foe.id, t);
  }

  private hurtBoss(amount: number, foe: number, t: number): void {
    if (this.bossMax === 0 || this.over || !this.pattern.foes[foe]?.boss) return;
    this.bossHp = Math.max(0, this.bossHp - amount);
    if (this.bossHp > 0) return;
    this.downed.set(foe, t);
    this.events.push({ type: 'broken', t, foe: this.pattern.foes[foe]! });
    this.finish(true);
  }

  private expire(): void {
    const attacks = this.pattern.attacks;
    for (let i = this.head; i < attacks.length; i++) {
      const a = attacks[i]!;
      if (a.impact > this.time) break;
      if (this.results.has(a.id)) continue;
      const evaded = a.impact >= this.dodgeFrom - 70 && a.impact <= this.dodgeFrom + DODGE_MS;
      if (evaded) this.resolve(a, 'dodged', 0, this.time);
      else if (this.time > a.impact + LATE_MS + this.grace) this.resolve(a, 'miss', LATE_MS, this.time);
      if (this.over) return;
    }
    while (this.head < attacks.length && this.results.has(attacks[this.head]!.id)) this.head++;
    for (const side of ['left', 'right'] as const) {
      const open = this.openings[side];
      if (open && this.time > open.until + this.grace) this.openings[side] = null;
    }
  }

  private finish(survived: boolean): void {
    this.over = true;
    this.tally.survived = survived;
    this.events.push({ type: 'end', t: this.time, survived });
  }
}
