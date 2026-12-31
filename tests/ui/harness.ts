import { afterEach, beforeEach, expect, vi } from 'vitest';
import { newSave, writeSave, type Save, SAVE_KEY } from '../../src/core/save';
import { App } from '../../src/ui/app';

/** Everything a canvas or path is asked to do, done silently. */
function mute(extra: Record<string, unknown> = {}): unknown {
  const kept: Record<string | symbol, unknown> = { ...extra };
  return new Proxy(kept, {
    get: (o, k) => (k in o ? o[k] : () => undefined),
    set: (o, k, v) => ((o[k] = v), true),
  });
}
const gradient = { addColorStop: () => undefined };
const context = (): unknown => mute({
  createLinearGradient: () => gradient, createRadialGradient: () => gradient, createPattern: () => ({ setTransform: () => undefined }),
  measureText: () => ({ width: 10 }), getTransform: () => ({ a: 1, d: 1 }), getImageData: () => ({ data: new Uint8ClampedArray(4) }),
});

export const NOW = new Date(2026, 11, 31, 14, 0, 0);
/** Listeners a game leaves on the window. Real pages have one game each, so each test clears them. */
let undo: (() => void)[] = [];
let canvasWorks = true;
export const breakCanvas = (): void => {
  canvasWorks = false;
};
export let app: App;

beforeEach(() => {
  canvasWorks = true;
  localStorage.clear();
  for (const t of [window, document]) {
    const real = t.addEventListener.bind(t);
    vi.spyOn(t, 'addEventListener').mockImplementation(((type: string, fn: EventListener, o?: AddEventListenerOptions) => {
      undo.push(() => t.removeEventListener(type, fn, o));
      real(type, fn, o);
    }) as never);
  }
  vi.useFakeTimers({ now: NOW, toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => (canvasWorks ? context() : null)) as never);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800, height: 450, right: 800, bottom: 450, x: 0, y: 0, toJSON: () => '' });
  vi.stubGlobal('Path2D', function Path2D(): unknown {
    return mute();
  });
});
afterEach(() => {
  app?.runner?.stop();
  clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function clear(): void {
  undo.forEach((f) => f());
  undo = [];
}

/** Open the game the way a page load does. */
export function boot(save: Save | string | null = null, now: () => Date = () => new Date()): App {
  app?.runner?.stop();
  clear();
  if (save !== null) localStorage.setItem(SAVE_KEY, typeof save === 'string' ? save : writeSave(save));
  document.body.innerHTML = '<canvas id="stage"></canvas><div id="ui"></div>';
  app = new App(document.querySelector<HTMLElement>('#ui')!, document.querySelector('canvas')!, { now });
  app.start();
  return app;
}
export function veteran(patch: Partial<Save> = {}): Save {
  return { ...newSave(), tutorialDone: true, ...patch };
}
export const stored = (): Save => JSON.parse(localStorage.getItem(SAVE_KEY)!) as Save;
export const at = (): string => app.current;
export const find = (id: string): HTMLButtonElement | null => {
  const all = document.querySelectorAll<HTMLButtonElement>(`[data-id="${id}"]`);
  return all[all.length - 1] ?? null;
};
export function click(...ids: string[]): void {
  for (const id of ids) {
    const b = find(id);
    expect(b, `button ${id} on ${at()}`).not.toBeNull();
    expect(b!.disabled, `button ${id} enabled`).toBe(false);
    b!.click();
  }
}
export const key = (code: string, more: KeyboardEventInit = {}): void => {
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...more }));
};
export const wait = (ms: number): void => {
  vi.advanceTimersByTime(ms);
};
export const text = (): string => document.querySelector('#ui')!.textContent;

/** Plays the running round through real key events. `skill` returns ms off the hit, or null to stand still. */
export function fight(until: () => boolean, skill: (id: number) => number | null = () => 0, limit = 200000): void {
  const sent = new WeakMap<object, Set<number>>();
  const CODE = { left: 'ArrowLeft', right: 'ArrowRight', low: 'ArrowDown' } as const;
  for (let t = 0; t < limit && !until(); t += 16) {
    const sim = app.runner!.sim;
    if (sim && app.playing?.live()) {
      for (const a of sim.live(sim.time, 60)) {
        const d = skill(a.id);
        const past = sent.get(sim) ?? new Set();
        sent.set(sim, past);
        if (d !== null && !past.has(a.id) && sim.time + 8 >= a.impact + d) {
          past.add(a.id);
          key(CODE[a.need]);
        }
      }
    }
    wait(16);
  }
  expect(until(), `finished in time, still on ${at()}`).toBe(true);
}
