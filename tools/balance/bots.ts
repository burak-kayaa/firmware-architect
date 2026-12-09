// Headless strategy bots that play the real game core (spec §28.2).
// Times are REAL seconds; the game clock runs speed x faster. Bots do not use the automation
// upgrades (they are the automation) and play with system events switched off, so runs are
// deterministic; tools/balance/run.ts measures the event impact separately.

import { advance } from '../../src/core/game/advance.ts';
import {
  CLICK_MAX_PER_SEC, buy, buyableCandidates, clickValue, costFor, fixEvent, researchAvailable, researchSlots, snapshotOf,
  startResearch, statsOf, type Candidate,
} from '../../src/core/game/engine.ts';
import { newGame, type GameState, type Speed } from '../../src/core/game/state.ts';
import { RESEARCH, type ResearchDef } from '../../src/core/content/research.ts';
import { UPGRADE_BY_ID } from '../../src/core/content/upgrades.ts';
import type { UpgradeDef } from '../../src/core/sim/model.ts';
import { mulberry32 } from '../../src/core/rng.ts';

export interface Ctx { t: number; state: GameState; rate: number; speed: number }
export interface Bot {
  name: string;
  clicksPerSec: (t: number) => number;
  checkEvery: number;                 // 0 = always attentive; N = idle player checks every N real seconds
  choose: (ctx: Ctx) => Candidate | null;
  informational?: boolean;
}

const minBy = <T>(xs: T[], f: (x: T) => number): T | null =>
  xs.reduce<T | null>((best, x) => (best === null || f(x) < f(best) ? x : best), null);

export const isFirmware = (d: UpgradeDef) => d.firmware === true;
export const isHardware = (d: UpgradeDef) => d.kind === 'infrastructure' && !d.firmware;

const hypothetical = (state: GameState, id: string): GameState =>
  ({ ...state, levels: { ...state.levels, [id]: (state.levels[id] ?? 0) + 1 }, credits: Infinity });

/** Payback-time greedy with a 2-step lookahead for zero-gain enablers. */
export function greedy(ctx: Ctx, weight: (d: UpgradeDef) => number = () => 1): Candidate | null {
  const base = snapshotOf(ctx.state).income;
  const cs = buyableCandidates(ctx.state);
  let best: Candidate | null = null;
  let bestScore = Infinity;
  const consider = (first: Candidate, cost: number, delta: number, w: number) => {
    if (delta <= base * 1e-9) return;
    const wait = Math.max(0, (cost - ctx.state.credits) / ctx.rate);
    const score = wait + (cost / (delta * ctx.speed)) * w;
    if (score < bestScore) { bestScore = score; best = first; }
  };
  for (const c of cs) consider(c, c.cost, c.delta, weight(c.def));
  for (const a of cs) {
    if (a.delta > base * 1e-9) continue;          // only zero-gain enablers get lookahead
    if (a.delta < -0.05 * base) continue;          // a sane player never accepts a big loss as a stepping stone
    if (a.def.kind === 'automation') continue;
    const h = hypothetical(ctx.state, a.def.id);
    for (const b of buyableCandidates(h)) {
      consider(a, a.cost + b.cost, b.after.income - base, Math.max(weight(a.def), weight(b.def)));
    }
  }
  // nothing helps right now: buy the cheapest upgrade that costs at most 5 % income (a stepping stone), like a human would
  return best ?? minBy(cs.filter((c) => c.def.kind !== 'automation' && c.delta >= -0.05 * base), (c) => c.cost);
}

/** "Solve the active bottleneck": cheapest upgrade that raises the binding capacity, as long as it is
 *  within ~10 minutes of income. A human following the bottleneck indicator still does not stare at an
 *  unaffordable fix for hours while the store offers a cheap +100 % upgrade; then it plays greedy. */
export function solver(ctx: Ctx): Candidate | null {
  const now = snapshotOf(ctx.state);
  const cs = buyableCandidates(ctx.state);
  const reachable = (c: Candidate) => c.cost <= ctx.state.credits + ctx.rate * SOLVER_HORIZON_S;
  const positive = cs.filter((c) => c.delta > now.income * 1e-9 && reachable(c));
  if (now.binding) {
    const b = now.binding;
    const fixes = positive.filter((c) => c.after.caps[b] > now.caps[b] * 1.0001);
    if (fixes.length) return minBy(fixes, (c) => c.cost);
  }
  const prod = positive.filter((c) => c.def.kind === 'production');
  if (prod.length) return minBy(prod, (c) => c.cost);
  return greedy(ctx);
}
const SOLVER_HORIZON_S = 600;

export function maxGain(ctx: Ctx): Candidate | null {
  const now = snapshotOf(ctx.state);
  const cs = buyableCandidates(ctx.state).filter((c) => c.delta > now.income * 1e-9);
  if (!cs.length) return greedy(ctx);
  return cs.reduce((a, b) => (b.delta > a.delta ? b : a));
}

export function cheapest(ctx: Ctx): Candidate | null {
  const base = snapshotOf(ctx.state).income;
  return minBy(buyableCandidates(ctx.state).filter((c) => c.def.kind !== 'automation' && c.delta >= -0.05 * base), (c) => c.cost);
}

