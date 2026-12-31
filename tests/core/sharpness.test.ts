import { describe, expect, it } from 'vitest';
import { sharpness } from '../../src/game/runner';

const gaps = (ms: number, n = 60): number[] => Array.from({ length: n }, () => ms);
describe('picture sharpness', () => {
  it.each([[2, 16.7, 2], [2, 37, 1.5], [1.5, 37, 1], [1, 90, 1], [2, 8.3, 2]])('at %f with %f ms frames becomes %f', (now, ms, next) => expect(sharpness(now, gaps(ms))).toBe(next));
  it('a few slow frames do not matter', () => expect(sharpness(2, [...gaps(16.7), ...gaps(80, 20)])).toBe(2));
  it('waits for enough frames', () => expect(sharpness(2, gaps(80, 10))).toBe(2));
});
