// Proton storm: bits flip in memory. Parity marks the row and the column of a flip; the repair goes where they cross.
// With ECC and scrubbing the single flips are corrected on board (they only flash) and double flips are left: two pairs of marks.

import { MiniGame, clamp, inBox, type Box, type MiniContext, type MiniKey } from './base.ts';

export const COLS = 8, ROWS = 6, CELL = 24;
export const GRID: Box = { x: 76, y: 28, w: COLS * CELL, h: ROWS * CELL };
const DUR = 30;
export const SHAPES = 4;

export interface Flip { r: number; c: number; shape: number; t: number; life: number }
export interface Mark { r: number; c: number; t: number; kind: 'fixed' | 'lost' | 'wrong' | 'auto' }

export class Bits extends MiniGame {
  readonly id = 'bits' as const;
  readonly scrubbed: boolean;
  readonly bits: number[][];
  flips: Flip[] = [];
  marks: Mark[] = [];
  fixed = 0;
  lost = 0;
  wrong = 0;
  cursor: { r: number; c: number } | null = null;      // keyboard
  private readonly life: number;
  private nextAt = 1.2;
  private autoAt = 0.8;

  constructor(seed: number, ctx: MiniContext) {
    super(seed);
    this.scrubbed = ctx.scrub;
    this.life = (ctx.scrub ? 5 : 4.2) * (ctx.prep.includes('scrub') ? 1.4 : 1);
    this.bits = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => (this.rand() < 0.5 ? 1 : 0)));
  }

  protected override tick(): void {
    for (const f of this.flips) f.t += 1 / 60;
    for (const m of this.marks) m.t += 1 / 60;
    this.marks = this.marks.filter((m) => m.t < 0.8);
    const dead = this.flips.filter((f) => f.t >= f.life);
    for (const f of dead) {
      this.lost += 1;
      this.bits[f.r][f.c] ^= 1;
      this.marks.push({ r: f.r, c: f.c, t: 0, kind: 'lost' });
      this.cues.push('bad');
    }
    if (dead.length) this.flips = this.flips.filter((f) => f.t < f.life);

    const spawning = this.t < DUR - 3.5;
    if (spawning && this.t >= this.nextAt) {
      const k = clamp(this.t / DUR, 0, 1);
      const n = this.scrubbed ? 2 : 1;
      if (this.flips.length + n <= (SHAPES)) {
        for (let i = 0; i < n; i++) this.spawn();
        this.cues.push('tick');
      }
      this.nextAt = this.t + (this.scrubbed ? 3.5 - 1.1 * k : 2.1 - 0.8 * k);
    }
    if (this.scrubbed && spawning && this.t >= this.autoAt) {
      const r = Math.floor(this.rand() * ROWS), c = Math.floor(this.rand() * COLS);
      if (!this.flips.some((f) => f.r === r && f.c === c)) this.marks.push({ r, c, t: 0, kind: 'auto' });
      this.autoAt = this.t + this.between(0.7, 1.6);
    }
    if (this.t >= DUR || (!spawning && this.flips.length === 0)) this.over = true;
  }

  /** A flip in a row, a column and with a mark no other flip uses: the marks always name one cell. */
  private spawn(): void {
    const free = (n: number, used: number[]) => Array.from({ length: n }, (_, i) => i).filter((i) => !used.includes(i));
    const r = this.pick(free(ROWS, this.flips.map((f) => f.r)));
    const c = this.pick(free(COLS, this.flips.map((f) => f.c)));
    const shape = this.pick(free(SHAPES, this.flips.map((f) => f.shape)));
    this.bits[r][c] ^= 1;
    this.flips.push({ r, c, shape, t: 0, life: this.life });
  }

  private repair(r: number, c: number): void {
    const f = this.flips.find((x) => x.r === r && x.c === c);
    if (f) {
      this.fixed += 1;
      this.bits[r][c] ^= 1;
      this.flips = this.flips.filter((x) => x !== f);
      this.marks.push({ r, c, t: 0, kind: 'fixed' });
      this.cues.push('good');
    } else {
      this.wrong += 1;
      this.marks.push({ r, c, t: 0, kind: 'wrong' });
      this.cues.push('bad');
    }
  }

  override press(x: number, y: number): void {
    if (!inBox(GRID, x, y)) return;
    this.cursor = null;
    this.repair(Math.floor((y - GRID.y) / CELL), Math.floor((x - GRID.x) / CELL));
  }

  override key(k: MiniKey, down: boolean): void {
    if (!down) return;
    const c = this.cursor ?? { r: 2, c: 3 };
    if (k === 'act') { if (this.cursor) this.repair(c.r, c.c); else this.cursor = c; return; }
    const d = k === 'left' ? [0, -1] : k === 'right' ? [0, 1] : k === 'up' ? [-1, 0] : k === 'down' ? [1, 0] : null;
    if (d) this.cursor = { r: (c.r + d[0] + ROWS) % ROWS, c: (c.c + d[1] + COLS) % COLS };
  }

  override score(): number {
    const total = this.fixed + this.lost;
    return total ? clamp((this.fixed - 0.5 * this.wrong) / total, 0, 1) : 0;
  }
  override progress(): number { return clamp(this.t / DUR, 0, 1); }
}
