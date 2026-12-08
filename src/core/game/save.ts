// Save system (spec §27): versioned JSON in localStorage, migration chain, validation and repair,
// export/import strings, and a last-known-good backup. Everything here is pure or takes a KV store,
// so it is unit-testable without a browser.

import { UPGRADE_BY_ID } from '../content/upgrades.ts';
import { RESEARCH_BY_ID } from '../content/research.ts';
import { EVENT_BY_ID } from '../content/events.ts';
import { ACHIEVEMENT_BY_ID, BOARD_COLORS } from '../content/achievements.ts';
import { PERK_BY_ID } from '../content/prestige.ts';
import {
  SAVE_VERSION, SPEEDS, defaultSettings, newGame,
  type GameState, type LogEntry, type LogKind, type OfflineReport, type Settings,
} from './state.ts';

export const SAVE_KEY = 'firmware-architect/save';
export const BACKUP_KEY = 'firmware-architect/backup';
export const CORRUPT_KEY = 'firmware-architect/corrupt';
export const EXPORT_PREFIX = 'FA1:';

/** The subset of the Web Storage API the save system needs (tests pass a Map-backed fake). */
export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type SaveError =
  | 'empty'          // nothing stored
  | 'syntax'         // not JSON / not a valid export string
  | 'shape'          // JSON, but not a save game
  | 'future'         // written by a newer version of the game
  | 'migration';     // an old save whose migration failed

export type LoadResult = { ok: true; state: GameState; repaired: string[] } | { ok: false; error: SaveError; detail?: string };

// ---------------------------------------------------------------------------
// Migrations: MIGRATIONS[n] turns a version-n save into a version-(n+1) save.
// Add one entry per format change and bump SAVE_VERSION; never edit an old entry.
// ---------------------------------------------------------------------------
export type Migration = (raw: Record<string, unknown>) => Record<string, unknown>;
export const MIGRATIONS: Record<number, Migration> = {};

export function migrate(
  raw: Record<string, unknown>, migrations: Record<number, Migration> = MIGRATIONS, target = SAVE_VERSION,
): { ok: true; raw: Record<string, unknown> } | { ok: false; error: SaveError; detail?: string } {
  let v = raw.version;
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) return { ok: false, error: 'shape', detail: 'missing version' };
  if (v > target) return { ok: false, error: 'future', detail: `save version ${v} > game version ${target}` };
  let cur = raw;
  while (v < target) {
    const m = migrations[v];
    if (!m) return { ok: false, error: 'migration', detail: `no migration from version ${v}` };
    try {
      cur = m(structuredClone(cur));
    } catch (e) {
      return { ok: false, error: 'migration', detail: `migration ${v} failed: ${(e as Error).message}` };
    }
    v += 1;
    cur.version = v;
  }
  return { ok: true, raw: cur };
}

// ---------------------------------------------------------------------------
// Validation & repair. Unknown content ids are dropped (content changes between releases),
// out-of-range numbers are clamped, missing fields take defaults. Only a structurally
// alien object is rejected. Every repair is reported so the UI can tell the player.
// ---------------------------------------------------------------------------
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

