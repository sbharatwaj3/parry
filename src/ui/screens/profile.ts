import { cleanName, medalCounts } from '../../core/save';
import { MEDAL_NAME } from '../../core/score';
import { BLADES, SASHES, chosen, isOpen, type Item } from '../../core/unlocks';
import { page, type App, type View } from '../app';
import { button, h } from '../dom';
import { portrait } from './dojo';

export function profileView(app: App): View {
  const medals = medalCounts(app.save);
  const holder = h('div', { class: 'hero-card' });
  const name = h('input', { id: 'name', attrs: { type: 'text', maxlength: 16, value: app.save.profile.name, autocomplete: 'off', spellcheck: 'false' } });
  const plate = h('p', { class: 'big' });
  const swatches = h('div', {});

  const paint = (): void => {
    holder.replaceChildren(portrait(app, 'hero', 230, 250), plate);
    plate.textContent = app.save.profile.name;
    const group = (title: string, items: readonly Item[], slot: 'sash' | 'blade'): HTMLElement => {
      const now = chosen(items, app.save.profile[slot], medals).id;
      return h('fieldset', {}, h('legend', {}, title), h('div', { class: 'swatches' }, ...items.map((it) => {
        const open = isOpen(it, medals);
        const why = it.need ? `${it.need.count} ${MEDAL_NAME[it.need.tier]} ${it.need.count === 1 ? 'medal' : 'medals'}` : '';
        const b = button([h('i', { class: 'chip', style: `background:${it.color}` }), h('span', {}, it.name, open ? null : h('small', {}, why))], () => {
          app.update({ ...app.save, profile: { ...app.save.profile, [slot]: it.id } });
          app.audio.ui();
          paint();
          swatches.querySelector<HTMLElement>(`[data-id="${slot}-${it.id}"]`)?.focus();
        }, { kind: 'card', id: `${slot}-${it.id}`, disabled: !open });
        b.setAttribute('aria-pressed', String(it.id === now));
        return b;
      })));
    };
    swatches.replaceChildren(group('Sash', SASHES, 'sash'), group('Blade', BLADES, 'blade'));
  };
  name.addEventListener('input', () => {
    app.update({ ...app.save, profile: { ...app.save.profile, name: cleanName(name.value) } });
    plate.textContent = app.save.profile.name;
  });
  name.addEventListener('blur', () => (name.value = app.save.profile.name));
  paint();
  const el = page(app, 'profile', 'Profile',
    h('div', { class: 'split wide-left' },
      h('section', {}, h('label', { class: 'field' }, 'Name', name), swatches, h('p', { class: 'faint' }, 'Saved as you go. Medals open the rest.')),
      h('section', { class: 'side' }, holder)));
  return { name: 'profile', el, enter: () => app.scenery('hall') };
}
