import { WEEKDAY_MOOD, WEEKDAY_NAMES, dayNumber, weekday } from '../../core/daily';
import { nextStage } from '../../core/campaign';
import { endlessPattern } from '../../core/modes';
import { dailyStreak, triesLeft } from '../../core/save';
import { DAY_THEMES } from '../../render/backdrop';
import { TITLE_H, TITLE_W, drawTitle } from '../../render/title';
import type { App, View, ViewFactory } from '../app';
import { helpButton } from '../app';
import { button, h } from '../dom';
import { archiveView } from './archive';
import { campaignView } from './campaign';
import { dailyView, playDaily } from './daily';
import { dojoView } from './dojo';
import { endlessView, rushView } from './endless';
import { ladderView } from './ladder';
import { profileView } from './profile';
import { settingsView } from './settings';
import { statsView } from './stats';
import { tutorialView } from './tutorial';
import { versusView } from './versus';

let written = false;

export function titleView(app: App): View {
  const s = app.save;
  const today = app.today;
  const left = triesLeft(s, today);
  const wd = weekday(today);
  const logo = h('canvas', { class: 'logo', attrs: { role: 'img', 'aria-label': 'Parry', width: TITLE_W * 2, height: TITLE_H * 2 } });
  let raf = 0;
  const go = (f: ViewFactory) => (): void => {
    app.audio.ui();
    app.open(f);
  };
  const streak = dailyStreak(s, today).current;
  const stage = nextStage(s.campaign);

  const play = button('Play', () => {
    app.audio.unlock();
    app.audio.ui(true);
    if (!app.save.tutorialDone) app.open(tutorialView);
    else if (triesLeft(app.save, app.today) > 0) playDaily(app);
    else app.open(dailyView);
  }, { kind: 'main', id: 'play', class: 'go-play' });
  play.dataset['first'] = '';

  const under = !s.tutorialDone
    ? 'Starts with a one minute lesson'
    : left > 0
      ? `Day ${dayNumber(today)}, ${WEEKDAY_NAMES[wd]!}: ${WEEKDAY_MOOD[wd]!.toLowerCase()}. ${left} ${left === 1 ? 'try' : 'tries'} left`
      : `Day ${dayNumber(today)} is done. More modes below`;

  const el = h('main', { class: 'title', attrs: { 'aria-label': 'Parry' } },
    h('div', { class: 'title-corner' }, helpButton(app)),
    h('div', { class: 'title-main' },
      h('h1', { class: 'logo-h' }, logo),
      h('p', { class: 'howto' }, 'Wait for the glint, parry, strike back.'),
      h('div', { class: 'play-row' }, play, h('p', { class: 'under' }, under, streak > 1 ? h('span', { class: 'streak' }, `${streak} day streak`) : null)),
      h('nav', { class: 'modes', attrs: { 'aria-label': 'Modes' } },
        button('Daily', go(dailyView), { id: 'daily' }),
        button(['Campaign', stage && stage > 1 ? h('small', {}, `stage ${stage}`) : null], go(campaignView), { id: 'campaign' }),
        button('Endless', go(endlessView), { id: 'endless' }),
        button('Dojo', go(dojoView), { id: 'dojo' }),
        button('Archive', go(archiveView), { id: 'archive' }),
        button('Boss Rush', go(rushView), { id: 'rush' }),
        button('Ladder', go(ladderView), { id: 'ladder' }),
        button('2 Players', go(versusView), { id: 'versus' })),
      h('nav', { class: 'minor', attrs: { 'aria-label': 'You' } },
        button('Stats', go(statsView), { kind: 'small', id: 'stats' }),
        button('Profile', go(profileView), { kind: 'small', id: 'profile' }),
        button('Settings', go(settingsView), { kind: 'small', id: 'settings' }),
        button('Help', () => app.help(), { kind: 'small', id: 'help-link' }))));

  const demo = (): void => {
    const r = app.runner;
    if (!r) return;
    r.scene.setAside(true);
    r.start({
      config: { pattern: endlessPattern(`demo-${today}`), safe: true },
      theme: DAY_THEMES[wd]!, title: '', demo: { sigma: 15, lapse: 0, bait: 0 }, showHud: false, silent: true,
    });
  };

  return {
    name: 'title',
    el,
    enter() {
      demo();
      const ctx = logo.getContext('2d');
      if (!ctx) return;
      const quick = written || s.settings.reducedMotion;
      written = true;
      const t0 = performance.now();
      const draw = (): void => {
        const u = quick ? 1 : Math.min(1, (performance.now() - t0) / 900);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, logo.width, logo.height);
        drawTitle(ctx, logo.width, u);
        if (u < 1) raf = requestAnimationFrame(draw);
      };
      draw();
    },
    leave() {
      cancelAnimationFrame(raf);
      app.runner?.stop();
      app.runner?.scene.setAside(false);
    },
    back: () => undefined,
  };
}
