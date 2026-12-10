// Launch: separate three stages the moment their tank runs dry, then help the star tracker find which way it points.

import { MiniGame, clamp, inBox, type Box, type MiniKey } from './base.ts';

export const BURNS = [3.0, 2.4, 1.9];          // seconds each stage burns
const GAP = 1.1;
const GRADES: [number, number][] = [[0.1, 1], [0.22, 0.7], [0.45, 0.35]];   // seconds off -> points
const LATE = 0.6;                              // unseparated this long after burn-out: the next stage fires by itself
export const ROUNDS = 3;
export const ROUND_S = 7;
const ROUND_GAP = 0.9;

export type Pt2 = [number, number];
export const FIELD: Box = { x: 6, y: 6, w: 190, h: 168 };
export const CARDS: Box[] = [0, 1, 2].map((i) => ({ x: 202, y: 6 + i * 57, w: 112, h: 54 }));

export interface Round { points: Pt2[]; angle: number; cards: Pt2[][]; answer: number }
export type AscentPart = 'gap' | 'burn' | 'stars' | 'starGap';

export class Ascent extends MiniGame {
  readonly id = 'ascent' as const;
  part: AscentPart = 'gap';
  pt = 0;                                      // seconds in the current part
  stage = 0;
  burnPoints: number[] = [];
  lastOff: number | null = null;               // seconds off at the last separation (negative: early)
  round = 0;
  roundOk: boolean[] = [];
  picked = -1;
  readonly rounds: Round[];

  constructor(seed: number) {
    super(seed);
    this.rounds = [0, 1, 2].map((i) => this.makeRound(i));
  }

  private shape(): Pt2[] {
    for (let guard = 0; ; guard++) {
      const pts: Pt2[] = [];
      for (let tries = 0; pts.length < 5 && tries < 200; tries++) {
        const p: Pt2 = [this.between(-1, 1), this.between(-1, 1)];
        if (Math.hypot(...p) <= 1 && pts.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5)) pts.push(p);
      }
      if (pts.length === 5 || guard > 50) return chain(pts);
    }
  }

  private makeRound(i: number): Round {
    const points = this.shape();
    const mirrored: Pt2[] = points.map(([x, y]) => [-x, y]);
    const moved = points.map((p) => [...p] as Pt2);
    const far = moved.reduce((a, p, k) => (Math.hypot(...p) > Math.hypot(...moved[a]) ? k : a), 0);
    moved[far] = [-moved[far][0], -moved[far][1]];
    const wrong = i === 0 ? [this.shape(), this.shape()] : i === 1 ? [this.shape(), moved] : [mirrored, moved];
    const answer = Math.floor(this.rand() * 3);
    const cards = [...wrong];
    cards.splice(answer, 0, points);
    const angle = [0, 30, 55][i] * (Math.PI / 180) * (this.rand() < 0.5 ? -1 : 1);
    return { points, angle, cards, answer };
  }

  /** Fuel left in the burning stage, 1..0. */
  fuel(): number { return this.part === 'burn' ? clamp(1 - this.pt / BURNS[this.stage], 0, 1) : this.part === 'gap' && this.stage < BURNS.length ? 1 : 0; }

  protected override tick(): void {
    this.pt += 1 / 60;
    switch (this.part) {
      case 'gap':
        if (this.pt >= GAP) this.go(this.stage < BURNS.length ? 'burn' : 'stars');
        break;
      case 'burn':
        if (this.pt >= BURNS[this.stage] + LATE) this.separate();
        break;
      case 'stars':
        if (this.pt >= ROUND_S) this.choose(-1);
        break;
      case 'starGap':
        if (this.pt < ROUND_GAP) break;
        this.round += 1;
        if (this.round >= ROUNDS) this.over = true; else { this.picked = -1; this.go('stars'); }
        break;
    }
  }

  private go(p: AscentPart): void { this.part = p; this.pt = 0; }

  private separate(): void {
    const off = this.pt - BURNS[this.stage];
    const points = off >= LATE - 0.02 ? 0 : GRADES.find(([e]) => Math.abs(off) <= e)?.[1] ?? 0;
    this.lastOff = off;
    this.burnPoints.push(points);
    this.cues.push(points >= 0.7 ? 'stage' : 'bad');
    this.stage += 1;
    this.go('gap');
  }

  private choose(k: number): void {
    const ok = k === this.rounds[this.round].answer;
    this.picked = k;
    this.roundOk.push(ok);
    this.cues.push(ok ? 'good' : 'bad');
    this.go('starGap');
  }

  override press(x: number, y: number): void {
    if (this.part === 'burn') { this.act(); return; }
    if (this.part !== 'stars') return;
    const k = CARDS.findIndex((b) => inBox(b, x, y));
    if (k >= 0) this.choose(k);
  }

  override key(k: MiniKey, down: boolean): void {
    if (!down) return;
    if (k === 'act' && this.part === 'burn') this.act();
    if (this.part === 'stars' && (k === '1' || k === '2' || k === '3')) this.choose(Number(k) - 1);
  }

  /** A press in the first half of the burn is a slip of the hand, not a decision. */
  private act(): void { if (this.pt > BURNS[this.stage] * 0.4) this.separate(); }

  override score(): number {
    return (this.burnPoints.reduce((a, b) => a + b, 0) + this.roundOk.filter(Boolean).length) / (BURNS.length + ROUNDS);
  }

  override progress(): number {
    const total = BURNS.length + ROUNDS;
    const inPart = this.part === 'burn' ? this.pt / (BURNS[this.stage] + LATE) : this.part === 'stars' ? this.pt / ROUND_S : 0;
    return clamp((this.burnPoints.length + this.roundOk.length + inPart) / total, 0, 1);
  }
}

/** Order points into a line that always goes to the nearest one left, so constellations read as a figure. */
function chain(pts: Pt2[]): Pt2[] {
  const left = [...pts].sort((a, b) => a[0] - b[0]);
  const out = [left.shift()!];
  while (left.length) {
    const p = out[out.length - 1];
    let best = 0;
    left.forEach((q, i) => { if (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(left[best][0] - p[0], left[best][1] - p[1])) best = i; });
    out.push(...left.splice(best, 1));
  }
  return out;
}
