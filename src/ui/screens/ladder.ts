import { WEEKDAY_NAMES, dayIndex, keyFromIndex, weekStart, weekday } from '../../core/daily';
import { ladder } from '../../core/ladder';
import { page, type App, type View } from '../app';
import { fmt, h } from '../dom';

export function ladderView(app: App): View {
  const today = app.today;
  const best: Record<string, number> = {};
  for (const [d, r] of Object.entries(app.save.daily)) if (r.best) best[d] = r.best.score;
  const rows = ladder(today, best, app.save.profile.name);
  const start = dayIndex(weekStart(today));
  const you = rows.find((r) => r.you)!;
  const el = page(app, 'ladder', 'Weekly Ladder',
    h('p', { class: 'lead' }, `You are ${ordinal(you.rank)} of ${rows.length}. Your best daily score each day adds up from Monday to Sunday.`),
    h('div', { class: 'split' },
      h('ol', { class: 'ladder' }, ...rows.map((r) => h('li', { class: r.you ? 'you' : '' }, h('span', { class: 'rank' }, String(r.rank)), h('span', { class: 'who' }, r.name), h('span', { class: 'num' }, fmt(r.total))))),
      h('section', { class: 'side' },
        h('dl', { class: 'facts' }, ...WEEKDAY_NAMES.flatMap((n, i) => {
          const d = keyFromIndex(start + i);
          return [h('dt', {}, n), h('dd', { class: i > weekday(today) ? 'faint' : '' }, i > weekday(today) ? 'to come' : fmt(best[d] ?? 0))];
        })))),
    h('p', { class: 'faint' }, 'The other names are computer rivals made up for this game. Nothing is sent anywhere.'));
  return { name: 'ladder', el, enter: () => app.scenery('hills') };
}

export function ordinal(n: number): string {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}
