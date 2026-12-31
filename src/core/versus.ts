import { GOOD_EARLY_MS, LATE_MS, STEP_MS, judge } from './judge';
import type { Grade } from './types';

export type VsAction = 'high' | 'low' | 'guardHigh' | 'guardLow';
export type VsHeight = 'high' | 'low';
export type Seat = 0 | 1;

export const VS_LIVES = 5;
export const VS_WINDUP = 640;
export const VS_QUICK = 430;
export const VS_LEAD = 360;
const REST_MS = 420;
const WHIFF_MS = 260;
const OPEN_MS = 900;

export interface VsStrike {
  height: VsHeight;
  start: number;
  glint: number;
  impact: number;
}

export interface Fighter {
  lives: number;
  strike: VsStrike | null;
  busyUntil: number;
  /** After a perfect parry the next strike is quicker. */
  openUntil: number;
  perfects: number;
}

export type VsEvent =
  | { type: 'strike'; seat: Seat; strike: VsStrike }
  | { type: 'feint'; seat: Seat }
  | { type: 'parry'; seat: Seat; grade: Exclude<Grade, 'miss'>; height: VsHeight }
  | { type: 'hit'; seat: Seat; height: VsHeight }
  | { type: 'whiff'; seat: Seat }
  | { type: 'win'; seat: Seat };

const fighter = (): Fighter => ({ lives: VS_LIVES, strike: null, busyUntil: 0, openUntil: -1, perfects: 0 });

/** Two players, one keyboard. Strike, feint by striking again, or guard at the right moment. */
export class Versus {
  time = 0;
  over = false;
  readonly fighters: readonly [Fighter, Fighter] = [fighter(), fighter()];
  private events: VsEvent[] = [];
  private queue: { seat: Seat; action: VsAction; at: number }[] = [];

  press(seat: Seat, action: VsAction, at: number): void {
    if (!this.over) this.queue.push({ seat, action, at });
  }

  advance(t: number): void {
    while (!this.over && this.time + STEP_MS <= t) this.step();
  }

  step(): void {
    if (this.over) return;
    const batch = this.queue;
    this.queue = [];
    for (const q of batch) this.apply(q.seat, q.action, q.at);
    this.time += STEP_MS;
    for (const seat of [0, 1] as const) {
      const f = this.fighters[seat];
      if (f.strike && this.time > f.strike.impact + LATE_MS + 10) this.land(seat, f.strike);
      if (this.over) return;
    }
  }

  drain(): VsEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private apply(seat: Seat, action: VsAction, t: number): void {
    const me = this.fighters[seat];
    if (action === 'high' || action === 'low') {
      if (me.strike) {
        // Pull the blow before the real glint: a feint.
        if (t < me.strike.glint) {
          me.strike = null;
          me.busyUntil = t + 150;
          this.events.push({ type: 'feint', seat });
        }
        return;
      }
      if (t < me.busyUntil) return;
      const wind = t <= me.openUntil ? VS_QUICK : VS_WINDUP;
      me.openUntil = -1;
      me.strike = { height: action, start: t, glint: t + wind - VS_LEAD, impact: t + wind };
      this.events.push({ type: 'strike', seat, strike: me.strike });
      return;
    }
    if (me.strike || t < me.busyUntil) return;
    const them = this.fighters[other(seat)];
    const height: VsHeight = action === 'guardHigh' ? 'high' : 'low';
    const s = them.strike;
    const grade = s && s.height === height ? judge(t - s.impact) : null;
    if (!s || !grade) {
      me.busyUntil = t + WHIFF_MS;
      if (!s || t < s.impact - GOOD_EARLY_MS || s.height !== height) this.events.push({ type: 'whiff', seat });
      return;
    }
    them.strike = null;
    them.busyUntil = t + (grade === 'perfect' ? REST_MS + 260 : REST_MS);
    if (grade === 'perfect') {
      me.openUntil = t + OPEN_MS;
      me.perfects++;
    }
    me.busyUntil = t + 60;
    this.events.push({ type: 'parry', seat, grade, height });
  }

  private land(seat: Seat, s: VsStrike): void {
    const me = this.fighters[seat];
    const foe = this.fighters[other(seat)];
    me.strike = null;
    me.busyUntil = this.time + REST_MS;
    foe.lives--;
    // A clean hit knocks the other blow away too, so trades cannot repeat forever.
    foe.strike = null;
    foe.busyUntil = this.time + REST_MS;
    this.events.push({ type: 'hit', seat: other(seat), height: s.height });
    if (foe.lives <= 0) {
      this.over = true;
      this.events.push({ type: 'win', seat });
    }
  }
}

export const other = (s: Seat): Seat => (s === 0 ? 1 : 0);
