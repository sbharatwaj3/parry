import { STAGES, clearedCount, nextStage, unlocked } from '../../core/campaign';
import { page, type App, type View } from '../app';
import { button, fmt, h } from '../dom';
import { medalEl } from '../medal';
import { stageRound } from '../rounds';
import { playView } from './play';

export function campaignView(app: App): View {
  const p = app.save.campaign;
  const next = nextStage(p);
  const grid = h('div', { class: 'stages' }, ...STAGES.map((s) => {
    const open = unlocked(s.n, p);
    const got = p[s.n];
    const b = button([
      h('span', { class: 'stage-n' }, String(s.n)),
      h('span', { class: 'stage-t' }, h('b', {}, s.name), h('small', {}, open ? s.note : `Clear stage ${s.n - 1} to open`), got ? h('small', { class: 'stage-s' }, fmt(got.score)) : null),
      got ? medalEl(got.medal, 38) : null,
    ], () => app.open(playView(stageRound(s.n))), {
      kind: 'card', id: `stage-${s.n}`, disabled: !open, class: `${s.boss ? 'boss' : ''}${s.n === next ? ' next' : ''}`,
      label: `Stage ${s.n}, ${s.name}. ${open ? s.note : 'Locked'}`,
    });
    if (s.n === (next ?? 1)) b.dataset['first'] = '';
    return b;
  }));
  const el = page(app, 'campaign', 'Campaign',
    h('p', { class: 'lead' }, next === null ? 'All 20 stages cleared. Go back for gold.' : `${clearedCount(p)} of 20 stages cleared. A boss waits at every fifth stage.`), grid);
  return {
    name: 'campaign', el,
    enter() {
      app.scenery('pines');
      grid.querySelector('.next')?.scrollIntoView?.({ block: 'center' });
    },
  };
}
