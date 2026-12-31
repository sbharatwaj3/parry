import { TRIES, WEEKDAY_MOOD, WEEKDAY_NAMES, dayNumber, msToNextDay, weekday } from '../../core/daily';
import { beginDaily, dailyStreak, triesLeft } from '../../core/save';
import { DAY_THEMES } from '../../render/backdrop';
import { page, type App, type View } from '../app';
import { button, fmt, h } from '../dom';
import { medalEl } from '../medal';
import { archiveRound, dailyRound } from '../rounds';
import { playView } from './play';

/** Spend a try and start today's duel. */
export function playDaily(app: App): void {
  const day = app.today;
  if (triesLeft(app.save, day) <= 0) {
    app.open(dailyView);
    return;
  }
  app.update(beginDaily(app.save, day));
  app.open(playView(dailyRound(day)));
}

export function dailyView(app: App): View {
  const day = app.today;
  const wd = weekday(day);
  const left = triesLeft(app.save, day);
  const best = app.save.daily[day]?.best ?? null;
  const st = dailyStreak(app.save, day);
  const wait = h('span', {});
  const tick = (): void => {
    const s = Math.max(0, Math.ceil(msToNextDay(app.now()) / 1000));
    const p = (n: number): string => String(n).padStart(2, '0');
    wait.textContent = `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
    if (app.today !== day) app.refresh();
  };
  let timer: ReturnType<typeof setInterval> | null = null;

  const main = left > 0
    ? button(left === TRIES ? 'Begin the duel' : 'Try again', () => playDaily(app), { kind: 'main', id: 'begin' })
    : button('Practise this duel', () => app.open(playView(archiveRound(day))), { kind: 'main', id: 'practise' });
  main.dataset['first'] = '';

  const el = page(app, 'daily', `Day ${dayNumber(day)}`,
    h('div', { class: 'split' },
      h('section', {},
        h('p', { class: 'lead' }, `${WEEKDAY_NAMES[wd]!}. ${WEEKDAY_MOOD[wd]!}.`),
        h('p', {}, 'Everyone gets the same duel today. Duels get harder from Monday to Sunday.'),
        h('div', { class: 'heat', attrs: { role: 'img', 'aria-label': `Difficulty ${wd + 1} of 7` } }, ...Array.from({ length: 7 }, (_, i) => h('i', { class: i <= wd ? 'on' : '' }))),
        h('p', { class: 'tries' }, ...Array.from({ length: TRIES }, (_, i) => h('i', { class: i < left ? 'on' : '', attrs: { 'aria-hidden': true } })),
          left > 0 ? ` ${left} of ${TRIES} tries left. Your best one counts.` : ' All three tries used.'),
        h('div', { class: 'row' }, main)),
      h('section', { class: 'side' },
        medalEl(best?.medal ?? 'none', 118),
        best ? h('p', { class: 'big' }, fmt(best.score)) : h('p', { class: 'big faint' }, 'No score yet'),
        best ? h('p', {}, `Best combo ${best.combo}`) : null,
        h('p', {}, st.current > 0 ? `Streak ${st.current}, best ${st.best}` : 'Finish today to start a streak'),
        h('p', { class: 'faint' }, 'Next duel in ', wait))));
  return {
    name: 'daily', el,
    enter() {
      app.scenery(DAY_THEMES[wd]!);
      tick();
      timer = setInterval(tick, 1000);
    },
    leave() {
      if (timer) clearInterval(timer);
    },
  };
}
