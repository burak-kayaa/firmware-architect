// Balance reports on the production core.
//
//   node tools/balance/run.ts            # pacing table for every bot (x1)
//   node tools/balance/run.ts log        # greedy-noclick purchase + research log
//   node tools/balance/run.ts eras       # per-era binding shares and gaps
//   node tools/balance/run.ts speed      # x1 / x3 / x10 comparison
//   node tools/balance/run.ts unused     # upgrade levels no bot ever bought
//   node tools/balance/run.ts checks     # pass/fail balance checks (exit code 1 on failure)
//   node tools/balance/run.ts moments    # snapshots at every era start (greedy-noclick)
//   node tools/balance/run.ts events     # system-event impact: off / ignored / fixed by hand

import { BOTS, RANDOM_BOTS, SAMPLE_MINUTES, run, upgradeName, type RunResult } from './bots.ts';
import { CATALOGUE } from '../../src/core/content/upgrades.ts';
import { RESOURCES, evaluate, computeStats, type Snapshot } from '../../src/core/sim/model.ts';
import { BASE } from '../../src/core/content/base.ts';

const H = 3600;
const fmt = (n: number): string => {
  if (n === undefined || Number.isNaN(n)) return '-';
  if (!Number.isFinite(n)) return '∞';
  const a = Math.abs(n);
  const units: [number, string][] = [[1e18, 'Qi'], [1e15, 'Qa'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [v, u] of units) if (a >= v) return (n / v).toFixed(a / v >= 100 ? 0 : 1) + u;
  return a >= 100 ? n.toFixed(0) : a >= 10 ? n.toFixed(1) : n.toFixed(2);
};
const hm = (s: number | null | undefined) => {
  if (s === null || s === undefined) return '—';
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
};
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

function pacing(results: RunResult[]) {
  console.log('\n## Pacing (x1, real time)\n');
  console.log(['bot', 'era2', 'era3', 'era4', 'era5', 'era6', 'done', 'maxGap', '#buys', 'rIdle', ...[1, 15, 60, 240, 480, 720].map((m) => `@${m >= 60 ? m / 60 + 'h' : m + 'm'}`)].join(' | '));
  for (const r of results) {
    console.log([r.bot, hm(r.eraAt[2]), hm(r.eraAt[3]), hm(r.eraAt[4]), hm(r.eraAt[5]), hm(r.eraAt[6]), hm(r.completedAt),
      hm(r.maxGapAfter60s), r.log.length, hm(r.researchIdle), ...[1, 15, 60, 240, 480, 720].map((m) => fmt(r.incomeAt[m]))].join(' | '));
  }
}

function eras(r: RunResult) {
  console.log(`\n## ${r.bot}: per era\n`);
  for (const [era, bt] of Object.entries(r.bindingTime)) {
    const total = Object.values(bt).reduce((a, b) => a + b, 0);
    const parts = Object.entries(bt).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v / total)}`);
    const start = r.eraAt[+era] ?? 0;
    const end = r.eraAt[+era + 1] ?? r.completedAt ?? r.tEnd;
    const buys = r.log.filter((p) => p.era === +era).length;
    const zero = r.log.filter((p) => p.era === +era && p.incomeAfter <= p.incomeBefore * (1 + 1e-9)).length;
    console.log(`era ${era}: ${hm(start)} -> ${hm(end)} (${hm(end - start)}), buys ${buys} (${zero} zero-gain), maxGap ${hm(r.maxGapEra[+era])} | binding: ${parts.join(', ')}`);
  }
}

function purchaseLog(r: RunResult) {
  console.log(`\n## Purchase log: ${r.bot}\n`);
  console.log('time | upgrade | lvl | cost | income before -> after | binding after');
  const items = [
    ...r.log.map((p) => ({ t: p.t, line: `${hm(p.t)} | ${upgradeName(p.id)} | ${p.level} | ${fmt(p.cost)} | ${fmt(p.incomeBefore)} -> ${fmt(p.incomeAfter)} | ${p.binding}` })),
    ...r.research.map((x) => ({ t: x.t, line: `${hm(x.t)} | [research] ${x.id}` })),
  ].sort((a, b) => a.t - b.t);
  for (const i of items) console.log(i.line);
}

