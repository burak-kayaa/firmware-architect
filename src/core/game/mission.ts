// Final mission engine (docs/MISSION_CARRINGTON.md). Pure functions of the GameState, like engine.ts.
//
// Exactness: everything that changes during the storm is piecewise constant between boundaries that
// advance() steps to explicitly: whole seconds of the phase timer (storm conditions, event rolls), event
// expiry and auto-fix ages, uplink arrivals, the end of a patch reboot, Mission Integrity reaching zero, the
// recorder running empty and the end of each phase. So the mission, like the economy, gives the same result
// for any partition of time. The mission never advances offline: a hidden page freezes the storm.

import { BASE } from '../content/base.ts';
import { perkMods, PERKS } from '../content/prestige.ts';
import { RESEARCH_BY_ID } from '../content/research.ts';
import { CATALOGUE, UPGRADE_BY_ID } from '../content/upgrades.ts';
import {
  AP_BONUS, AUTO_FIX_FDIR, AUTO_FIX_LATCHUP, AUTO_FIX_RECOVERY, BURN_DAMAGE, CALM, CONFIGURABLE, CRUISE_S, EVENT_ROLL_S,
  FAILOVER_DAMAGE, FLIGHT_EVENT_BY_ID, FLIGHT_EVENTS, GOAL_SHARE, GRADES, HERITAGE_STORM_STEP, HIT_RATE, HOT_CLOCK_SHARE,
  INTEGRITY_MAX, INTEGRITY_REGEN, MAX_FLIGHT_EVENTS, MISSION_UPGRADE_BY_ID, MISSION_UPGRADES, OTA_REBOOT_S, RETRY_EASING,
  RETRY_EASING_MAX, SAFE_S, SPACE_ENV, SPARE_COST_SHARE, SSR_DRAIN, STORM_END_DISTANCE, STORM_S, STRIKES, WAVES,
  cruiseConditions, stormConditions, waveAt, type Conditions, type FlightEventDef, type Grade,
} from '../content/mission.ts';
import { COOL_PER_STAR, S_PLUS_STARS, starAp, starTotal } from '../content/minigames.ts';
import { nextRandom } from '../rng.ts';
import {
  computeStats, costOf, evaluate, reqsMet, type Levels, type Mod, type Snapshot, type Stats, type UpgradeDef,
} from '../sim/model.ts';
import { baselineSnapshot, researchDone, statsOf } from './engine.ts';
import type { ActiveEvent, GameState, MissionHits, MissionState } from './state.ts';
import { log } from '../../i18n/log.ts';

const EPS = 1e-9;
export const FLIGHT_CATALOGUE: UpgradeDef[] = [...CATALOGUE, SPACE_ENV, ...MISSION_UPGRADES];

// ---------------------------------------------------------------------------
// Offer and state
// ---------------------------------------------------------------------------
export const missionOffered = (state: GameState): boolean => statsOf(state)['sys.complete'] >= 1;
export const inFlight = (m: MissionState | null): boolean => m !== null && (m.phase === 'cruise' || m.phase === 'storm' || m.phase === 'safe');
export const launched = (m: MissionState | null): boolean => m !== null && m.phase !== 'prep';
/** The storm is a reaction scene: it always plays at x1, whatever speed the player picked. So does a minigame. */
export const speedLocked = (state: GameState): boolean => state.mission?.phase === 'storm' || state.mission?.phase === 'safe' || (state.mission?.playing ?? null) !== null;

export function newMission(): MissionState {
  return {
    phase: 'prep', levels: {}, config: {}, base: null, clock: 0, t: 0, stormT: 0, wave: -1, goalRate: 0, heritage: 0,
    integrity: INTEGRITY_MAX, science: 0, baseline: 0, totalScience: 0, stored: 0, events: [], uplink: [], otaOutage: 0, burned: 0,
    failoverUsed: false, checkpoint: { science: 0, baseline: 0, stored: 0, burned: 0, failoverUsed: false }, safeModes: 0, manual: 0,
    sefi: 0, hits: noHits(), autoFixed: 0, cmdFixed: 0, hot: false, spent: 0, launches: 0, grade: null, ratio: 0, endingSeen: false,
    stars: {}, prep: [], playing: null,
  };
}

