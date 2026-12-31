import { EPOCH, WEEKDAY_NAMES, dayIndex, dayNumber, keyFromIndex, weekday, type DayKey } from '../../core/daily';
import { betterMedal } from '../../core/score';
import { page, type App, type View } from '../app';
import { button, h } from '../dom';
import { medalEl } from '../medal';
import { archiveRound } from '../rounds';
import { playView } from './play';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOf = (d: DayKey): string => d.slice(0, 7);
function shift(m: string, by: number): string {
  const n = Number(m.slice(0, 4)) * 12 + Number(m.slice(5)) - 1 + by;
  return `${String(Math.floor(n / 12)).padStart(4, '0')}-${String((n % 12) + 1).padStart(2, '0')}`;
}

export function archiveView(app: App): View {
  const last = keyFromIndex(dayIndex(app.today) - 1);
  const first = monthOf(EPOCH);
  const any = dayIndex(last) >= dayIndex(EPOCH);
  let month = monthOf(last);
  const holder = h('div', { class: 'calendar' });

  const paint = (focus?: string): void => {
    const start = `${month}-01`;
    const cells: HTMLElement[] = WEEKDAY_NAMES.map((n) => h('span', { class: 'dow', attrs: { 'aria-hidden': true } }, n.slice(0, 2)));
    for (let i = 0; i < weekday(start); i++) cells.push(h('span', {}));
    for (let i = dayIndex(start); monthOf(keyFromIndex(i)) === month; i++) {
      const d = keyFromIndex(i);
      const open = i >= dayIndex(EPOCH) && i <= dayIndex(last);
      const medal = betterMedal(app.save.daily[d]?.best?.medal ?? 'none', app.save.archive[d]?.medal ?? 'none');
      const played = Boolean(app.save.daily[d]?.best ?? app.save.archive[d]);
      cells.push(button([h('b', {}, String(Number(d.slice(8)))), medal !== 'none' ? medalEl(medal, 22) : h('i', { class: played ? 'dot' : '' })], () => app.open(playView(archiveRound(d))), {
        kind: 'card', id: `day-${d}`, disabled: !open, label: open ? `Day ${dayNumber(d)}, ${d}${played ? ', played' : ''}` : `${d}, not open`,
      }));
    }
    holder.replaceChildren(
      h('div', { class: 'row month' },
        button('Earlier', () => {
          month = shift(month, -1);
          paint('earlier');
        }, { kind: 'small', id: 'earlier', disabled: month <= first }),
        h('h2', {}, `${MONTHS[Number(month.slice(5)) - 1]!} ${month.slice(0, 4)}`),
        button('Later', () => {
          month = shift(month, 1);
          paint('later');
        }, { kind: 'small', id: 'later', disabled: month >= monthOf(last) })),
      h('div', { class: 'cal-grid' }, ...cells));
    if (focus) holder.querySelector<HTMLElement>(`[data-id="${focus}"]`)?.focus();
  };
  if (any) paint();
  const el = page(app, 'archive', 'Archive',
    h('p', { class: 'lead' }, any ? 'Past daily duels, as many tries as you like. They earn medals but do not change your streak.' : 'The first past duel turns up here tomorrow. Until then, today\'s is waiting under Daily.'),
    any ? holder : null);
  return { name: 'archive', el, enter: () => app.scenery('reeds') };
}
