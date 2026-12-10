// How to play, shown instead of told: a short demonstration of each Mission Control game. It is the real game, played
// by a script that stops it to point at things (ui/Minigame.tsx shows the matching step, render/minigames.ts draws the
// hand). Pure and deterministic; it loops until the player starts.

import type { GameId } from './index.ts';
import { createGame, type AnyGame } from './index.ts';
import { Ascent, BURNS, CARDS, FIELD } from './ascent.ts';
import { Attitude, CENTER, HEADING, HOT_HALF } from './attitude.ts';
import { TICK, clamp, type Box, type MiniContext } from './base.ts';
import { Bits, CELL, GRID, type Flip } from './bits.ts';
import { RAILS, Rails } from './rails.ts';
import { COMMANDS, PALETTE, ROW_H, ROW_Y, RUN_BOX, Sequence, coverage, slotBox } from './sequence.ts';
import { Signal, WATERFALL } from './signal.ts';

export const LESSON_STEPS = 3;
/** The fuel tank of the launch (drawn by render/minigames.ts). */
const TANK: Box = { x: 208, y: 16, w: 54, h: 140 };
const SEEDS: Record<GameId, number> = { ascent: 5, bits: 11, rails: 3, attitude: 86, sequence: 1, signal: 4 };
/** One spike and one fault to explain, then both together to tell apart. */
const FAULTS = (real: 'latch' | 'creep') => [
  { at: 0.8, kind: 'spike' as const }, { at: 3, kind: real }, { at: 7.2, kind: 'spike' as const }, { at: 7.5, kind: real }, { at: 99, kind: real },
];

type Script = Generator<void, void, void>;      // one step per tick

export class Lesson {
  readonly id: GameId;
  game!: AnyGame;
  step = 0;                                      // which of the three sentences is being shown
  loops = 0;
  rings: Box[] = [];                             // what the player should look at
  readonly hand = { x: 0, y: 0, on: false, held: false, tap: 0 };
  private readonly ctx: MiniContext;
  private script!: Script;
  private acc = 0;

  constructor(id: GameId, ctx: MiniContext) {
    this.id = id;
    // the demonstration is the short version: no preparations, the small blackout program
    this.ctx = { ...ctx, fdir: false, prep: [] };
    this.reset();
  }

  advance(dt: number): void {
    this.acc += Math.max(0, Math.min(dt, 0.25));
    while (this.acc >= TICK - 1e-9) {
      this.acc -= TICK;
      this.hand.tap = Math.max(0, this.hand.tap - TICK);
      if (this.script.next().done) { this.loops += 1; this.reset(); }
      this.game.drainCues();
    }
  }

  private reset(): void {
    this.game = this.id === 'rails' ? new Rails(SEEDS.rails, this.ctx, FAULTS(this.ctx.latchup ? 'creep' : 'latch')) : createGame(this.id, SEEDS[this.id], this.ctx);
    this.step = 0;
    this.rings = [];
    Object.assign(this.hand, { x: 160, y: 190, on: false, held: false, tap: 0 });
    const g = this.game;
    this.script = g instanceof Ascent ? this.ascent(g) : g instanceof Bits ? this.bits(g) : g instanceof Rails ? this.railway(g)
      : g instanceof Attitude ? this.attitude(g) : g instanceof Sequence ? this.sequence(g) : this.signal(g);
  }

  // ---------------------------------------------------------------- stage directions
  /** Freeze the game: time to read. */
  private *hold(s: number): Script { for (let t = 0; t < s; t += TICK) yield; }
  private *run(s: number, rate = 1, each?: () => void): Script {
    for (let t = 0; t < s; t += TICK) { each?.(); this.game.advance(TICK * rate); yield; }
  }
  private *until(done: () => boolean, max = 8): Script {
    for (let t = 0; t < max && !done(); t += TICK) { this.game.advance(TICK); yield; }
  }
  /** Move the hand; the game goes on meanwhile at `rate`. */
  private *reach(x: number, y: number, s = 0.6, rate = 0): Script {
    const { hand } = this;
    if (!hand.on) { hand.on = true; hand.x = x + 30; hand.y = y + 40; }
    const x0 = hand.x, y0 = hand.y;
    for (let t = 0; t < s; t += TICK) {
      const k = clamp(t / s, 0, 1), e = k * k * (3 - 2 * k);
      hand.x = x0 + (x - x0) * e;
      hand.y = y0 + (y - y0) * e;
      if (rate) this.game.advance(TICK * rate);
      yield;
    }
    hand.x = x;
    hand.y = y;
  }
  private *tap(): Script {
    this.hand.tap = 0.4;
    yield* this.hold(0.12);
    this.game.press(this.hand.x, this.hand.y);
    this.rings = [];
  }
  private *tapBox(b: Box, s = 0.6, rate = 0): Script {
    yield* this.reach(b.x + b.w / 2, b.y + b.h / 2, s, rate);
    yield* this.tap();
  }

