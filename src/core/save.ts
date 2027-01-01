import type { CampaignProgress } from './campaign';
import { TRIES, isDayKey, streak, type DayKey, type Streak } from './daily';
import type { Mode } from './modes';
import { MAX_SCORE, MEDAL_ORDER, betterMedal, type Tally } from './score';
import type { Press } from './sim';
import type { Action, Medal } from './types';
import type { MedalCounts } from './unlocks';

export const SAVE_VERSION = 4;
export const SAVE_KEY = 'parry-save';
export const HISTORY_MAX = 60;
export const OFFSET_MAX = 200;

export type KeyAction = Action | 'pause';
export type KeyMap = Record<KeyAction, string[]>;

export interface Settings {
  sound: boolean;
  /** 0 to 1. */
  music: number;
  keys: KeyMap;
  offsetMs: number;
  shake: boolean;
  reducedMotion: boolean;
  colorSafe: boolean;
}

export interface Run {
  score: number;
  medal: Medal;
  combo: number;
  perfect: number;
  damage: number;
}

export interface DayRecord {
  tries: number;
  best: Run | null;
}

export interface HistoryEntry {
  at: string;
  mode: Mode;
  title: string;
  score: number;
  medal: Medal;
  combo: number;
}

export interface Ghost {
  day: DayKey;
  offsetMs: number;
  presses: Press[];
}

export interface Totals {
  rounds: number;
  perfect: number;
  good: number;
  late: number;
  miss: number;
  counters: number;
  bestScore: number;
  bestCombo: number;
}

export interface Save {
  version: typeof SAVE_VERSION;
  profile: { name: string; sash: string; blade: string };
  settings: Settings;
  tutorialDone: boolean;
  daily: Record<DayKey, DayRecord>;
  archive: Record<DayKey, Run>;
  campaign: CampaignProgress;
  endless: { bestMs: number; bestScore: number; bestCombo: number };
  rush: { bosses: number; bestMs: number };
  totals: Totals;
  history: HistoryEntry[];
  ghost: Ghost | null;
}

export const DEFAULT_KEYS: KeyMap = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  low: ['ArrowDown', 'KeyS'],
  dodge: ['Space'],
  pause: ['Escape', 'KeyP'],
};

export function newSave(): Save {
  return {
    version: SAVE_VERSION,
    profile: { name: 'Wanderer', sash: 'vermilion', blade: 'plain' },
    settings: { sound: true, music: 0.6, keys: structuredClone(DEFAULT_KEYS), offsetMs: 0, shake: true, reducedMotion: false, colorSafe: false },
    tutorialDone: false,
    daily: {},
    archive: {},
    campaign: {},
    endless: { bestMs: 0, bestScore: 0, bestCombo: 0 },
    rush: { bosses: 0, bestMs: 0 },
    totals: { rounds: 0, perfect: 0, good: 0, late: 0, miss: 0, counters: 0, bestScore: 0, bestCombo: 0 },
    history: [],
    ghost: null,
  };
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Old layouts, kept so nobody loses progress.
 * v1: { version: 1, name, best, sound }
 * v2: { version: 2, profile: { name, sash }, settings: { sound, music: boolean }, days: { [day]: score } }
 */
const MIGRATIONS: Record<number, (s: Obj) => Obj> = {
  1: (s) => ({
    version: 2,
    profile: { name: s['name'], sash: 'vermilion' },
    settings: { sound: s['sound'] !== false, music: true },
    days: {},
    best: s['best'],
  }),
  2: (s) => {
    const base = newSave();
    const profile = isObj(s['profile']) ? s['profile'] : {};
    const old = isObj(s['settings']) ? s['settings'] : {};
    const days = isObj(s['days']) ? s['days'] : {};
    const daily: Obj = {};
    let best = num(s['best'], 0, 0, MAX_SCORE);
    for (const [day, score] of Object.entries(days)) {
      if (!isDayKey(day)) continue;
      const v = num(score, 0, 0, MAX_SCORE);
      best = Math.max(best, v);
      daily[day] = { tries: 1, best: { score: v, medal: 'none', combo: 0, perfect: 0, damage: 0 } };
    }
    return {
      ...base,
      profile: { ...base.profile, ...profile },
      settings: { ...base.settings, sound: old['sound'] !== false, music: old['music'] === false ? 0 : 0.6 },
      daily,
      totals: { ...base.totals, bestScore: best },
      version: 3,
    };
  },
  // v4 retuned every pattern, so a ghost recorded before it would fence with thin air.
  3: (s) => ({ ...s, version: 4, ghost: null }),
};

export type LoadResult =
  | { status: 'new' | 'ok' | 'migrated'; save: Save }
  /** `save` holds whatever could still be read. */
  | { status: 'broken' | 'newer'; reason: string; save: Save };

export function parseSave(text: string | null): LoadResult {
  if (text === null) return { status: 'new', save: newSave() };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { status: 'broken', reason: 'The save is not readable.', save: newSave() };
  }
  if (!isObj(raw) || typeof raw['version'] !== 'number' || !Number.isInteger(raw['version']) || raw['version'] < 1) {
    return { status: 'broken', reason: 'The save has no version.', save: newSave() };
  }
  if (raw['version'] > SAVE_VERSION) {
    return { status: 'newer', reason: 'The save comes from a newer version of Parry.', save: clean(raw) };
  }
  let s: Obj = raw;
  const from = raw['version'];
  while (typeof s['version'] === 'number' && s['version'] < SAVE_VERSION) s = MIGRATIONS[s['version']]!(s);
  const bad = damage(s);
  if (bad) return { status: 'broken', reason: `Part of the save is damaged (${bad}).`, save: clean(s) };
  return { status: from === SAVE_VERSION ? 'ok' : 'migrated', save: clean(s) };
}

