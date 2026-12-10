// Mission Control: what the minigames (src/core/minigames/) mean for the mission. Pure functions of the GameState.
// Stars are kept per flight, the best attempt counts. A win also repairs a little Mission Integrity; nothing is ever
// taken away, and no command is counted as sent by hand (the "Autonomous Flight" achievement is about repairs).

import { INTEGRITY_PER_STAR, MINIS, MINI_BY_ID, PREP_PICKS, PREP_PICKS_FDIR, PREPS, starsFor, type MiniDef, type MiniId, type PrepId } from '../content/minigames.ts';
import { CRUISE_S, INTEGRITY_MAX, WAVES } from '../content/mission.ts';
import type { MiniContext } from '../minigames/base.ts';
import { log } from '../../i18n/log.ts';
import { flightEval, flightLevels } from './mission.ts';
import type { GameState } from './state.ts';

/** The minigame of the current mission phase while there is still time to play it, with the seconds left to start. */
export function miniNow(state: GameState): { def: MiniDef; left: number } | null {
  const m = state.mission;
  if (!m || (m.phase !== 'cruise' && m.phase !== 'storm')) return null;
  const wave = m.phase === 'storm' ? WAVES[Math.max(0, m.wave)] : null;
  const def = MINIS.find((d) => d.phase === (wave ? wave.id : 'cruise'));
  if (!def) return null;
  const left = (wave ? wave.end - m.stormT : CRUISE_S - m.t) - def.need;
  return left > 0 ? { def, left } : null;
}

/** The current phase's minigame may be started: not played yet, or played with room for a better result. */
export function miniPlayable(state: GameState): MiniDef | null {
  const now = miniNow(state);
  const m = state.mission;
  if (!now || !m || m.playing !== null) return null;
  const got = m.stars[now.def.id];
  return got === undefined || (got < 3 && now.def.id !== 'prep') ? now.def : null;
}

export function startMini(state: GameState, id: MiniId): boolean {
  if (miniPlayable(state)?.id !== id) return false;
  state.mission!.playing = id;
  return true;
}

export function abortMini(state: GameState): void {
  if (state.mission) state.mission.playing = null;
}

/** End of a minigame: keep the best result. Returns the stars of this attempt, or null if none was running. */
export function finishMini(state: GameState, score: number): number | null {
  const m = state.mission;
  if (!m || !m.playing || !(m.playing in MINI_BY_ID)) return null;
  const id = m.playing as MiniId;
  m.playing = null;
  const stars = starsFor(id, score);
  const before = m.stars[id] ?? 0;
  const best = Math.max(before, stars);
  m.stars = { ...m.stars, [id]: best };
  if (best > before && m.phase === 'storm') m.integrity = Math.min(INTEGRITY_MAX, m.integrity + INTEGRITY_PER_STAR * (best - before));
  log(state, 'info', { k: 'mini', id, stars });
  return stars;
}

/** Preparations the player may send in the alert phase. */
export const prepPicks = (state: GameState): number => ((flightEval(state).stats['auto.fdir'] ?? 0) >= 1 ? PREP_PICKS_FDIR : PREP_PICKS);

/** Send the chosen preparations (the alert phase's task): a star for each of the first three. */
export function sendPreps(state: GameState, ids: readonly PrepId[]): number | null {
  const m = state.mission;
  if (!m || m.playing !== 'prep') return null;
  const valid = PREPS.map((p) => p.id).filter((id) => ids.includes(id)).slice(0, prepPicks(state));
  m.prep = valid;
  return finishMini(state, valid.length / PREP_PICKS);
}

/** What the probe's equipment and the preparations change in the games. */
export function miniContext(state: GameState): MiniContext {
  const m = state.mission;
  const { stats } = flightEval(state);
  const L = flightLevels(state);
  return {
    scrub: (L.ecc_memory ?? 0) > 0 && (L.memory_scrubbing ?? 0) > 0,
    latchup: (stats['auto.latchup'] ?? 0) >= 1,
    optical: (L.deep_space_link ?? 0) >= 3,
    fdir: (stats['auto.fdir'] ?? 0) >= 1,
    prep: (m?.prep ?? []) as PrepId[],
  };
}

/** A new puzzle for every attempt, without drawing from the dice of the storm. */
export const miniSeed = (state: GameState): number =>
  (state.events.seed ^ Math.imul(Math.floor((state.mission?.clock ?? 0) * 60) + 1, 0x9e3779b1)) >>> 0;
