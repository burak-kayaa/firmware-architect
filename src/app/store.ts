// App store: the mutable GameState plus UI state, with a tiny subscribe/notify mechanism.
// The game loop mutates the state every frame and notifies the UI a few times per second;
// user actions notify immediately. The board canvas reads the state directly every frame.

import { createContext } from 'preact';
import { useContext, useEffect, useState } from 'preact/hooks';
import type { Category } from '../core/sim/model.ts';
import type { GameState } from '../core/game/state.ts';
import type { Actions } from './actions.ts';
import type { AudioEngine } from '../audio/audio.ts';
import type { GameLoop } from './loop.ts';
import type { Feedback } from './feedback.ts';
import type { MiniId, PrepId } from '../core/content/minigames.ts';
import type { CinemaPart } from '../render/launch.ts';
import type { CardKind } from '../share/model.ts';
import type { Lesson } from '../core/minigames/lesson.ts';
import type { AnyGame } from '../core/minigames/index.ts';

export type Modal =
  | { kind: 'settings' }
  | { kind: 'achievements' }
  | { kind: 'encyclopedia'; entry?: string }
  | { kind: 'generation' }
  | { kind: 'confirm-install'; id: string }
  | { kind: 'confirm-prestige' }
  | { kind: 'confirm-reset' }
  | { kind: 'transfer' }
  | { kind: 'confirm-launch' }
  | { kind: 'confirm-spare' }
  | { kind: 'mission-offer' }
  | { kind: 'dev' }
  | { kind: 'name' }
  | { kind: 'share'; card?: CardKind };

export interface Toast { id: number; kind: 'era' | 'achievement' | 'research' | 'unlock' | 'info' | 'warning' | 'event'; title: string; text?: string; until: number }

/** A minigame on screen. Never saved: a reload hands the probe back. */
export interface MiniSession {
  id: MiniId;
  game: AnyGame | null;            // null: the preparations, a plain choice
  lesson: Lesson | null;           // how to play, until the player starts; the game clock waits
  ready: number;                   // seconds until it starts
  result: number | null;           // stars, once it is over
  repaired: number;                // Mission Integrity the result gave back
  resultLeft: number;              // seconds the result stays on screen
  picks: PrepId[];
}

export interface UiState {
  storeTab: 'upgrades' | 'research' | 'automation' | 'mission';
  /** Bench while the probe flies: the probe scene or the ground board. */
  benchView: 'probe' | 'ground';
  /** The ending sequence is on screen. */
  ending: boolean;
  storeKind: 'production' | 'infrastructure';
  /** Infrastructure filter: a category, everything, or only what lifts the current bottleneck. */
  category: Category | 'all' | 'fixes';
  mobileTab: 'system' | 'board' | 'store';
  modal: Modal | null;
  toasts: Toast[];
  hover: string | null;            // upgrade whose what-if preview is shown on the system panel
  diagnoseOpen: boolean;
  /** Research tab: eras the player opened or closed by hand; the rest follow the default (open while unfinished). */
  researchEras: Record<number, boolean>;
  lockedOut: boolean;              // another tab took over the save
  storageOk: boolean;
  notice: string | null;           // one-off load notice (recovered save, repaired fields...)
  fatal: string | null;            // the save cannot be used by this version: play is blocked, nothing is written
  lastInstall: { id: string; lvl: number; at: number } | null;   // last manual install (performance.now), for the board peek
  peekPinned: boolean;             // narrow screens: keep the board visible above the store
  devMode: boolean;                // hidden developer mode unlocked on this device (src/core/game/dev.ts)
  devKept: boolean;                // the player's own game is kept aside by the developer mode
  /** The launch sequence on screen; `out`: on its way back into the bench, the game runs again. */
  cinema: { part: CinemaPart; out: boolean } | null;
  miniSkipped: string | null;      // the minigame offer the player declined (key: miniKey in actions.ts)
}

export function defaultUi(): UiState {
  return {
    storeTab: 'upgrades', benchView: 'probe', ending: false, storeKind: 'production', category: 'all', mobileTab: 'board', modal: null, toasts: [],
    hover: null, diagnoseOpen: false, researchEras: {}, lockedOut: false, storageOk: true, notice: null, fatal: null, lastInstall: null, peekPinned: false,
    devMode: false, devKept: false, cinema: null, miniSkipped: null,
  };
}

export class GameStore {
  state: GameState;
  ui: UiState = defaultUi();
  mini: MiniSession | null = null;
  sceneOn = false;                 // the probe scene is on screen (not behind another tab)
  unfoldNext = false;              // the Launch minigame interrupted the launch sequence: its second part follows
  // wired up in main.tsx
  actions!: Actions;
  audio!: AudioEngine;
  loop!: GameLoop;
  feedback!: Feedback;
  private subs = new Set<() => void>();
  private toastSeq = 0;

  constructor(state: GameState) { this.state = state; }

  subscribe(fn: () => void): () => void {
    this.subs.add(fn);
    return () => { this.subs.delete(fn); };
  }

  notify(): void { for (const f of [...this.subs]) f(); }

  setUi(patch: Partial<UiState>): void {
    this.ui = { ...this.ui, ...patch };
    this.notify();
  }

  toast(t: Omit<Toast, 'id' | 'until'>, ms = 4500): void {
    const now = performance.now();
    const toasts = [...this.ui.toasts.filter((x) => x.until > now), { ...t, id: ++this.toastSeq, until: now + ms }].slice(-4);
    this.setUi({ toasts });
  }
}

export const StoreContext = createContext<GameStore>(null as unknown as GameStore);

/** Re-render on every store notification; returns the store. */
export function useStore(): GameStore {
  const store = useContext(StoreContext);
  const [, setN] = useState(0);
  useEffect(() => store.subscribe(() => setN((n) => (n + 1) | 0)), [store]);
  return store;
}

/** Read the store without subscribing (children re-render with the root, which subscribes). */
export function useGame(): GameStore {
  return useContext(StoreContext);
}
