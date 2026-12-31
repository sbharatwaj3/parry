import * as fc from 'fast-check';
import { runBot } from '../../src/core/bot';
import { keyFromIndex, dayIndex, EPOCH } from '../../src/core/daily';
import type { Pattern } from '../../src/core/pattern';
import { Sim, type SimConfig, type SimEvent } from '../../src/core/sim';
import type { Action, Attack } from '../../src/core/types';

/** Any day from the first one to about ten years later. */
export const anyDay = fc.integer({ min: 0, max: 3650 }).map((n) => keyFromIndex(dayIndex(EPOCH) + n));
export const anyAction = fc.constantFrom<Action>('left', 'right', 'low', 'dodge');
export const anyPresses = (maxAt: number): fc.Arbitrary<{ at: number; action: Action }[]> =>
  fc.array(fc.record({ at: fc.integer({ min: 0, max: maxAt }), action: anyAction }), { maxLength: 160 })
    .map((l) => l.sort((a, b) => a.at - b.at));

/** Run a round, pressing exactly as listed. */
export function playList(cfg: SimConfig, list: readonly { at: number; action: Action }[], until = Infinity): { sim: Sim; events: SimEvent[] } {
  const sim = new Sim(cfg);
  const events: SimEvent[] = [];
  let i = 0;
  while (!sim.over && sim.time < until) {
    while (i < list.length && list[i]!.at <= sim.time) {
      sim.press(list[i]!.action, list[i]!.at);
      i++;
    }
    sim.step();
    events.push(...sim.drain());
  }
  return { sim, events };
}

/** Answer each attack `delta(a)` ms from its hit. Null leaves it alone. */
export function answer(p: Pattern, delta: (a: Attack) => number | null, cfg: Partial<SimConfig> = {}, count = p.attacks.length): { sim: Sim; events: SimEvent[] } {
  const list = p.attacks.slice(0, count).flatMap((a) => {
    const d = delta(a);
    return d === null ? [] : [{ at: a.impact + d + (cfg.offsetMs ?? 0), action: a.need as Action }];
  }).sort((a, b) => a.at - b.at);
  return playList({ pattern: p, ...cfg }, list, (p.attacks[count - 1]?.impact ?? 0) + 400);
}

export const perfectRun = (cfg: SimConfig): Sim => runBot(cfg, undefined, 1, 400000);
