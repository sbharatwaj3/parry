// Helpers that let a browser test play for real, through key events.
// Injected into the page: reads the running sim and dispatches keydown events on time.
exports.autoplay = (opt) => {
  const o = { skill: 1, dodge: false, ...opt };
  const code = { left: 'ArrowLeft', right: 'ArrowRight', low: 'ArrowDown', dodge: 'Space' };
  const done = new Set();
  const hit = (a) => window.dispatchEvent(new KeyboardEvent('keydown', { code: code[a], bubbles: true, cancelable: true }));
  window.stopBot?.();
  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const p = window.parry;
    const r = p.runner;
    const sim = r?.sim;
    if (!sim || !p.playing?.live() || sim.over) return;
    for (const a of sim.live(sim.time, 40)) {
      if (done.has(sim.pattern.attacks.length + ':' + a.id + ':' + a.impact)) continue;
      if (a.impact - sim.time > 9) continue;
      done.add(sim.pattern.attacks.length + ':' + a.id + ':' + a.impact);
      if (Math.random() < o.skill) hit(a.need);
    }
    for (const side of ['left', 'right']) {
      const w = sim.openings[side];
      if (w && w.until - sim.time < 480 && !sim.live(sim.time, 420).some((a) => a.need === side)) hit(side);
    }
  };
  loop();
  window.stopBot = () => cancelAnimationFrame(raf);
};
