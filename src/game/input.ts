import type { KeyAction, KeyMap } from '../core/save';
import type { Action } from '../core/types';

export interface InputTarget {
  /** True while a round is taking presses. */
  playing(): boolean;
  press(action: Action, stamp: number): void;
  pause(): void;
  /** Any gesture, used to switch audio on. */
  wake(): void;
  lowSoon(): boolean;
}

/** A tap is held back at most this long to see whether it is a swipe down. */
const READ_MS = 70;
const SWIPE_PX = 12;

interface Touch {
  id: number;
  x: number;
  y: number;
  stamp: number;
  side: 'left' | 'right';
  sent: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

/** Keyboard, mouse and touch. Every press carries the time the device recorded it. */
export class GameInput {
  keys: KeyMap;
  private touches: Touch[] = [];
  private readonly off: (() => void)[] = [];

  constructor(private readonly surface: HTMLElement, private readonly target: InputTarget, keys: KeyMap) {
    this.keys = keys;
    const on = <K extends keyof WindowEventMap>(el: Window | HTMLElement, type: K, fn: (e: WindowEventMap[K]) => void): void => {
      el.addEventListener(type, fn as EventListener, { passive: false });
      this.off.push(() => el.removeEventListener(type, fn as EventListener));
    };
    on(window, 'keydown', (e) => this.keydown(e));
    on(surface, 'pointerdown', (e) => this.down(e));
    on(surface, 'pointermove', (e) => this.move(e));
    on(surface, 'pointerup', (e) => this.up(e));
    on(surface, 'pointercancel', (e) => this.up(e));
    on(surface, 'contextmenu', (e) => e.preventDefault());
  }

  destroy(): void {
    this.off.forEach((f) => f());
  }

  actionFor(code: string): KeyAction | null {
    for (const a of Object.keys(this.keys) as KeyAction[]) if (this.keys[a].includes(code)) return a;
    return null;
  }

  private keydown(e: KeyboardEvent): void {
    this.target.wake();
    if (!this.target.playing() || e.ctrlKey || e.metaKey || e.altKey) return;
    const a = this.actionFor(e.code);
    // Escape always pauses, whatever the player has mapped.
    if (a === 'pause' || (a === null && e.code === 'Escape')) {
      if (!e.repeat) this.target.pause();
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (a === null) return;
    e.preventDefault();
    if (!e.repeat) this.target.press(a, e.timeStamp);
  }

  private down(e: PointerEvent): void {
    this.target.wake();
    if (!this.target.playing()) return;
    e.preventDefault();
    const box = this.surface.getBoundingClientRect();
    const side = e.clientX - box.left < box.width / 2 ? 'left' : 'right';
    if (e.pointerType === 'mouse') {
      this.target.press(e.button === 2 ? 'low' : e.button === 1 ? 'dodge' : side, e.timeStamp);
      return;
    }
    const mate = this.touches.find((t) => t.side !== side && e.timeStamp - t.stamp < 90);
    if (mate) {
      // Both sides at once: dodge.
      if (mate.timer) clearTimeout(mate.timer);
      mate.timer = null;
      mate.sent = true;
      this.touches.push({ id: e.pointerId, x: e.clientX, y: e.clientY, stamp: e.timeStamp, side, sent: true, timer: null });
      this.target.press('dodge', e.timeStamp);
      return;
    }
    const t: Touch = { id: e.pointerId, x: e.clientX, y: e.clientY, stamp: e.timeStamp, side, sent: false, timer: null };
    this.touches.push(t);
    if (!this.target.lowSoon()) {
      // No low attack is near, so this can only be a parry. Send it with no wait.
      this.send(t, side);
      return;
    }
    t.timer = setTimeout(() => this.send(t, side), READ_MS);
  }

  private move(e: PointerEvent): void {
    const t = this.touches.find((q) => q.id === e.pointerId);
    if (!t || t.sent) return;
    if (e.clientY - t.y > SWIPE_PX && e.clientY - t.y > Math.abs(e.clientX - t.x)) this.send(t, 'low');
  }

  private up(e: PointerEvent): void {
    const t = this.touches.find((q) => q.id === e.pointerId);
    if (!t) return;
    this.send(t, t.side);
    this.touches = this.touches.filter((q) => q !== t);
  }

  private send(t: Touch, action: Action): void {
    if (t.timer) clearTimeout(t.timer);
    t.timer = null;
    if (t.sent) return;
    t.sent = true;
    this.target.press(action, t.stamp);
  }
}

export interface PadTarget extends InputTarget {
  /** Move focus on menu pages. */
  move(dx: number, dy: number): void;
  confirm(): void;
  back(): void;
}

const PAD: [number, Action][] = [[14, 'left'], [2, 'left'], [4, 'left'], [15, 'right'], [1, 'right'], [5, 'right'], [13, 'low'], [0, 'low'], [12, 'dodge'], [3, 'dodge']];

/** Gamepad has no events, so it is read once per frame. */
export class PadInput {
  private held = new Set<string>();

  constructor(private readonly target: PadTarget) {}

  poll(now: number): void {
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      const hit = (name: string, on: boolean): boolean => {
        const key = `${pad.index}:${name}`;
        const fresh = on && !this.held.has(key);
        if (on) this.held.add(key);
        else this.held.delete(key);
        return fresh;
      };
      const down = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      const fresh = new Set<number>();
      for (let i = 0; i < 16; i++) if (hit(`b${i}`, down(i))) fresh.add(i);
      const left = hit('sl', ax < -0.55);
      const right = hit('sr', ax > 0.55);
      const low = hit('sd', ay > 0.6);
      const up = hit('su', ay < -0.6);
      if (this.target.playing()) {
        if (fresh.has(9)) this.target.pause();
        // Pads report the time of their last change, which beats the frame time.
        const stamp = pad.timestamp > 0 ? pad.timestamp : now;
        const seen = new Set<Action>();
        for (const [b, a] of PAD) if (fresh.has(b)) seen.add(a);
        if (left) seen.add('left');
        if (right) seen.add('right');
        if (low) seen.add('low');
        for (const a of seen) this.target.press(a, stamp);
      } else {
        if (left || fresh.has(14)) this.target.move(-1, 0);
        if (right || fresh.has(15)) this.target.move(1, 0);
        if (low || fresh.has(13)) this.target.move(0, 1);
        if (up || fresh.has(12)) this.target.move(0, -1);
        if (fresh.has(0)) this.target.confirm();
        if (fresh.has(1) || fresh.has(9)) this.target.back();
      }
    }
  }
}
