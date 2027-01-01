import { SAVE_VERSION } from '../../src/core/save';
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { newSave } from '../../src/core/save';
import { at, boot, breakCanvas, click, find, key, stored, text, veteran, wait } from './harness';

/** Every page you can open from the title, and the buttons that lead there. */
const PAGES: [string, string[]][] = [
  ['daily', ['daily']], ['campaign', ['campaign']], ['endless', ['endless']], ['rush', ['rush']], ['dojo', ['dojo']], ['archive', ['archive']],
  ['ladder', ['ladder']], ['versus', ['versus']], ['stats', ['stats']], ['profile', ['profile']], ['settings', ['settings']], ['calibration', ['settings', 'calibrate']],
];
const ROUNDS: [string, string[]][] = [
  ['the daily', ['daily', 'begin']], ['a stage', ['campaign', 'stage-1']], ['endless', ['endless', 'begin']], ['boss rush', ['rush', 'begin']],
  ['the dojo', ['dojo', 'foe-heavy']], ['a past day', ['archive', 'day-2026-12-20']],
];

describe('every page', () => {
  it.each(PAGES)('%s opens, and Back leads home', (name, path) => {
    boot(veteran());
    click(...path);
    expect(at()).toBe(name);
    for (let i = 0; i < path.length; i++) click('back');
    expect(at()).toBe('title');
  });
  it.each(PAGES)('%s closes with Esc', (_, path) => {
    boot(veteran());
    click(...path);
    for (let i = 0; i < path.length; i++) key('Escape');
    expect(at()).toBe('title');
  });
  it.each(PAGES)('%s has Help, which returns to it', (name, path) => {
    boot(veteran());
    click(...path, 'help');
    expect(at()).toBe('help');
    click('back');
    expect(at()).toBe(name);
  });
  it.each(PAGES)('%s names itself and every button for screen readers', (_, path) => {
    boot(veteran());
    click(...path);
    expect(document.querySelectorAll('main[aria-label]').length).toBe(1);
    expect(document.querySelectorAll('h1').length).toBe(1);
    for (const b of document.querySelectorAll('button, input')) expect((b.getAttribute('aria-label') ?? (b.closest('label') ?? b).textContent).trim()).not.toBe('');
  });
});

describe('title', () => {
  it('has one main button and one how-to line', () => {
    boot(veteran());
    expect(document.querySelectorAll('.btn-main').length).toBe(1);
    expect(document.querySelector('.howto')!.textContent).toBe('Wait for the glint, parry, strike back.');
  });
  it('Esc on the title stays there', () => {
    boot(veteran());
    key('Escape');
    expect(at()).toBe('title');
  });
  it('Play starts today once the lesson is done', () => {
    boot(veteran());
    click('play');
    expect(at()).toBe('play');
    expect(stored().daily['2026-12-31']!.tries).toBe(1);
  });
  it('Play leads to the daily page when the tries are gone', () => {
    boot(veteran({ daily: { '2026-12-31': { tries: 3, best: null } } }));
    click('play');
    expect(at()).toBe('daily');
    click('practise');
    expect(at()).toBe('play');
    expect(stored().daily['2026-12-31']!.tries).toBe(3);
  });
});