export function validate(raw: unknown): LoadResult {
  if (!isObj(raw)) return { ok: false, error: 'shape', detail: 'not an object' };
  // a save must at least look like one: a version plus credits and levels
  if (!('credits' in raw) || !isObj(raw.levels)) return { ok: false, error: 'shape', detail: 'missing credits/levels' };
  const repaired: string[] = [];
  const def = newGame(0);

  const num = (x: unknown, fallback: number, name: string, min = 0, max = Number.MAX_VALUE): number => {
    if (typeof x === 'number' && Number.isFinite(x)) {
      if (x < min) { repaired.push(`${name} below ${min}`); return min; }
      if (x > max) { repaired.push(`${name} above ${max}`); return max; }
      return x;
    }
    if (x !== undefined) repaired.push(`${name} invalid`);
    return fallback;
  };
  const strList = (x: unknown, known: (id: string) => boolean, name: string): string[] => {
    if (!Array.isArray(x)) { if (x !== undefined) repaired.push(`${name} invalid`); return []; }
    const out = [...new Set(x.filter((i): i is string => typeof i === 'string'))];
    const kept = out.filter(known);
    if (kept.length !== x.length) repaired.push(`${name}: dropped ${x.length - kept.length} unknown entr${x.length - kept.length === 1 ? 'y' : 'ies'}`);
    return kept;
  };

  const s: GameState = def;
  s.version = SAVE_VERSION;
  s.credits = num(raw.credits, 0, 'credits');
  s.totalCredits = num(raw.totalCredits, s.credits, 'totalCredits');
  s.totalOps = num(raw.totalOps, 0, 'totalOps');
  s.allTimeOps = num(raw.allTimeOps, s.totalOps, 'allTimeOps');
  s.allTimeCredits = num(raw.allTimeCredits, s.totalCredits, 'allTimeCredits');

  // levels: known ids, integer, 0..static max level
  for (const [id, lvl] of Object.entries(raw.levels as Record<string, unknown>)) {
    const u = UPGRADE_BY_ID[id];
    if (!u) { repaired.push(`unknown upgrade ${id}`); continue; }
    const n = num(lvl, 0, `level ${id}`, 0, u.maxLevel);
    const k = Math.floor(n);
    if (k !== n) repaired.push(`level ${id} not an integer`);
    if (k > 0) s.levels[id] = k;
  }

  // research
  const r = isObj(raw.research) ? raw.research : {};
  s.research.done = strList(r.done, (id) => id in RESEARCH_BY_ID, 'research.done');
  if (Array.isArray(r.active)) {
    for (const a of r.active) {
      if (!isObj(a) || typeof a.id !== 'string' || !(a.id in RESEARCH_BY_ID) || s.research.done.includes(a.id)) { repaired.push('invalid active research'); continue; }
      if (s.research.active.some((x) => x.id === a.id)) continue;
      s.research.active.push({ id: a.id, progress: num(a.progress, 0, `research ${a.id} progress`, 0, RESEARCH_BY_ID[a.id].duration) });
    }
  }

  s.discovered = Array.isArray(raw.discovered) ? [...new Set(['cpu', ...raw.discovered.filter((x): x is string => typeof x === 'string')])] : def.discovered;

  // events
  const ev = isObj(raw.events) ? raw.events : {};
  if (Array.isArray(ev.active)) {
    for (const e of ev.active) {
      if (!isObj(e) || typeof e.id !== 'string' || !(e.id in EVENT_BY_ID)) { repaired.push('invalid event'); continue; }
      if (s.events.active.some((x) => x.id === e.id)) continue;
      s.events.active.push({ id: e.id, remaining: num(e.remaining, 0, 'event remaining', 0, 3600), age: num(e.age, 0, 'event age') });
    }
  }
  s.events.seed = typeof ev.seed === 'number' && Number.isFinite(ev.seed) ? ev.seed >>> 0 : def.events.seed;

  // achievements
  if (isObj(raw.achievements)) {
    for (const [id, t] of Object.entries(raw.achievements)) {
      if (!(id in ACHIEVEMENT_BY_ID)) { repaired.push(`unknown achievement ${id}`); continue; }
      s.achievements[id] = num(t, 0, `achievement ${id}`);
    }
  }

  // stats
  const st = isObj(raw.stats) ? raw.stats : {};
  for (const k of ['gameTime', 'realTime', 'clicks', 'purchases', 'bottlenecksSolved', 'eventsFixed', 'eventsTotal', 'sinceOutage', 'peakIncome'] as const) {
    s.stats[k] = num(st[k], 0, `stats.${k}`);
  }
  if (isObj(st.eraReachedAt)) {
    for (const [e, t] of Object.entries(st.eraReachedAt)) if (/^[1-6]$/.test(e)) s.stats.eraReachedAt[e] = num(t, 0, `eraReachedAt.${e}`);
  }

  const at = isObj(raw.allTime) ? raw.allTime : {};
  s.allTime = {
    gameTime: num(at.gameTime, s.stats.gameTime, 'allTime.gameTime'),
    realTime: num(at.realTime, s.stats.realTime, 'allTime.realTime'),
    clicks: num(at.clicks, s.stats.clicks, 'allTime.clicks'),
    generations: Math.max(1, Math.floor(num(at.generations, 1, 'allTime.generations', 1))),
  };

  // prestige
  const p = isObj(raw.prestige) ? raw.prestige : {};
  s.prestige.generation = Math.max(1, Math.floor(num(p.generation, 1, 'prestige.generation', 1)));
  s.prestige.points = Math.floor(num(p.points, 0, 'prestige.points'));
  s.prestige.earned = Math.floor(num(p.earned, s.prestige.points, 'prestige.earned'));
  if (isObj(p.perks)) {
    for (const [id, l] of Object.entries(p.perks)) {
      const perk = PERK_BY_ID[id];
      if (!perk) { repaired.push(`unknown perk ${id}`); continue; }
      const k = Math.floor(num(l, 0, `perk ${id}`, 0, perk.maxLevel));
      if (k > 0) s.prestige.perks[id] = k;
    }
  }

  s.settings = validateSettings(raw.settings, repaired);

  const tm = isObj(raw.time) ? raw.time : {};
  s.time.created = num(tm.created, 0, 'time.created');
  s.time.lastSaved = num(tm.lastSaved, s.time.created, 'time.lastSaved');

  // log (cosmetic; keep what is well-formed)
  const kinds: LogKind[] = ['era', 'research', 'event', 'achievement', 'unlock', 'info', 'auto', 'warning', 'install'];
  if (Array.isArray(raw.log)) {
    s.log = raw.log.filter((l): l is LogEntry => isObj(l) && typeof l.n === 'number' && typeof l.t === 'number' &&
      typeof l.text === 'string' && kinds.includes(l.kind as LogKind)).slice(-60);
  }
  s.logSeq = Math.max(num(raw.logSeq, 0, 'logSeq'), s.log.reduce((m, l) => Math.max(m, l.n), 0));

  s.pendingOffline = validateOffline(raw.pendingOffline);
  s.completedAt = raw.completedAt === null || raw.completedAt === undefined ? null : num(raw.completedAt, 0, 'completedAt');
  s.started = raw.started === true || s.stats.purchases > 0 || s.credits > 0;
  return { ok: true, state: s, repaired };
}

