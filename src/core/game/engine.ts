// Game engine: turns a GameState into stats/snapshots and applies player actions.
// Pure functions of the state (plus memoisation). No DOM, no wall clock.

import { BASE } from '../content/base.ts';
import { EVENT_BY_ID } from '../content/events.ts';
import { PERK_BY_ID, PERKS, PRESTIGE_MIN_ERA, perkMods, prestigePointsFor } from '../content/prestige.ts';
import { RESEARCH, RESEARCH_BY_ID, type ResearchDef } from '../content/research.ts';
import { CATALOGUE, UPGRADE_BY_ID } from '../content/upgrades.ts';
import type { EncyclopediaEntry } from '../content/encyclopedia.ts';
import {
  RESOURCES, computeStats, costOf, evaluate, isRetired, maxLevelOf, modsAt, reqsFor, violations,
  type Category, type Levels, type Mod, type Resource, type Snapshot, type Stats, type UpgradeDef, type Violation,
} from '../sim/model.ts';
import { addLog, newGame, type GameState } from './state.ts';

// ---------------------------------------------------------------------------
// Stats & snapshots (memoised by configuration)
// ---------------------------------------------------------------------------
const snapCache = new Map<string, { stats: Stats; snap: Snapshot }>();
const CACHE_LIMIT = 20000;

function levelsKey(levels: Levels): string {
  let k = '';
  for (const d of CATALOGUE) k += (levels[d.id] ?? 0) + ',';
  return k;
}

function extraKey(state: GameState): string {
  let k = '|';
  for (const p of PERKS) k += (state.prestige.perks[p.id] ?? 0) + ',';
  k += '|';
  for (const e of state.events.active) k += e.id + ',';
  return k;
}

export function extraMods(state: GameState): Mod[] {
  const mods = perkMods(state.prestige.perks);
  for (const e of state.events.active) {
    const def = EVENT_BY_ID[e.id];
    if (def) mods.push(...def.mods);
  }
  return mods;
}

export function evalLevels(state: GameState, levels: Levels, extra: Mod[] = extraMods(state), xKey = extraKey(state)): { stats: Stats; snap: Snapshot } {
  const key = levelsKey(levels) + xKey;
  let hit = snapCache.get(key);
  if (!hit) {
    const stats = computeStats(BASE, CATALOGUE, levels, extra);
    hit = { stats, snap: evaluate(stats) };
    if (snapCache.size > CACHE_LIMIT) snapCache.clear();
    snapCache.set(key, hit);
  }
  return hit;
}

export const statsOf = (state: GameState): Stats => evalLevels(state, state.levels).stats;
export const snapshotOf = (state: GameState): Snapshot => evalLevels(state, state.levels).snap;

/** Snapshot without temporary events: used for offline progress (no events while away). */
export function baselineSnapshot(state: GameState): Snapshot {
  const mods = perkMods(state.prestige.perks);
  let k = '|';
  for (const p of PERKS) k += (state.prestige.perks[p.id] ?? 0) + ',';
  return evalLevels(state, state.levels, mods, k + '|').snap;
}

export function clearCaches(): void { snapCache.clear(); }

// ---------------------------------------------------------------------------
// Research
// ---------------------------------------------------------------------------
export const researchDone = (state: GameState, id: string) => state.research.done.includes(id);
const researchActive = (state: GameState, id: string) => state.research.active.some((a) => a.id === id);

export function researchAvailable(state: GameState, r: ResearchDef): boolean {
  if (researchDone(state, r.id) || researchActive(state, r.id)) return false;
  if (!(r.requires ?? []).every((id) => researchDone(state, id))) return false;
  return (r.requiresUpgrades ?? []).every((q) => (state.levels[q.id] ?? 0) >= (q.level ?? 1));
}

export function researchVisible(state: GameState, r: ResearchDef): boolean {
  const era = statsOf(state)['sys.era'];
  return researchDone(state, r.id) || researchActive(state, r.id) || researchAvailable(state, r) || r.era <= era;
}

export function researchSpeed(state: GameState): number { return statsOf(state)['rnd.speed']; }
export function researchSlots(state: GameState): number { return Math.max(1, Math.round(statsOf(state)['rnd.slots'])); }

export type ResearchError = 'unknown' | 'unavailable' | 'slots' | 'funds';

export function canStartResearch(state: GameState, id: string): ResearchError | null {
  const r = RESEARCH_BY_ID[id];
  if (!r) return 'unknown';
  if (!researchAvailable(state, r)) return 'unavailable';
  if (state.research.active.length >= researchSlots(state)) return 'slots';
  if (state.credits < r.cost - 1e-9) return 'funds';
  return null;
}

