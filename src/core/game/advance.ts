// Time integration. advance(state, dt) is exact for any partition of dt:
//   * income is constant between configuration changes, so credits += income * step is exact;
//   * every configuration change (event start/end, research completion, automation purchase) happens
//     on a boundary that advance() steps to explicitly;
//   * periodic checks run on a fixed game-time grid, independent of how the caller slices time.
// So 600 ticks of 0.1 s and one tick of 60 s produce the same state (tests/economy.test.ts).

import { ACHIEVEMENTS } from '../content/achievements.ts';
import { AUTO_FIX_AFTER, EVENT_CHECK_INTERVAL, EVENTS, MAX_ACTIVE_EVENTS } from '../content/events.ts';
import { RESEARCH, RESEARCH_BY_ID } from '../content/research.ts';
import { nextRandom } from '../rng.ts';
import type { Snapshot } from '../sim/model.ts';
import {
  baselineSnapshot, buy, completeResearch, researchAvailable, researchSlots, researchSpeed, snapshotOf, startResearch,
  statsOf, storeCandidates, updateDiscovery, type Candidate,
} from './engine.ts';
import type { GameState, OfflineReport } from './state.ts';
import { missionBoundaries, missionIntegrate, missionNextStep, missionRunning, speedLocked } from './mission.ts';
import { log } from '../../i18n/log.ts';

export const GRID = 1;                    // game seconds between periodic checks (online)
export const OFFLINE_GRID = 60;           // coarser grid while simulating offline time
export const OFFLINE_CAP_S = 8 * 3600;    // real seconds (spec §22)
export const OFFLINE_MIN_S = 10;          // shorter absences are not reported

export interface AdvanceOpts {
  offline?: boolean;          // no events, income x offline efficiency
  events?: boolean;           // default true online (tools/balance can switch them off)
  automation?: boolean;       // default true
}

interface Acc { credits: number; ops: number; effWeighted: number; time: number; autoBought: number }

export function advance(state: GameState, dt: number, opts: AdvanceOpts = {}, acc?: Acc): void {
  if (!(dt > 0)) return;
  const offline = opts.offline === true;
  const eventsOn = !offline && opts.events !== false;
  const autoOn = opts.automation !== false;
  const grid = offline ? OFFLINE_GRID : GRID;
  let remaining = dt;
  let guard = 0;
  while (remaining > 1e-9 && guard++ < 5_000_000) {
    const t = state.stats.gameTime;
    const missionOn = !offline && missionRunning(state);     // the final mission never advances offline
    const snap: Snapshot = offline ? baselineSnapshot(state) : snapshotOf(state);
    const stats = statsOf(state);

    // ---- next boundary -------------------------------------------------------
    let step = remaining;
    const toGrid = (Math.floor(t / grid + 1e-9) + 1) * grid - t;
    step = Math.min(step, toGrid);
    const autoFix = stats['auto.faultRecovery'] >= 1;
    for (const e of state.events.active) {
      step = Math.min(step, e.remaining);
      if (autoFix) step = Math.min(step, Math.max(0, AUTO_FIX_AFTER - e.age));
    }
    const rspeed = researchSpeed(state);
    for (const a of state.research.active) {
      const r = RESEARCH_BY_ID[a.id];
      if (r) step = Math.min(step, Math.max(0, (r.duration - a.progress) / rspeed));
    }
    if (missionOn) step = Math.min(step, missionNextStep(state));
    step = Math.max(step, 0);

    // ---- integrate ------------------------------------------------------------
    const eff = offline ? snap.offlineEff : 1;
    const gain = snap.income * eff * step;
    const ops = (snap.valuePerOp > 0 ? snap.income / snap.valuePerOp : 0) * eff * step;
    state.credits += gain;
    state.totalCredits += gain;
    state.allTimeCredits += gain;
    state.totalOps += ops;
    state.allTimeOps += ops;
    state.stats.gameTime += step;
    state.allTime.gameTime += step;
    const outage = state.events.active.some((e) => e.id === 'watchdog_reset');
    if (!outage) state.stats.sinceOutage += step;
    if (acc) { acc.credits += gain; acc.ops += ops; acc.effWeighted += snap.efficiency * step; acc.time += step; }

    for (const a of state.research.active) a.progress += step * rspeed;
    for (const e of state.events.active) { e.remaining -= step; e.age += step; }
    if (missionOn) missionIntegrate(state, step);
    remaining -= step;

    // ---- boundaries -----------------------------------------------------------
    for (const a of [...state.research.active]) {
      const r = RESEARCH_BY_ID[a.id];
      if (!r || a.progress >= r.duration - 1e-6) completeResearch(state, a.id);
    }
    if (state.events.active.length) {
      const still = state.events.active.filter((e) => {
        if (e.remaining <= 1e-9) { log(state, 'info', { k: 'resolved', id: e.id }); return false; }
        if (autoFix && e.age >= AUTO_FIX_AFTER - 1e-9) { log(state, 'auto', { k: 'autoFixed', id: e.id }); return false; }
        return true;
      });
      state.events.active = still;
    }
    if (missionOn) missionBoundaries(state);
    const onGrid = Math.abs(state.stats.gameTime / grid - Math.round(state.stats.gameTime / grid)) < 1e-9;
    if (onGrid) periodic(state, { offline, eventsOn, autoOn }, acc);
  }
}