export const writeSave = (s: Save): string => JSON.stringify(s);

/** Name of the first section with the wrong shape, or null. */
function damage(s: Obj): string | null {
  for (const k of ['profile', 'settings', 'daily', 'archive', 'campaign', 'endless', 'rush', 'totals']) if (!isObj(s[k])) return k;
  return Array.isArray(s['history']) ? null : 'history';
}

function num(v: unknown, fallback: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}
const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);
const medal = (v: unknown): Medal => (MEDAL_ORDER.includes(v as Medal) ? (v as Medal) : 'none');
const obj = (v: unknown): Obj => (isObj(v) ? v : {});
const BIG = 1e9;

function run(v: unknown): Run {
  const r = obj(v);
  return {
    score: Math.round(num(r['score'], 0, 0, MAX_SCORE)),
    medal: medal(r['medal']),
    combo: Math.round(num(r['combo'], 0, 0, BIG)),
    perfect: Math.round(num(r['perfect'], 0, 0, BIG)),
    damage: Math.round(num(r['damage'], 0, 0, BIG)),
  };
}

export function cleanName(v: unknown): string {
  const s = typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim() : '';
  return [...s].slice(0, 16).join('') || 'Wanderer';
}

function cleanKeys(v: unknown): KeyMap {
  const o = obj(v);
  const out = structuredClone(DEFAULT_KEYS);
  const used = new Set<string>();
  for (const a of Object.keys(DEFAULT_KEYS) as KeyAction[]) {
    const list = o[a];
    const codes = Array.isArray(list) ? list.filter((k): k is string => typeof k === 'string' && k.length > 0 && !used.has(k)).slice(0, 3) : [];
    if (codes.length === 0) return structuredClone(DEFAULT_KEYS);
    codes.forEach((c) => used.add(c));
    out[a] = codes;
  }
  return out;
}

function cleanGhost(v: unknown): Ghost | null {
  const g = obj(v);
  if (!isDayKey(g['day']) || !Array.isArray(g['presses'])) return null;
  const presses: Press[] = [];
  for (const p of g['presses'].slice(0, 4000)) {
    const q = obj(p);
    const action = q['action'];
    if (action !== 'left' && action !== 'right' && action !== 'low' && action !== 'dodge') return null;
    if (typeof q['tick'] !== 'number' || typeof q['at'] !== 'number') return null;
    presses.push({ tick: q['tick'], at: q['at'], action });
  }
  return { day: g['day'], offsetMs: num(g['offsetMs'], 0, -OFFSET_MAX, OFFSET_MAX), presses };
}