function validateSettings(x: unknown, repaired: string[]): Settings {
  const d = defaultSettings();
  if (!isObj(x)) { if (x !== undefined) repaired.push('settings invalid'); return d; }
  const bool = (v: unknown, f: boolean) => (typeof v === 'boolean' ? v : f);
  const unit = (v: unknown, f: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : f);
  return {
    speed: (SPEEDS as readonly number[]).includes(x.speed as number) ? (x.speed as Settings['speed']) : d.speed,
    paused: bool(x.paused, d.paused),
    sfx: bool(x.sfx, d.sfx),
    music: bool(x.music, d.music),
    volume: unit(x.volume, d.volume),
    confirmLoss: bool(x.confirmLoss, d.confirmLoss),
    notation: x.notation === 'scientific' ? 'scientific' : 'suffix',
    reducedMotion: bool(x.reducedMotion, d.reducedMotion),
    boardColor: BOARD_COLORS.some((c) => c.id === x.boardColor) ? (x.boardColor as string) : d.boardColor,
    autoSpend: unit(x.autoSpend, d.autoSpend),
    autoProd: bool(x.autoProd, d.autoProd),
    autoInfra: bool(x.autoInfra, d.autoInfra),
    autoResearch: bool(x.autoResearch, d.autoResearch),
  };
}

function validateOffline(x: unknown): OfflineReport | null {
  if (!isObj(x)) return null;
  const f = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    realSeconds: f(x.realSeconds), gameSeconds: f(x.gameSeconds), cappedFrom: f(x.cappedFrom), credits: f(x.credits),
    ops: f(x.ops), efficiency: f(x.efficiency), avgSystemEfficiency: f(x.avgSystemEfficiency),
    researchDone: Array.isArray(x.researchDone) ? x.researchDone.filter((i): i is string => typeof i === 'string' && i in RESEARCH_BY_ID) : [],
    autoBought: f(x.autoBought),
  };
}