export const noHits = (): MissionHits => ({ total: 0, shield: 0, hard: 0, ecc: 0 });

export function acceptMission(state: GameState): boolean {
  if (state.mission || !missionOffered(state)) return false;
  state.mission = newMission();
  log(state, 'era', { k: 'mission', key: 'accepted' });
  return true;
}

// ---------------------------------------------------------------------------
// Flight configuration
// ---------------------------------------------------------------------------
export function configuredLevels(ground: Levels, config: Levels): Levels {
  const out: Levels = { ...ground };
  for (const id of CONFIGURABLE) {
    const want = config[id];
    if (want !== undefined) out[id] = Math.max(0, Math.min(ground[id] ?? 0, want));
  }
  return out;
}

/** Levels the probe flies with: frozen at launch, live from the ground before it. */
export function flightLevels(state: GameState): Levels {
  const m = state.mission;
  const base = m?.base ?? configuredLevels(state.levels, m?.config ?? {});
  return { ...base, space_env: 1, ...(m?.levels ?? {}) };
}

/** Allowed flight levels of a configurable upgrade: never above the ground, never below what other flown parts need. */
export function configBounds(state: GameState, id: string): { min: number; max: number; level: number } {
  const L = flightLevels(state);
  const max = state.levels[id] ?? 0;
  let min = 0;
  for (const d of FLIGHT_CATALOGUE) {
    const lvl = L[d.id] ?? 0;
    if (d.id === id || lvl <= 0) continue;
    for (const r of d.requires ?? []) if (r.id === id) min = Math.max(min, r.level ?? 1);
    for (const [target, reqs] of Object.entries(d.levelRequires ?? {})) {
      if (Number(target) <= lvl) for (const r of reqs) if (r.id === id) min = Math.max(min, r.level ?? 1);
    }
  }
  if (id === 'sensor_expansion') min = Math.max(min, 0);
  return { min: Math.min(min, max), max, level: L[id] ?? 0 };
}

export function setConfig(state: GameState, id: string, level: number): boolean {
  const m = state.mission;
  if (!m || m.phase !== 'prep' || !(CONFIGURABLE as readonly string[]).includes(id)) return false;
  const b = configBounds(state, id);
  const v = Math.max(b.min, Math.min(b.max, Math.round(level)));
  m.config = { ...m.config, [id]: v };
  return true;
}

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------
/** Every safe mode weakens the storm a little (never below 1 - RETRY_EASING_MAX). */
export function retryEasing(m: MissionState | null): number {
  return m ? Math.max(1 - RETRY_EASING_MAX, 1 - RETRY_EASING * m.safeModes) : 1;
}

export function stormScale(m: MissionState): number {
  return (1 + HERITAGE_STORM_STEP * m.heritage) * retryEasing(m);
}

export function conditionsOf(m: MissionState | null): Conditions {
  if (!m) return CALM;
  switch (m.phase) {
    case 'prep': return CALM;
    case 'cruise': return cruiseConditions(m.t);
    case 'storm':
    case 'safe': {
      const c = stormConditions(m.stormT, stormScale(m));
      // an attitude flown well in Mission Control keeps the radiators out of the Sun
      return c.ambientAdd > 0 ? { ...c, ambientAdd: Math.max(0, c.ambientAdd - COOL_PER_STAR * (m.stars.attitude ?? 0)) } : c;
    }
    case 'done': return { ...CALM, delay: WAVES[WAVES.length - 1].delay, distance: STORM_END_DISTANCE };
  }
}

const cache = new Map<string, { stats: Stats; snap: Snapshot }>();
function levelsKey(levels: Levels): string {
  let k = '';
  for (const d of FLIGHT_CATALOGUE) k += (levels[d.id] ?? 0) + ',';
  return k;
}

function evalFlight(state: GameState, levels: Levels, dyn: Mod[], dynKey: string): { stats: Stats; snap: Snapshot } {
  let k = levelsKey(levels) + '|';
  for (const p of PERKS) k += (state.prestige.perks[p.id] ?? 0) + ',';
  k += '|' + dynKey;
  let hit = cache.get(k);
  if (!hit) {
    const stats = computeStats(BASE, FLIGHT_CATALOGUE, levels, [...perkMods(state.prestige.perks), ...dyn]);
    hit = { stats, snap: evaluate(stats) };
    if (cache.size > 4000) cache.clear();
    cache.set(k, hit);
  }
  return hit;
}

