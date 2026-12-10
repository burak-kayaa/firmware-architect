// Base of the Mission Control minigames: pure, deterministic for a seed and a sequence of inputs, and independent of
// the frame rate (fixed internal ticks). Coordinates are the probe scene's 320x180 pixels, so hit boxes live here and
// the drawing (src/render/minigames.ts) reads them.

import type { MiniId, PrepId } from '../content/minigames.ts';
import { mulberry32 } from '../rng.ts';

export const TICK = 1 / 60;
export type Cue = 'good' | 'bad' | 'tick' | 'stage';
export type MiniKey = 'left' | 'right' | 'up' | 'down' | 'act' | 'back' | '1' | '2' | '3' | '4' | '5' | '6';

/** What the mission hands to a game: upgrades change the task (they take over its easy half), preparations help. */
export interface MiniContext {
  scrub: boolean;        // bits: ECC with scrubbing corrects single flips on board, double flips remain
  latchup: boolean;      // rails: plain latch-ups are cleared on board, creeping ones remain
  optical: boolean;      // attitude: the laser link needs a steadier hand (a narrow beam) but heats up less
  fdir: boolean;         // sequence: a longer program against more threats
  prep: PrepId[];
}

export interface Box { x: number; y: number; w: number; h: number }
export const inBox = (b: Box, x: number, y: number): boolean => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;

export abstract class MiniGame {
  abstract readonly id: MiniId;
  t = 0;
  over = false;
  /** Sounds since the last drain. */
  cues: Cue[] = [];
  protected readonly rand: () => number;
  private acc = 0;

  constructor(seed: number) { this.rand = mulberry32(seed); }

  /** Real seconds in; runs whole ticks and keeps the rest. */
  advance(dt: number): void {
    this.acc += Math.max(0, Math.min(dt, 0.25));
    while (this.acc >= TICK - 1e-9 && !this.over) {
      this.acc -= TICK;
      this.t += TICK;
      this.tick();
    }
  }

  protected abstract tick(): void;
  /** Result so far, 0..1. */
  abstract score(): number;
  /** Share of the game that has passed, 0..1. */
  abstract progress(): number;

  press(_x: number, _y: number): void {}
  move(_x: number, _y: number): void {}
  release(): void {}
  key(_k: MiniKey, _down: boolean): void {}

  protected between(a: number, b: number): number { return a + (b - a) * this.rand(); }
  protected pick<T>(list: readonly T[]): T { return list[Math.min(list.length - 1, Math.floor(this.rand() * list.length))]; }
  drainCues(): Cue[] { const c = this.cues; this.cues = []; return c; }
}

export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
