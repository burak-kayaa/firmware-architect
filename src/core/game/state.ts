// Game state: everything that is saved. Plain JSON-compatible data, no class instances.

import type { Levels } from '../sim/model.ts';

export const SAVE_VERSION = 1;
export const SPEEDS = [1, 3, 10] as const;
export type Speed = (typeof SPEEDS)[number];

export interface ActiveResearch { id: string; progress: number }   // progress in game seconds (speed-adjusted)
export interface ActiveEvent { id: string; remaining: number; age: number }

export type LogKind = 'era' | 'research' | 'event' | 'achievement' | 'unlock' | 'info' | 'auto' | 'warning' | 'install';
/** Structured log message: rendered in the current language at display time (`text` is the fallback). */
export type LogMsg =
  | { k: 'install' | 'autoBuy'; id: string; lvl: number }
  | { k: 'fixed' | 'resolved' | 'autoFixed' | 'event' | 'autoResearch' | 'achievement' | 'research'; id: string }
  | { k: 'discover'; key: string }
  | { k: 'era'; era: number }
  | { k: 'complete' | 'imported' | 'pause' | 'resume' }
  | { k: 'generation'; gen: number; ap: number }
  | { k: 'speed' | 'powerOn'; speed: number };
export interface LogEntry { n: number; t: number; kind: LogKind; text: string; m?: LogMsg }

export interface OfflineReport {
  realSeconds: number;      // wall-clock time away (after the 8 h cap)
  gameSeconds: number;      // simulated game time (real x speed)
  cappedFrom: number;       // real seconds before the cap was applied
  credits: number;
  ops: number;
  efficiency: number;       // offline efficiency multiplier that was applied
  avgSystemEfficiency: number;
  researchDone: string[];
  autoBought: number;
}

export interface Settings {
  speed: Speed;
  paused: boolean;          // game time frozen: no income, research, events, automation or offline progress
  sfx: boolean;
  music: boolean;
  volume: number;           // 0..1
  confirmLoss: boolean;     // ask before purchases that lower income
  notation: 'suffix' | 'scientific';
  reducedMotion: boolean;
  boardColor: string;       // cosmetic, unlocked by achievements
  autoSpend: number;        // automation spending limit: share of current credits per purchase (0..1)
  autoProd: boolean;        // user toggles (only effective when the automation upgrade is owned)
  autoInfra: boolean;
  autoResearch: boolean;
}

export interface GameStats {
  gameTime: number;         // game seconds in this generation
  realTime: number;         // real seconds played in this generation (online)
  clicks: number;
  purchases: number;
  bottlenecksSolved: number;
  eventsFixed: number;
  eventsTotal: number;
  sinceOutage: number;      // game seconds since the last watchdog reset
  eraReachedAt: Record<string, number>;   // era -> gameTime
  peakIncome: number;
}

export interface PrestigeState {
  generation: number;       // 1 = first silicon generation
  points: number;           // unspent Architecture Points
  earned: number;           // lifetime Architecture Points
  perks: Record<string, number>;
}

export interface GameState {
  version: number;
  credits: number;
  totalCredits: number;     // earned in this generation (prestige formula)
  totalOps: number;         // successful operations in this generation
  allTimeOps: number;
  allTimeCredits: number;
  levels: Levels;
  research: { done: string[]; active: ActiveResearch[] };
  discovered: string[];     // progressive disclosure: metrics/categories the player has met
  events: { active: ActiveEvent[]; seed: number };
  achievements: Record<string, number>; // id -> gameTime when unlocked (all generations)
  stats: GameStats;
  allTime: { gameTime: number; realTime: number; clicks: number; generations: number };
  prestige: PrestigeState;
  settings: Settings;
  time: { created: number; lastSaved: number };   // epoch ms (wall clock)
  log: LogEntry[];
  logSeq: number;
  pendingOffline: OfflineReport | null;
  completedAt: number | null;   // gameTime when the final upgrade was installed (this generation)
  started: boolean;             // false until the player picked a speed on the first screen
}

export function defaultSettings(): Settings {
  return {
    speed: 1, paused: false, sfx: true, music: false, volume: 0.6, confirmLoss: true, notation: 'suffix',
    reducedMotion: false, boardColor: 'green', autoSpend: 0.5, autoProd: true, autoInfra: true, autoResearch: true,
  };
}

export function newGame(now: number, seed = 0x1234abcd): GameState {
  return {
    version: SAVE_VERSION,
    credits: 0,
    totalCredits: 0,
    totalOps: 0,
    allTimeOps: 0,
    allTimeCredits: 0,
    levels: {},
    research: { done: [], active: [] },
    discovered: ['cpu'],
    events: { active: [], seed: seed >>> 0 },
    achievements: {},
    stats: {
      gameTime: 0, realTime: 0, clicks: 0, purchases: 0, bottlenecksSolved: 0, eventsFixed: 0, eventsTotal: 0,
      sinceOutage: 0, eraReachedAt: { '1': 0 }, peakIncome: 0,
    },
    allTime: { gameTime: 0, realTime: 0, clicks: 0, generations: 1 },
    prestige: { generation: 1, points: 0, earned: 0, perks: {} },
    settings: defaultSettings(),
    time: { created: now, lastSaved: now },
    log: [],
    logSeq: 0,
    pendingOffline: null,
    completedAt: null,
    started: false,
  };
}

export function addLog(state: GameState, kind: LogKind, text: string, m?: LogMsg): void {
  state.logSeq += 1;
  state.log.push(m ? { n: state.logSeq, t: state.stats.gameTime, kind, text, m } : { n: state.logSeq, t: state.stats.gameTime, kind, text });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}