/** The probe under the current conditions (storm, events, burned nodes, reboots). */
export function flightEval(state: GameState, levels = flightLevels(state)): { stats: Stats; snap: Snapshot } {
  const m = state.mission;
  if (!m) return evalFlight(state, levels, [], 'calm');
  const c = conditionsOf(m);
  const dyn: Mod[] = [];
  let key = '';
  if (c.flux > 0) { dyn.push({ stat: 'env.flux', op: 'set', v: c.flux }); key += `f${c.flux}`; }
  if (c.ambientAdd) { dyn.push({ stat: 'th.ambientC', op: 'add', v: c.ambientAdd }); key += `a${c.ambientAdd}`; }
  if (c.distance !== 1) { dyn.push({ stat: 'link.mult', op: 'mul', v: c.distance }); key += `d${c.distance}`; }
  if (m.burned > 0) { dyn.push({ stat: 'sys.nodes', op: 'add', v: -m.burned }); key += `b${m.burned}`; }
  if (m.otaOutage > 0 || m.phase === 'safe') { dyn.push({ stat: 'econ.outage', op: 'set', v: 1 }); key += 'o'; }
  for (const e of m.events) {
    const def = FLIGHT_EVENT_BY_ID[e.id];
    if (def) { dyn.push(...def.mods); key += `e${e.id}`; }
  }
  return evalFlight(state, levels, dyn, key || 'calm');
}

/** The probe without the storm but at the given distance: the grade's reference. */
function calmAt(state: GameState, distance: number): { stats: Stats; snap: Snapshot } {
  return distance === 1 ? flightCalm(state) : evalFlight(state, flightLevels(state), [{ stat: 'link.mult', op: 'mul', v: distance }], `d${distance}`);
}

/** The probe in calm space: no storm, no events (launch gate, configuration preview). */
export function flightCalm(state: GameState, levels = flightLevels(state)): { stats: Stats; snap: Snapshot } {
  return evalFlight(state, levels, [], 'calm');
}

/** The probe at the storm's peak (flux 1 x storm scale), without events: the configuration's storm resistance. */
export function flightPeak(state: GameState, levels = flightLevels(state)): { stats: Stats; snap: Snapshot; exposure: number; flux: number } {
  const m = state.mission;
  const heritage = m && launched(m) ? m.heritage : (state.prestige.perks.flight_heritage ?? 0);
  const flux = (1 + HERITAGE_STORM_STEP * heritage) * retryEasing(m);
  const r = evalFlight(state, levels, [{ stat: 'env.flux', op: 'set', v: flux }], `peak${flux}`);
  const s = r.stats;
  const exposure = flux * s['env.shield'] * s['rel.stormMult'] * s['rel.faultMult'] * Math.sqrt(r.snap.nodes);
  return { ...r, exposure, flux };
}

/** The probe during the safe attitude (radiators facing the Sun), without events: the thermal preview. */
export function flightAttitude(state: GameState, levels = flightLevels(state)): { stats: Stats; snap: Snapshot } {
  const w = WAVES.find((x) => x.ambient)!;
  return evalFlight(state, levels, [{ stat: 'th.ambientC', op: 'add', v: w.ambient! }], `a${w.ambient}`);
}

/** Science the probe returns per second right now (before downlink outages). */
export function scienceRate(snap: Snapshot): number {
  return snap.valuePerOp > 0 ? snap.income / snap.valuePerOp : 0;
}

/** Mission goal before launch: 20 % of the ground system's successful operations. */
export function goalRateOf(state: GameState): number {
  return state.mission && state.mission.phase !== 'prep' ? state.mission.goalRate : GOAL_SHARE * baselineSnapshot(state).successful;
}

// ---------------------------------------------------------------------------
// Mission upgrades (before launch: anything; after launch: firmware only, sent over the uplink)
// ---------------------------------------------------------------------------
export type MissionBuyError = 'unknown' | 'phase' | 'research' | 'requirements' | 'maxed' | 'frozen' | 'pending' | 'funds';