/** Rebuild a save from anything, keeping every part that makes sense. */
export function clean(raw: Obj): Save {
  const d = newSave();
  const p = obj(raw['profile']);
  const s = obj(raw['settings']);
  const e = obj(raw['endless']);
  const r = obj(raw['rush']);
  const t = obj(raw['totals']);
  const out: Save = {
    ...d,
    profile: {
      name: cleanName(p['name']),
      sash: typeof p['sash'] === 'string' ? p['sash'] : d.profile.sash,
      blade: typeof p['blade'] === 'string' ? p['blade'] : d.profile.blade,
    },
    settings: {
      sound: bool(s['sound'], true),
      music: num(s['music'], d.settings.music, 0, 1),
      keys: cleanKeys(s['keys']),
      offsetMs: Math.round(num(s['offsetMs'], 0, -OFFSET_MAX, OFFSET_MAX)),
      shake: bool(s['shake'], true),
      reducedMotion: bool(s['reducedMotion'], false),
      colorSafe: bool(s['colorSafe'], false),
    },
    tutorialDone: bool(raw['tutorialDone'], false),
    endless: { bestMs: num(e['bestMs'], 0, 0, BIG), bestScore: num(e['bestScore'], 0, 0, MAX_SCORE), bestCombo: num(e['bestCombo'], 0, 0, BIG) },
    rush: { bosses: Math.round(num(r['bosses'], 0, 0, 4)), bestMs: num(r['bestMs'], 0, 0, BIG) },
    ghost: cleanGhost(raw['ghost']),
  };
  for (const k of Object.keys(d.totals) as (keyof Totals)[]) out.totals[k] = Math.round(num(t[k], 0, 0, k === 'bestScore' ? MAX_SCORE : BIG));
  for (const [day, v] of Object.entries(obj(raw['daily']))) {
    if (!isDayKey(day) || !isObj(v)) continue;
    out.daily[day] = { tries: Math.round(num(v['tries'], 0, 0, TRIES)), best: isObj(v['best']) ? run(v['best']) : null };
  }
  for (const [day, v] of Object.entries(obj(raw['archive']))) if (isDayKey(day) && isObj(v)) out.archive[day] = run(v);
  for (const [n, v] of Object.entries(obj(raw['campaign']))) {
    const i = Number(n);
    if (Number.isInteger(i) && i >= 1 && i <= 20 && isObj(v)) {
      out.campaign[i] = { medal: medal(v['medal']), score: Math.round(num(v['score'], 0, 0, MAX_SCORE)) };
    }
  }
  if (Array.isArray(raw['history'])) {
    const modes: Mode[] = ['daily', 'archive', 'campaign', 'endless', 'dojo', 'tutorial', 'rush'];
    for (const h of raw['history'].slice(0, HISTORY_MAX)) {
      const q = obj(h);
      if (!modes.includes(q['mode'] as Mode) || typeof q['title'] !== 'string' || typeof q['at'] !== 'string') continue;
      out.history.push({
        at: q['at'], mode: q['mode'] as Mode, title: q['title'].slice(0, 60),
        score: Math.round(num(q['score'], 0, 0, MAX_SCORE)), medal: medal(q['medal']), combo: Math.round(num(q['combo'], 0, 0, BIG)),
      });
    }
  }
  return out;
}

/** Keep the higher score and the better medal, whichever run each came from. */
export function betterRun(a: Run | null | undefined, b: Run): Run {
  if (!a) return b;
  const top = b.score > a.score ? b : a;
  return { ...top, medal: betterMedal(a.medal, b.medal), combo: Math.max(a.combo, b.combo) };
}

export function triesLeft(s: Save, day: DayKey): number {
  return TRIES - (s.daily[day]?.tries ?? 0);
}

/** Spend a try. It counts from the first step, so quitting cannot win it back. */
export function beginDaily(s: Save, day: DayKey): Save {
  if (triesLeft(s, day) <= 0) return s;
  const old = s.daily[day] ?? { tries: 0, best: null };
  return { ...s, daily: { ...s.daily, [day]: { ...old, tries: old.tries + 1 } } };
}

export interface Finished {
  mode: Mode;
  title: string;
  run: Run;
  tally: Tally;
  at: string;
  day?: DayKey;
  stage?: number;
  /** Campaign: was the stage cleared? */
  cleared?: boolean;
  bosses?: number;
  ghost?: Ghost;
}

export interface Recorded {
  save: Save;
  newBest: boolean;
}

