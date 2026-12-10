// Game loop: requestAnimationFrame drives the simulation with real elapsed time (FPS-independent:
// advance() integrates exactly). The UI is notified ~8 times per second, the save is written every
// 10 seconds and whenever the page is hidden. A hidden page counts as "away": its time is granted
// as offline progress when the player comes back.

import { tick } from '../core/game/advance.ts';
import type { Actions } from './actions.ts';
import type { GameStore } from './store.ts';

const UI_INTERVAL_MS = 125;
const SAVE_INTERVAL_MS = 10_000;
const AWAY_THRESHOLD_MS = 10_000;     // gaps longer than this become offline progress

export class GameLoop {
  private raf = 0;
  private last = 0;
  private lastWall = 0;
  private lastUi = 0;
  private lastSave = 0;
  private running = false;
  private frameListeners = new Set<(dtReal: number) => void>();
  private readonly onVisibility = (): void => this.visibility();
  private readonly onPageHide = (): void => { this.actions.save(); };

  private readonly store: GameStore;
  private readonly actions: Actions;

  constructor(store: GameStore, actions: Actions) {
    this.store = store;
    this.actions = actions;
  }

  /** Called every animation frame (for the board renderer). */
  onFrame(fn: (dtReal: number) => void): () => void {
    this.frameListeners.add(fn);
    return () => { this.frameListeners.delete(fn); };
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.lastWall = Date.now();
    this.lastUi = this.last;
    this.lastSave = this.last;
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.onPageHide);
    this.raf = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.onPageHide);
  }

  private frame = (now: number): void => {
    if (!this.running) return;
    const wall = Date.now();
    const s = this.store.state;
    const gap = wall - this.lastWall;
    let dt = Math.max(0, (now - this.last) / 1000);
    if (s.started) {
      if (gap > AWAY_THRESHOLD_MS) {           // the machine slept or the tab was frozen
        this.actions.away(this.lastWall, wall);
        dt = 0;
      } else if (dt > 0 && !(this.store.ui.cinema && !this.store.ui.cinema.out)) {   // the launch sequence holds the clock
        tick(s, Math.min(dt, AWAY_THRESHOLD_MS / 1000));
      }
    }
    this.last = now;
    this.lastWall = wall;
    for (const f of this.frameListeners) f(dt);
    if (now - this.lastUi >= UI_INTERVAL_MS) {
      this.lastUi = now;
      this.store.notify();
    }
    if (now - this.lastSave >= SAVE_INTERVAL_MS) {
      this.lastSave = now;
      if (s.started) this.actions.save();
    }
    this.raf = requestAnimationFrame(this.frame);
  };

  private visibility(): void {
    if (document.visibilityState === 'hidden') {
      this.actions.save();
      cancelAnimationFrame(this.raf);
      return;
    }
    const wall = Date.now();
    if (this.store.state.started && wall - this.lastWall > AWAY_THRESHOLD_MS) this.actions.away(this.lastWall, wall);
    else if (this.store.state.started) tick(this.store.state, Math.max(0, (wall - this.lastWall) / 1000));
    this.last = performance.now();
    this.lastWall = wall;
    if (this.running) this.raf = requestAnimationFrame(this.frame);
  }
}
