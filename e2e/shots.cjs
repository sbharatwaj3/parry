// Screenshots of the main screens. node e2e/shots.cjs <url> <outdir> <WxH> [names]
const { chromium } = require('playwright');
const [url, out, size, only] = process.argv.slice(2);
(async () => {
  const [w, h] = size.split('x').map(Number);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: w < 700, isMobile: w < 700 });
  p.on('pageerror', (e) => console.log('PAGE ERROR', e.stack));
  p.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
  await p.goto(url);
  await p.waitForTimeout(1800);
  const want = only ? only.split(',') : null;
  const snap = async (n) => (!want || want.includes(n)) && p.screenshot({ path: `${out}/${size}-${n}.png` });
  await snap('title-first');
  await p.evaluate(() => {
    const s = structuredClone(window.parry.save);
    s.tutorialDone = true;
    const run = (score, medal, combo) => ({ score, medal, combo, perfect: 60, damage: 4 });
    s.daily = { '2026-12-28': { tries: 3, best: run(6100, 'silver', 31) }, '2026-12-29': { tries: 2, best: run(8240, 'gold', 37) }, '2026-12-30': { tries: 1, best: run(4100, 'bronze', 14) } };
    s.archive = { '2026-12-12': run(9800, 'mirror', 71) };
    for (let i = 1; i < 8; i++) s.campaign[i] = { medal: ['bronze', 'silver', 'gold'][i % 3], score: 3000 + i * 700 };
    s.totals = { rounds: 41, perfect: 1800, good: 420, late: 90, miss: 140, counters: 900, bestScore: 9800, bestCombo: 71 };
    s.history = [['daily', 'Day 29', 8240, 'gold'], ['campaign', 'Stage 7: String Song', 7900, 'gold'], ['endless', 'Endless', 5100, 'none']].map(([mode, title, score, medal]) => ({ at: '2026-12-30T10:00:00Z', mode, title, score, medal, combo: 30 }));
    window.parry.update(s);
    window.parry.home();
  });
  await p.waitForTimeout(1500);
  await snap('title');
  for (const n of ['daily', 'campaign', 'endless', 'dojo', 'archive', 'rush', 'ladder', 'versus', 'stats', 'profile', 'settings']) {
    await p.click(`[data-id="${n}"]`);
    await p.waitForTimeout(450);
    await snap(n);
    if (n === 'settings') {
      await p.click('[data-id="calibrate"]');
      await p.waitForTimeout(500);
      await snap('calibration');
      await p.click('[data-id="back"]');
    }
    await p.click('[data-id="back"]');
    await p.waitForTimeout(80);
  }
  await p.click('[data-id="help-link"]');
  await p.waitForTimeout(400);
  await snap('help');
  await b.close();
})();