/**
 * UI-loop entry point: real seconds in, game seconds out (game time = real time x speed).
 * The loop may call this at any frame rate; advance() integrates exactly between boundaries,
 * so 30, 60 or 144 FPS produce the same result.
 */
export function tick(state: GameState, realDt: number): void {
  if (!(realDt > 0) || state.settings.paused) return;   // paused: game time is frozen
  state.stats.realTime += realDt;
  state.allTime.realTime += realDt;
  advance(state, realDt * (speedLocked(state) ? 1 : state.settings.speed));
}

/** Game seconds per real second right now (the final storm always runs at x1). */
export function effectiveSpeed(state: GameState): number {
  return speedLocked(state) ? 1 : state.settings.speed;
}

function periodic(state: GameState, o: { offline: boolean; eventsOn: boolean; autoOn: boolean }, acc?: Acc): void {
  let snap = o.offline ? baselineSnapshot(state) : snapshotOf(state);
  let stats = statsOf(state);
  for (const k of updateDiscovery(state, snap, stats)) onDiscover(state, k);
  if (snap.income > state.stats.peakIncome) state.stats.peakIncome = snap.income;

  if (o.autoOn) {
    const n = runAutomation(state);
    if (acc) acc.autoBought += n;
    if (n > 0) { snap = o.offline ? baselineSnapshot(state) : snapshotOf(state); stats = statsOf(state); }
  }

  if (o.eventsOn && Math.round(state.stats.gameTime) % EVENT_CHECK_INTERVAL === 0) rollEvents(state, snap);
  checkAchievements(state, snap, stats);
}

const DISCOVERY_KEYS = new Set(['memory', 'comms', 'power', 'thermal', 'flash', 'reliability', 'membw', 'accel', 'nodes', 'automation']);

