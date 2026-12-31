import { dayKey, type DayKey } from '../core/daily';
import { medalCounts, newSave, type LoadResult, type Save } from '../core/save';
import { BLADES, SASHES, chosen } from '../core/unlocks';
import { AudioEngine } from '../game/audio';
import { GameInput, PadInput } from '../game/input';
import { Runner } from '../game/runner';
import type { Theme } from '../render/backdrop';
import type { SceneOptions } from '../render/scene';
import type { Action } from '../core/types';
import { button, calmMotion, h } from './dom';
import { helpView } from './screens/help';
import { titleView } from './screens/title';
import { brokenSaveView } from './screens/broken';
import { Store } from './storage';

export interface View {
  name: string;
  el: HTMLElement;
  /** Called once the view is on the page. */
  enter?(): void;
  leave?(): void;
  /** Overrides what Back and Esc do. */
  back?(): void;
}

export type ViewFactory = (app: App) => View;

/** Round-time hooks the play screen registers while it is up. */
export interface Playing {
  live(): boolean;
  press(action: Action, stamp: number): void;
  pause(): void;
}

export interface AppOptions {
  /** Swapped out in tests. */
  now?: () => Date;
}

export class App {
  save: Save;
  readonly store = new Store();
  readonly audio = new AudioEngine();
  readonly runner: Runner | null;
  readonly input: GameInput;
  readonly now: () => Date;
  playing: Playing | null = null;
  private readonly pages = h('div', { id: 'pages' });
  private readonly layers = h('div', { id: 'layers' });
  private readonly toasts = h('div', { id: 'toasts', attrs: { role: 'status', 'aria-live': 'polite' } });
  private stack: ViewFactory[] = [];
  private view: View | null = null;
  private overlays: { view: View; focus: Element | null }[] = [];
  private readonly pad: PadInput;
  private readonly loaded: LoadResult;

