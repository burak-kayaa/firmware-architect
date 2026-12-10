// Hidden developer mode (an easter egg: seven quick taps on the logo). Jumps to ready-made stages
// (src/core/content/dev-stages.ts, played by a bot) and grants credits, research, time and points.
// Everything here is pure on the game state; the UI wiring lives in src/app/actions.ts.

import { RESEARCH } from '../content/research.ts';
import { CRUISE_S, INTEGRITY_MAX, MISSION_ERA, MISSION_UPGRADES, WAVES } from '../content/mission.ts';
import { MINIS, PREPS } from '../content/minigames.ts';
import { log } from '../../i18n/log.ts';
import { advance } from './advance.ts';
import { completeResearch, researchAvailable, snapshotOf, statsOf, updateDiscovery } from './engine.ts';
import { prepPicks } from './control.ts';
import { acceptMission, inFlight, launch, missionBoundaries, resumeFromSafe } from './mission.ts';
import { newGame, type GameState } from './state.ts';

export const DEV_KEY = 'firmware-architect/dev';
export const DEV_KEEP_KEY = 'firmware-architect/dev-keep';   // the player's own game while they try stages
export const DEV_TAPS = 7;               // logo taps that unlock the mode
export const DEV_TAP_WINDOW_MS = 4000;   // ...within this time

export type DevStageKind = 'start' | 'mid' | 'end' | 'complete';
export interface DevStage {
  id: string;
  era: number;
  kind: DevStageKind;
  t: number;                             // game seconds the bot needed to get here (x1)
  credits: number;
  totalCredits: number;
  totalOps: number;
  levels: Record<string, number>;
  research: string[];
  eraAt: Record<string, number>;
}

/**
 * A new game state at a stage. Keeps what belongs to the player rather than to this run: settings,
 * achievements, generations and perks, lifetime stats and the log. `mission`: also accept the final mission.
 */
export function stageState(current: GameState, stage: DevStage, now: number, mission = false): GameState {
  const s = newGame(now, current.events.seed);
  Object.assign(s, {
    name: current.name,
    settings: { ...current.settings, paused: false },
    achievements: { ...current.achievements },
    prestige: structuredClone(current.prestige),
    allTime: { ...current.allTime, gameTime: current.allTime.gameTime + stage.t },
    allTimeOps: current.allTimeOps + stage.totalOps,
    allTimeCredits: current.allTimeCredits + stage.totalCredits,
    log: [...current.log],
    logSeq: current.logSeq,
    time: { created: current.time.created, lastSaved: now },
    started: true,
    credits: stage.credits,
    totalCredits: stage.totalCredits,
    totalOps: stage.totalOps,
    levels: { ...stage.levels },
  });
  s.research.done = [...stage.research];
  s.stats.gameTime = stage.t;
  s.stats.eraReachedAt = { ...stage.eraAt };
  s.stats.purchases = Object.values(stage.levels).reduce((a, b) => a + b, 0);
  const snap = snapshotOf(s);
  const stats = statsOf(s);
  s.stats.peakIncome = snap.income;
  updateDiscovery(s, snap, stats);
  if (stats['sys.complete'] >= 1) s.completedAt = stage.t;
  if (mission) acceptMission(s);
  return s;
}

/** Credits worth `seconds` of the current income (at least a small floor, so it helps on a new board). */
export function grantIncome(state: GameState, seconds: number): number {
  const gain = Math.max(snapshotOf(state).income * seconds, 100);
  state.credits += gain;
  state.totalCredits += gain;
  state.allTimeCredits += gain;
  return gain;
}

/** Finish the running research projects at once. Returns how many finished. */
export function finishActiveResearch(state: GameState): number {
  const ids = state.research.active.map((a) => a.id);
  for (const id of ids) completeResearch(state, id);
  return ids.length;
}