export function missionUpgradeCost(state: GameState, def: UpgradeDef): number {
  return costOf(def, state.mission?.levels[def.id] ?? 0, statsOf(state)['econ.costMult']);
}

export function missionBuyError(state: GameState, id: string): MissionBuyError | null {
  const def = MISSION_UPGRADE_BY_ID[id];
  if (!def) return 'unknown';
  const m = state.mission;
  if (!m || m.phase === 'done') return 'phase';
  if (def.research && !researchDone(state, def.research)) return 'research';
  if (!reqsMet(def, flightLevels(state))) return 'requirements';
  if ((m.levels[id] ?? 0) >= def.maxLevel) return 'maxed';
  if (launched(m) && !def.firmware) return 'frozen';
  if (m.uplink.some((u) => u.kind === 'ota' && u.id === id)) return 'pending';
  if (state.credits < missionUpgradeCost(state, def) - EPS) return 'funds';
  return null;
}

export function buyMissionUpgrade(state: GameState, id: string): MissionBuyError | null {
  const err = missionBuyError(state, id);
  if (err) return err;
  const m = state.mission!;
  const cost = missionUpgradeCost(state, MISSION_UPGRADE_BY_ID[id]);
  state.credits -= cost;
  m.spent += cost;
  if (m.phase === 'prep' || m.phase === 'safe') {
    m.levels = { ...m.levels, [id]: (m.levels[id] ?? 0) + 1 };
  } else {
    m.uplink.push({ kind: 'ota', id, eta: m.clock + conditionsOf(m).delay });
    log(state, 'info', { k: 'ota', ev: 'sent', id });
  }
  return null;
}

// ---------------------------------------------------------------------------
// Launch, spare probe, safe mode
// ---------------------------------------------------------------------------
export type LaunchError = 'phase' | 'goal';

export function launchError(state: GameState): LaunchError | null {
  const m = state.mission;
  if (!m || m.phase !== 'prep') return 'phase';
  if (flightCalm(state).snap.successful < goalRateOf(state) * (1 - 1e-9)) return 'goal';
  return null;
}

export function launch(state: GameState): LaunchError | null {
  const err = launchError(state);
  if (err) return err;
  const m = state.mission!;
  m.goalRate = goalRateOf(state);
  m.base = configuredLevels(state.levels, m.config);
  m.heritage = state.prestige.perks.flight_heritage ?? 0;
  m.phase = 'cruise';
  m.clock = 0; m.t = 0; m.stormT = 0; m.wave = -1;
  m.integrity = INTEGRITY_MAX;
  m.science = 0; m.baseline = 0; m.totalScience = 0; m.stored = 0;
  m.events = []; m.uplink = []; m.otaOutage = 0;
  m.burned = 0; m.failoverUsed = false; m.safeModes = 0; m.manual = 0; m.sefi = 0;
  m.hits = noHits(); m.autoFixed = 0; m.cmdFixed = 0; m.hot = false;
  m.stars = {}; m.prep = []; m.playing = null;
  m.checkpoint = { science: 0, baseline: 0, stored: 0, burned: 0, failoverUsed: false };
  m.launches += 1;
  log(state, 'era', { k: 'mission', key: 'launch' });
  return null;
}

export function spareCost(state: GameState): number {
  return Math.ceil((state.mission?.spent ?? 0) * SPARE_COST_SHARE);
}

export function canBuildSpare(state: GameState): boolean {
  const m = state.mission;
  return m !== null && (m.phase === 'cruise' || m.phase === 'safe') && state.credits >= spareCost(state) - EPS;
}

/** Back to preparation with a new probe: mission upgrades are kept, configuration and hardware open again. */
export function buildSpare(state: GameState): boolean {
  if (!canBuildSpare(state)) return false;
  const m = state.mission!;
  state.credits -= spareCost(state);
  // patches still on their way were paid for: the new probe gets them
  for (const u of m.uplink) if (u.kind === 'ota') m.levels = { ...m.levels, [u.id]: (m.levels[u.id] ?? 0) + 1 };
  Object.assign(m, {
    phase: 'prep', base: null, clock: 0, t: 0, stormT: 0, wave: -1, integrity: INTEGRITY_MAX, science: 0, baseline: 0,
    totalScience: 0, stored: 0, events: [], uplink: [], otaOutage: 0, burned: 0, failoverUsed: false, safeModes: 0, manual: 0,
    stars: {}, prep: [], playing: null,
    sefi: 0, hits: noHits(), autoFixed: 0, cmdFixed: 0, hot: false, checkpoint: { science: 0, baseline: 0, stored: 0, burned: 0, failoverUsed: false },
  } satisfies Partial<MissionState>);
  log(state, 'info', { k: 'mission', key: 'spare' });
  return true;
}