  constructor(readonly root: HTMLElement, readonly canvas: HTMLCanvasElement, opt: AppOptions = {}) {
    this.now = opt.now ?? (() => new Date());
    this.loaded = this.store.load();
    this.save = this.loaded.save;
    if (this.loaded.status === 'new' && calmMotion()) this.save.settings.reducedMotion = true;
    root.replaceChildren(this.pages, this.layers, this.toasts);
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    this.runner = ctx ? new Runner(canvas, ctx, this.audio) : null;
    const target = {
      playing: () => this.playing?.live() ?? false,
      press: (a: Action, stamp: number) => this.playing?.press(a, stamp),
      pause: () => this.playing?.pause(),
      wake: () => this.audio.unlock(),
      lowSoon: () => this.runner?.lowSoon() ?? false,
    };
    this.input = new GameInput(canvas, target, this.save.settings.keys);
    this.pad = new PadInput({ ...target, move: (x, y) => this.moveFocus(x, y), confirm: () => this.pressFocused(), back: () => this.back() });
    window.addEventListener('keydown', (e) => this.menuKey(e));
    window.addEventListener('pointerdown', () => this.audio.unlock());
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('blur', () => this.playing?.pause());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.playing?.pause();
    });
    window.addEventListener('storage', () => {
      // Another tab saved. Pick it up unless a round is running here.
      if (this.playing) return;
      const r = this.store.load();
      if (r.status === 'ok') this.save = r.save;
    });
    this.applySettings();
  }

  start(): void {
    const pads = (): void => {
      this.pad.poll(performance.now());
      requestAnimationFrame(pads);
    };
    requestAnimationFrame(pads);
    if (this.loaded.status === 'broken' || this.loaded.status === 'newer') {
      const { reason, save, status } = this.loaded;
      this.stack = [() => brokenSaveView(this, reason, status === 'newer', save)];
      this.show();
      return;
    }
    if (this.loaded.status === 'migrated') this.persist();
    this.home();
  }

  get today(): DayKey {
    return dayKey(this.now());
  }

  get current(): string {
    return this.overlays[this.overlays.length - 1]?.view.name ?? this.view?.name ?? '';
  }

  // Navigation

  home(): void {
    this.stack = [titleView];
    this.show();
  }

  open(f: ViewFactory): void {
    this.stack.push(f);
    this.show();
  }

  /** Swap the current page, so Back skips it. */
  replace(f: ViewFactory): void {
    this.stack.pop();
    this.open(f);
  }

  back(): void {
    const top = this.overlays[this.overlays.length - 1];
    if (top) {
      if (top.view.back) top.view.back();
      else this.closeOverlay();
      return;
    }
    if (this.view?.back) {
      this.view.back();
      return;
    }
    this.pop();
  }

  pop(): void {
    if (this.stack.length > 1) {
      this.stack.pop();
      this.show();
    } else if (this.view?.name !== 'title') this.home();
  }

  refresh(): void {
    const id = (document.activeElement as HTMLElement | null)?.dataset['id'];
    const scroll = this.view?.el.scrollTop ?? 0;
    this.show(false);
    if (this.view) this.view.el.scrollTop = scroll;
    if (id) this.pages.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus();
  }

  private show(animate = true): void {
    while (this.overlays.length > 0) this.closeOverlay();
    this.view?.leave?.();
    this.playing = null;
    const make = this.stack[this.stack.length - 1]!;
    const v = make(this);
    this.view = v;
    v.el.classList.toggle('arrive', animate);
    this.pages.replaceChildren(v.el);
    document.body.dataset['view'] = v.name;
    v.enter?.();
    v.el.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
  }

  overlay(f: ViewFactory): void {
    const view = f(this);
    this.overlays.push({ view, focus: document.activeElement });
    this.pages.inert = true;
    for (const c of this.layers.children) (c as HTMLElement).inert = true;
    this.layers.append(view.el);
    view.enter?.();
    (view.el.querySelector<HTMLElement>('[data-first]') ?? view.el.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true });
  }

  closeOverlay(): void {
    const top = this.overlays.pop();
    if (!top) return;
    top.view.leave?.();
    top.view.el.remove();
    const below = this.layers.lastElementChild as HTMLElement | null;
    if (below) below.inert = false;
    if (this.overlays.length === 0) this.pages.inert = false;
    if (top.focus instanceof HTMLElement && top.focus.isConnected) top.focus.focus({ preventScroll: true });
  }

  /** Help opens on top of anything, and closing it returns you exactly where you were. */
  help(): void {
    if (this.current !== 'help') this.overlay(helpView);
  }

  confirm(title: string, text: string, yes: string, run: () => void): void {
    this.overlay((app) => ({
      name: 'confirm',
      el: h('div', { class: 'veil', attrs: { role: 'alertdialog', 'aria-label': title } },
        h('div', { class: 'card' }, h('h2', {}, title), h('p', {}, text),
          h('div', { class: 'row' },
            button('Cancel', () => app.closeOverlay(), { id: 'cancel' }),
            button(yes, () => {
              app.closeOverlay();
              run();
            }, { kind: 'danger', id: 'confirm-yes' })))),
    }));
  }

  toast(text: string): void {
    const t = h('div', { class: 'toast' }, text);
    this.toasts.replaceChildren(t);
    setTimeout(() => t.remove(), 2600);
  }

  // Saving and settings

  update(next: Save): void {
    this.save = next;
    this.persist();
    this.applySettings();
  }

  private persist(): void {
    const was = this.store.persistent;
    if (!this.store.write(this.save) && was) this.toast('This browser is not keeping saves. Progress lasts until you close the page.');
  }

  resetAll(): void {
    this.update(newSave());
    this.home();
  }

  applySettings(): void {
    const s = this.save.settings;
    this.audio.setVolumes(s.sound, s.music);
    this.input.keys = s.keys;
    this.runner?.setOptions(this.sceneOptions());
    document.body.classList.toggle('calm', s.reducedMotion);
    document.body.classList.toggle('color-safe', s.colorSafe);
    document.body.style.setProperty('--sash', this.sceneOptions().sash);
  }

  sceneOptions(): SceneOptions {
    const s = this.save;
    const m = medalCounts(s);
    return {
      sash: chosen(SASHES, s.profile.sash, m).color,
      steel: chosen(BLADES, s.profile.blade, m).color,
      shake: s.settings.shake,
      reducedMotion: s.settings.reducedMotion,
      colorSafe: s.settings.colorSafe,
    };
  }

  /** Quiet scenery behind menu pages. */
  scenery(theme: Theme): void {
    const r = this.runner;
    if (!r) return;
    r.stop();
    r.sim = null;
    r.scene.setTheme(theme);
    r.scene.setAside(false);
    r.resize();
    r.scene.still();
  }

  private resize(): void {
    this.runner?.resize();
    if (this.runner && !this.runner.sim) this.runner.scene.still();
  }

  // Menu keys and gamepad focus

  private scope(): HTMLElement {
    return (this.layers.lastElementChild as HTMLElement | null) ?? this.pages;
  }

  private menuKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || this.playing?.live()) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      this.back();
      return;
    }
    const el = document.activeElement;
    if (el instanceof HTMLInputElement && (el.type === 'text' || el.type === 'range')) return;
    const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const)[e.code as 'ArrowLeft'];
    if (d) {
      e.preventDefault();
      this.moveFocus(d[0], d[1]);
    }
  }

  private moveFocus(dx: number, dy: number): void {
    const el = document.activeElement;
    if (el instanceof HTMLInputElement && el.type === 'range' && dx !== 0) {
      el.value = String(Number(el.value) + dx * Number(el.step || 1) * 2);
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const all = [...this.scope().querySelectorAll<HTMLElement>('button:not([disabled]), input, a[href]')];
    if (all.length === 0) return;
    if (!el || !all.includes(el as HTMLElement)) {
      (this.scope().querySelector<HTMLElement>('[data-first]') ?? all[0]!).focus();
      return;
    }
    const a = el.getBoundingClientRect();
    const ax = a.left + a.width / 2;
    const ay = a.top + a.height / 2;
    let best: HTMLElement | null = null;
    let score = Infinity;
    for (const c of all) {
      if (c === el) continue;
      const b = c.getBoundingClientRect();
      const bx = b.left + b.width / 2 - ax;
      const by = b.top + b.height / 2 - ay;
      const along = bx * dx + by * dy;
      if (along <= 2) continue;
      const s = along + Math.abs(bx * dy + by * dx) * 2.4;
      if (s < score) {
        score = s;
        best = c;
      }
    }
    best?.focus();
  }

  private pressFocused(): void {
    const el = document.activeElement;
    if (el instanceof HTMLElement && this.scope().contains(el)) el.click();
    else this.moveFocus(0, 1);
  }
}

/** Standard page: Back on the left, Help on the right, content below. */
export function page(app: App, name: string, title: string, ...body: (Node | string | null)[]): HTMLElement {
  return h('main', { class: `page page-${name}`, attrs: { 'aria-label': title } },
    h('header', { class: 'top' },
      button('Back', () => app.back(), { kind: 'small', id: 'back', class: 'back' }),
      h('h1', {}, title),
      helpButton(app)),
    h('div', { class: 'body' }, ...body));
}

export function helpButton(app: App): HTMLElement {
  return button('?', () => app.help(), { kind: 'icon', id: 'help', label: 'Help' });
}
