import type { Move } from '../core/types';

type Ctx = AudioContext;

/** Maps the audio hardware clock onto performance.now() without ever jumping. */
export class AudioClock {
  private base: number | null = null;
  private drift = 0;
  private held = 0;

  /** Feed the current audio-minus-performance offset in ms, or null when audio is off. */
  sync(offset: number | null): void {
    if (offset === null) {
      if (this.base !== null) this.held = this.drift;
      this.base = null;
      return;
    }
    if (this.base === null) this.base = offset - this.held;
    const target = offset - this.base;
    const gap = target - this.drift;
    // Audio timestamps wobble by a few ms. Follow the trend, not the wobble.
    this.drift += Math.max(-0.25, Math.min(0.25, gap * 0.02));
  }

  wall(perf: number): number {
    return perf + this.drift;
  }
}

const PENTA = [0, 2, 3, 7, 8, 12, 14, 15, 19, 20, 24];

/** Every sound is made here, in code. No audio files. */
export class AudioEngine {
  readonly clock = new AudioClock();
  private ctx: Ctx | null = null;
  private sfx!: GainNode;
  private music!: GainNode;
  private noiseBuf!: AudioBuffer;
  private soundOn = true;
  private musicVol = 0.6;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextBeat = 0;
  private beat = 0;
  private heat = 0;
  private chain = 0;
  private muted = false;

  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Browsers only allow sound after a press, so call this from one. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const AC = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
        if (!AC) return;
        const ctx = new AC({ latencyHint: 'interactive' });
        this.ctx = ctx;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 5;
        comp.attack.value = 0.002;
        comp.release.value = 0.12;
        comp.connect(ctx.destination);
        this.sfx = ctx.createGain();
        this.music = ctx.createGain();
        this.sfx.connect(comp);
        this.music.connect(comp);
        const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = buf.getChannelData(0);
        let s = 12345;
        for (let i = 0; i < d.length; i++) {
          s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
          d[i] = (s / 0x3fffffff) - 1;
        }
        this.noiseBuf = buf;
        this.applyVolumes();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null; // No sound on this device. The game still runs on the page clock.
    }
  }

  setVolumes(soundOn: boolean, musicVol: number): void {
    this.soundOn = soundOn;
    this.musicVol = musicVol;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    this.sfx.gain.value = this.soundOn && !this.muted ? 0.85 : 0;
    this.music.gain.value = this.muted ? 0 : this.musicVol * 0.75;
  }

  /** Call once per frame. */
  tick(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') {
      this.clock.sync(null);
      return;
    }
    const stamp = typeof ctx.getOutputTimestamp === 'function' ? ctx.getOutputTimestamp() : null;
    if (stamp?.contextTime && stamp.performanceTime) this.clock.sync(stamp.contextTime * 1000 - stamp.performanceTime);
    else this.clock.sync(ctx.currentTime * 1000 - performance.now());
  }

  private ready(): Ctx | null {
    return this.ctx && this.ctx.state === 'running' && this.soundOn ? this.ctx : null;
  }

  private tone(out: AudioNode, t: number, f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private hiss(out: AudioNode, t: number, f0: number, f1: number, dur: number, vol: number, type: BiquadFilterType, q = 1, attack = 0.002): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    src.buffer = this.noiseBuf;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, (this.beat * 0.137) % 0.5);
    src.stop(t + dur + 0.02);
  }

  /** Steel on steel, then a ring that climbs as the chain grows. */
  perfect(combo: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    const up = 2 ** ((PENTA[Math.min(PENTA.length - 1, Math.floor(combo / 4))] ?? 0) / 12);
    this.hiss(this.sfx, t, 5200, 2600, 0.055, 0.7, 'highpass');
    this.tone(this.sfx, t, 150, 48, 0.17, 0.8);
    const partials: [number, number, number][] = [[1244, 0.2, 1.1], [1251, 0.12, 0.9], [2093, 0.16, 0.8], [3322, 0.1, 0.55], [4870, 0.06, 0.35], [6630, 0.04, 0.2]];
    for (const [f, v, d] of partials) this.tone(this.sfx, t, f * up, f * up, d, v);
  }

  good(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.hiss(this.sfx, t, 3000, 1200, 0.05, 0.45, 'bandpass', 0.8);
    for (const [f, v] of [[690, 0.16], [1130, 0.12], [1790, 0.08], [2610, 0.04]] as const) this.tone(this.sfx, t, f, f * 0.985, 0.17, v, 'triangle');
    this.tone(this.sfx, t, 120, 60, 0.09, 0.4);
  }

  late(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.hiss(this.sfx, t, 2400, 500, 0.2, 0.5, 'bandpass', 3);
    this.tone(this.sfx, t, 410, 240, 0.16, 0.16, 'sawtooth');
  }

  hit(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(this.sfx, t, 130, 34, 0.36, 1);
    this.hiss(this.sfx, t, 900, 140, 0.22, 0.8, 'lowpass');
  }

  whoosh(power = 1): void {
    const ctx = this.ready();
    if (!ctx) return;
    this.hiss(this.sfx, ctx.currentTime, 700, 2600, 0.15, 0.3 * power, 'bandpass', 1.6, 0.05);
  }

  counter(kill: boolean): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.hiss(this.sfx, t, 1500, 5600, 0.13, 0.55, 'bandpass', 1.4, 0.02);
    this.hiss(this.sfx, t + 0.045, 1700, 240, 0.17, kill ? 0.9 : 0.5, 'lowpass');
    this.tone(this.sfx, t + 0.045, 190, 44, kill ? 0.3 : 0.15, kill ? 0.75 : 0.45);
  }

  finisher(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.counter(true);
    this.taiko(this.sfx, t + 0.02, 1.1, 62);
    for (const [i, f] of [311, 466, 622, 932].entries()) this.tone(this.sfx, t + 0.05 + i * 0.05, f, f, 2.2, 0.11);
  }

  /** A lamp catches again. */
  mend(): void {
    const ctx = this.ready();
    if (!ctx) return;
    for (const [i, f] of [415, 622, 830].entries()) this.tone(this.sfx, ctx.currentTime + i * 0.07, f, f * 1.01, 0.5, 0.14);
  }

  /** The warning before each hit. Low attacks sound lower, fakes sound hollow. */
  glint(kind: Move | 'fake'): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    if (kind === 'fake') this.tone(this.sfx, t, 620, 500, 0.07, 0.13, 'triangle');
    else if (kind === 'sweep') {
      this.tone(this.sfx, t, 1175, 1175, 0.13, 0.13);
      this.tone(this.sfx, t + 0.05, 880, 880, 0.14, 0.12);
    } else if (kind === 'arrow') {
      this.tone(this.sfx, t, 330, 160, 0.14, 0.2, 'triangle');
      this.tone(this.sfx, t, 2350, 2350, 0.14, 0.09);
    } else {
      this.tone(this.sfx, t, 2637, 2637, 0.16, 0.12);
      this.tone(this.sfx, t, 3951, 3951, 0.1, 0.06);
    }
  }

  ui(strong = false): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(this.sfx, t, strong ? 520 : 780, strong ? 260 : 560, 0.07, 0.24, 'triangle');
    if (strong) this.taiko(this.sfx, t, 0.6, 80);
  }

  medal(tier: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.taiko(this.sfx, t, 1, 66);
    const notes = [311, 415, 466, 622, 932].slice(0, 1 + tier);
    notes.forEach((f, i) => {
      this.tone(this.sfx, t + 0.09 + i * 0.09, f * 2, f * 2, 1.3, 0.13);
      this.tone(this.sfx, t + 0.09 + i * 0.09, f * 5.4, f * 5.4, 0.4, 0.03);
    });
  }

  tapBeat(accent: boolean): void {
    if (this.ctx?.state !== 'running') return;
    this.tone(this.sfx, this.ctx.currentTime, accent ? 1320 : 990, accent ? 1320 : 990, 0.06, 0.35, 'triangle');
  }

  private taiko(out: AudioNode, t: number, vol: number, freq: number): void {
    this.tone(out, t, freq * 2.1, freq, 0.07, vol * 0.7);
    this.tone(out, t, freq * 1.25, freq * 0.72, 0.42, vol);
    this.hiss(out, t, 900, 180, 0.05, vol * 0.4, 'lowpass');
  }

  private pluck(t: number, f: number, vol: number): void {
    this.tone(this.music, t, f, f * 0.995, 0.5, vol, 'triangle');
    this.tone(this.music, t, f * 2.01, f * 2, 0.2, vol * 0.5, 'sawtooth');
  }

  /** Drum music. `heat` from 0 to 1 sets the tempo and how busy it gets. */
  startMusic(): void {
    this.stopMusic();
    this.beat = 0;
    this.heat = 0;
    this.nextBeat = 0;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stopMusic(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  setHeat(heat: number, chain: number): void {
    this.heat = Math.max(0, Math.min(1, heat));
    this.chain = chain;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    this.applyVolumes();
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || this.musicVol <= 0) return;
    if (this.nextBeat < ctx.currentTime) this.nextBeat = ctx.currentTime + 0.05;
    while (this.nextBeat < ctx.currentTime + 0.12) {
      const bpm = 92 + 62 * this.heat;
      this.playStep(this.nextBeat, this.beat % 32);
      this.nextBeat += 60 / bpm / 4;
      this.beat++;
    }
  }

  private playStep(t: number, i: number): void {
    const h = this.heat;
    const s = i % 16;
    const deep = h < 0.35 ? [0, 10] : h < 0.7 ? [0, 6, 10] : [0, 3, 6, 10, 13];
    const mid = h < 0.35 ? [6] : h < 0.7 ? [4, 12, 14] : [2, 4, 8, 12, 14];
    if (deep.includes(s)) this.taiko(this.music, t, s === 0 ? 0.8 : 0.52, 58);
    if (mid.includes(s)) this.taiko(this.music, t, 0.3, 98);
    if (s % (h > 0.55 ? 2 : 4) === 2 % (h > 0.55 ? 2 : 4)) this.hiss(this.music, t, 5200, 4200, 0.035, 0.09 + 0.06 * h, 'highpass');
    if (i === 28 || (h > 0.5 && i === 30)) this.hiss(this.music, t, 1900, 1500, 0.04, 0.28, 'bandpass', 5);
    // A plucked line joins once a chain is going.
    const riff = [0, -1, -1, 3, -1, -1, 5, -1, 7, -1, 5, -1, 3, -1, -1, -1, 0, -1, -1, 3, -1, -1, 7, -1, 10, -1, 7, -1, 5, -1, 3, -1];
    const n = riff[i] ?? -1;
    if (n >= 0 && this.chain >= 5) this.pluck(t, 155.6 * 2 ** (n / 12) * (this.chain >= 25 ? 2 : 1), Math.min(0.17, 0.07 + this.chain * 0.003));
  }
}