describe('pausing', () => {
  it.each(ROUNDS)('%s: P pauses, Resume goes on', (_, path) => {
    const app = boot(veteran());
    click(...path);
    wait(500);
    key('KeyP');
    expect(at()).toBe('pause');
    const t = app.runner!.sim!.time;
    wait(3000);
    expect(app.runner!.sim!.time).toBe(t);
    click('resume');
    expect(at()).toBe('play');
    wait(3000);
    expect(app.runner!.sim!.time).toBeGreaterThan(t);
  });
  it.each(ROUNDS)('%s: Menu leaves from pause', (_, path) => {
    const app = boot(veteran());
    click(...path);
    key('Escape');
    click('menu');
    expect(at()).toBe('title');
    expect(app.playing).toBeNull();
  });
  it('Esc a second time resumes', () => {
    boot(veteran());
    click('endless', 'begin');
    key('Escape');
    key('Escape');
    expect(at()).toBe('play');
  });
  it('Restart begins again from zero', () => {
    const app = boot(veteran());
    click('campaign', 'stage-1');
    wait(1500);
    click('pause', 'restart');
    expect(at()).toBe('play');
    expect(app.runner!.sim!.time).toBeLessThan(100);
  });
  it('restarting the daily costs a try and stops at three', () => {
    boot(veteran());
    click('daily', 'begin', 'pause', 'restart', 'pause', 'restart', 'pause');
    expect(stored().daily['2026-12-31']!.tries).toBe(3);
    expect(find('restart')!.disabled).toBe(true);
  });
  it('Help pauses the round, and closing it leaves you on the pause card', () => {
    boot(veteran());
    click('endless', 'begin', 'help');
    expect(at()).toBe('help');
    click('back');
    expect(at()).toBe('pause');
  });
  it('losing focus pauses', () => {
    boot(veteran());
    click('endless', 'begin');
    window.dispatchEvent(new Event('blur'));
    expect(at()).toBe('pause');
  });
  it('pausing during the 3-2-1 count works', () => {
    const app = boot(veteran());
    click('endless', 'begin');
    wait(300);
    key('KeyP');
    click('resume');
    wait(500);
    click('pause');
    expect(at()).toBe('pause');
    const t = app.runner!.sim!.time;
    wait(4000);
    expect(app.runner!.sim!.time).toBe(t);
  });
});

describe('first launch', () => {
  it('Play opens the lesson, Skip goes home and is remembered', () => {
    boot();
    click('play');
    expect(at()).toBe('tutorial');
    click('skip');
    expect(at()).toBe('title');
    expect(stored().tutorialDone).toBe(true);
    click('play');
    expect(at()).toBe('play');
  });
  it('the lesson can be replayed from Help', () => {
    boot(veteran());
    click('help-link', 'replay-tutorial');
    expect(at()).toBe('tutorial');
    key('Escape');
    expect(at()).toBe('pause');
    click('menu');
    expect(at()).toBe('title');
  });
});

describe('a save that will not load', () => {
  it.each([['garbage', '{oops', /not readable/], ['a newer version', JSON.stringify({ ...newSave(), version: 99 }), /newer version/], ['a damaged part', JSON.stringify({ ...newSave(), daily: 4 }), /damaged/]])('%s is explained, with a way on', (_, raw, says) => {
    boot(raw);
    expect(at()).toBe('broken');
    expect(text()).toMatch(says);
    key('Escape');
    expect(at()).toBe('broken');
    click('repair');
    expect(at()).toBe('title');
    expect(stored().version).toBe(SAVE_VERSION);
    expect(localStorage.getItem('parry-save-old')).toBe(raw);
  });
  it('Reset starts fresh', () => {
    boot('{oops');
    click('reset');
    expect(at()).toBe('title');
    expect(stored()).toEqual(newSave());
  });
  it('an old version is upgraded without a word', () => {
    boot(JSON.stringify({ version: 1, name: 'Ash', best: 4000, sound: true }));
    expect(at()).toBe('title');
    expect(stored()).toMatchObject({ version: SAVE_VERSION, profile: { name: 'Ash' }, totals: { bestScore: 4000 } });
  });
});

describe('when the browser cannot help', () => {
  it('without canvas the menus still work and a round explains itself', () => {
    breakCanvas();
    boot(veteran());
    click('endless', 'begin');
    expect(at()).toBe('error');
    click('back');
    expect(at()).toBe('endless');
  });
  it('without storage it says so once and plays on', () => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    try {
      const app = boot();
      app.update({ ...app.save, tutorialDone: true });
      expect(text()).toMatch(/not keeping saves/);
      click('stats');
      expect(at()).toBe('stats');
    } finally {
      Storage.prototype.setItem = real;
    }
  });
});