function randomBot(seed: number): Bot {
  const rnd = mulberry32(seed);
  let pending: string | null = null;
  let pendingLevel = -1;
  return {
    name: `random#${seed}`, clicksPerSec: () => 0, checkEvery: 0,
    choose: (ctx) => {
      const base = snapshotOf(ctx.state).income;
      const cs = buyableCandidates(ctx.state).filter((c) => c.def.kind !== 'automation' && c.delta >= -0.05 * base);
      const keep = cs.find((c) => c.def.id === pending && c.level === pendingLevel);
      if (keep) return keep;
      if (!cs.length) return null;
      // random among what is reachable within 10 minutes; if nothing is, the cheapest thing in the store
      const reachable = cs.filter((c) => c.cost <= ctx.state.credits + ctx.rate * 600);
      const pick = reachable.length ? reachable[Math.floor(rnd() * reachable.length)] : minBy(cs, (c) => c.cost)!;
      pending = pick.def.id;
      pendingLevel = pick.level;
      return pick;
    },
  };
}

const activeClicks = (t: number) => (t < 600 ? 4 : 0);
export const IDLE_ACTIVE_START_S = 300;

export const BOTS: Bot[] = [
  { name: 'greedy-active', clicksPerSec: activeClicks, checkEvery: 0, choose: (c) => greedy(c) },
  { name: 'greedy-noclick', clicksPerSec: () => 0, checkEvery: 0, choose: (c) => greedy(c) },
  { name: 'bottleneck-solver', clicksPerSec: () => 0, checkEvery: 0, choose: solver },
  { name: 'hardware-first', clicksPerSec: () => 0, checkEvery: 0, choose: (c) => greedy(c, (d) => (isFirmware(d) ? 4 : 1)) },
  { name: 'firmware-first', clicksPerSec: () => 0, checkEvery: 0, choose: (c) => greedy(c, (d) => (isHardware(d) ? 4 : 1)) },
  { name: 'cheapest-first', clicksPerSec: () => 0, checkEvery: 0, choose: cheapest },
  { name: 'idle-15min', clicksPerSec: () => 0, checkEvery: 900, choose: (c) => greedy(c) },
  { name: 'max-gain', clicksPerSec: () => 0, checkEvery: 0, choose: maxGain, informational: true },
];
export const RANDOM_BOTS = (n: number) => Array.from({ length: n }, (_, i) => randomBot(i + 1));

// ---------------------------------------------------------------------------
// Research policy shared by all bots: keep slots busy with the cheapest available project.
// ---------------------------------------------------------------------------
function researchTarget(state: GameState): ResearchDef | null {
  if (state.research.active.length >= researchSlots(state)) return null;
  const avail = RESEARCH.filter((r) => researchAvailable(state, r));
  return minBy(avail, (r) => r.cost);
}

/** R&D Lab has no direct income effect: bots buy it when research is the pacing limit. */
function labTarget(state: GameState, income: number, speed: number): Candidate | null {
  const lab = buyableCandidates(state).find((c) => c.def.id === 'rnd_lab');
  if (!lab) return null;
  return lab.cost <= income * speed * 300 ? lab : null;
}

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------
export interface Purchase { t: number; id: string; level: number; cost: number; incomeBefore: number; incomeAfter: number; binding: string; era: number }
export interface RunResult {
  bot: string; speed: number; log: Purchase[]; research: { t: number; id: string }[];
  incomeAt: Record<number, number>; eraAt: Record<number, number>; completedAt: number | null;
  firstBottleneck: number | null; maxGapAfter60s: number; maxGapEra: Record<number, number>;
  bindingTime: Record<number, Record<string, number>>; researchIdle: number; final: GameState; tEnd: number;
  eventsSeen: number;
}

/** off: deterministic runs without events; ignore: events run their course; fix: an attentive player fixes each within ~10 s. */
export type EventPolicy = 'off' | 'ignore' | 'fix';
const FIX_REACTION_S = 10;

export const SAMPLE_MINUTES = [1, 5, 15, 30, 60, 120, 180, 240, 360, 480, 600, 720, 900, 1080];