function onDiscover(state: GameState, key: string): void {
  if (DISCOVERY_KEYS.has(key)) log(state, 'unlock', { k: 'discover', key });
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------
function rollEvents(state: GameState, snap: Snapshot): void {
  if (state.events.active.length >= MAX_ACTIVE_EVENTS) return;
  const ctx = { snap, stats: statsOf(state), levels: state.levels };
  for (const def of EVENTS) {
    if (state.events.active.length >= MAX_ACTIVE_EVENTS) break;
    if (state.events.active.some((e) => e.id === def.id)) continue;
    const h = def.hazard(ctx);
    if (!(h > 0)) continue;
    const p = 1 - Math.exp(-h * (EVENT_CHECK_INTERVAL / 60));
    const [r, seed] = nextRandom(state.events.seed);
    state.events.seed = seed;
    if (r < p) {
      state.events.active.push({ id: def.id, remaining: def.duration(ctx), age: 0 });
      state.stats.eventsTotal += 1;
      if (def.id === 'watchdog_reset') state.stats.sinceOutage = 0;
      log(state, 'event', { k: 'event', id: def.id });
    }
  }
}

// ---------------------------------------------------------------------------
// Automation (spec §20): rules only act on what the player has unlocked and switched on.
// ---------------------------------------------------------------------------
export function automationPick(state: GameState): Candidate | null {
  const stats = statsOf(state);
  const s = state.settings;
  const prodOn = stats['auto.buyProd'] >= 1 && s.autoProd;
  const infraOn = stats['auto.buyInfra'] >= 1 && s.autoInfra;
  if (!prodOn && !infraOn) return null;
  const limit = state.credits * Math.min(1, Math.max(0, s.autoSpend));
  const snap = snapshotOf(state);
  const ok = storeCandidates(state).filter((c) => (c.error === null) && c.cost <= limit && c.delta > snap.income * 1e-6);
  let best: Candidate | null = null;
  const better = (c: Candidate) => !best || c.cost / c.delta < best.cost / best.delta;
  for (const c of ok) {
    if (prodOn && c.def.kind === 'production' && better(c)) best = c;
    if (infraOn && c.def.kind === 'infrastructure' && snap.binding &&
        c.after.caps[snap.binding] > c.before.caps[snap.binding] * 1.0001 && better(c)) best = c;
  }
  return best;
}

function runAutomation(state: GameState): number {
  const stats = statsOf(state);
  let n = 0;
  for (let i = 0; i < 8; i++) {
    const pick = automationPick(state);
    if (!pick) break;
    const res = buy(state, pick.def.id);
    if (!res.ok) break;
    n++;
    const lvl = state.levels[pick.def.id];
    log(state, 'auto', { k: 'autoBuy', id: pick.def.id, lvl });
  }
  if (stats['auto.research'] >= 1 && state.settings.autoResearch) {
    while (state.research.active.length < researchSlots(state)) {
      const limit = state.credits * Math.min(1, Math.max(0, state.settings.autoSpend));
      const avail = RESEARCH.filter((r) => researchAvailable(state, r) && r.cost <= limit).sort((a, b) => a.cost - b.cost);
      if (!avail.length || startResearch(state, avail[0].id)) break;
      log(state, 'auto', { k: 'autoResearch', id: avail[0].id });
    }
  }
  return n;
}

// ---------------------------------------------------------------------------
// Achievements
// ---------------------------------------------------------------------------
export function checkAchievements(state: GameState, snap = snapshotOf(state), stats = statsOf(state)): string[] {
  const got: string[] = [];
  for (const a of ACHIEVEMENTS) {
    if (state.achievements[a.id] !== undefined) continue;
    if (a.check(state, snap, stats)) {
      state.achievements[a.id] = state.allTime.gameTime;
      got.push(a.id);
      log(state, 'achievement', { k: 'achievement', id: a.id });
    }
  }
  return got;
}

// ---------------------------------------------------------------------------
// Offline progress (spec §22): applied once on load, never collectable twice.
// ---------------------------------------------------------------------------
export function applyOffline(state: GameState, nowMs: number): OfflineReport | null {
  const elapsedReal = (nowMs - state.time.lastSaved) / 1000;
  if (state.settings.paused) {                    // a paused system does not run while the player is away
    state.time.lastSaved = nowMs;
    return null;
  }
  if (!Number.isFinite(elapsedReal) || elapsedReal < OFFLINE_MIN_S || !state.started) {
    // clock moved backwards (negative) or a short reload: nothing to grant; never keep a future timestamp
    if (!(elapsedReal >= 0)) state.time.lastSaved = nowMs;
    return null;
  }
  const real = Math.min(elapsedReal, OFFLINE_CAP_S);
  const gameSeconds = real * state.settings.speed;
  state.events.active = [];                     // events do not persist while the system runs unattended
  const doneBefore = new Set(state.research.done);
  const acc: Acc = { credits: 0, ops: 0, effWeighted: 0, time: 0, autoBought: 0 };
  const eff = baselineSnapshot(state).offlineEff;
  advance(state, gameSeconds, { offline: true }, acc);
  state.stats.realTime += 0;                    // offline time is not play time
  const report: OfflineReport = {
    realSeconds: real,
    gameSeconds,
    cappedFrom: elapsedReal,
    credits: acc.credits,
    ops: acc.ops,
    efficiency: eff,
    avgSystemEfficiency: acc.time > 0 ? acc.effWeighted / acc.time : 1,
    researchDone: state.research.done.filter((id) => !doneBefore.has(id)),
    autoBought: acc.autoBought,
  };
  state.time.lastSaved = nowMs;
  state.pendingOffline = mergeReports(state.pendingOffline, report);
  return report;
}

function mergeReports(a: OfflineReport | null, b: OfflineReport): OfflineReport {
  if (!a) return b;
  const t = a.gameSeconds + b.gameSeconds;
  return {
    realSeconds: a.realSeconds + b.realSeconds,
    gameSeconds: t,
    cappedFrom: a.cappedFrom + b.cappedFrom,
    credits: a.credits + b.credits,
    ops: a.ops + b.ops,
    efficiency: b.efficiency,
    avgSystemEfficiency: t > 0 ? (a.avgSystemEfficiency * a.gameSeconds + b.avgSystemEfficiency * b.gameSeconds) / t : 1,
    researchDone: [...a.researchDone, ...b.researchDone],
    autoBought: a.autoBought + b.autoBought,
  };
}

export function acknowledgeOffline(state: GameState): void { state.pendingOffline = null; }
