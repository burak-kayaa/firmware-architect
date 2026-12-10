// Mission Control minigames played by bots with human limits (docs/BALANCING.md §0.10).
//
//   node tools/balance/minigames.ts            # stars per game, variant and skill over many seeds
//   node tools/balance/minigames.ts checks     # pass/fail (exit code 1 on failure)
//
// A bot sees the game every REACT seconds, its hands need a moment per action, and it slips with a given rate.

import { starsFor, type MiniId } from '../../src/core/content/minigames.ts';
import { Ascent, BURNS } from '../../src/core/minigames/ascent.ts';
import { Attitude, HOT_HALF } from '../../src/core/minigames/attitude.ts';
import { clamp, type MiniContext } from '../../src/core/minigames/base.ts';
import { Bits, CELL, GRID, ROWS, COLS } from '../../src/core/minigames/bits.ts';
import { createGame, type AnyGame, type GameId } from '../../src/core/minigames/index.ts';
import { RAILS, Rails } from '../../src/core/minigames/rails.ts';
import { COMMANDS, Sequence, coverage } from '../../src/core/minigames/sequence.ts';
import { Signal, WATERFALL } from '../../src/core/minigames/signal.ts';
import { mulberry32 } from '../../src/core/rng.ts';

export interface Skill { name: string; react: number; act: number; slip: number; timing: number; lapse: number }
export const SKILLS: Record<string, Skill> = {
  idle: { name: 'idle', react: Infinity, act: 1, slip: 0, timing: 0, lapse: 1 },
  novice: { name: 'novice', react: 0.6, act: 1.6, slip: 0.22, timing: 0.28, lapse: 0.3 },
  average: { name: 'average', react: 0.4, act: 1.0, slip: 0.1, timing: 0.14, lapse: 0.15 },
  expert: { name: 'expert', react: 0.25, act: 0.6, slip: 0.02, timing: 0.07, lapse: 0.04 },
};
export const BARE: MiniContext = { scrub: false, latchup: false, optical: false, fdir: false, prep: [] };
export const MAXED: MiniContext = { scrub: true, latchup: true, optical: true, fdir: true, prep: [] };
export const PREPARED = (c: MiniContext): MiniContext => ({ ...c, prep: ['scrub', 'limits', 'precool', 'golden', 'flush'] });
export const GAMES: GameId[] = ['ascent', 'bits', 'rails', 'attitude', 'sequence', 'signal'];

/** Best program for a puzzle (or a worse one for a weaker player: `lapse` is the chance to pick a step at random). */
export function solve(threats: boolean[][], slots: number, rand: () => number, lapse: number): number[] {
  let best: number[] = [], bestN = -1;
  const total = COMMANDS.length ** slots;
  for (let i = 0; i < total; i++) {
    const p = Array.from({ length: slots }, (_, k) => Math.floor(i / COMMANDS.length ** k) % COMMANDS.length);
    const cov = coverage(p);
    let n = 0;
    threats.forEach((row, c) => row.forEach((on, k) => { if (on && cov[c][k]) n++; }));
    if (n > bestN) { bestN = n; best = p; }
  }
  return best.map((c) => (rand() < lapse ? Math.floor(rand() * 4) : c));
}