export function startResearch(state: GameState, id: string): ResearchError | null {
  const err = canStartResearch(state, id);
  if (err) return err;
  const r = RESEARCH_BY_ID[id];
  state.credits -= r.cost;
  state.research.active.push({ id, progress: 0 });
  return null;
}

export function completeResearch(state: GameState, id: string): void {
  state.research.active = state.research.active.filter((a) => a.id !== id);
  if (!state.research.done.includes(id)) state.research.done.push(id);
  const r = RESEARCH_BY_ID[id];
  const unlocked = CATALOGUE.filter((d) => d.research === id).map((d) => d.name);
  addLog(state, 'research', `Research complete: ${r?.name ?? id}${unlocked.length ? ` (unlocks ${unlocked.join(', ')})` : ''}`);
}

// ---------------------------------------------------------------------------
// Disclosure & visibility (spec §15, OD-07 hybrid)
// ---------------------------------------------------------------------------
const CATEGORY_GATE: Partial<Record<Category, string>> = {
  memory: 'memory', communication: 'comms', energy: 'power', cooling: 'thermal', automation: 'automation',
};

export const isDiscovered = (state: GameState, key: string) => state.discovered.includes(key);

/** Update discovered metrics from the current snapshot. Returns newly discovered keys. */
export function updateDiscovery(state: GameState, snap: Snapshot, stats: Stats): string[] {
  const found: string[] = [];
  const mark = (k: string) => { if (!state.discovered.includes(k)) { state.discovered.push(k); found.push(k); } };
  for (const r of RESOURCES) {
    const cap = snap.caps[r];
    if (r === 'accel') { if (stats['acc.dsp'] >= 1 || stats['acc.npu'] >= 1) mark('accel'); continue; }
    if (Number.isFinite(cap) && snap.demand / cap >= 0.5) mark(r);
  }
  if (snap.era >= 2) { mark('power'); mark('thermal'); mark('memory'); mark('comms'); mark('automation'); }
  if (snap.flashUsedKB >= 0.7 * snap.flashCapKB) mark('flash');
  if (snap.missRate + snap.faultRate > 1e-4 || snap.era >= 3) mark('reliability');
  if (snap.nodes > 1) mark('nodes');
  return found;
}

export function upgradeUnlocked(state: GameState, def: UpgradeDef): boolean {
  return !def.research || researchDone(state, def.research);
}

const teaserEras = new Map<string, number>();
/** The era an era-key upgrade opens (or its own era for other teasers, e.g. the final ASIC). */
export function teaserEra(def: UpgradeDef): number {
  let e = teaserEras.get(def.id);
  if (e === undefined) {
    e = def.era;
    for (const m of modsAt(def, 1)) if (m.stat === 'sys.era' && m.op === 'set') e = m.v;
    teaserEras.set(def.id, e);
  }
  return e;
}

export function upgradeVisible(state: GameState, def: UpgradeDef): boolean {
  if (isRetired(def, state.levels)) return false;
  const gate = CATEGORY_GATE[def.category];
  if (gate && !isDiscovered(state, gate) && (state.levels[def.id] ?? 0) === 0) return false;
  if ((state.levels[def.id] ?? 0) > 0) return true;
  const baseReqs = (def.requires ?? []).every((r) => (state.levels[r.id] ?? 0) >= (r.level ?? 1));
  if (def.teaser) {
    // Era keys are teased one era before the era they open, so the player always sees the next big goal.
    return teaserEra(def) <= statsOf(state)['sys.era'] + 1;
  }
  return baseReqs && upgradeUnlocked(state, def);
}

// ---------------------------------------------------------------------------
// Purchases & preview
// ---------------------------------------------------------------------------
export type PurchaseError = 'unknown' | 'hidden' | 'research' | 'requirements' | 'maxed' | 'funds' | `blocked:${Violation}`;

export function costFor(state: GameState, def: UpgradeDef, level = state.levels[def.id] ?? 0): number {
  return costOf(def, level, statsOf(state)['econ.costMult']);
}

export interface Preview {
  def: UpgradeDef;
  level: number;          // current level
  cost: number;
  before: Snapshot;
  after: Snapshot;
  delta: number;          // income change (credits/s)
  blocked: Violation[];   // install gates the purchase would newly violate
}