function unused(results: RunResult[]) {
  console.log('\n## Upgrade levels never bought by any engaged bot\n');
  const max: Record<string, number> = {};
  for (const r of results) for (const p of r.log) max[p.id] = Math.max(max[p.id] ?? 0, p.level);
  for (const d of CATALOGUE) {
    const m = max[d.id] ?? 0;
    if (m < d.maxLevel) console.log(`${d.id}: bought up to ${m}/${d.maxLevel}`);
  }
}

function describe(s: Snapshot): string {
  const caps = RESOURCES.map((r) => `${r}=${fmt(s.caps[r])}`).join(' ');
  return [
    `demand=${fmt(s.demand)} thr=${fmt(s.throughput)} rel=${pct(s.reliability)} (miss ${pct(s.missRate)} fault ${pct(s.faultRate)}) value/op=${fmt(s.valuePerOp)} income=${fmt(s.income)} pot=${fmt(s.potential)} binding=${s.binding ?? 'none'}`,
    `caps: ${caps}`,
    `nodes=${s.nodes} cores=${s.cores} parEff=${pct(s.parEff)} f=${s.fNomMHz.toFixed(0)}->${s.fEffMHz.toFixed(0)}MHz (${s.limitReason}) uSched=${pct(s.uSched)} cyc/op=${fmt(s.cyclesPerOp)}`,
    `ram ${fmt(s.ramStaticB)}/${fmt(s.ramCapB)}B flash ${fmt(s.flashUsedKB)}/${fmt(s.flashCapKB)}KB link ${fmt(s.linkBps)}B/s bytes/op ${s.bytesPerOp.toFixed(2)} membw ${fmt(s.memBwBps)} traffic ${fmt(s.memTrafficB)}B/op`,
    `power ${fmt(s.powermW)}/${fmt(s.supplymW)}mW (fixed ${fmt(s.fixedmW)}) node ${fmt(s.nodePowermW)}mW thermalCap/node ${fmt(s.thermalCapmW)}mW temp ${s.tempC.toFixed(0)}C`,
  ].map((l) => '    ' + l).join('\n');
}

function moments(r: RunResult) {
  console.log(`\n## Moments: ${r.bot}\n`);
  const levelsAt = (t: number) => {
    const lv: Record<string, number> = {};
    for (const p of r.log) if (p.t <= t + 1e-9) lv[p.id] = p.level;
    return lv;
  };
  const times = [...Object.entries(r.eraAt).map(([e, t]) => [`era ${e} start`, t] as const), ['end', r.tEnd] as const];
  for (const [label, t] of times) {
    console.log(`${label} @ ${hm(t)}`);
    console.log(describe(evaluate(computeStats(BASE, CATALOGUE, levelsAt(t)))));
  }
}

