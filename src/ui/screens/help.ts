import { ENEMIES, ENEMY_KINDS } from '../../core/enemies';
import { page, type App, type View } from '../app';
import { button, h, keyName } from '../dom';
import { portrait } from './dojo';
import { tutorialView } from './tutorial';

export function helpView(app: App): View {
  const k = app.save.settings.keys;
  const keys = (a: keyof typeof k): string => k[a].map(keyName).join(' or ');
  const inRound = app.playing !== null;
  const row = (what: string, key: string, touch: string, pad: string): HTMLElement => h('tr', {}, h('th', { attrs: { scope: 'row' } }, what), h('td', {}, key), h('td', {}, touch), h('td', {}, pad));
  const el = page(app, 'help', 'Help',
    h('p', { class: 'lead' }, 'Wait for the glint, parry, strike back.'),
    h('div', { class: 'marks' },
      ...([['circle', 'Circle', 'Parry toward that side'], ['tri', 'Triangle', 'Block low'], ['dia', 'Diamond', 'Arrow: parry when it arrives'], ['fake', 'Hollow star', 'A feint. Do nothing']] as const)
        .map(([c, t, d]) => h('div', { class: 'mark' }, svg(c), h('b', {}, t), h('small', {}, d)))),
    h('p', {}, 'The colored ring closes on the small one. Press as they meet. Dead on is a perfect parry: it grows your combo and opens the attacker to a counter. Press the same side again to strike.'),
    h('p', {}, 'A little off still blocks. Very late lets a quarter heart through. A miss costs a heart. Swinging at nothing breaks your combo.'),
    h('div', { class: 'scroll-x' }, h('table', {}, h('thead', {}, h('tr', {}, h('td', {}), h('th', {}, 'Keys'), h('th', {}, 'Touch'), h('th', {}, 'Gamepad'))), h('tbody', {},
      row('Parry left', keys('left'), 'Tap left half', 'D-pad left, X'),
      row('Parry right', keys('right'), 'Tap right half', 'D-pad right, B'),
      row('Block low', keys('low'), 'Swipe down', 'D-pad down, A'),
      row('Dodge back', keys('dodge'), 'Tap both sides', 'D-pad up, Y'),
      row('Pause', keys('pause'), 'Pause button', 'Start')))),
    h('p', { class: 'faint' }, 'With a mouse: click a side to parry, right-click to block low.'),
    h('h2', {}, 'Who you will meet'),
    h('div', { class: 'foes flat' }, ...ENEMY_KINDS.map((e) => h('div', { class: 'foe' }, portrait(app, e, 76, 86), h('span', { class: 'foe-t' }, h('b', {}, ENEMIES[e].name), h('small', {}, ENEMIES[e].hint))))),
    h('h2', {}, 'Score and medals'),
    h('p', {}, 'Up to 10,000 points: parries times your combo multiplier, counters, a no-damage bonus and time survived. Bronze from 2,000, silver from 5,000, gold from 7,200. Mirror needs the full 90 seconds, no hits, and at most four parries that were not perfect.'),
    inRound ? null : h('div', { class: 'row' }, button('Replay the tutorial', () => {
      app.closeOverlay();
      app.open(tutorialView);
    }, { id: 'replay-tutorial' })));
  el.classList.add('sheet');
  return { name: 'help', el };
}

function svg(kind: 'circle' | 'tri' | 'dia' | 'fake'): HTMLElement {
  const s = h('span', { class: 'mark-pic', attrs: { 'aria-hidden': true } });
  const pair = (big: string, small: string): string => `<g fill="none" stroke-linejoin="round"><path d="${big}" class="hot" stroke-width="5"/><path d="${small}" stroke="currentColor" stroke-width="4"/></g>`;
  const inner = {
    circle: '<g fill="none"><circle cx="32" cy="32" r="25" class="hot" stroke-width="5"/><circle cx="32" cy="32" r="10" stroke="currentColor" stroke-width="4"/></g>',
    tri: pair('M6 18H58L32 52Z', 'M21 25H43L32 39Z'),
    dia: pair('M32 5L59 32L32 59L5 32Z', 'M32 21L43 32L32 43L21 32Z'),
    fake: '<path d="M32 6L39 25L58 32L39 39L32 58L25 39L6 32L25 25Z" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linejoin="round" transform="rotate(45 32 32)"/>',
  }[kind];
  s.innerHTML = `<svg width="56" height="56" viewBox="0 0 64 64">${inner}</svg>`;
  return s;
}
