import { describe, expect, it } from 'vitest';
import { NEWCOMER, REGULAR, SKILLED, runHuman, type Human } from '../../src/core/human';
import { STAGES, stagePattern, type Stage } from '../../src/core/campaign';

const cleared = (s: Stage, who: Human, n: number): number => {
  let c = 0;
  for (let i = 0; i < n; i++) if (runHuman({ pattern: stagePattern(s), ...(s.boss ? { bossHp: s.boss.posture } : {}) }, who, `${s.n}.${i}`).tally.survived) c++;
  return c / n;
};

// Players with human reactions, human mistakes and one pair of eyes. See src/core/human.ts.
describe('the campaign for real people', () => {
  it('a newcomer wins the first stage, in well under a minute', () => {
    expect(STAGES[0]!.seconds).toBeLessThan(40);
    expect(cleared(STAGES[0]!, NEWCOMER, 120)).toBeGreaterThan(0.65);
  });

  it('gets harder without a wall', () => {
    const rate = STAGES.map((s) => cleared(s, REGULAR, 250));
    for (let i = 1; i < rate.length; i++) expect(rate[i - 1]! - rate[i]!, `into stage ${i + 1}`).toBeLessThanOrEqual(0.15);
    expect(Math.min(...rate)).toBeGreaterThan(0.45);
    const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
    expect(mean(rate.slice(0, 5))).toBeGreaterThan(mean(rate.slice(15)) + 0.12);
  });

  it('a skilled player can finish every stage', () => {
    for (const s of STAGES) expect(cleared(s, SKILLED, 20), s.name).toBeGreaterThan(0.85);
  });
});
