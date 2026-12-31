// Walks the built game like a brand new player. node e2e/ship.cjs <url> <outdir> <WxH|touch|save|real>
const { chromium } = require('playwright');
const { autoplay } = require('./bot.cjs');
const [url, out, what] = process.argv.slice(2);
const say = (...a) => console.log(`[${what}]`, ...a);
const must = (ok, msg) => {
  if (!ok) {
    process.exitCode = 1;
    say('FAIL', msg);
  }
};
(async () => {
  const b = await chromium.launch();
  const phone = !/^\d+x\d+$/.test(what) ? what === 'touch' : Number(what.split('x')[0]) < 900;
  const [w, h] = /^\d+x\d+$/.test(what) ? what.split('x').map(Number) : phone ? [390, 844] : [1280, 760];
  const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: phone, isMobile: phone });
  const p = await c.newPage();
  p.on('pageerror', (e) => must(false, `page error ${e.stack}`));
  p.on('console', (m) => m.type() === 'error' && must(false, `console ${m.text()}`));
  p.on('request', (r) => must(r.url().startsWith(url) || r.url().startsWith('data:'), `outside request ${r.url()}`));
  const tap = async (...ids) => {
    for (const id of ids) await p.locator(`[data-id="${id}"]`).last().click({ timeout: 4000 });
  };
  const at = () => p.evaluate(() => window.parry.current);
  const fits = async () => {
    const bad = await p.evaluate(() => {
      const list = [];
      const root = document.querySelector('#layers .page') ?? document.querySelector('#pages > *');
      if (root.scrollWidth > innerWidth + 1) list.push(`page is ${root.scrollWidth} wide`);
      for (const e of root.querySelectorAll('button, h1, h2, p, dd, dt, small, b, input')) {
        const r = e.getBoundingClientRect();
        if (r.width === 0 || e.closest('.scroll-x')) continue;
        if (r.left < -1 || r.right > innerWidth + 1) list.push(`${e.tagName} "${e.textContent.slice(0, 24)}" sticks out`);
        if (e.tagName === 'BUTTON' && !e.disabled && r.height < 36) list.push(`button "${e.textContent.slice(0, 24)}" only ${r.height}px tall`);
      }
      return list;
    });
    must(bad.length === 0, `${await at()}: ${bad.join('; ')}`);
  };
  const open = async () => {
    await p.goto(url);
    await p.waitForFunction(() => window.parry?.current);
  };
  await open();
  if (/^\d+x\d+$/.test(what)) {
    await fits();
    await tap('play');
    must((await at()) === 'tutorial', 'Play starts the lesson');
    await tap('skip');
    must((await at()) === 'title', 'Skip goes home');
    for (const id of ['daily', 'campaign', 'endless', 'dojo', 'archive', 'rush', 'ladder', 'versus', 'stats', 'profile', 'settings']) {
      await tap(id);
      must((await at()) === id, `${id} opens`);
      await fits();
      await tap('help');
      await fits();
      await tap('back');
      if (id === 'settings') {
        await tap('calibrate');
        await fits();
        await tap('back');
      }
      await tap('back');
      must((await at()) === 'title', `${id} leads home`);
    }
    await tap('daily', 'begin');
    await p.waitForTimeout(300);
    await tap('pause');
    await fits();
    await p.screenshot({ path: `${out}/${what}-pause.png` });
    await tap('menu');
    // Results are the fullest page. Finish a duel at once by falling.
    await tap('daily', 'begin');
    await p.waitForFunction(() => window.parry.current === 'results', null, { timeout: 20000 });
    await p.waitForTimeout(1300);
    await fits();
    await p.screenshot({ path: `${out}/${what}-results.png` });
    await tap('menu');
  } else if (what === 'touch') {
    await tap('play', 'skip', 'dojo', 'foe-sweeper');
    const cdp = await c.newCDPSession(p);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
    const acts = () => p.evaluate(() => window.parry.runner.sim.presses.map((q) => q.action));
    await touch('touchStart', [[60, 500]]);
    await touch('touchEnd', []);
    await p.waitForTimeout(400);
    must((await acts()).at(-1) === 'left', `left tap gave ${await acts()}`);
    await touch('touchStart', [[330, 500]]);
    await touch('touchEnd', []);
    await p.waitForTimeout(400);
    must((await acts()).at(-1) === 'right', `right tap gave ${await acts()}`);
    await touch('touchStart', [[60, 500]]);
    await touch('touchStart', [[60, 500], [330, 500]]);
    await touch('touchEnd', []);
    await p.waitForTimeout(400);
    must((await acts()).at(-1) === 'dodge', `two thumbs gave ${await acts()}`);
    // Swipe down as each low attack arrives.
    for (let i = 0; i < 3; i++) {
      await p.waitForFunction(() => {
        const s = window.parry.runner.sim;
        return s.live(s.time, 30).length > 0;
      }, null, { polling: 'raf', timeout: 15000 });
      await touch('touchStart', [[200, 400]]);
      await touch('touchMove', [[202, 440]]);
      await touch('touchEnd', []);
      await p.waitForTimeout(300);
    }
    const t = await p.evaluate(() => window.parry.runner.sim.tally);
    must(t.perfect + t.good >= 2, `swipes blocked ${JSON.stringify(t)}`);
    say('swipes', t.perfect, 'perfect', t.good, 'good', t.miss, 'missed');
    must((await p.evaluate(() => [scrollX, scrollY, visualViewport.scale].join())) === '0,0,1', 'page moved under the thumbs');
    await tap('leave');
  } else if (what === 'save') {
    await tap('play', 'skip', 'settings', 'key-left');
    await p.keyboard.press('j');
    await tap('color', 'motion', 'back', 'profile');
    await p.fill('input[type="text"]', 'Ink Fox');
    await tap('sash-moss', 'back');
    await p.reload();
    await p.waitForFunction(() => window.parry?.current === 'title');
    const s = await p.evaluate(() => window.parry.save);
    must(s.profile.name === 'Ink Fox' && s.profile.sash === 'moss' && s.settings.keys.left[0] === 'KeyJ' && s.settings.colorSafe && s.tutorialDone, `reload kept ${JSON.stringify([s.profile, s.settings])}`);
    await tap('endless', 'begin');
    await p.evaluate(autoplay, {});
    await p.waitForTimeout(6000);
    await p.screenshot({ path: `${out}/colorsafe-calm.png` });
    await p.evaluate(() => window.stopBot());
    await p.keyboard.press('Escape');
    await tap('menu', 'settings', 'reset', 'confirm-yes');
    must((await p.evaluate(() => window.parry.save.profile.name)) === 'Wanderer', 'reset clears');
    await p.evaluate(() => localStorage.setItem('parry-save', '{"version":3,"daily":7}'));
    await p.reload();
    await p.waitForFunction(() => window.parry?.current === 'broken');
    await p.screenshot({ path: `${out}/broken.png` });
    await tap('repair');
    must((await at()) === 'title', 'repair leads home');
  } else {
    // One whole duel in real time.
    await tap('play', 'skip', 'daily', 'begin');
    await p.evaluate(autoplay, {});
    await p.waitForFunction(() => window.parry.current === 'results', null, { timeout: 110000 });
    await p.waitForTimeout(1500);
    say(await p.textContent('.label'), await p.textContent('.score'), await p.evaluate(() => JSON.stringify(window.parry.save.totals)));
    await p.screenshot({ path: `${out}/real-results.png` });
  }
  await b.close();
  say(process.exitCode ? 'problems above' : 'ok');
})().catch((e) => {
  console.log(`[${what}] CRASH ${e.message}`);
  process.exit(1);
});
