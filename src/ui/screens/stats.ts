import { clearedCount } from '../../core/campaign';
import { dailyStreak, medalCounts } from '../../core/save';
import { MEDAL_NAME, perfectRate } from '../../core/score';
import { page, type App, type View } from '../app';
import { fmt, h } from '../dom';
import { medalEl } from '../medal';

export function statsView(app: App): View {
  const s = app.save;
  const m = medalCounts(s);
  const st = dailyStreak(s, app.today);
  const cleared = clearedCount(s.campaign);
  const fact = (k: string, v: string): HTMLElement => h('div', { class: 'fact' }, h('dd', {}, v), h('dt', {}, k));
  const when = (iso: string): string => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };
  const el = page(app, 'stats', 'Stats',
    h('dl', { class: 'numbers' },
      fact('Best score', fmt(s.totals.bestScore)),
      fact('Best combo', String(s.totals.bestCombo)),
      fact('Perfect rate', `${Math.round(perfectRate(s.totals) * 100)}%`),
      fact('Streak', String(st.current)),
      fact('Best streak', String(st.best)),
      fact('Rounds', fmt(s.totals.rounds))),
    h('section', {}, h('h2', {}, 'Medals'),
      h('div', { class: 'medal-row' }, ...(['bronze', 'silver', 'gold', 'mirror'] as const).map((t) => h('div', { class: m[t] === 0 ? 'none' : '' }, medalEl(t, 62), h('b', {}, String(m[t])), h('span', {}, MEDAL_NAME[t])))),
      h('p', { class: 'faint' }, 'Mirror: 90 seconds, no hits taken, and at most four parries short of perfect.')),
    h('section', {}, h('h2', {}, 'Campaign'),
      h('div', { class: 'meter', attrs: { role: 'progressbar', 'aria-valuenow': cleared, 'aria-valuemax': 20, 'aria-label': 'Campaign progress' } }, h('i', { style: `width:${cleared * 5}%` })),
      h('p', {}, `${cleared} of 20 stages cleared`)),
    h('section', {}, h('h2', {}, 'History'),
      s.history.length === 0
        ? h('p', { class: 'faint' }, 'No rounds yet. Your last 60 will be listed here.')
        : h('ul', { class: 'history' }, ...s.history.map((r) => h('li', {}, medalEl(r.medal, 26), h('span', { class: 'who' }, r.title), h('span', { class: 'faint' }, when(r.at)), h('span', {}, `combo ${r.combo}`), h('span', { class: 'num' }, fmt(r.score)))))));
  return { name: 'stats', el, enter: () => app.scenery('tide') };
}