  // ---------------------------------------------------------------- the games
  private *ascent(g: Ascent): Script {
    yield* this.until(() => g.part === 'burn');
    this.rings = [TANK];
    yield* this.run(1.3);
    yield* this.hold(2.4);
    yield* this.until(() => g.pt >= BURNS[0] - 0.01);
    this.step = 1;
    yield* this.reach(150, 120, 0.8);
    yield* this.hold(2.2);
    yield* this.tap();
    yield* this.until(() => g.part === 'burn');
    yield* this.until(() => g.pt >= BURNS[1] - 0.01);
    yield* this.tap();
    yield* this.run(0.9);
    // straight on to the stars, a turned one
    this.step = 2;
    this.hand.on = false;
    g.stage = 3;
    g.part = 'stars';
    g.pt = 0;
    g.round = 1;
    this.rings = [FIELD];
    yield* this.hold(2.6);
    const card = CARDS[g.rounds[1].answer];
    this.rings = [FIELD, card];
    yield* this.reach(card.x + card.w / 2, card.y + card.h / 2, 0.8);
    yield* this.hold(1.2);
    yield* this.tap();
    yield* this.run(0.85);
    yield* this.hold(1);
  }

  private *bits(g: Bits): Script {
    const cell = (f: Flip): Box => ({ x: GRID.x + f.c * CELL, y: GRID.y + f.r * CELL, w: CELL, h: CELL });
    yield* this.until(() => g.flips.length > 0 && g.flips[0].t > 0.3);
    const f = g.flips[0], b = cell(f);
    this.rings = [{ x: b.x, y: GRID.y - 21, w: CELL, h: 21 }, { x: GRID.x - 24, y: b.y, w: 24, h: CELL }];
    yield* this.hold(3.8);
    this.step = 1;
    this.rings = [{ x: b.x, y: GRID.y - 21, w: CELL, h: GRID.h + 21 }, { x: GRID.x - 24, y: b.y, w: GRID.w + 24, h: CELL }];
    yield* this.hold(1);
    yield* this.reach(b.x + 12, b.y + 12, 1);
    yield* this.hold(1.4);
    this.step = 2;
    this.rings = [b];
    yield* this.hold(1.6);
    yield* this.tap();
    yield* this.run(0.8);
    for (let i = 0; i < 3; i++) {
      yield* this.until(() => g.flips.length > 0 && g.flips[0].t > 0.5);
      yield* this.tapBox(cell(g.flips[0]), 0.6, 1);
      yield* this.run(0.4);
    }
    yield* this.hold(0.8);
  }

  private *railway(g: Rails): Script {
    const find = (ok: (r: Rails['rails'][number]) => boolean) => g.rails.findIndex(ok);
    yield* this.until(() => find((r) => r.mode === 'spike' && r.t > 0.2) >= 0);
    this.rings = [RAILS[find((r) => r.mode === 'spike')]];
    yield* this.hold(1.6);
    yield* this.run(2.4, 0.6);
    yield* this.hold(0.6);
    this.step = 1;
    this.rings = [];
    yield* this.until(() => find(Rails.latched) >= 0);
    let i = find(Rails.latched);
    this.rings = [RAILS[i]];
    yield* this.run(2);
    yield* this.hold(2.2);
    this.step = 2;
    yield* this.reach(RAILS[i].x + 50, RAILS[i].y + 44, 0.8);
    yield* this.hold(1.4);
    yield* this.tap();
    yield* this.run(1.2);
    // a spike and a fault side by side: only the one that stays up
    yield* this.until(() => find((r) => Rails.latched(r) && r.t > 1.2) >= 0);
    i = find(Rails.latched);
    yield* this.tapBox(RAILS[i], 0.6, 1);
    yield* this.run(1);
    yield* this.hold(0.8);
  }

