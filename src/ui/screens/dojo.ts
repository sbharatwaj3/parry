import { ENEMIES, ENEMY_KINDS } from '../../core/enemies';
import type { EnemyKind } from '../../core/types';
import { drawPortrait } from '../../render/scene';
import { page, type App, type View } from '../app';
import { button, h } from '../dom';
import { dojoRound } from '../rounds';
import { playView } from './play';

export const SPEEDS = [0.4, 0.6, 0.8, 1] as const;
/** Remembered while the page is open. */
let speed: number = 0.6;

export function portrait(app: App, who: EnemyKind | 'hero' | 'boss', w: number, hgt: number): HTMLCanvasElement {
  const c = h('canvas', { class: 'portrait', attrs: { 'aria-hidden': true, width: w * 2, height: hgt * 2 }, style: `width:${w}px;height:${hgt}px` });
  const ctx = c.getContext('2d');
  if (ctx) drawPortrait(ctx, w * 2, hgt * 2, who, app.sceneOptions());
  return c;
}

export function dojoView(app: App): View {
  const speeds = h('div', { class: 'seg', attrs: { role: 'group', 'aria-label': 'Speed' } });
  const paint = (): void => {
    speeds.replaceChildren(...SPEEDS.map((v) => {
      const b = button(`${Math.round(v * 100)}%`, () => {
        speed = v;
        paint();
        speeds.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
      }, { kind: 'small', id: `speed-${v * 100}` });
      b.setAttribute('aria-pressed', String(v === speed));
      return b;
    }));
  };
  paint();
  const start = (kind: EnemyKind | 'mixed') => (): void => app.open(playView(dojoRound(kind, speed, String(app.now().getTime()))));
  const cards = ENEMY_KINDS.map((k, i) => {
    const b = button([portrait(app, k, 92, 104), h('span', { class: 'foe-t' }, h('b', {}, ENEMIES[k].name), h('small', {}, ENEMIES[k].hint))], start(k), { kind: 'card', id: `foe-${k}` });
    if (i === 0) b.dataset['first'] = '';
    return b;
  });
  const el = page(app, 'dojo', 'Dojo',
    h('p', { class: 'lead' }, 'Pick a sparring partner. Nothing can hurt you here.'),
    h('div', { class: 'row speed-row' }, h('span', {}, 'Time runs at'), speeds),
    h('div', { class: 'foes' }, ...cards, button([h('span', { class: 'foe-t' }, h('b', {}, 'Everyone'), h('small', {}, 'A mixed crowd, still with no damage.'))], start('mixed'), { kind: 'card', id: 'foe-mixed' })));
  return { name: 'dojo', el, enter: () => app.scenery('hall') };
}
