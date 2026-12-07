// Firmware Architect: headless economy simulator (design-phase prototype).
//
//   node prototype/balance-model/sim.ts            # everything
//   node prototype/balance-model/sim.ts pacing     # bot pacing table
//   node prototype/balance-model/sim.ts log        # greedy bot purchase log
//   node prototype/balance-model/sim.ts moments    # snapshots at key moments
//   node prototype/balance-model/sim.ts catalog    # first purchase time of every upgrade level
//   node prototype/balance-model/sim.ts whatif     # what-if preview at the first bottleneck
//   node prototype/balance-model/sim.ts checks     # property checks
//   node prototype/balance-model/sim.ts speed      # game-speed setting (fast mode) comparison
//
// Requires Node >= 22.18 / 23.6 (native TypeScript type stripping).

import { BASE, CATALOGUE } from './content.ts';
import {
  CLICK_MAX_PER_SEC, OFFLINE_CAP_S, RESOURCES, clickValue, computeStats, costOf, evaluate,
  isRetired, maxLevelOf, offlineEarnings, reqsMet, violations,
  type Levels, type Resource, type Snapshot, type UpgradeDef,
} from './model.ts';

// ---------------------------------------------------------------------------
// Game facade (what the real game's core will expose)
// ---------------------------------------------------------------------------
const cache = new Map<string, Snapshot>();
const keyOf = (levels: Levels) => CATALOGUE.map((d) => levels[d.id] ?? 0).join(',');

export function snap(levels: Levels): Snapshot {
  const k = keyOf(levels);
  let s = cache.get(k);
  if (!s) {
    s = evaluate(computeStats(BASE, CATALOGUE, levels));
    cache.set(k, s);
  }
  return s;
}

interface Candidate {
  def: UpgradeDef; level: number; cost: number; after: Levels;
  snapAfter: Snapshot; delta: number; blocked: string[];
}

