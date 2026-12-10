// CME shock front: no command gets through a blackout, so the answer has to be on board before it. Read the forecast,
// write a program (one command per step), and watch it run. Some commands protect several steps; a reset ends the others.

import { MiniGame, clamp, inBox, type Box, type MiniContext, type MiniKey } from './base.ts';

export const COMMANDS = [
  { id: 'SCRUB', threat: 'SEU', steps: 3 },
  { id: 'LIMIT', threat: 'SEL', steps: 2 },
  { id: 'RESET', threat: 'SEFI', steps: 1 },      // clears whatever else is running
  { id: 'COOL', threat: 'HEAT', steps: 2 },
] as const;
const RESET = 2;
export const ROUNDS = 2;
export const STEP_S = 0.85;
const DONE_S = 1.6;

export type SequencePart = 'edit' | 'run' | 'done';
export interface Puzzle { slots: number; threats: boolean[][] }       // threats[command][step]

/** Which threats a program protects against, step by step. */
export function coverage(program: readonly (number | null)[]): boolean[][] {
  const left = COMMANDS.map(() => 0);
  const out = COMMANDS.map(() => program.map(() => false));
  program.forEach((cmd, step) => {
    if (cmd === RESET) left.fill(0);
    if (cmd !== null) left[cmd] = COMMANDS[cmd].steps;
    left.forEach((n, c) => { if (n > 0) { out[c][step] = true; left[c] -= 1; } });
  });
  return out;
}

const GRID_X = 46, GRID_W = 264;
export const ROW_Y = 14, ROW_H = 20;
export const PROGRAM_Y = 102, PROGRAM_H = 26;
export const slotBox = (i: number, slots: number): Box => ({ x: GRID_X + (GRID_W / slots) * i, y: PROGRAM_Y, w: GRID_W / slots, h: PROGRAM_H });
export const PALETTE: Box[] = COMMANDS.map((_, i) => ({ x: 4 + i * 62, y: 138, w: 60, h: 38 }));
export const RUN_BOX: Box = { x: 254, y: 138, w: 62, h: 38 };

export class Sequence extends MiniGame {
  readonly id = 'sequence' as const;
  readonly editS: number;
  readonly golden: boolean;
  readonly puzzles: Puzzle[];
  part: SequencePart = 'edit';
  pt = 0;
  round = 0;
  program: (number | null)[];
  cursor = 0;
  step = -1;                                     // step running now
  results: ('stopped' | 'hit' | 'absorbed')[][] = [];     // per step, of the threats in it (for drawing)
  stopped = 0;
  total = 0;
  private spare = 0;

  constructor(seed: number, ctx: MiniContext) {
    super(seed);
    this.golden = ctx.prep.includes('golden');
    this.editS = ctx.fdir ? 24 : 22;
    const slots = ctx.fdir ? 6 : 4;
    const count = ctx.fdir ? 9 : 6;
    this.puzzles = Array.from({ length: ROUNDS }, () => this.make(slots, count));
    this.program = this.blank();
    this.spare = this.golden ? 1 : 0;
  }

  private blank(): (number | null)[] { return Array.from({ length: this.puzzle().slots }, () => null); }
  puzzle(): Puzzle { return this.puzzles[this.round]; }

  /** Threats drawn from what a hidden program protects against, so that every puzzle can be solved completely. */
  private make(slots: number, count: number): Puzzle {
    for (let guard = 0; ; guard++) {
      const prog: number[] = [];
      for (let i = 0; i < slots; i++) prog.push(this.pick([0, 1, 2, 3].filter((c) => c !== prog[i - 1])));
      if (new Set(prog).size < 3 && guard < 40) continue;
      const cov = coverage(prog);
      const threats = COMMANDS.map(() => Array.from({ length: slots }, () => false));
      // every step of the hidden program earns its place, then the rest comes from what it also covers
      prog.forEach((c, i) => { threats[c][i] = true; });
      const rest: [number, number][] = [];
      cov.forEach((row, c) => row.forEach((on, i) => { if (on && !threats[c][i]) rest.push([c, i]); }));
      let n = slots;
      if (rest.length < count - slots && guard < 40) continue;
      while (n < count && rest.length) {
        const [c, i] = rest.splice(Math.floor(this.rand() * rest.length), 1)[0];
        threats[c][i] = true;
        n++;
      }
      return { slots, threats };
    }
  }