  private *attitude(g: Attitude): Script {
    const at = (deg: number, r: number, half: number): Box => {
      const a = ((deg + HEADING) * Math.PI) / 180;
      return { x: CENTER.x + Math.cos(a) * r - half, y: CENTER.y + Math.sin(a) * r - half, w: half * 2, h: half * 2 };
    };
    yield* this.run(0.4);
    this.rings = [at(g.earth(g.t), CENTER.r, 24)];
    yield* this.hold(4.4);
    // a command, frozen while only the marker has moved
    this.step = 1;
    const dir = g.earth(g.t + 2) > g.theta ? 1 : -1;
    const side = (d: number) => CENTER.x + d * 100;
    this.rings = [];
    yield* this.reach(side(dir), 110, 0.7);
    this.hand.held = true;
    g.press(this.hand.x, 110);
    yield* this.run(0.5, 1, () => { this.rings = [at(g.predicted(), CENTER.r + 18, 9)]; });
    yield* this.hold(3.4);
    g.release();
    this.hand.held = false;
    yield* this.run(1.1, 0.8, () => { this.rings = [at(g.predicted(), CENTER.r + 18, 9)]; });
    // and now for real
    this.step = 2;
    this.rings = [];
    yield* this.run(8, 1, () => {
      const T = g.t + g.delay(), e = g.earth(T), s = g.sun(T);
      const aim = g.temp > 0.45 && Math.abs(s - e) < g.half + HOT_HALF ? e + (s >= e ? -0.6 : 0.6) * g.half : e;
      const err = aim - g.predicted();
      const u = Math.abs(err) < g.half * (g.input ? 0.12 : 0.4) ? 0 : Math.sign(err);
      if (u === g.input) return;
      if (u) { this.hand.x = side(u); this.hand.held = true; g.press(this.hand.x, 110); } else { this.hand.held = false; g.release(); }
    });
    g.release();
    this.hand.held = false;
    yield* this.hold(0.8);
  }

  private *sequence(g: Sequence): Script {
    const { threats, slots } = g.puzzle();
    const prog = bestProgram(threats, slots);
    yield* this.hold(0.6);
    this.rings = [{ x: 44, y: ROW_Y - 2, w: 270, h: ROW_H * 4 + 4 }];
    yield* this.hold(3.8);
    this.step = 1;
    const first = prog[0];
    this.rings = [PALETTE[first]];
    yield* this.reach(PALETTE[first].x + 30, PALETTE[first].y + 19, 0.8);
    yield* this.hold(1.8);
    yield* this.tap();
    const a = slotBox(0, slots);
    this.rings = [{ x: a.x, y: ROW_Y + first * ROW_H, w: a.w * Math.min(slots, COMMANDS[first].steps), h: ROW_H }];
    yield* this.hold(2.6);
    this.rings = [];
    for (const cmd of prog.slice(1)) { yield* this.tapBox(PALETTE[cmd], 0.6); yield* this.hold(0.5); }
    this.step = 2;
    this.rings = [RUN_BOX];
    yield* this.reach(RUN_BOX.x + 31, RUN_BOX.y + 19, 0.7);
    yield* this.hold(1.4);
    yield* this.tap();
    this.hand.on = false;
    yield* this.until(() => g.part === 'done');
    yield* this.hold(1.4);
  }

  private *signal(g: Signal): Script {
    const x = () => WATERFALL.x + g.carrier(g.t) * (WATERFALL.w - 1);
    const top = () => { this.rings = [{ x: x() - 16, y: WATERFALL.y - 2, w: 32, h: 46 }]; };
    yield* this.run(1.6);
    yield* this.run(3.4, 0.6, top);
    this.step = 1;
    this.hand.on = true;
    this.hand.x = 160;
    this.hand.y = 110;
    yield* this.hold(0.8);
    const x0 = this.hand.x;
    let k = 0;
    const follow = () => { k = Math.min(1, k + TICK / 1.4); this.hand.x = x0 + (x() - x0) * k * k * (3 - 2 * k); g.move(this.hand.x, this.hand.y); };
    yield* this.run(3.4, 0.6, () => { top(); follow(); });
    this.step = 2;
    this.rings = [{ x: WATERFALL.x - 2, y: 156, w: WATERFALL.w + 4, h: 20 }];
    yield* this.run(2.4, 1, follow);
    this.rings = [];
    yield* this.run(4, 1, follow);
    yield* this.hold(0.6);
  }
}

/** The first program that stops every threat, starting with a command that lasts. */
function bestProgram(threats: boolean[][], slots: number): number[] {
  let best: number[] = [], most = -1;
  for (let i = 0; i < COMMANDS.length ** slots; i++) {
    const p = Array.from({ length: slots }, (_, k) => Math.floor(i / COMMANDS.length ** k) % COMMANDS.length);
    const cov = coverage(p);
    let n = COMMANDS[p[0]].steps > 1 ? 0.5 : 0;
    threats.forEach((row, c) => row.forEach((on, k) => { if (on && cov[c][k]) n += 1; }));
    if (n > most) { most = n; best = p; }
  }
  return best;
}
