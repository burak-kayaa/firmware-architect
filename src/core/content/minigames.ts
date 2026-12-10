// Mission Control: the seven minigames of the final mission (docs/MISSION_CARRINGTON.md §14). Data only; the games
// are pure classes in src/core/minigames/, the mission state side is in src/core/game/control.ts.
//
// They are optional: a game that is skipped or lost changes nothing. Stars pay AP and open grade S+.

import type { WaveId } from './mission.ts';

export type MiniId = 'ascent' | 'prep' | 'bits' | 'rails' | 'attitude' | 'sequence' | 'signal';
export interface MiniDef {
  id: MiniId;
  phase: 'cruise' | WaveId;     // the mission phase it is offered in
  need: number;                 // seconds of that phase that must be left to start it
  stars: [number, number, number];   // score (0..1) for one, two and three stars
}

export const MINIS: MiniDef[] = [
  { id: 'ascent', phase: 'cruise', need: 42, stars: [0.4, 0.65, 0.88] },
  { id: 'prep', phase: 'alert', need: 5, stars: [1 / 3, 2 / 3, 1] },
  { id: 'bits', phase: 'proton', need: 36, stars: [0.4, 0.65, 0.85] },
  { id: 'rails', phase: 'latchup', need: 40, stars: [0.4, 0.65, 0.85] },
  { id: 'attitude', phase: 'attitude', need: 40, stars: [0.45, 0.65, 0.82] },
  { id: 'sequence', phase: 'cme', need: 68, stars: [0.55, 0.75, 0.93] },
  { id: 'signal', phase: 'recovery', need: 28, stars: [0.4, 0.6, 0.8] },
];
export const MINI_BY_ID = Object.fromEntries(MINIS.map((d) => [d.id, d])) as Record<MiniId, MiniDef>;

/** Preparations of the alert phase: each makes one later game easier. */
export type PrepId = 'scrub' | 'limits' | 'precool' | 'golden' | 'flush';
export const PREPS: { id: PrepId; helps: MiniId }[] = [
  { id: 'scrub', helps: 'bits' },
  { id: 'limits', helps: 'rails' },
  { id: 'precool', helps: 'attitude' },
  { id: 'golden', helps: 'sequence' },
  { id: 'flush', helps: 'signal' },
];
export const PREP_PICKS = 3;
export const PREP_PICKS_FDIR = 4;      // FDIR runs one of them by itself

export const MAX_STARS = MINIS.length * 3;
export const S_PLUS_STARS = 18;        // grade S with at least this many stars becomes S+
export const STARS_PER_AP = 3;
export const INTEGRITY_PER_STAR = 4;   // Mission Integrity a won star gives back

export const COOL_PER_STAR = 15;       // degrees the safe attitude heats less for every star of its own game

export const starsFor = (id: MiniId, score: number): number => MINI_BY_ID[id].stars.filter((x) => score >= x - 1e-9).length;
export const starTotal = (stars: Record<string, number>): number => MINIS.reduce((a, d) => a + (stars[d.id] ?? 0), 0);
export const starAp = (stars: Record<string, number>): number => Math.floor(starTotal(stars) / STARS_PER_AP);