function enterSafeMode(state: GameState): void {
  const m = state.mission!;
  m.phase = 'safe';
  m.t = 0;
  m.safeModes += 1;
  m.events = [];
  // the probe listens to Earth in safe mode: patches in flight are installed, repair commands are void
  for (const u of m.uplink) if (u.kind === 'ota') m.levels = { ...m.levels, [u.id]: (m.levels[u.id] ?? 0) + 1 };
  m.uplink = [];
  m.otaOutage = 0;
  m.integrity = 0;
  m.hot = false;
  m.playing = null;
  log(state, 'warning', { k: 'mission', key: 'safe', v: m.safeModes });
}

/** Leave safe mode: the storm continues from the start of the phase the probe failed in. */
export function resumeFromSafe(state: GameState): boolean {
  const m = state.mission;
  if (!m || m.phase !== 'safe') return false;
  const w = WAVES[Math.max(0, m.wave)];
  m.phase = 'storm';
  m.stormT = w.start;
  m.t = 0;
  m.integrity = INTEGRITY_MAX;
  m.science = m.checkpoint.science;
  m.baseline = m.checkpoint.baseline;
  m.stored = m.checkpoint.stored;
  m.burned = m.checkpoint.burned;
  m.failoverUsed = m.checkpoint.failoverUsed;
  log(state, 'info', { k: 'mission', key: 'resume', v: Math.round((1 - retryEasing(m)) * 100) });
  return true;
}

// ---------------------------------------------------------------------------
// Commands (light delay)
// ---------------------------------------------------------------------------
export function commandPending(m: MissionState, eventId: string): boolean {
  return m.uplink.some((u) => u.kind === 'fix' && u.id === eventId);
}

/** Send a repair command for a flight event. It arrives after the current light delay. */
export function sendFix(state: GameState, eventId: string): boolean {
  const m = state.mission;
  if (!m || m.phase !== 'storm' || !m.events.some((e) => e.id === eventId) || commandPending(m, eventId)) return false;
  m.uplink.push({ kind: 'fix', id: eventId, eta: m.clock + conditionsOf(m).delay });
  m.manual += 1;
  log(state, 'info', { k: 'flight', ev: 'sent', id: eventId });
  return true;
}

/** Seconds after which the probe clears an event by itself (Infinity: it does not). */
export function autoFixAfter(stats: Stats, id: string): number {
  let t = Infinity;
  if (stats['auto.fdir'] >= 1) t = Math.min(t, AUTO_FIX_FDIR);
  if (id === 'sel' && stats['auto.latchup'] >= 1) t = Math.min(t, AUTO_FIX_LATCHUP);
  if (stats['auto.faultRecovery'] >= 1) t = Math.min(t, AUTO_FIX_RECOVERY);
  return t;
}

/** Share of the particle hits each protection layer stops, in the order a particle meets them: shielding (flux),
 *  hardening (rad-hard process, TMR: rel.stormMult), error correction (ECC, CRC, MMU, self-healing, scrubbing:
 *  rel.faultMult x rel.scrub). `reach` is what gets through to the logic; the storm faults come from there. */
export function layerShares(stats: Stats): { shield: number; hard: number; ecc: number; reach: number } {
  const unit = (x: number | undefined) => Math.min(1, Math.max(0, x ?? 1));
  const sh = unit(stats['env.shield']), hd = unit(stats['rel.stormMult']), ec = unit((stats['rel.faultMult'] ?? 1) * (stats['rel.scrub'] ?? 1));
  return { shield: 1 - sh, hard: sh * (1 - hd), ecc: sh * hd * (1 - ec), reach: sh * hd * ec };
}