// ---------------------------------------------------------------------------
// Serialisation
// ---------------------------------------------------------------------------
export function serialize(state: GameState): string {
  return JSON.stringify(state);
}

export function deserialize(text: string): LoadResult {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: 'syntax' }; }
  if (!isObj(raw)) return { ok: false, error: 'shape', detail: 'not an object' };
  const m = migrate(raw);
  if (!m.ok) return m;
  return validate(m.raw);
}

/** Export string: "FA1:" + base64(UTF-8 JSON). Safe to paste into chats and notes. */
export function exportSave(state: GameState): string {
  const bytes = new TextEncoder().encode(serialize(state));
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return EXPORT_PREFIX + btoa(bin);
}

export function importSave(text: string): LoadResult {
  const t = text.trim().replace(/\s+/g, '');
  if (!t.startsWith(EXPORT_PREFIX)) {
    // also accept raw JSON (handy for debugging and for saves copied out of devtools)
    return t.startsWith('{') ? deserialize(text) : { ok: false, error: 'syntax', detail: 'not a FIRMWARE ARCHITECT save string' };
  }
  let json: string;
  try {
    const bin = atob(t.slice(EXPORT_PREFIX.length));
    json = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
  } catch {
    return { ok: false, error: 'syntax', detail: 'damaged save string' };
  }
  return deserialize(json);
}

// ---------------------------------------------------------------------------
// Storage
// ---------------------------------------------------------------------------
export type LoadOutcome =
  | { kind: 'new' }
  | { kind: 'loaded'; state: GameState; repaired: string[] }
  | { kind: 'recovered'; state: GameState; repaired: string[]; error: SaveError }   // main save was bad, backup used
  | { kind: 'corrupt'; error: SaveError };                                          // nothing usable: fresh game, raw data kept

/** Load the main save, falling back to the backup. A bad main save is kept under CORRUPT_KEY, never deleted. */
export function loadFromStorage(kv: KV): LoadOutcome {
  const main = safeGet(kv, SAVE_KEY);
  if (main === null) {
    const b = safeGet(kv, BACKUP_KEY);
    if (b !== null) {
      const rb = deserialize(b);
      if (rb.ok) return { kind: 'recovered', state: rb.state, repaired: rb.repaired, error: 'empty' };
    }
    return { kind: 'new' };
  }
  const r = deserialize(main);
  if (r.ok) {
    safeSet(kv, BACKUP_KEY, main);          // last known good copy, refreshed every session
    return { kind: 'loaded', state: r.state, repaired: r.repaired };
  }
  safeSet(kv, CORRUPT_KEY, main);
  const b = safeGet(kv, BACKUP_KEY);
  if (b !== null) {
    const rb = deserialize(b);
    if (rb.ok) return { kind: 'recovered', state: rb.state, repaired: rb.repaired, error: r.error };
  }
  return { kind: 'corrupt', error: r.error };
}

/** Write the save. Returns false if storage is unavailable or full (the game keeps running). */
export function saveToStorage(kv: KV, state: GameState, nowMs: number): boolean {
  state.time.lastSaved = nowMs;
  return safeSet(kv, SAVE_KEY, serialize(state));
}

export function writeBackup(kv: KV, state: GameState): boolean {
  return safeSet(kv, BACKUP_KEY, serialize(state));
}

export function clearSave(kv: KV): void {
  try { kv.removeItem(SAVE_KEY); kv.removeItem(BACKUP_KEY); } catch { /* storage unavailable */ }
}

function safeGet(kv: KV, k: string): string | null {
  try { return kv.getItem(k); } catch { return null; }
}
function safeSet(kv: KV, k: string, v: string): boolean {
  try { kv.setItem(k, v); return true; } catch { return false; }
}

/** In-memory KV for tests and for browsers that block localStorage. */
export function memoryKV(): KV & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => { data.set(k, v); },
    removeItem: (k) => { data.delete(k); },
  };
}