export function run(bot: Bot, tEnd = 18 * 3600, speed: Speed = 1, opts: { stopWhenComplete?: boolean; events?: EventPolicy; onStep?: (t: number, state: GameState) => void } = {}): RunResult {
  const events = opts.events ?? 'off';
  const state = newGame(0);
  state.started = true;
  state.settings.speed = speed;
  let t = 0;
  const log: Purchase[] = [];
  const researchLog: { t: number; id: string }[] = [];
  const incomeAt: Record<number, number> = {};
  const eraAt: Record<number, number> = { 1: 0 };
  const bindingTime: Record<number, Record<string, number>> = {};
  const maxGapEra: Record<number, number> = {};
  let sampleIdx = 0;
  let firstBottleneck: number | null = null;
  let completedAt: number | null = null;
  let lastBuy = 0;
  let maxGap = 0;
  let nextCheck = 0;
  let researchIdle = 0;

  const noteEra = () => {
    const era = snapshotOf(state).era;
    for (let e = 2; e <= era; e++) if (eraAt[e] === undefined) eraAt[e] = t;
    if (completedAt === null && statsOf(state)['sys.complete'] >= 1) completedAt = t;
  };
  const gap = (now: number) => {
    if (now > 60) {
      const g = now - lastBuy;
      maxGap = Math.max(maxGap, g);
      const era = snapshotOf(state).era;
      maxGapEra[era] = Math.max(maxGapEra[era] ?? 0, g);
    }
    lastBuy = now;
  };

  while (t < tEnd - 1e-9) {
    opts.onStep?.(t, state);
    if (opts.stopWhenComplete && completedAt !== null) break;
    const s = snapshotOf(state);
    if (firstBottleneck === null && s.binding && s.efficiency < 0.95) firstBottleneck = t;
    const cps = Math.min(bot.clicksPerSec(t), CLICK_MAX_PER_SEC);
    const clickRate = cps * clickValue(state);
    const rate = s.income * speed + clickRate;
    const alwaysOn = bot.checkEvery === 0 || t < IDLE_ACTIVE_START_S;
    const attentive = alwaysOn || t >= nextCheck - 1e-9;
    let wait = 30;

    if (attentive && events === 'fix') for (const e of [...state.events.active]) fixEvent(state, e.id);
    if (attentive) {
      // 1) research first: cheap, and it gates content
      const r = researchTarget(state);
      if (r && state.credits >= r.cost - 1e-9) {
        startResearch(state, r.id);
        researchLog.push({ t, id: r.id });
        continue;
      }
      // 2) R&D lab when research is the limit
      const lab = researchTarget(state) === null && state.research.active.length > 0 ? labTarget(state, s.income, speed) : null;
      if (lab && state.credits >= lab.cost - 1e-6) {
        buy(state, lab.def.id);
        log.push({ t, id: lab.def.id, level: state.levels[lab.def.id], cost: lab.cost, incomeBefore: s.income, incomeAfter: s.income, binding: s.binding ?? '-', era: s.era });
        continue;
      }
      // 3) upgrades
      const target = bot.choose({ t, state, rate, speed });
      if (target && state.credits >= target.cost - 1e-6) {
        const res = buy(state, target.def.id);
        if (res.ok) {
          gap(t);
          const sa = snapshotOf(state);
          log.push({ t, id: target.def.id, level: state.levels[target.def.id], cost: res.cost!, incomeBefore: s.income, incomeAfter: sa.income, binding: sa.binding ?? '-', era: sa.era });
          noteEra();
          continue;
        }
      }
      if (!alwaysOn) { nextCheck = t + bot.checkEvery; wait = nextCheck - t; }
      else {
        const waits: number[] = [];
        if (target) waits.push((target.cost - state.credits) / rate);
        if (r) waits.push((r.cost - state.credits) / rate);
        for (const a of state.research.active) {
          const def = RESEARCH.find((x) => x.id === a.id)!;
          waits.push((def.duration - a.progress) / (statsOf(state)['rnd.speed'] * speed) + 1e-3);
        }
        wait = waits.length ? Math.max(1e-3, Math.min(...waits)) : 60;
      }
    } else {
      wait = nextCheck - t;
    }
    let dt = Math.max(1e-3, wait);
    if (sampleIdx < SAMPLE_MINUTES.length) dt = Math.min(dt, SAMPLE_MINUTES[sampleIdx] * 60 - t);
    if (t < 600) dt = Math.min(dt, 600 - t);
    dt = Math.min(dt, tEnd - t, 600);
    if (events === 'fix' && alwaysOn) dt = Math.min(dt, FIX_REACTION_S / speed);
    dt = Math.max(dt, 1e-3);
    if (state.research.active.length < researchSlots(state) && researchTarget(state) === null) researchIdle += 0;
    else if (state.research.active.length === 0) researchIdle += dt;
    const era = s.era;
    bindingTime[era] ??= {};
    bindingTime[era][s.binding ?? 'none'] = (bindingTime[era][s.binding ?? 'none'] ?? 0) + dt;
    state.credits += clickRate * dt;
    advance(state, dt * speed, { events: events !== 'off', automation: false });
    t += dt;
    noteEra();
    while (sampleIdx < SAMPLE_MINUTES.length && t >= SAMPLE_MINUTES[sampleIdx] * 60 - 1e-9) {
      incomeAt[SAMPLE_MINUTES[sampleIdx]] = snapshotOf(state).income;
      sampleIdx++;
    }
  }
  const contentLeft = buyableCandidates(state).some((c) => c.def.kind !== 'automation' && c.delta > 0);
  if (t > 60 && contentLeft) gap(t);
  return {
    bot: bot.name, speed, log, research: researchLog, incomeAt, eraAt, completedAt, firstBottleneck,
    maxGapAfter60s: maxGap, maxGapEra, bindingTime, researchIdle, final: state, tEnd: t, eventsSeen: state.stats.eventsTotal,
  };
}

export const upgradeName = (id: string) => UPGRADE_BY_ID[id]?.name ?? id;
export { costFor };