/** Share of the storm's hits the protection layers stopped so far (1 before the first hit). */
export const stoppedShare = (h: MissionHits): number => (h.total > 0 ? (h.shield + h.hard + h.ecc) / h.total : 1);

/** The probe is holding its clock down to stay within its temperature limit. */
export function overheating(snap: Snapshot): boolean {
  return snap.limitReason === 'thermal' && snap.fEffMHz < snap.fNomMHz * HOT_CLOCK_SHARE;
}

// ---------------------------------------------------------------------------
// Time integration (called by advance() while online)
// ---------------------------------------------------------------------------
export const missionRunning = (state: GameState): boolean => inFlight(state.mission);

function damageRate(m: MissionState): number {
  let d = 0;
  for (const e of m.events) d += FLIGHT_EVENT_BY_ID[e.id]?.damage ?? 0;
  return d;
}

/** Phase timer whose whole seconds drive conditions and rolls. */
const timerOf = (m: MissionState) => (m.phase === 'storm' ? m.stormT : m.t);

/** Longest step (game seconds) before the next mission boundary. */
export function missionNextStep(state: GameState): number {
  const m = state.mission!;
  const timer = timerOf(m);
  let step = Math.floor(timer + EPS) + 1 - timer;
  if (m.phase === 'cruise') step = Math.min(step, CRUISE_S - m.t);
  if (m.phase === 'safe') return Math.max(0, Math.min(step, SAFE_S - m.t));
  if (m.phase === 'storm') step = Math.min(step, STORM_S - m.stormT);
  for (const u of m.uplink) step = Math.min(step, u.eta - m.clock);
  if (m.otaOutage > 0) step = Math.min(step, m.otaOutage);
  if (m.phase === 'storm') {
    const { stats, snap } = flightEval(state);
    for (const e of m.events) {
      step = Math.min(step, e.remaining);
      const auto = autoFixAfter(stats, e.id);
      if (Number.isFinite(auto)) step = Math.min(step, auto - e.age);
    }
    const dmg = damageRate(m);
    if (dmg > 0) step = Math.min(step, m.integrity / dmg);
    const c = conditionsOf(m);
    const rate = scienceRate(snap);
    if (c.downlink >= 1 && m.stored > 0 && rate > 0) step = Math.min(step, m.stored / (SSR_DRAIN * rate));
  }
  return Math.max(0, step);
}

export function missionIntegrate(state: GameState, step: number): void {
  const m = state.mission!;
  if (step <= 0) return;
  if (m.phase === 'cruise' || m.phase === 'storm') {
    const { stats, snap } = flightEval(state);
    const c = conditionsOf(m);
    const rate = scienceRate(snap);
    const live = rate * c.downlink * step;
    let sent = live;
    if (stats['mission.ssr'] >= 1) {
      if (c.downlink < 1) m.stored += rate * (1 - c.downlink) * step;
      else if (m.stored > 0) {
        const drain = Math.min(m.stored, SSR_DRAIN * rate * step);
        m.stored -= drain;
        sent += drain;
      }
    }
    m.totalScience += sent;
    if (m.phase === 'storm') {
      m.science += sent;
      m.baseline += scienceRate(calmAt(state, c.distance).snap) * step;
      const dmg = damageRate(m);
      m.integrity = dmg > 0 ? Math.max(0, m.integrity - dmg * step) : Math.min(INTEGRITY_MAX, m.integrity + INTEGRITY_REGEN * step);
      if (c.flux > 0) {
        const raw = HIT_RATE * c.flux * Math.sqrt(snap.nodes) * step;
        const sh = layerShares(stats);
        m.hits = { total: m.hits.total + raw, shield: m.hits.shield + raw * sh.shield, hard: m.hits.hard + raw * sh.hard, ecc: m.hits.ecc + raw * sh.ecc };
      }
      for (const e of m.events) { e.remaining -= step; e.age += step; }
      m.stormT += step;
    }
  }
  if (m.phase !== 'storm') m.t += step;
  m.clock += step;
  m.otaOutage = Math.max(0, m.otaOutage - step);
}

