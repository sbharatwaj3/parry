import type { Save } from '../../core/save';
import type { App, View } from '../app';
import { helpButton } from '../app';
import { button, h } from '../dom';

export function brokenSaveView(app: App, reason: string, newer: boolean, rescued: Save): View {
  const el = h('main', { class: 'page page-broken', attrs: { 'aria-label': 'Save problem' } },
    h('header', { class: 'top' }, h('span', {}), h('h1', {}, 'Your save needs a hand'), helpButton(app)),
    h('div', { class: 'body narrow' },
      h('p', { class: 'lead' }, reason),
      h('p', {}, newer
        ? 'You can keep what this version understands, or start fresh. A copy of the old save stays in this browser either way.'
        : 'You can keep every part that still makes sense, or start fresh. A copy of the old save stays in this browser either way.'),
      h('div', { class: 'row' },
        button('Keep what works', () => {
          app.store.setAside();
          app.update(rescued);
          app.home();
        }, { kind: 'main', id: 'repair' }),
        button('Reset and start fresh', () => {
          app.store.setAside();
          app.resetAll();
        }, { kind: 'danger', id: 'reset' }))));
  return { name: 'broken', el, enter: () => app.scenery('rain'), back: () => undefined };
}
