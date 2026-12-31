import { clockText } from '../../core/share';
import { RUSH } from '../../core/modes';
import { page, type App, type View } from '../app';
import { button, fmt, h } from '../dom';
import { endlessRound, rushRound } from '../rounds';
import { playView } from './play';

const seed = (app: App): string => String(app.now().getTime());

export function endlessView(app: App): View {
  const e = app.save.endless;
  const go = button('Begin', () => app.open(playView(endlessRound(seed(app)))), { kind: 'main', id: 'begin' });
  go.dataset['first'] = '';
  const el = page(app, 'endless', 'Endless',
    h('div', { class: 'split' },
      h('section', {},
        h('p', { class: 'lead' }, 'Three hearts. No finish line.'),
        h('p', {}, 'The pace climbs for about three minutes and then stays there. A new pattern every time.'),
        h('div', { class: 'row' }, go)),
      h('section', { class: 'side' },
        e.bestMs > 0
          ? h('dl', { class: 'facts' }, h('dt', {}, 'Longest stand'), h('dd', {}, clockText(e.bestMs)), h('dt', {}, 'Best score'), h('dd', {}, fmt(e.bestScore)), h('dt', {}, 'Best combo'), h('dd', {}, String(e.bestCombo)))
          : h('p', { class: 'big faint' }, 'No stand yet'))));
  return { name: 'endless', el, enter: () => app.scenery('storm') };
}

export function rushView(app: App): View {
  const r = app.save.rush;
  const go = button('Begin', () => app.open(playView(rushRound(0, seed(app)))), { kind: 'main', id: 'begin' });
  go.dataset['first'] = '';
  const el = page(app, 'rush', 'Boss Rush',
    h('div', { class: 'split' },
      h('section', {},
        h('p', { class: 'lead' }, 'All four bosses, back to back.'),
        h('p', {}, 'Your three hearts carry over. Each boss you break gives one heart back.'),
        h('div', { class: 'row' }, go)),
      h('section', { class: 'side' },
        h('ol', { class: 'rush-list' }, ...RUSH.map((b, i) => h('li', { class: i < r.bosses ? 'done' : '' }, b.name, i < r.bosses ? h('small', {}, ' broken') : null))),
        r.bestMs > 0 ? h('p', {}, `Fastest full clear ${clockText(r.bestMs)}`) : null)));
  return { name: 'rush', el, enter: () => app.scenery('hall') };
}
