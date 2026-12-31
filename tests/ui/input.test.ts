// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_KEYS } from '../../src/core/save';
import { GameInput, PadInput } from '../../src/game/input';

let got: string[];
let live: boolean;
let low: boolean;
let input: GameInput;
let box: HTMLElement;
const target = {
  playing: () => live, press: (a: string) => void got.push(a), pause: () => void got.push('pause'), wake: () => undefined, lowSoon: () => low,
  move: (x: number, y: number) => void got.push(`move ${x},${y}`), confirm: () => void got.push('confirm'), back: () => void got.push('back'),
};
const pointer = (type: string, id: number, x: number, y = 200, kind = 'touch', button = 0): void => {
  const e = new MouseEvent(type, { clientX: x, clientY: y, button, bubbles: true, cancelable: true });
  Object.defineProperties(e, { pointerId: { value: id }, pointerType: { value: kind } });
  box.dispatchEvent(e);
};
const key = (code: string, more: KeyboardEventInit = {}): void => {
  window.dispatchEvent(new KeyboardEvent('keydown', { code, cancelable: true, ...more }));
};

beforeEach(() => {
  vi.useFakeTimers();
  got = [];
  live = true;
  low = false;
  box = document.createElement('div');
  box.getBoundingClientRect = () => ({ left: 0, width: 400 }) as DOMRect;
  input = new GameInput(box, target, DEFAULT_KEYS);
});
afterEach(() => {
  input.destroy();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('keyboard', () => {
  it.each([['ArrowLeft', 'left'], ['KeyA', 'left'], ['ArrowRight', 'right'], ['KeyD', 'right'], ['ArrowDown', 'low'], ['KeyS', 'low'], ['Space', 'dodge'], ['Escape', 'pause'], ['KeyP', 'pause']])('%s means %s', (code, a) => {
    key(code);
    expect(got).toEqual([a]);
  });
  it('ignores held keys, shortcuts and unknown keys', () => {
    key('ArrowLeft', { repeat: true });
    key('KeyA', { ctrlKey: true });
    key('KeyZ');
    expect(got).toEqual([]);
  });
  it('Esc still pauses when Pause is on another key', () => {
    input.keys = { ...DEFAULT_KEYS, pause: ['KeyM'] };
    key('Escape');
    key('KeyM');
    expect(got).toEqual(['pause', 'pause']);
  });
  it('does nothing outside a round', () => {
    live = false;
    key('ArrowLeft');
    pointer('pointerdown', 1, 50);
    expect(got).toEqual([]);
  });
});

describe('touch', () => {
  it('a tap parries that side at once when nothing low is coming', () => {
    pointer('pointerdown', 1, 50);
    pointer('pointerdown', 2, 60);
    expect(got).toEqual(['left', 'left']);
    vi.advanceTimersByTime(200);
    pointer('pointerdown', 3, 350);
    expect(got[2]).toMatch(/right|dodge/);
  });
  it('a swipe down blocks low', () => {
    low = true;
    pointer('pointerdown', 1, 50, 100);
    pointer('pointermove', 1, 52, 130);
    pointer('pointerup', 1, 52, 160);
    expect(got).toEqual(['low']);
  });
  it('a plain tap still parries while a low attack is near', () => {
    low = true;
    pointer('pointerdown', 1, 350, 100);
    expect(got).toEqual([]);
    vi.advanceTimersByTime(80);
    pointer('pointerup', 1, 350, 100);
    expect(got).toEqual(['right']);
  });
  it('both sides together dodge once', () => {
    low = true;
    pointer('pointerdown', 1, 50);
    pointer('pointerdown', 2, 350);
    vi.advanceTimersByTime(200);
    pointer('pointerup', 1, 50);
    pointer('pointerup', 2, 350);
    expect(got).toEqual(['dodge']);
  });
});

describe('mouse', () => {
  it.each([[50, 0, 'left'], [350, 0, 'right'], [50, 2, 'low'], [50, 1, 'dodge']])('at %i with button %i means %s', (x, b, a) => {
    pointer('pointerdown', 1, x, 200, 'mouse', b);
    expect(got).toEqual([a]);
  });
});

describe('gamepad', () => {
  const pad = (buttons: number[], axes = [0, 0]): void => {
    vi.stubGlobal('navigator', { getGamepads: () => [null, { index: 1, timestamp: 0, axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i) })) }] });
  };
  it.each([[14, 'left'], [15, 'right'], [13, 'low'], [12, 'dodge'], [2, 'left'], [1, 'right'], [0, 'low'], [3, 'dodge'], [9, 'pause']])('button %i means %s in a round', (b, a) => {
    pad([b]);
    new PadInput(target).poll(0);
    expect(got).toEqual([a]);
  });
  it('a held button counts once, and again after letting go', () => {
    const p = new PadInput(target);
    for (const b of [[14], [14], [], [14]]) {
      pad(b);
      p.poll(0);
    }
    expect(got).toEqual(['left', 'left']);
  });
  it('the stick works too', () => {
    pad([], [-1, 0]);
    new PadInput(target).poll(0);
    expect(got).toEqual(['left']);
  });
  it('moves around menus', () => {
    live = false;
    const p = new PadInput(target);
    for (const b of [[13], [], [0], [], [1]]) {
      pad(b);
      p.poll(0);
    }
    expect(got).toEqual(['move 0,1', 'confirm', 'back']);
  });
  it('no gamepad is no problem', () => {
    vi.stubGlobal('navigator', {});
    expect(() => new PadInput(target).poll(0)).not.toThrow();
  });
});
