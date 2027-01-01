import { Rng } from './rng';
import { Sim, type SimConfig } from './sim';
import type { Action, Parry } from './types';
import { planAttack } from './bot';

/**
 * A player with human limits, for difficulty checks. The plain bot plans every press
 * ahead; this one has to see a glint first, can only think about one attack at a time,
 * and sometimes picks the wrong key.
 */
export interface Human {
  /** Time from a glint to a decision, in ms, and its spread. */
  react: number;
  reactSpread: number;
  /** Spread of press times, and a lean toward late. */
  sigma: number;
  lean: number;
  /** Chance to pick the wrong key, to miss an attack entirely, to bite on a feint. */
  wrong: number;
  lapse: number;
  bait: number;
  /** Extra thinking time when two attacks overlap. */
  crowd: number;
  /** How often a counter is taken. */
  counters: number;
}

export const NEWCOMER: Human = { react: 290, reactSpread: 60, sigma: 62, lean: 12, wrong: 0.07, lapse: 0.03, bait: 0.4, crowd: 190, counters: 0.35 };
export const REGULAR: Human = { react: 255, reactSpread: 45, sigma: 42, lean: 6, wrong: 0.035, lapse: 0.015, bait: 0.18, crowd: 130, counters: 0.65 };
export const SKILLED: Human = { react: 230, reactSpread: 35, sigma: 23, lean: 2, wrong: 0.008, lapse: 0.004, bait: 0.04, crowd: 80, counters: 0.9 };

export function runHuman(cfg: SimConfig, who: Human, seed: number | string, maxMs = 600000): Sim {
  const sim = new Sim(cfg);
  const rng = new Rng(`human-${seed}`);
  const queue: { at: number; action: Action }[] = [];
  const attacks = sim.pattern.attacks;
  let seen = 0;
  let free = 0;
  while (!sim.over && sim.time < maxMs) {
    while (seen < attacks.length && attacks[seen]!.glint <= sim.time) {
      const a = attacks[seen]!;
      if (!rng.chance(who.lapse)) {
        // Nobody reads two glints at once: the second one waits its turn.
        const start = free > a.glint ? free + who.crowd * 0.5 : a.glint;
        const ready = start + Math.max(150, who.react + rng.gauss() * who.reactSpread);
        free = ready;
        const at = Math.max(ready, a.impact + who.lean + rng.gauss() * who.sigma);
        const keys: Parry[] = ['left', 'right', 'low'];
        const need = rng.chance(who.wrong) ? rng.pick(keys.filter((k) => k !== a.need)) : a.need;
        queue.push({ at, action: need });
        const plans = planAttack(a, attacks, seen);
        if (plans[1] && need === a.need && rng.chance(who.counters)) queue.push({ at: at + Math.max(150, 210 + rng.gauss() * 40), action: a.side });
      }
      seen++;
    }
    for (const a of sim.live(sim.time, 2600)) {
      for (const f of a.fakes) if (f > sim.time - 5 && f <= sim.time && rng.chance(who.bait)) queue.push({ at: f + who.react + rng.gauss() * who.reactSpread, action: a.need });
    }
    for (let i = queue.length - 1; i >= 0; i--) {
      if (queue[i]!.at > sim.time) continue;
      const [q] = queue.splice(i, 1);
      sim.press(q!.action, q!.at);
    }
    sim.step();
  }
  return sim;
}
