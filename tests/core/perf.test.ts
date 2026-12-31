import { expect, it } from 'vitest';
import { BotPlayer, PERFECT_SKILL } from '../../src/core/bot';
import { dailyPattern } from '../../src/core/daily';
import { endlessPattern } from '../../src/core/modes';
import { Sim } from '../../src/core/sim';

/** Milliseconds one 5 ms game step may take on average. A 60 fps frame runs three or four. */
const BUDGET_MS = 0.05;

function meanStep(sim: Sim, ms: number): number {
  const bot = new BotPlayer(sim.pattern, PERFECT_SKILL, 1);
  const t0 = performance.now();
  let n = 0;
  while (!sim.over && sim.time < ms) {
    bot.feed(sim);
    sim.step();
    sim.drain();
    n++;
  }
  return (performance.now() - t0) / n;
}

it(`a game step stays under ${BUDGET_MS} ms in the hardest daily`, () => {
  expect(meanStep(new Sim({ pattern: dailyPattern('2027-01-03') }), 90000)).toBeLessThan(BUDGET_MS);
});
it(`a game step stays under ${BUDGET_MS} ms ten minutes into Endless`, () => {
  const sim = new Sim({ pattern: endlessPattern('perf'), safe: true });
  meanStep(sim, 600000);
  expect(meanStep(sim, 660000)).toBeLessThan(BUDGET_MS);
});
it('planning a whole daily takes less than one frame', () => {
  dailyPattern('2027-01-03');
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) dailyPattern('2027-01-03');
  expect((performance.now() - t0) / 20).toBeLessThan(16);
});
