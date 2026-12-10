// Recovery: the probe's carrier drifts (Doppler) across a waterfall of noise. Keep the receiver on it and the recorder
// empties itself home. The real carrier is broken into packets; the steady lines are interference.

import { MiniGame, clamp, type MiniContext, type MiniKey } from './base.ts';

const DUR = 24;
const GRACE = 1.5;
export const WATERFALL = { x: 10, y: 12, w: 300, h: 140 };
export const ROWS_KEPT = 70;

export interface Row { f: number; packet: boolean; noise: [number, number]; tuned: number }

export class Signal extends MiniGame {
  readonly id = 'signal' as const;
  readonly half: number;
  tuned = 0.5;
  target = 0.5;
  locked = 0;
  rows: Row[] = [];
  private keys = { left: false, right: false };
  private readonly ph: number[];
  private samples = 0;
  private wasLocked = false;

  constructor(seed: number, ctx: MiniContext) {
    super(seed);
    this.half = ctx.prep.includes('flush') ? 0.08 : 0.058;
    this.ph = [0, 1, 2, 3].map(() => this.between(0, Math.PI * 2));
    this.tuned = this.target = 0.5;
  }

  carrier(t: number): number { return clamp(0.5 + 0.28 * Math.sin(0.45 * t + this.ph[0]) + 0.1 * Math.sin(1.2 * t + this.ph[1]), 0.04, 0.96); }
  lockedNow(): boolean { return Math.abs(this.tuned - this.carrier(this.t)) <= this.half; }

  protected override tick(): void {
    if (this.keys.left !== this.keys.right) this.target = clamp(this.target + (this.keys.left ? -0.5 : 0.5) / 60, 0, 1);
    this.tuned += clamp(this.target - this.tuned, -1.1 / 60, 1.1 / 60);
    const lock = this.lockedNow();
    if (lock && this.t > GRACE) this.locked += 1 / 60;
    if (lock && !this.wasLocked) this.cues.push('tick');
    this.wasLocked = lock;
    this.samples += 1;
    if (this.samples % 6 === 0) {
      this.rows.unshift({
        f: this.carrier(this.t), packet: Math.floor(this.t * 5) % 3 !== 2, tuned: this.tuned,
        noise: [0.2 + 0.1 * Math.sin(this.t * 0.2 + this.ph[2]), 0.8 + 0.1 * Math.sin(this.t * 0.17 + this.ph[3])],
      });
      if (this.rows.length > ROWS_KEPT) this.rows.pop();
    }
    if (this.t >= DUR) this.over = true;
  }

  private at(x: number): void { this.target = clamp((x - WATERFALL.x) / WATERFALL.w, 0, 1); }
  override press(x: number, _y: number): void { this.at(x); }
  override move(x: number, _y: number): void { this.at(x); }
  override key(k: MiniKey, down: boolean): void {
    if (k === 'left' || k === 'right') { this.keys[k] = down; if (down) this.target = this.tuned; }
  }

  override score(): number { return clamp(this.locked / (DUR - GRACE), 0, 1); }
  override progress(): number { return clamp(this.t / DUR, 0, 1); }
}
