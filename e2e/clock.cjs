// A page clock the test drives by hand: frames, timers and dates all move only
// when window.stepBy(ms) is called, so a 90 second round takes a second or two.
exports.install = (start) => {
  const RealDate = Date;
  let now = 1000;
  let id = 1;
  const frames = new Map();
  const timers = new Map();
  performance.now = () => now;
  window.requestAnimationFrame = (f) => (frames.set(id, f), id++);
  window.cancelAnimationFrame = (i) => frames.delete(i);
  const add = (f, ms, every) => (timers.set(id, { f, at: now + Math.max(1, ms || 0), every }), id++);
  window.setTimeout = (f, ms) => add(f, ms, 0);
  window.setInterval = (f, ms) => add(f, ms, Math.max(1, ms));
  window.clearTimeout = window.clearInterval = (i) => timers.delete(i);
  window.Date = class extends RealDate {
    constructor(...a) {
      if (a.length) super(...a);
      else super(start + now);
    }
    static now() { return start + now; }
  };
  window.stepBy = (ms) => {
    const end = now + ms;
    while (now < end) {
      now += 1000 / 60;
      for (const [k, t] of [...timers]) {
        if (t.at > now || !timers.has(k)) continue;
        if (t.every) t.at = now + t.every;
        else timers.delete(k);
        t.f();
      }
      const list = [...frames.values()];
      frames.clear();
      for (const f of list) f(now);
    }
  };
};
