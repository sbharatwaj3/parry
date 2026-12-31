import { Pattern } from './pattern';
import { Rng } from './rng';
import { Sim, type SimConfig } from './sim';
import type { Action, Attack } from './types';

export interface Plan {
  at: number;
  action: Action;
}

/** What a player with perfect timing does: one press per hit, plus a counter when there is time. */
export function planAttack(a: Attack, attacks: readonly Attack[], index: number, jitter = 0): Plan[] {
  const at = a.impact + jitter;
  const plans: Plan[] = [{ at, action: a.need }];
  const strike = at + 170;
  // A counter shares its key with a parry, so only swing when no hit from that side is near.
  let clear = true;
  for (let j = index + 1; j < attacks.length; j++) {
    const n = attacks[j]!;
    if (n.impact > strike + 330) break;
    if (n.need === a.side || Math.abs(n.impact - strike) < 60) clear = false;
  }
  if (clear) plans.push({ at: strike, action: a.side });
  return plans;
}

export interface Skill {
  /** Spread of press times in ms. */
  sigma: number;
  /** Chance to lose track of an attack completely. */
  lapse: number;
  /** Chance to fall for a fake glint. */
  bait: number;
  counters?: number;
}

export const PERFECT_SKILL: Skill = { sigma: 0, lapse: 0, bait: 0 };

/** Play a whole round with a bot. */
export function runBot(cfg: SimConfig, skill: Skill = PERFECT_SKILL, seed: number | string = 1, maxMs = 600000): Sim {
  const sim = new Sim(cfg);
  const player = new BotPlayer(sim.pattern, skill, seed);
  while (!sim.over && sim.time < maxMs) {
    player.feed(sim);
    sim.step();
  }
  return sim;
}

/** Plans presses as attacks come into view. Also plays the title-screen demo. */
export class BotPlayer {
  private planned = 0;
  private queue: Plan[] = [];
  private readonly rng: Rng;

  constructor(private readonly pattern: Pattern, private readonly skill: Skill, seed: number | string) {
    this.rng = new Rng(seed);
  }

  feed(sim: Sim): void {
    const attacks = this.pattern.attacks;
    while (this.planned < attacks.length && attacks[this.planned]!.impact < sim.time + 1500) {
      const a = attacks[this.planned]!;
      const { sigma, lapse, bait } = this.skill;
      const jitter = sigma > 0 ? this.rng.gauss() * sigma : 0;
      const lost = lapse > 0 && this.rng.chance(lapse);
      const fooled = bait > 0 && a.fakes.length > 0 && this.rng.chance(bait);
      if (!lost) {
        const plans = planAttack(a, attacks, this.planned, jitter);
        if (this.skill.counters !== undefined && !this.rng.chance(this.skill.counters)) plans.length = 1;
        this.queue.push(...plans);
      }
      if (fooled) this.queue.push({ at: a.fakes[0]! + 300, action: a.need });
      this.queue.sort((p, q) => p.at - q.at);
      this.planned++;
    }
    while (this.queue.length > 0 && this.queue[0]!.at <= sim.time) {
      const p = this.queue.shift()!;
      sim.press(p.action, p.at);
    }
  }
}