/** Play one game to its end; returns the score. */
export function play(id: GameId, seed: number, ctx: MiniContext, sk: Skill): number {
  const g: AnyGame = createGame(id, seed, ctx);
  const rand = mulberry32(seed ^ 0xb07);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const dt = 1 / 60;
  let nextLook = 0, busy = 0.3;
  let plan: unknown = null;
  const seen = new Map<unknown, number>();          // when the bot first noticed something
  for (let t = 0, guard = 0; !g.over && guard < 60 * 200; t += dt, guard++) {
    g.advance(dt);
    if (sk.react === Infinity) continue;
    if (g instanceof Ascent) {
      if (g.part === 'burn') {
        const key = `b${g.stage}`;
        if (plan !== key) { plan = key; nextLook = BURNS[g.stage] + gauss() * sk.timing; }
        if (g.pt >= nextLook && g.part === 'burn') g.key('act', true);
      } else if (g.part === 'stars') {
        const key = `s${g.round}`;
        if (plan !== key) { plan = key; nextLook = 1.5 + sk.act * 2; }
        if (g.pt >= nextLook) {
          const r = g.rounds[g.round];
          const ok = rand() >= sk.slip * (1 + g.round);
          g.key(String((ok ? r.answer : (r.answer + 1 + Math.floor(rand() * 2)) % 3) + 1) as '1', true);
        }
      }
      continue;
    }
    if (g instanceof Signal) {
      if (t >= nextLook) {
        nextLook = t + sk.react / 2;
        const aim = g.carrier(Math.max(0, g.t - sk.react / 2)) + gauss() * sk.timing * 0.12;
        g.move(WATERFALL.x + clamp(aim, 0, 1) * WATERFALL.w, 80);
      }
      continue;
    }
    if (g instanceof Attitude) {
      if (t >= nextLook) {
        nextLook = t + sk.react * 0.6;
        const T = g.t + g.delay();
        // aim for the part of the window the sunlit arc does not cover
        const e = g.earth(T), s = g.sun(T);
        let aim = e;
        if (Math.abs(s - e) < g.half + HOT_HALF && g.temp > 0.4) aim = s >= e ? Math.max(e - g.half * 0.75, Math.min(e, s - HOT_HALF - 2)) : Math.min(e + g.half * 0.75, Math.max(e, s + HOT_HALF + 2));
        const err = aim - g.predicted() + gauss() * sk.timing * 25;
        const dead = g.half * 0.4;
        g.key('left', err < -dead);
        g.key('right', err > dead);
      }
      continue;
    }
    if (g instanceof Sequence) {
      if (g.part === 'edit') {
        if (plan !== g.round) { plan = g.round; nextLook = g.t + g.puzzle().slots * sk.act * 2; }
        if (g.t >= nextLook && g.program.every((x) => x === null)) {
          for (const c of solve(g.puzzle().threats, g.puzzle().slots, rand, sk.lapse)) g.place(c);
          g.run();
        }
      }
      continue;
    }
    if (t < nextLook) continue;
    nextLook = t + 0.1;
    if (g instanceof Bits) {
      const f = g.flips.find((x) => x.t >= sk.react);
      if (f && t >= busy) {
        busy = t + sk.act * 1.2;
        const slip = rand() < sk.slip;
        const c = slip ? (f.c + 1) % COLS : f.c, r = slip ? f.r : clamp(f.r, 0, ROWS - 1);
        g.press(GRID.x + c * CELL + 8, GRID.y + r * CELL + 8);
      }
    } else if (g instanceof Rails) {
      // a rail that has stayed above its usual level for a moment (the longer the wait, the surer the bot)
      g.rails.forEach((r, i) => {
        const up = r.trace.slice(-30);
        const base = 0.34;
        const mean = up.reduce((a, b) => a + b, 0) / up.length;
        const high = (r.mode === 'latch' || r.mode === 'creep') ? r.t > (r.mode === 'creep' ? 1.5 : 1) + sk.react * 2 : mean > base + 0.3;
        if (!high) { seen.delete(i); return; }
        if (!seen.has(i)) { seen.set(i, t + sk.react + (rand() < sk.lapse ? 3 : 0)); return; }
        if (t >= seen.get(i)! && t >= busy) { g.press(RAILS[i].x + 5, RAILS[i].y + 5); busy = t + sk.act * 1.2; seen.delete(i); }
      });
      if (rand() < sk.slip * 0.1) g.press(RAILS[Math.floor(rand() * 6)].x + 5, RAILS[0].y + 5);
    }
  }
  return g.score();
}

export function average(id: GameId, ctx: MiniContext, sk: Skill, n = 40): { score: number; stars: number } {
  let score = 0, stars = 0;
  for (let i = 0; i < n; i++) {
    const v = play(id, 1000 + i * 7919, ctx, sk);
    score += v;
    stars += starsFor(id as MiniId, v);
  }
  return { score: score / n, stars: stars / n };
}

const isMain = import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain) {
  const variants: [string, MiniContext][] = [['bare', BARE], ['maxed', MAXED], ['maxed+prep', PREPARED(MAXED)]];
  const all = new Map<string, { score: number; stars: number }>();
  console.log(`game     | variant    | ${Object.keys(SKILLS).map((k) => k.padEnd(12)).join(' | ')}   (score, stars)`);
  for (const id of GAMES) for (const [vn, ctx] of variants) {
    const cells = Object.entries(SKILLS).map(([sn, sk]) => {
      const r = average(id, ctx, sk);
      all.set(`${id}/${vn}/${sn}`, r);
      return `${(r.score * 100).toFixed(0).padStart(3)}%  ${r.stars.toFixed(1)}★ `.padEnd(12);
    });
    console.log(`${id.padEnd(8)} | ${vn.padEnd(10)} | ${cells.join(' | ')}`);
  }
  if (process.argv[2] === 'checks') {
    let ok = true;
    const check = (name: string, pass: boolean, detail = '') => { console.log(`  ${pass ? 'pass' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`); if (!pass) ok = false; };
    const at = (id: string, v: string, s: string) => all.get(`${id}/${v}/${s}`)!.stars;
    for (const id of GAMES) for (const [v] of variants) {
      check(`${id} (${v}): idle gets nothing, novice something, average 1.3+ (under 3 unprepared), expert 2.5+`,
        at(id, v, 'idle') <= 0.1 && at(id, v, 'novice') >= 0.3 && at(id, v, 'average') >= 1.3 && (v.includes('prep') || at(id, v, 'average') < 2.96 || id === 'bits') && at(id, v, 'expert') >= 2.5,
        ['idle', 'novice', 'average', 'expert'].map((s) => at(id, v, s).toFixed(1)).join(' / '));
    }
    process.exit(ok ? 0 : 1);
  }
}