/** Fold a finished round into the save. Bests and medals only ever go up. */
export function record(s: Save, f: Finished): Recorded {
  if (f.mode === 'dojo' || f.mode === 'tutorial') return { save: s, newBest: false };
  const t = s.totals;
  const out: Save = {
    ...s,
    totals: {
      rounds: t.rounds + 1,
      perfect: t.perfect + f.tally.perfect,
      good: t.good + f.tally.good,
      late: t.late + f.tally.late,
      miss: t.miss + f.tally.miss,
      counters: t.counters + f.tally.counters,
      bestScore: Math.max(t.bestScore, f.run.score),
      bestCombo: Math.max(t.bestCombo, f.run.combo),
    },
    history: [{ at: f.at, mode: f.mode, title: f.title, score: f.run.score, medal: f.run.medal, combo: f.run.combo }, ...s.history].slice(0, HISTORY_MAX),
  };
  let newBest = false;
  if (f.mode === 'daily' && f.day) {
    const old = s.daily[f.day] ?? { tries: 1, best: null };
    newBest = !old.best || f.run.score > old.best.score;
    out.daily = { ...s.daily, [f.day]: { ...old, best: betterRun(old.best, f.run) } };
    if (newBest && f.ghost) out.ghost = f.ghost;
  } else if (f.mode === 'archive' && f.day) {
    const old = s.archive[f.day];
    newBest = !old || f.run.score > old.score;
    out.archive = { ...s.archive, [f.day]: betterRun(old, f.run) };
  } else if (f.mode === 'campaign' && f.stage) {
    const old = s.campaign[f.stage];
    newBest = f.cleared === true && (!old || f.run.score > old.score);
    if (f.cleared) {
      out.campaign = {
        ...s.campaign,
        [f.stage]: { score: Math.max(old?.score ?? 0, f.run.score), medal: betterMedal(old?.medal ?? 'none', f.run.medal) },
      };
    }
  } else if (f.mode === 'endless') {
    newBest = f.tally.timeMs > s.endless.bestMs;
    out.endless = {
      bestMs: Math.max(s.endless.bestMs, f.tally.timeMs),
      bestScore: Math.max(s.endless.bestScore, f.run.score),
      bestCombo: Math.max(s.endless.bestCombo, f.run.combo),
    };
  } else if (f.mode === 'rush') {
    const b = f.bosses ?? 0;
    newBest = b > s.rush.bosses || (b === s.rush.bosses && b === 4 && f.tally.timeMs < s.rush.bestMs);
    out.rush = {
      bosses: Math.max(b, s.rush.bosses),
      bestMs: b === 4 ? (s.rush.bestMs > 0 && s.rush.bosses === 4 ? Math.min(s.rush.bestMs, f.tally.timeMs) : f.tally.timeMs) : s.rush.bestMs,
    };
  }
  return { save: out, newBest };
}

/** One medal per duel: the best earned for each day and each stage. */
export function medalCounts(s: Save): MedalCounts {
  const out: MedalCounts = { bronze: 0, silver: 0, gold: 0, mirror: 0 };
  const add = (m: Medal): void => {
    if (m !== 'none') out[m]++;
  };
  for (const day of new Set([...Object.keys(s.daily), ...Object.keys(s.archive)])) {
    add(betterMedal(s.daily[day]?.best?.medal ?? 'none', s.archive[day]?.medal ?? 'none'));
  }
  for (const c of Object.values(s.campaign)) add(c.medal);
  return out;
}

/** Days with at least one finished daily. */
export function dailyStreak(s: Save, today: DayKey): Streak {
  return streak(Object.keys(s.daily).filter((d) => s.daily[d]?.best), today);
}

/** Give a key to an action. Taking it from another action never leaves that one without a key. */
export function remap(keys: KeyMap, action: KeyAction, code: string): KeyMap {
  const out = structuredClone(keys);
  const was = out[action];
  for (const a of Object.keys(out) as KeyAction[]) {
    if (a === action || !out[a].includes(code)) continue;
    const rest = out[a].filter((c) => c !== code);
    out[a] = rest.length > 0 ? rest : [was[0]!];
  }
  out[action] = [code, ...was.filter((c) => c !== code && !Object.entries(out).some(([a, l]) => a !== action && l.includes(c)))].slice(0, 2);
  return out;
}

/** Turn tap-test errors (press minus beat, ms) into a setting. Null if too few or too scattered. */
export function calibrate(errors: readonly number[]): { offsetMs: number; spread: number } | null {
  if (errors.length < 6) return null;
  const sorted = [...errors].sort((a, b) => a - b);
  const cut = Math.floor(sorted.length * 0.2);
  const core = sorted.slice(cut, sorted.length - cut);
  const mean = core.reduce((a, b) => a + b, 0) / core.length;
  const spread = Math.sqrt(core.reduce((a, b) => a + (b - mean) ** 2, 0) / core.length);
  if (spread > 70) return null;
  return { offsetMs: Math.round(Math.max(-OFFSET_MAX, Math.min(OFFSET_MAX, mean))), spread: Math.round(spread) };
}