export function preview(state: GameState, id: string): Preview | null {
  const def = UPGRADE_BY_ID[id];
  if (!def) return null;
  const level = state.levels[def.id] ?? 0;
  const before = snapshotOf(state);
  const after = evalLevels(state, { ...state.levels, [id]: level + 1 }).snap;
  const nowV = violations(before);
  return {
    def, level, cost: costFor(state, def, level), before, after,
    delta: after.income - before.income,
    blocked: violations(after).filter((v) => !nowV.includes(v)),
  };
}

/** Reason a purchase is impossible right now, or null if it can be bought. */
export function purchaseError(state: GameState, id: string): PurchaseError | null {
  const def = UPGRADE_BY_ID[id];
  if (!def) return 'unknown';
  if (isRetired(def, state.levels)) return 'hidden';
  if (!upgradeUnlocked(state, def)) return 'research';
  if (!reqsFor(def, state.levels).every((r) => (state.levels[r.id] ?? 0) >= (r.level ?? 1))) return 'requirements';
  const level = state.levels[def.id] ?? 0;
  if (level >= maxLevelOf(def, statsOf(state))) return 'maxed';
  const p = preview(state, id)!;
  if (p.blocked.length) return `blocked:${p.blocked[0]}`;
  if (state.credits < p.cost - 1e-9) return 'funds';
  return null;
}

export interface PurchaseResult { ok: boolean; error?: PurchaseError; cost?: number; before?: Snapshot; after?: Snapshot }

export function buy(state: GameState, id: string): PurchaseResult {
  const err = purchaseError(state, id);
  if (err) return { ok: false, error: err };
  const def = UPGRADE_BY_ID[id];
  const before = snapshotOf(state);
  const eraBefore = before.era;
  const cost = costFor(state, def);
  state.credits -= cost;
  state.levels = { ...state.levels, [id]: (state.levels[id] ?? 0) + 1 };
  state.stats.purchases += 1;
  const after = snapshotOf(state);
  if (before.binding && after.throughput > before.throughput * 1.0001 && after.caps[before.binding] > before.caps[before.binding] * 1.0001) {
    state.stats.bottlenecksSolved += 1;
  }
  if (after.era > eraBefore) {
    state.stats.eraReachedAt[String(after.era)] = state.stats.gameTime;
    addLog(state, 'era', `Era ${after.era}: ${ERA_NAMES[after.era] ?? ''}`);
  }
  if (state.completedAt === null && statsOf(state)['sys.complete'] >= 1) {
    state.completedAt = state.stats.gameTime;
    addLog(state, 'era', 'Custom silicon taped out: the system is complete.');
  }
  updateDiscovery(state, after, statsOf(state));
  return { ok: true, cost, before, after };
}

export const ERA_NAMES: Record<number, string> = {
  1: 'Bare Metal', 2: 'Advanced Microcontroller', 3: 'Real-time Systems',
  4: 'Distributed Embedded Systems', 5: 'High-performance Embedded Computing', 6: 'Intelligent Embedded Systems',
};

// ---------------------------------------------------------------------------
// Manual operation (USER button)
// ---------------------------------------------------------------------------
export const CLICK_BASE = 1;
export const CLICK_PCT_OF_INCOME = 0.02;
export const CLICK_MAX_PER_SEC = 15;

export function clickValue(state: GameState): number {
  const snap = snapshotOf(state);
  return (CLICK_BASE + CLICK_PCT_OF_INCOME * snap.income) * statsOf(state)['econ.clickMult'];
}

/** Applies one manual operation. Rate limiting (<= 15/s real time) is the caller's job (see ClickLimiter). */
export function click(state: GameState): number {
  const v = clickValue(state);
  state.credits += v;
  state.totalCredits += v;
  state.allTimeCredits += v;
  state.totalOps += 1;
  state.allTimeOps += 1;
  state.stats.clicks += 1;
  state.allTime.clicks += 1;
  return v;
}

/** Sliding-window limiter: at most CLICK_MAX_PER_SEC accepted clicks per real second. */
export class ClickLimiter {
  private times: number[] = [];
  accept(nowMs: number): boolean {
    while (this.times.length && nowMs - this.times[0] >= 1000) this.times.shift();
    if (this.times.length >= CLICK_MAX_PER_SEC) return false;
    this.times.push(nowMs);
    return true;
  }
}