/** Finish every project of the eras reached so far (the mission's too once it is accepted). */
export function finishEraResearch(state: GameState): number {
  let n = finishActiveResearch(state);
  const maxEra = state.mission ? MISSION_ERA : statsOf(state)['sys.era'];
  for (let found = true; found;) {
    found = false;
    for (const r of RESEARCH) {
      if (r.era <= maxEra && researchAvailable(state, r)) { completeResearch(state, r.id); n++; found = true; }
    }
  }
  return n;
}

/** Run game time forward (online rules, no system events). Returns the credits earned. */
export function warp(state: GameState, gameSeconds: number): number {
  const before = state.credits;
  advance(state, gameSeconds, { events: false });
  return state.credits - before;
}

export function grantPoints(state: GameState, points: number): void {
  state.prestige.points += points;
  state.prestige.earned += points;
}

/** Launch the accepted mission at once: with every mission upgrade, or with just the link that reaches the goal. */
export function devLaunch(state: GameState, full: boolean): boolean {
  const m = state.mission;
  if (!m || m.phase !== 'prep') return false;
  m.levels = full ? Object.fromEntries(MISSION_UPGRADES.map((d) => [d.id, d.maxLevel])) : { deep_space_link: 1, onboard_compression: 1 };
  return launch(state) === null;
}

/** Jump the flying probe to the start of the cruise (-1) or of a storm phase; its minigame is offered again. */
export function devPhase(state: GameState, wave: number): boolean {
  const m = state.mission;
  if (!m || !inFlight(m) || wave < -1 || wave >= WAVES.length) return false;
  m.playing = null;
  m.events = [];
  m.uplink = [];
  if (m.integrity <= 0) m.integrity = INTEGRITY_MAX;
  m.t = 0;
  m.phase = wave < 0 ? 'cruise' : 'storm';
  m.stormT = wave < 0 ? 0 : WAVES[wave].start;
  m.wave = wave;
  m.checkpoint = { science: m.science, baseline: m.baseline, stored: m.stored, burned: m.burned, failoverUsed: m.failoverUsed };
  const def = MINIS.find((d) => d.phase === (wave < 0 ? 'cruise' : WAVES[wave].id));
  if (def) m.stars = Object.fromEntries(Object.entries(m.stars).filter(([id]) => id !== def.id));
  if (wave >= 0) log(state, 'event', { k: 'wave', wave });
  return true;
}

/**
 * Pass the current flight phase at once, out of safe mode too; after the last one the mission is finished and graded.
 * The skipped seconds count for nothing: the grade comes from what was really flown (all of it if nothing was).
 * `stars`: with three stars in the phase's minigame.
 */
export function devPass(state: GameState, stars: boolean): boolean {
  const m = state.mission;
  if (!m || !inFlight(m)) return false;
  if (m.phase === 'safe') resumeFromSafe(state);
  const wave = m.phase === 'cruise' ? -1 : Math.max(0, m.wave);
  if (stars) {
    const def = MINIS.find((d) => d.phase === (wave < 0 ? 'cruise' : WAVES[wave].id));
    if (def) m.stars = { ...m.stars, [def.id]: 3 };
    if (def?.id === 'prep') m.prep = PREPS.map((p) => p.id).slice(0, prepPicks(state));
  }
  m.playing = null;
  m.events = [];
  if (wave < 0) m.t = CRUISE_S; else m.stormT = WAVES[wave].end;
  missionBoundaries(state);
  return true;
}

/** Pass every phase that is left. */
export function devFinish(state: GameState): boolean {
  if (!inFlight(state.mission)) return false;
  for (let i = 0; i <= WAVES.length && inFlight(state.mission); i++) devPass(state, false);
  return true;
}

/** Counts logo taps; true on the tap that completes the sequence. */
export class TapCounter {
  private taps: number[] = [];
  tap(now: number): boolean {
    this.taps = [...this.taps.filter((x) => now - x <= DEV_TAP_WINDOW_MS), now];
    if (this.taps.length < DEV_TAPS) return false;
    this.taps = [];
    return true;
  }
}