  protected override tick(): void {
    this.pt += 1 / 60;
    if (this.part === 'edit') {
      if (this.pt >= this.editS) this.run();
    } else if (this.part === 'run') {
      const now = Math.floor(this.pt / STEP_S);
      if (now > this.step && now < this.puzzle().slots) { this.step = now; this.resolve(now); }
      if (now >= this.puzzle().slots) { this.part = 'done'; this.pt = 0; this.step = -1; }
    } else if (this.pt >= DONE_S) {
      this.round += 1;
      if (this.round >= ROUNDS) { this.round = ROUNDS - 1; this.over = true; return; }
      this.part = 'edit';
      this.pt = 0;
      this.program = this.blank();
      this.cursor = 0;
      this.results = [];
      this.spare = this.golden ? 1 : 0;
    }
  }

  private resolve(step: number): void {
    const cov = coverage(this.program);
    const out: ('stopped' | 'hit' | 'absorbed')[] = [];
    this.puzzle().threats.forEach((row, c) => {
      if (!row[step]) return;
      this.total += 1;
      if (cov[c][step]) { out[c] = 'stopped'; this.stopped += 1; }
      else if (this.spare > 0) { out[c] = 'absorbed'; this.spare -= 1; this.stopped += 1; }
      else out[c] = 'hit';
    });
    this.results[step] = out;
    this.cues.push(out.includes('hit') ? 'bad' : 'good');
  }

  run(): void {
    if (this.part !== 'edit') return;
    this.part = 'run';
    this.pt = 0;
    this.step = -1;
    this.cues.push('stage');
  }

  place(cmd: number): void {
    if (this.part !== 'edit') return;
    const i = this.cursor < this.program.length ? this.cursor : this.program.indexOf(null);
    if (i < 0 || i >= this.program.length) return;
    this.program[i] = cmd;
    this.cursor = i + 1;
    this.cues.push('tick');
  }

  override press(x: number, y: number): void {
    if (this.part !== 'edit') return;
    const p = PALETTE.findIndex((b) => inBox(b, x, y));
    if (p >= 0) { this.place(p); return; }
    if (inBox(RUN_BOX, x, y)) { this.run(); return; }
    const n = this.program.length;
    for (let i = 0; i < n; i++) if (inBox(slotBox(i, n), x, y)) { this.cursor = i; this.program[i] = null; this.cues.push('tick'); }
  }

  override key(k: MiniKey, down: boolean): void {
    if (!down || this.part !== 'edit') return;
    if (k >= '1' && k <= '4' && k.length === 1) this.place(Number(k) - 1);
    else if (k === 'act') this.run();
    else if (k === 'left') this.cursor = Math.max(0, this.cursor - 1);
    else if (k === 'right') this.cursor = Math.min(this.program.length - 1, this.cursor + 1);
    else if (k === 'back') {
      if (this.cursor >= this.program.length || this.program[this.cursor] === null) this.cursor = Math.max(0, this.cursor - 1);
      this.program[this.cursor] = null;
    }
  }

  override score(): number { return this.total ? clamp(this.stopped / this.puzzles.reduce((a, p) => a + p.threats.flat().filter(Boolean).length, 0), 0, 1) : 0; }
  override progress(): number {
    const inRound = this.part === 'edit' ? (this.pt / this.editS) * 0.7 : this.part === 'run' ? 0.7 + 0.2 * (this.pt / (STEP_S * this.puzzle().slots)) : 0.9 + 0.1 * (this.pt / DONE_S);
    return clamp((this.round + inRound) / ROUNDS, 0, 1);
  }
}