// ---------------------------------------------------------------------------
// Events: manual fix
// ---------------------------------------------------------------------------
export function fixEvent(state: GameState, id: string): boolean {
  const before = state.events.active.length;
  state.events.active = state.events.active.filter((e) => e.id !== id);
  if (state.events.active.length < before) {
    state.stats.eventsFixed += 1;
    if (id === 'watchdog_reset') state.stats.sinceOutage = 0;
    return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Prestige
// ---------------------------------------------------------------------------
export function prestigeAvailable(state: GameState): boolean {
  return snapshotOf(state).era >= PRESTIGE_MIN_ERA && prestigePointsFor(state.totalCredits) > 0;
}

export function perkCost(state: GameState, id: string): number {
  const p = PERK_BY_ID[id];
  if (!p) return Infinity;
  const l = state.prestige.perks[id] ?? 0;
  return l >= p.maxLevel ? Infinity : p.cost(l);
}

export function buyPerk(state: GameState, id: string): boolean {
  const c = perkCost(state, id);
  if (!Number.isFinite(c) || state.prestige.points < c) return false;
  state.prestige.points -= c;
  state.prestige.perks = { ...state.prestige.perks, [id]: (state.prestige.perks[id] ?? 0) + 1 };
  return true;
}

/** Rebuild on the next silicon generation: keeps perks, achievements, settings and lifetime stats. */
export function prestige(state: GameState, now: number): number {
  if (!prestigeAvailable(state)) return 0;
  const gained = prestigePointsFor(state.totalCredits);
  const carry: Partial<GameState> = {
    achievements: state.achievements,
    settings: state.settings,
    allTimeOps: state.allTimeOps,
    allTimeCredits: state.allTimeCredits,
    log: state.log,
    logSeq: state.logSeq,
    allTime: { ...state.allTime, generations: state.allTime.generations + 1 },
    prestige: {
      generation: state.prestige.generation + 1,
      points: state.prestige.points + gained,
      earned: state.prestige.earned + gained,
      perks: state.prestige.perks,
    },
    time: { created: state.time.created, lastSaved: now },
    started: true,
  };
  Object.assign(state, newGame(now, state.events.seed), carry);
  applyGenerationStart(state);
  addLog(state, 'era', `Generation ${state.prestige.generation}: the system is rebuilt on new silicon (+${gained} AP)`);
  return gained;
}

/** Free starting components and credits from perks (also used by tests). */
export function applyGenerationStart(state: GameState): void {
  const start: Levels = {};
  let credits = 0;
  for (const p of PERKS) {
    const l = state.prestige.perks[p.id] ?? 0;
    if (l <= 0) continue;
    if (p.startLevels) Object.assign(start, p.startLevels(l));
    if (p.startCredits) credits += p.startCredits(l);
  }
  state.levels = start;
  state.credits = credits;
  const snap = snapshotOf(state);
  state.stats.eraReachedAt[String(snap.era)] = 0;
  updateDiscovery(state, snap, statsOf(state));
}

// ---------------------------------------------------------------------------
// Queries used by UI and automation
// ---------------------------------------------------------------------------
export interface Candidate extends Preview { error: PurchaseError | null }

/** Every visible, not-maxed upgrade with its preview. */
export function storeCandidates(state: GameState): Candidate[] {
  const out: Candidate[] = [];
  const stats = statsOf(state);
  for (const def of CATALOGUE) {
    if (!upgradeVisible(state, def)) continue;
    const level = state.levels[def.id] ?? 0;
    if (level >= maxLevelOf(def, stats)) continue;
    const p = preview(state, def.id)!;
    out.push({ ...p, error: purchaseError(state, def.id) });
  }
  return out;
}

/** Upgrades that could be bought now or later (unlocked, requirements met, not maxed, no new gate violation). */
export function buyableCandidates(state: GameState): Candidate[] {
  return storeCandidates(state).filter((c) => c.error === null || c.error === 'funds');
}

export function allResearch(): ResearchDef[] { return RESEARCH; }

export function bindingLossIncome(snap: Snapshot): number { return snap.potential - snap.income; }

export function resourceRatio(snap: Snapshot, r: Resource): number {
  const cap = snap.caps[r];
  return Number.isFinite(cap) && cap > 0 ? snap.demand / cap : 0;
}

// ---------------------------------------------------------------------------
// Encyclopedia: an entry opens once the player has met its technology
// ---------------------------------------------------------------------------
export function entryUnlocked(state: GameState, e: EncyclopediaEntry): boolean {
  const u = e.unlock;
  if (u.always) return true;
  if (u.upgrades?.some((id) => (state.levels[id] ?? 0) > 0 || (UPGRADE_BY_ID[id] !== undefined && upgradeVisible(state, UPGRADE_BY_ID[id])))) return true;
  if (u.research?.some((id) => researchDone(state, id) || (RESEARCH_BY_ID[id] !== undefined && researchVisible(state, RESEARCH_BY_ID[id])))) return true;
  return u.discovered?.some((k) => isDiscovered(state, k)) ?? false;
}