export function missionBoundaries(state: GameState): void {
  const m = state.mission!;
  // ---- uplink arrivals ----
  if (m.uplink.length) {
    const due = m.uplink.filter((u) => u.eta <= m.clock + EPS);
    if (due.length) {
      m.uplink = m.uplink.filter((u) => u.eta > m.clock + EPS);
      for (const u of due) {
        if (u.kind === 'ota') {
          m.levels = { ...m.levels, [u.id]: (m.levels[u.id] ?? 0) + 1 };
          m.otaOutage = OTA_REBOOT_S;
          log(state, 'install', { k: 'ota', ev: 'applied', id: u.id });
        } else if (m.events.some((e) => e.id === u.id)) {
          m.events = m.events.filter((e) => e.id !== u.id);
          state.stats.eventsFixed += 1;
          m.cmdFixed += 1;
          log(state, 'info', { k: 'flight', ev: 'fixed', id: u.id });
        }
      }
    }
  }
  if (m.phase === 'storm') {
    // ---- events: expiry, burn-out, onboard repair ----
    if (m.events.length) {
      const { stats } = flightEval(state);
      const keep: ActiveEvent[] = [];
      for (const e of m.events) {
        const def = FLIGHT_EVENT_BY_ID[e.id];
        if (!def) continue;
        if (e.age >= autoFixAfter(stats, e.id) - EPS) { m.autoFixed += 1; log(state, 'auto', { k: 'flight', ev: 'autoFixed', id: e.id }); continue; }
        if (e.remaining <= EPS) {
          if (def.burns) burnNode(state);
          else log(state, 'info', { k: 'flight', ev: 'resolved', id: e.id });
          continue;
        }
        keep.push(e);
      }
      m.events = keep;
    }
    if (m.integrity <= EPS) { enterSafeMode(state); return; }
    if (m.stormT >= STORM_S - EPS) { finishMission(state); return; }
    // ---- whole storm seconds: phase changes and event rolls ----
    const whole = Math.abs(m.stormT - Math.round(m.stormT)) < 1e-7;
    if (whole) {
      const w = waveAt(m.stormT);
      if (w !== m.wave) {
        m.wave = w;
        m.checkpoint = { science: m.science, baseline: m.baseline, stored: m.stored, burned: m.burned, failoverUsed: m.failoverUsed };
        log(state, w === 0 ? 'warning' : 'event', { k: 'wave', wave: w });
      }
      const sec = Math.round(m.stormT);
      const strike = STRIKES.findIndex((x) => x.at === sec);
      if (strike >= 0) strikeEvents(state, strike);
      if (sec % EVENT_ROLL_S === 0) rollFlightEvents(state);
      const hot = overheating(flightEval(state).snap);
      if (hot !== m.hot) {
        m.hot = hot;
        const snap = flightEval(state).snap;
        log(state, hot ? 'warning' : 'info', { k: 'mission', key: hot ? 'hot' : 'cool', v: Math.round((snap.fEffMHz / snap.fNomMHz) * 100) });
      }
    }
    return;
  }
  if (m.phase === 'cruise' && m.t >= CRUISE_S - EPS) {
    m.phase = 'storm';
    m.t = 0;
    m.stormT = 0;
    m.wave = -1;
    log(state, 'warning', { k: 'mission', key: 'storm' });
    missionBoundaries(state);       // enter the alert phase at storm second 0
    return;
  }
  if (m.phase === 'safe' && m.t >= SAFE_S - EPS) resumeFromSafe(state);
}

function burnNode(state: GameState): void {
  const m = state.mission!;
  if ((flightLevels(state).redundant_controller ?? 0) > 0 && !m.failoverUsed) {
    m.failoverUsed = true;
    m.integrity = Math.max(0, m.integrity - FAILOVER_DAMAGE);
    log(state, 'warning', { k: 'flight', ev: 'failover', id: 'sel' });
    return;
  }
  const { snap } = flightEval(state);
  if (snap.nodes > 1) m.burned += 1;
  m.integrity = Math.max(0, m.integrity - BURN_DAMAGE);
  log(state, 'warning', { k: 'flight', ev: 'burned', id: 'sel' });
}

/** Duration of a storm fault on this probe (self-healing firmware halves every fault that does not burn a node). */
function faultDuration(def: FlightEventDef, ctx: Parameters<FlightEventDef['duration']>[0]): number {
  return def.duration(ctx) * ((ctx.levels.self_healing ?? 0) > 0 && !def.burns ? 0.5 : 1);
}