function checks(results: RunResult[], randoms: RunResult[]): boolean {
  let ok = true;
  const check = (name: string, pass: boolean, detail: string) => {
    console.log(`  ${pass ? 'pass' : 'FAIL'} ${name}: ${detail}`);
    if (!pass) ok = false;
  };
  console.log('\n## Balance checks\n');
  const g = results.find((r) => r.bot === 'greedy-noclick')!;
  check('first purchase within 15 s', (g.log[0]?.t ?? 1e9) <= 15, hm(g.log[0]?.t));
  check('first bottleneck within 5 min', (g.firstBottleneck ?? 1e9) <= 300, hm(g.firstBottleneck));
  check('Era 2 within 40 min', (g.eraAt[2] ?? 1e9) <= 40 * 60, hm(g.eraAt[2]));
  check('Era 4 within 5 h (spec: notable system evolution by 5 h)', (g.eraAt[4] ?? 1e9) <= 5 * H, hm(g.eraAt[4]));
  check('game completable within 18 h (x1, engaged)', g.completedAt !== null, hm(g.completedAt));
  // Engaged players: never more than 20 minutes without a worthwhile purchase.
  // Idle players check in every 15 minutes: at most two empty check-ins in a row (45 min).
  for (const r of results.filter((x) => !x.bot.startsWith('max-gain'))) {
    const limit = r.bot.startsWith('idle') ? 45 * 60 : 20 * 60;
    check(`no stall: ${r.bot}`, r.maxGapAfter60s <= limit, `max gap ${hm(r.maxGapAfter60s)} (limit ${hm(limit)})`);
  }
  // Spec §31 "economic deadlock": random strategies must keep progressing (Era 4 reached, no hour-long dead end).
  for (const r of randoms) check(`no deadlock: ${r.bot}`, r.maxGapAfter60s <= 60 * 60 && (r.eraAt[4] ?? null) !== null, `max gap ${hm(r.maxGapAfter60s)}, era4 ${hm(r.eraAt[4])}, done ${hm(r.completedAt)}`);
  return ok;
}

// ---------------------------------------------------------------------------
const mode = process.argv[2] ?? 'pacing';
const t0 = performance.now();
if (mode === 'events') {
  console.log('\n## System events (greedy-noclick, x1)\n');
  console.log('events | era2 | era3 | era4 | era5 | era6 | done | events seen | @1h | @4h');
  for (const ev of ['off', 'ignore', 'fix'] as const) {
    const r = run(BOTS[1], 18 * H, 1, { stopWhenComplete: true, events: ev });
    console.log([ev, hm(r.eraAt[2]), hm(r.eraAt[3]), hm(r.eraAt[4]), hm(r.eraAt[5]), hm(r.eraAt[6]), hm(r.completedAt), r.eventsSeen, fmt(r.incomeAt[60]), fmt(r.incomeAt[240])].join(' | '));
  }
} else if (mode === 'speed') {
  console.log('\n## Game speed (greedy-noclick; real time)\n');
  console.log('speed | era2 | era3 | era4 | era5 | era6 | done | maxGap');
  for (const k of [1, 3, 10] as const) {
    const r = run(BOTS[1], 18 * H / k, k, { stopWhenComplete: true });
    console.log([`x${k}`, hm(r.eraAt[2]), hm(r.eraAt[3]), hm(r.eraAt[4]), hm(r.eraAt[5]), hm(r.eraAt[6]), hm(r.completedAt), hm(r.maxGapAfter60s)].join(' | '));
  }
} else {
  const names = (process.argv[3] ?? '').split(',').filter(Boolean);
  const bots = names.length ? BOTS.filter((b) => names.includes(b.name)) : BOTS;
  const results = bots.map((b) => run(b, 18 * H, 1, { stopWhenComplete: true }));
  const g = results.find((r) => r.bot === 'greedy-noclick') ?? results[0];
  if (mode === 'pacing' || mode === 'all') { pacing(results); for (const r of results) if (!r.bot.startsWith('max')) eras(r); }
  if (mode === 'log' || mode === 'all') purchaseLog(g);
  if (mode === 'eras') for (const r of results) eras(r);
  if (mode === 'moments' || mode === 'all') moments(g);
  if (mode === 'unused' || mode === 'all') unused(results.filter((r) => !r.bot.startsWith('max')));
  if (mode === 'checks' || mode === 'all') {
    const randoms = RANDOM_BOTS(4).map((b) => run(b, 18 * H, 1, { stopWhenComplete: true }));
    pacing(randoms);
    if (!checks(results, randoms)) process.exitCode = 1;
  }
  console.log(`\nincome samples at: ${SAMPLE_MINUTES.join(', ')} min`);
}
console.log(`(${((performance.now() - t0) / 1000).toFixed(1)} s)`);