export function candidates(levels: Levels): Candidate[] {
  const stats = computeStats(BASE, CATALOGUE, levels);
  const now = snap(levels);
  const nowViolations = violations(now);
  const out: Candidate[] = [];
  for (const def of CATALOGUE) {
    const lvl = levels[def.id] ?? 0;
    if (lvl >= maxLevelOf(def, stats) || !reqsMet(def, levels) || isRetired(def, levels)) continue;
    const after = { ...levels, [def.id]: lvl + 1 };
    const sa = snap(after);
    out.push({
      def, level: lvl, cost: costOf(def, lvl), after, snapAfter: sa,
      delta: sa.income - now.income,
      blocked: violations(sa).filter((v) => !nowViolations.includes(v)),
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Strategy bots
// ---------------------------------------------------------------------------
interface Ctx { t: number; credits: number; levels: Levels; rate: number; speed: number } // speed = game-clock multiplier
interface Bot {
  name: string;
  clicksPerSec: (t: number) => number;
  checkEvery: number;                 // 0 = always attentive; N = idle player checks every N s
  choose: (ctx: Ctx) => Candidate | null;
  informational?: boolean;            // deliberately naive: reported, but not held to the stall check
}

const minBy = <T>(xs: T[], f: (x: T) => number): T | null =>
  xs.reduce<T | null>((best, x) => (best === null || f(x) < f(best) ? x : best), null);

const FIRMWARE_LIKE = new Set([
  'polling_optimization', 'interrupt_firmware', 'state_machine', 'dma_controller', 'rtos',
  'compiler_optimization', 'binary_protocol', 'buffer_optimization', 'power_management',
  'dynamic_clock_scaling', 'watchdog_timer',
]);
const isHardware = (d: UpgradeDef) => d.kind === 'infrastructure' && !FIRMWARE_LIKE.has(d.id);
const isFirmware = (d: UpgradeDef) => FIRMWARE_LIKE.has(d.id);

/** Payback-time greedy with a 2-step lookahead for zero-gain enablers. */
function greedy(ctx: Ctx, weight: (d: UpgradeDef) => number = () => 1): Candidate | null {
  const base = snap(ctx.levels).income;
  const cs = candidates(ctx.levels).filter((c) => c.blocked.length === 0);
  let best: Candidate | null = null;
  let bestScore = Infinity;
  const consider = (first: Candidate, cost: number, delta: number, w: number) => {
    if (delta <= 1e-9) return;
    const wait = Math.max(0, (cost - ctx.credits) / ctx.rate);
    const score = wait + (cost / (delta * ctx.speed)) * w;   // both terms in real seconds, as the UI shows them
    if (score < bestScore) { bestScore = score; best = first; }
  };
  for (const c of cs) consider(c, c.cost, c.delta, weight(c.def));
  for (const a of cs) {
    if (a.delta > 1e-9) continue;     // only zero-gain enablers get lookahead
    if (a.delta < -0.05 * base) continue; // a sane player never accepts a big loss as a stepping stone
    for (const b of candidates(a.after)) {
      if (b.blocked.length) continue;
      consider(a, a.cost + b.cost, b.snapAfter.income - base, Math.max(weight(a.def), weight(b.def)));
    }
  }
  return best ?? minBy(cs.filter((c) => c.delta >= -0.05 * base), (c) => c.cost);
}

/** "Solve the active bottleneck": cheapest upgrade that raises the binding capacity. */
function solver(ctx: Ctx): Candidate | null {
  const now = snap(ctx.levels);
  const cs = candidates(ctx.levels).filter((c) => c.blocked.length === 0);
  const positive = cs.filter((c) => c.delta > 1e-9);
  if (now.binding) {
    const b = now.binding;
    const fixes = positive.filter((c) => c.snapAfter.caps[b] > now.caps[b] * 1.0001);
    if (fixes.length) return minBy(fixes, (c) => c.cost);
  }
  const prod = positive.filter((c) => c.def.kind === 'production');
  if (prod.length) return minBy(prod, (c) => c.cost);
  return greedy(ctx);
}

/** "Biggest income gain" (spec §28.2): ignores cost entirely and waits for its pick. */
function maxGain(ctx: Ctx): Candidate | null {
  const cs = candidates(ctx.levels).filter((c) => c.blocked.length === 0 && c.delta > 1e-9);
  if (!cs.length) return greedy(ctx);
  return cs.reduce((a, b) => (b.delta > a.delta ? b : a));
}

function cheapest(ctx: Ctx): Candidate | null {
  const base = snap(ctx.levels).income;
  return minBy(candidates(ctx.levels).filter((c) => c.blocked.length === 0 && c.delta >= -0.05 * base), (c) => c.cost);
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomBot(seed: number): Bot {
  const rnd = mulberry32(seed);
  let pending: string | null = null;
  let pendingLevel = -1;
  return {
    name: `random#${seed}`, clicksPerSec: () => 0, checkEvery: 0,
    choose: (ctx) => {
      const cs = candidates(ctx.levels).filter((c) => c.blocked.length === 0);
      const keep = cs.find((c) => c.def.id === pending && c.level === pendingLevel);
      if (keep) return keep;
      if (!cs.length) return null;
      // random, but biased towards things affordable within ~10 min (a human would)
      const reachable = cs.filter((c) => c.cost <= ctx.credits + ctx.rate * 600);
      const pool = reachable.length ? reachable : cs;
      const pick = pool[Math.floor(rnd() * pool.length)];
      pending = pick.def.id;
      pendingLevel = pick.level;
      return pick;
    },
  };
}

const activeClicks = (t: number) => (t < 600 ? 4 : 0);   // clicks for the first 10 minutes
const IDLE_ACTIVE_START_S = 300;                           // idle bot plays actively for 5 min first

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

// ---------------------------------------------------------------------------
// Runner
// ---------------------------------------------------------------------------
interface Purchase { t: number; id: string; level: number; cost: number; incomeBefore: number; incomeAfter: number; binding: string }
interface RunResult {
  bot: string; log: Purchase[]; incomeAt: Record<number, number>; potentialAt: Record<number, number>;
  firstBottleneck: number | null; era2: number | null; era3: number | null;
  maxGapAfter60s: number; bindingTime: Record<string, number>; finalLevels: Levels;
  states: { t: number; levels: Levels }[];
}

/** timeScale = game-speed setting: the game clock runs k× faster (passive income × k). Times are REAL seconds;
 *  player behaviour (clicks per second, idle check interval) stays in real time. */
export function run(bot: Bot, tEnd = 120 * 60, timeScale = 1): RunResult {
  let t = 0;
  let credits = 0;
  let levels: Levels = {};
  const log: Purchase[] = [];
  const states: { t: number; levels: Levels }[] = [{ t: 0, levels }];
  const incomeAt: Record<number, number> = {};
  const potentialAt: Record<number, number> = {};
  const sampleMinutes = [0.25, 1, 5, 10, 15, 30, 45, 60, 90, 120];
  let sampleIdx = 0;
  const bindingTime: Record<string, number> = {};
  let firstBottleneck: number | null = null;
  let era2: number | null = null;
  let era3: number | null = null;
  let lastBuy = 0;
  let maxGap = 0;
  let nextCheck = 0;

  const record = () => {
    const s = snap(levels);
    if (firstBottleneck === null && s.binding && s.efficiency < 0.95) firstBottleneck = t;
    if (era2 === null && s.era >= 2) era2 = t;
    if (era3 === null && s.era >= 3) era3 = t;
  };

  while (t < tEnd - 1e-9) {
    const s = snap(levels);
    const cps = Math.min(bot.clicksPerSec(t), CLICK_MAX_PER_SEC);
    const rate = s.income * timeScale + cps * clickValue(s);
    const alwaysOn = bot.checkEvery === 0 || t < IDLE_ACTIVE_START_S;
    const attentive = alwaysOn || t >= nextCheck - 1e-9;
    let wait: number;

    if (attentive) {
      const target = bot.choose({ t, credits, levels, rate, speed: timeScale });
      // idle player: buys while its pick is affordable, then leaves until the next check
      if (!alwaysOn && !(target && credits >= target.cost - 1e-6)) {
        nextCheck = t + bot.checkEvery;
        wait = nextCheck - t;
      }
      if (target && credits >= target.cost - 1e-6) {
        credits -= target.cost;
        const incomeBefore = snap(levels).income;
        levels = target.after;
        if (t > 60) maxGap = Math.max(maxGap, t - lastBuy);
        lastBuy = t;
        const sa = snap(levels);
        log.push({ t, id: target.def.id, level: target.level + 1, cost: target.cost, incomeBefore, incomeAfter: sa.income, binding: sa.binding ?? '-' });
        states.push({ t, levels });
        record();
        continue;
      }
      if (alwaysOn) wait = target ? (target.cost - credits) / rate : 30;
      else wait = nextCheck - t;
    } else {
      wait = nextCheck - t;
    }
    let dt = Math.max(1e-6, wait);
    if (sampleIdx < sampleMinutes.length) dt = Math.min(dt, sampleMinutes[sampleIdx] * 60 - t);
    if (t < 600) dt = Math.min(dt, 600 - t);           // click-phase boundary
    dt = Math.min(dt, tEnd - t);
    dt = Math.max(dt, 1e-6);
    credits += rate * dt;
    if (era3 === null && t < 90 * 60) bindingTime[s.binding ?? 'none'] = (bindingTime[s.binding ?? 'none'] ?? 0) + dt;
    t += dt;
    while (sampleIdx < sampleMinutes.length && t >= sampleMinutes[sampleIdx] * 60 - 1e-9) {
      incomeAt[sampleMinutes[sampleIdx]] = snap(levels).income;
      potentialAt[sampleMinutes[sampleIdx]] = snap(levels).potential;
      sampleIdx++;
    }
  }
  // trailing gap counts only if something was still purchasable (otherwise: content finished)
  const contentLeft = candidates(levels).some((c) => c.blocked.length === 0);
  if (t > 60 && contentLeft) maxGap = Math.max(maxGap, t - lastBuy);
  return { bot: bot.name, log, incomeAt, potentialAt, firstBottleneck, era2, era3, maxGapAfter60s: maxGap, bindingTime, finalLevels: levels, states };
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------
export function fmt(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  const a = Math.abs(n);
  if (a >= 1e12) return (n / 1e12).toFixed(2) + 'T';
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  if (a >= 100) return n.toFixed(0);
  if (a >= 10) return n.toFixed(1);
  return n.toFixed(2);
}
const mmss = (s: number | null) => (s === null ? '—' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`);
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

function describe(s: Snapshot): string {
  const caps = RESOURCES.map((r) => `${r}=${fmt(s.caps[r])}`).join(' ');
  return [
    `demand=${fmt(s.demand)} ops/s  throughput=${fmt(s.throughput)}  eff=${pct(s.efficiency)}  value/op=${s.valuePerOp.toFixed(3)}`,
    `income=${fmt(s.income)}/s  potential=${fmt(s.potential)}/s  binding=${s.binding ?? 'none'}`,
    `caps(ops/s): ${caps}`,
    `cpu: f=${s.fNomMHz.toFixed(0)}->${s.fEffMHz.toFixed(1)} MHz (${s.limitReason})  load=${pct(s.cpuLoad)}  uSched=${pct(s.uSched)}` +
      `  time/op: compute=${(s.cpuTime.compute * 1e3).toFixed(3)}ms isr=${(s.cpuTime.isr * 1e3).toFixed(3)}ms` +
      ` waitSensor=${(s.cpuTime.waitSensor * 1e3).toFixed(3)}ms waitTx=${(s.cpuTime.waitTx * 1e3).toFixed(3)}ms`,
    `ram: static=${fmt(s.ramStaticB)}B used=${fmt(s.ramUsedB)}B demand=${fmt(s.ramDemandB)}B cap=${fmt(s.ramCapB)}B` +
      `  flash=${s.flashUsedKB.toFixed(1)}/${s.flashCapKB}KB  link=${fmt(s.linkBps)}B/s util=${pct(s.busUtil)}`,
    `power=${s.powermW.toFixed(0)}/${s.supplymW}mW (fixed ${s.fixedmW.toFixed(0)})  thermalCap=${s.thermalCapmW.toFixed(0)}mW  temp=${s.tempC.toFixed(1)}C  era=${s.era}`,
  ].map((l) => '    ' + l).join('\n');
}

// ---------------------------------------------------------------------------
// Reports
// ---------------------------------------------------------------------------
function pacingReport(results: RunResult[]) {
  const mins = [1, 5, 15, 30, 60, 90, 120];
  console.log('\n## Pacing (income credits/s at minute N)\n');
  console.log(['bot', '1st buy', '#buys@60s', '1st bottleneck', 'era2', 'era3(RTOS)', ...mins.map((m) => `@${m}m`), 'maxGap', '#buys'].join(' | '));
  for (const r of results) {
    const first = r.log[0]?.t ?? null;
    const buys60 = r.log.filter((p) => p.t <= 60).length;
    console.log([
      r.bot, mmss(first), buys60, mmss(r.firstBottleneck), mmss(r.era2), mmss(r.era3),
      ...mins.map((m) => fmt(r.incomeAt[m] ?? NaN)), mmss(r.maxGapAfter60s), r.log.length,
    ].join(' | '));
  }
  console.log('\n## Time spent per binding resource (share of time until Era 3 or 90 min)\n');
  for (const r of results) {
    const total = Object.values(r.bindingTime).reduce((a, b) => a + b, 0);
    const parts = Object.entries(r.bindingTime).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v / total)}`);
    console.log(`${r.bot}: ${parts.join(', ')}`);
  }
}

function logReport(r: RunResult) {
  console.log(`\n## Purchase log: ${r.bot}\n`);
  console.log('time | upgrade | lvl | cost | income before -> after | payback | binding after');
  for (const p of r.log) {
    const d = p.incomeAfter - p.incomeBefore;
    const payback = d > 1e-9 ? mmss(p.cost / d) : '—';
    console.log(`${mmss(p.t)} | ${p.id} | ${p.level} | ${fmt(p.cost)} | ${fmt(p.incomeBefore)} -> ${fmt(p.incomeAfter)} | ${payback} | ${p.binding}`);
  }
}

function momentsReport(r: RunResult) {
  console.log(`\n## Key moments (${r.bot})\n`);
  const seen = new Set<string>();
  const show = (label: string, i: number) => {
    const st = r.states[i];
    console.log(`\n### ${label} @ ${mmss(st.t)}`);
    console.log(describe(snap(st.levels)));
  };
  show('Start', 0);
  for (let i = 1; i < r.states.length; i++) {
    const s = snap(r.states[i].levels);
    const prev = snap(r.states[i - 1].levels);
    const b = s.binding;
    if (b && !seen.has(b) && s.efficiency < 0.97) { seen.add(b); show(`First ${b.toUpperCase()} bottleneck`, i); }
    if (s.era > prev.era) show(`Era ${s.era} reached`, i);
    if (s.limitReason !== 'none' && !seen.has('limit-' + s.limitReason)) {
      seen.add('limit-' + s.limitReason);
      show(`First ${s.limitReason} clock limiting`, i);
    }
  }
  show('End of run', r.states.length - 1);
}

function checks(results: RunResult[]) {
  console.log('\n## Property checks\n');
  let ok = true;
  const fail = (msg: string) => { ok = false; console.log('  FAIL ' + msg); };
  const pass = (msg: string) => console.log('  pass ' + msg);

  // 1. Determinism
  const a = run(BOTS[0]); const b = run(BOTS[0]);
  JSON.stringify(a.log) === JSON.stringify(b.log) ? pass('determinism: identical runs produce identical logs') : fail('determinism');

  // 2. Tick-rate independence (steady-state integration)
  const s = snap(results[0].states[Math.floor(results[0].states.length / 2)].levels);
  const integrate = (dt: number) => { let c = 0; for (let t = 0; t < 600 - 1e-9; t += dt) c += s.income * dt; return c; };
  const c60 = integrate(1 / 60), c5 = integrate(1 / 5), c1 = integrate(600);
  Math.abs(c60 - c1) / c1 < 1e-6 && Math.abs(c5 - c1) / c1 < 1e-6
    ? pass(`tick independence: 600 s at 60/5/once Hz -> ${fmt(c60)} / ${fmt(c5)} / ${fmt(c1)}`)
    : fail(`tick independence ${c60} ${c5} ${c1}`);

  // 3. Snapshot sanity over every visited state of every bot (+ random bots)
  const extra = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => run(randomBot(seed)));
  const all = [...results, ...extra];
  let insane = 0;
  let worstProd = { rel: 0, where: '' };
  let worstInfra = { rel: 0, where: '' };
  for (const r of all) {
    for (const st of r.states) {
      const sn = snap(st.levels);
      const nums = [sn.demand, sn.throughput, sn.income, sn.powermW, sn.ramUsedB, sn.fEffMHz, sn.tempC];
      if (nums.some((x) => !Number.isFinite(x) || x < 0) || sn.throughput > sn.demand + 1e-9 || sn.income <= 0) insane++;
      for (const c of candidates(st.levels)) {
        if (c.blocked.length) continue;
        const rel = c.delta / sn.income;
        const where = `${c.def.id}->L${c.level + 1} @ ${r.bot} ${mmss(st.t)} (binding ${sn.binding ?? 'none'})`;
        if (c.def.kind === 'production' && rel < worstProd.rel) worstProd = { rel, where };
        if (c.def.kind === 'infrastructure' && rel < worstInfra.rel) worstInfra = { rel, where };
      }
    }
  }
  insane === 0 ? pass('snapshot sanity: finite, non-negative, throughput <= demand, income > 0') : fail(`snapshot sanity: ${insane} bad states`);
  worstProd.rel > -0.05
    ? pass(`production purchases never cost > 5 % income (worst ${(worstProd.rel * 100).toFixed(2)}%: ${worstProd.where || 'none'})`)
    : fail(`production purchase reduces income ${(worstProd.rel * 100).toFixed(2)}%: ${worstProd.where}`);
  console.log(`  info worst infrastructure trade-off: ${(worstInfra.rel * 100).toFixed(2)}% ${worstInfra.where || ''}`);

  // 4. No economic deadlock: every bot (incl. random) keeps buying
  const naive = new Set(BOTS.filter((b) => b.informational).map((b) => b.name));
  const held = all.filter((r) => !naive.has(r.bot));
  const stalls = held.filter((r) => r.maxGapAfter60s > 20 * 60);
  stalls.length === 0
    ? pass(`no stalls: max gap between purchases <= 20 min for all ${held.length} runs (worst ${mmss(Math.max(...held.map((r) => r.maxGapAfter60s)))})`)
    : fail(`stalls: ${stalls.map((r) => `${r.bot} ${mmss(r.maxGapAfter60s)}`).join(', ')}`);
  for (const r of all.filter((x) => naive.has(x.bot))) {
    console.log(`  info naive strategy ${r.bot}: max gap ${mmss(r.maxGapAfter60s)}, era2 ${r.era2 === null ? '—' : mmss(r.era2)}, income @60m ${fmt(r.incomeAt[60] ?? 0)}`);
  }
  const randomEnd = extra.map((r) => r.incomeAt[120] ?? 0);
  console.log(`  info random bots income @120m: ${randomEnd.map(fmt).join(', ')}`);

  // 5. Offline earnings guards
  const off = snap(results[0].finalLevels);
  offlineEarnings(off, -3600) === 0 && offlineEarnings(off, OFFLINE_CAP_S * 3) === offlineEarnings(off, OFFLINE_CAP_S)
    ? pass('offline: negative elapsed -> 0, elapsed capped at 8 h')
    : fail('offline guards');

  console.log(ok ? '\nALL CHECKS PASSED' : '\nSOME CHECKS FAILED');
  return ok;
}

function catalogReport(results: RunResult[]) {
  const engaged = results.filter((r) => ['greedy-noclick', 'bottleneck-solver', 'hardware-first', 'firmware-first'].includes(r.bot));
  console.log('\n## Catalogue usage (first purchase time per strategy; * = income gain when bought)\n');
  console.log(['upgrade', 'lvl', 'cost', ...engaged.map((r) => r.bot)].join(' | '));
  const dead: string[] = [];
  for (const def of CATALOGUE) {
    const maxL = Math.max(def.maxLevel, 0);
    for (let lvl = 1; lvl <= maxL; lvl++) {
      const cells = engaged.map((r) => {
        const p = r.log.find((x) => x.id === def.id && x.level === lvl);
        if (!p) return '—';
        return mmss(p.t) + (p.incomeAfter > p.incomeBefore * 1.0005 ? '*' : '');
      });
      if (cells.every((c) => c === '—')) continue;
      if (!cells.some((c) => c.endsWith('*'))) dead.push(`${def.id} L${lvl}`);
      console.log([def.id, lvl, fmt(costOf(def, lvl - 1)), ...cells].join(' | '));
    }
  }
  console.log(`\nNever an immediate income gain in any engaged strategy: ${dead.join(', ') || 'none'}`);
}

function whatIfReport(r: RunResult) {
  const i = r.states.findIndex((st) => { const s = snap(st.levels); return s.binding !== null && s.efficiency < 0.95; });
  if (i < 0) return;
  const st = r.states[i];
  const now = snap(st.levels);
  console.log(`\n## What-if preview at first bottleneck (${r.bot} @ ${mmss(st.t)}, binding ${now.binding})\n`);
  console.log(`current: income ${fmt(now.income)}/s, potential ${fmt(now.potential)}/s, cpu load ${pct(now.cpuLoad)}`);
  console.log('candidate | cost | income after | delta | payback | binding after | cpu cap after');
  const cs = candidates(st.levels).filter((c) => !c.blocked.length).sort((a, b) => b.delta - a.delta);
  for (const c of cs) {
    console.log(`${c.def.id} L${c.level + 1} | ${fmt(c.cost)} | ${fmt(c.snapAfter.income)} | ${c.delta >= 0 ? '+' : ''}${fmt(c.delta)} | ${c.delta > 1e-9 ? mmss(c.cost / c.delta) : '—'} | ${c.snapAfter.binding ?? 'none'} | ${fmt(c.snapAfter.caps.cpu)}`);
  }
}

function speedReport() {
  console.log('\n## Game speed setting (game clock × k; all times are real time)\n');
  console.log('bot | speed | 1st buy | #buys@60s | 1st bottleneck | era2 | era3 | last purchase | content done | maxGap');
  for (const name of ['greedy-active', 'greedy-noclick', 'firmware-first', 'idle-15min']) {
    const bot = BOTS.find((b) => b.name === name)!;
    for (const k of [1, 3, 10]) {
      const r = run(bot, 120 * 60, k);
      const last = r.log.length ? r.log[r.log.length - 1].t : null;
      const done = !candidates(r.finalLevels).some((c) => c.blocked.length === 0);
      const buys60 = r.log.filter((p) => p.t <= 60).length;
      console.log([name, `x${k}`, mmss(r.log[0]?.t ?? null), buys60, mmss(r.firstBottleneck), mmss(r.era2), mmss(r.era3),
        mmss(last), done ? 'yes' : 'no', mmss(r.maxGapAfter60s)].join(' | '));
    }
  }
  // exactness: a non-clicking player at x3 must make the same purchases in the same order at exactly 1/3 of the time
  const g = BOTS.find((b) => b.name === 'greedy-noclick')!;
  const a = run(g, 120 * 60, 1), b = run(g, 40 * 60, 3);
  const same = a.log.length === b.log.length && a.log.every((p, i) => p.id === b.log[i].id && p.level === b.log[i].level);
  const maxDev = Math.max(...a.log.map((p, i) => Math.abs(p.t / 3 - (b.log[i]?.t ?? Infinity))));
  console.log(`\nexactness (greedy-noclick x1 vs x3): same purchases in same order: ${same ? 'yes' : 'NO'}, max |t1/3 - t3| = ${maxDev.toExponential(2)} s`);
}

// ---------------------------------------------------------------------------
const mode = process.argv[2] ?? 'all';
const results = BOTS.map((b) => run(b));
if (mode === 'all' || mode === 'pacing') pacingReport(results);
if (mode === 'all' || mode === 'log') logReport(results[1]);
if (mode === 'all' || mode === 'moments') momentsReport(results[1]);
if (mode === 'all' || mode === 'catalog') catalogReport(results);
if (mode === 'all' || mode === 'whatif') whatIfReport(results[1]);
if (mode === 'all' || mode === 'checks') { if (!checks(results)) process.exitCode = 1; }
if (mode === 'all' || mode === 'speed') speedReport();
