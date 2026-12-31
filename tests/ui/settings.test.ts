// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { newSave } from '../../src/core/save';
import { app, at, boot, click, find, key, stored, text, veteran, wait } from './harness';

describe('settings', () => {
  it.each([['sound', 'sound'], ['shake', 'shake'], ['motion', 'reducedMotion'], ['color', 'colorSafe']] as const)('%s switches and is saved', (id, field) => {
    boot(veteran());
    click('settings');
    const was = app.save.settings[field];
    click(id);
    expect(stored().settings[field]).toBe(!was);
    expect(find(id)!.getAttribute('aria-checked')).toBe(String(!was));
    click(id);
    expect(stored().settings[field]).toBe(was);
  });
  it('reduced motion and safe colors change the page', () => {
    boot(veteran());
    click('settings', 'motion', 'color');
    expect([...document.body.classList]).toEqual(expect.arrayContaining(['calm', 'color-safe']));
    expect(app.sceneOptions()).toMatchObject({ reducedMotion: true, colorSafe: true });
  });
  it('music volume is saved', () => {
    boot(veteran());
    click('settings');
    const v = document.querySelector<HTMLInputElement>('#music')!;
    v.value = '25';
    v.dispatchEvent(new Event('input'));
    expect(stored().settings.music).toBe(0.25);
  });
  it('a key can be changed and then works in a round', () => {
    boot(veteran());
    click('settings', 'key-left');
    key('KeyJ');
    expect(stored().settings.keys.left[0]).toBe('KeyJ');
    expect(at()).toBe('settings');
    click('back', 'endless', 'begin');
    wait(100);
    const n = app.runner!.sim!.presses.length;
    key('KeyJ');
    expect(app.runner!.sim!.presses.length).toBe(n + 1);
    expect(app.runner!.sim!.presses.at(-1)!.action).toBe('left');
  });
  it('Esc cancels a key change', () => {
    boot(veteran());
    click('settings', 'key-low');
    expect(text()).toContain('Press a key');
    key('Escape');
    expect(at()).toBe('settings');
    expect(app.save.settings.keys).toEqual(newSave().settings.keys);
  });
  it('default keys come back', () => {
    boot(veteran());
    click('settings', 'key-low');
    key('KeyQ');
    click('default-keys');
    expect(stored().settings.keys).toEqual(newSave().settings.keys);
  });
  it('reset asks first, and Cancel keeps everything', () => {
    boot(veteran({ totals: { ...newSave().totals, bestScore: 77 } }));
    click('settings', 'reset');
    expect(at()).toBe('confirm');
    click('cancel');
    expect(at()).toBe('settings');
    expect(app.save.totals.bestScore).toBe(77);
    click('reset', 'confirm-yes');
    expect(at()).toBe('title');
    expect(stored()).toEqual(newSave());
  });
});

describe('the tap test', () => {
  const tap = (lag: number, times = 12): void => {
    // The first beat falls 900 ms after the test opens.
    wait(900 + lag);
    for (let i = 0; i < times; i++) {
      key('Space');
      wait(700);
    }
  };
  it.each([60, -50])('a player %i ms off is offered that offset', (lag) => {
    boot(veteran());
    click('settings', 'calibrate');
    tap(lag);
    click('use');
    expect(at()).toBe('settings');
    expect(Math.abs(stored().settings.offsetMs - lag)).toBeLessThanOrEqual(1);
  });
  it('can be cleared again', () => {
    boot(veteran({ settings: { ...newSave().settings, offsetMs: 90 } }));
    click('settings', 'calibrate');
    tap(30);
    click('zero');
    expect(stored().settings.offsetMs).toBe(0);
  });
  it('scattered taps change nothing', () => {
    boot(veteran());
    click('settings', 'calibrate');
    wait(900);
    for (let i = 0; i < 12; i++) {
      key('Space');
      wait(700 + (i % 2 ? 310 : -310));
    }
    expect(text()).toMatch(/too scattered/);
    expect(find('use')).toBeNull();
    click('again');
    expect(find('tap')!.hidden).toBe(false);
  });
});

describe('profile', () => {
  it('saves the name and the sash', () => {
    boot(veteran());
    click('profile');
    const box = document.querySelector<HTMLInputElement>('input[type="text"]')!;
    box.value = 'Ink Fox';
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.dispatchEvent(new Event('change', { bubbles: true }));
    click('sash-moss');
    expect(stored().profile).toMatchObject({ name: 'Ink Fox', sash: 'moss' });
    boot();
    expect(app.sceneOptions().sash).toBe('#4d6b2c');
  });
  it('locked colors say what opens them, and medals do', () => {
    boot(veteran());
    click('profile');
    expect(find('sash-night')!.disabled).toBe(true);
    const run = { score: 9000, medal: 'mirror' as const, combo: 60, perfect: 80, damage: 0 };
    boot(veteran({ archive: { '2026-12-12': run } }));
    click('profile', 'sash-night', 'blade-mirror');
    expect(stored().profile).toMatchObject({ sash: 'night', blade: 'mirror' });
  });
});

describe('stats', () => {
  it('shows an empty record without breaking', () => {
    boot(veteran());
    click('stats');
    expect(text()).toContain('0 of 20 stages');
    expect(text()).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('shows what has been done', () => {
    boot(veteran({
      totals: { rounds: 9, perfect: 75, good: 20, late: 5, miss: 0, counters: 40, bestScore: 8240, bestCombo: 37 },
      daily: { '2026-12-30': { tries: 1, best: { score: 8240, medal: 'gold', combo: 37, perfect: 70, damage: 0 } } },
      campaign: { 1: { medal: 'silver', score: 6000 } },
      history: [{ at: '2026-12-30T10:00:00Z', mode: 'daily', title: 'Day 30', score: 8240, medal: 'gold', combo: 37 }],
    }));
    click('stats');
    for (const t of ['8,240', '37', '75%', 'Day 30', '1 of 20 stages']) expect(text()).toContain(t);
  });
});

describe('days', () => {
  it('a new day brings new tries', () => {
    let day = 31;
    boot(veteran({ daily: { '2026-12-31': { tries: 3, best: null } } }), () => new Date(2026, 11, day, 9));
    click('daily');
    expect(find('begin')).toBeNull();
    day = 32;
    wait(1100);
    expect(text()).toContain('Day 32');
    expect(find('begin')).not.toBeNull();
  });
  it('the archive holds only days gone by', () => {
    boot(veteran());
    click('archive');
    expect(find('day-2026-12-31')!.disabled).toBe(true);
    expect(find('day-2026-12-30')!.disabled).toBe(false);
    expect(find('earlier')!.disabled).toBe(true);
  });
  it('the archive has a kind word on the very first day', () => {
    boot(veteran(), () => new Date(2026, 11, 1, 9));
    click('archive');
    expect(text()).toMatch(/turns up here tomorrow/);
  });
});