/** A scripted strike: its faults start now, whatever the hardening (the event cap does not apply). */
function strikeEvents(state: GameState, index: number): void {
  const m = state.mission!;
  const levels = flightLevels(state);
  const { stats, snap } = flightEval(state, levels);
  const ctx = { snap, stats, levels };
  log(state, 'warning', { k: 'mission', key: 'strike', v: index });
  for (const id of STRIKES[index].events) {
    const def = FLIGHT_EVENT_BY_ID[id];
    if (!def || m.events.some((e) => e.id === id)) continue;
    m.events.push({ id, remaining: faultDuration(def, ctx), age: 0 });
    if (id === 'sefi') m.sefi += 1;
    log(state, 'event', { k: 'flight', ev: 'event', id });
  }
}

function rollFlightEvents(state: GameState): void {
  const m = state.mission!;
  if (m.events.length >= MAX_FLIGHT_EVENTS) return;
  const levels = flightLevels(state);
  const { stats, snap } = flightEval(state, levels);
  const ctx = { snap, stats, levels };
  for (const def of FLIGHT_EVENTS) {
    if (m.events.length >= MAX_FLIGHT_EVENTS) break;
    if (!def.waves.includes(m.wave) || m.events.some((e) => e.id === def.id)) continue;
    const h = def.hazard(ctx);
    if (!(h > 0)) continue;
    const p = 1 - Math.exp(-h * (EVENT_ROLL_S / 60));
    const [r, seed] = nextRandom(state.events.seed);
    state.events.seed = seed;
    if (r < p) {
      m.events.push({ id: def.id, remaining: faultDuration(def, ctx), age: 0 });
      if (def.id === 'sefi') m.sefi += 1;
      log(state, 'event', { k: 'flight', ev: 'event', id: def.id });
    }
  }
}

// ---------------------------------------------------------------------------
// The end
// ---------------------------------------------------------------------------
export function gradeFor(ratio: number, safeModes: number): Grade {
  const byScience = Math.max(0, GRADES.findIndex((g) => ratio >= g.min - 1e-9));
  return GRADES[Math.min(GRADES.length - 1, Math.max(byScience, safeModes))].grade;
}

/** Science returned so far as a share of what the same probe returns in calm space (the grade). */
export const scienceRatio = (m: MissionState): number => (m.baseline > 0 ? m.science / m.baseline : 1);

function finishMission(state: GameState): void {
  const m = state.mission!;
  // the recorder plays back what it still holds once the storm is over
  m.science += m.stored;
  m.totalScience += m.stored;
  m.stored = 0;
  m.ratio = Math.min(1, scienceRatio(m));
  m.grade = gradeFor(m.ratio, m.safeModes);
  if (m.grade === 'S' && starTotal(m.stars) >= S_PLUS_STARS) m.grade = 'S+';
  m.playing = null;
  m.phase = 'done';
  m.events = [];
  m.uplink = [];
  m.otaOutage = 0;
  m.stormT = STORM_S;
  m.hot = false;
  m.endingSeen = false;
  log(state, 'era', { k: 'grade', grade: m.grade, pct: Math.round(m.ratio * 100) });
  const heritage = state.prestige.perks.flight_heritage ?? 0;
  if (heritage < 5) {
    state.prestige.perks = { ...state.prestige.perks, flight_heritage: heritage + 1 };
    log(state, 'era', { k: 'mission', key: 'heritage', v: heritage + 1 });
  }
  const ap = AP_BONUS[m.grade] + starAp(m.stars);
  state.prestige.points += ap;
  state.prestige.earned += ap;
  log(state, 'era', { k: 'mission', key: 'apBonus', v: ap });
}

/** Research and upgrades of the final mission that a research project unlocks (UI, log). */
export function missionUnlocks(researchId: string): UpgradeDef[] {
  return MISSION_UPGRADES.filter((d) => d.research === researchId);
}

export const isMissionResearch = (id: string): boolean => RESEARCH_BY_ID[id]?.era === 7;
export const upgradeName = (id: string): string => MISSION_UPGRADE_BY_ID[id]?.name ?? UPGRADE_BY_ID[id]?.name ?? id;
