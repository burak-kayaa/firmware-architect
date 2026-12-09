// Final mission balance (docs/MISSION_CARRINGTON.md §13).
//
//   node tools/balance/mission.ts            # mission bots: preparation time, grade, safe modes
//   node tools/balance/mission.ts fixture    # (re)write tests/fixtures/complete-save.json from greedy-noclick
//   node tools/balance/mission.ts checks     # pass/fail mission checks (exit code 1 on failure)
//   node tools/balance/mission.ts trace <bot>  # second-by-second storm trace of one bot
//
// Bots start from the same finished system (the fixture), prepare the mission with real credits and real research
// time, configure the probe, launch and fly the storm at x1. "Reaction" is how long a human takes to notice an
// event and send the repair command; the command still needs the light delay to arrive.

import { readFileSync, writeFileSync } from 'node:fs';
import { advance } from '../../src/core/game/advance.ts';
import { buy, researchAvailable, researchDone, snapshotOf, startResearch, statsOf } from '../../src/core/game/engine.ts';
import {
  acceptMission, buyMissionUpgrade, configBounds, flightCalm, flightEval, flightPeak, goalRateOf, launch,
  launchError, missionBuyError, missionUpgradeCost, resumeFromSafe, sendFix, setConfig,
} from '../../src/core/game/mission.ts';
import { CONFIGURABLE, STORM_S, WAVES } from '../../src/core/content/mission.ts';
import { RESEARCH_BY_ID } from '../../src/core/content/research.ts';
import { deserialize, serialize } from '../../src/core/game/save.ts';
import type { GameState } from '../../src/core/game/state.ts';
import { BOTS, run } from './bots.ts';

export const FIXTURE = new URL('../../tests/fixtures/complete-save.json', import.meta.url);

export function loadFixture(): GameState {
  const r = deserialize(readFileSync(FIXTURE, 'utf8'));
  if (!r.ok) throw new Error(`fixture: ${r.error}`);
  return r.state;
}

function writeFixture(): void {
  const bot = BOTS.find((b) => b.name === 'greedy-noclick')!;
  const r = run(bot, 18 * 3600, 1, { stopWhenComplete: true });
  const s = r.final;
  s.log = [];
  s.logSeq = 0;
  s.time = { created: 0, lastSaved: 0 };
  writeFileSync(FIXTURE, serialize(s) + '\n');
  console.log(`fixture written: completed at ${(r.completedAt! / 3600).toFixed(2)} h, income ${snapshotOf(s).income.toExponential(2)}/s`);
}

export interface MissionPlan {
  name: string;
  steps: string[];                   // in order: 'R:<research>', 'G:<ground upgrade>', 'M:<mission upgrade>'
  nodes?: number | 'min' | 'full';   // flight node count; 'min' = fewest that meet the goal with `margin`
  margin?: number;                   // default 1.25
  reaction: number;                  // seconds until a repair command is sent; Infinity = never
}

const LINK = ['R:r_deep_space_comms', 'M:deep_space_link', 'M:onboard_compression'];
export const PLANS: MissionPlan[] = [
  { name: 'prepared', nodes: 'min', reaction: 10,
    steps: [...LINK, 'R:r_radiation', 'M:rtg', 'M:tmr', 'M:latchup_protection', 'M:ssr', 'M:rtg'] },
  { name: 'unprepared', nodes: 'full', reaction: 10, steps: [...LINK, 'M:deep_space_link'] },
  { name: 'hands-off', nodes: 'min', reaction: Infinity,
    steps: ['R:r_auto_recovery', 'G:auto_fault_recovery', 'G:self_healing', ...LINK, 'R:r_radiation', 'R:r_fdir', 'M:rtg',
      'M:latchup_protection', 'M:fdir', 'M:ssr', 'M:memory_scrubbing'] },
  { name: 'minimal', nodes: 'min', margin: 1, reaction: 10, steps: LINK },
  { name: 'hardened', nodes: 'min', reaction: 10,
    steps: [...LINK, 'R:r_radiation', 'M:rtg', 'M:rad_hard_process', 'M:radiation_shielding', 'M:latchup_protection', 'M:ssr', 'M:rtg'] },
  { name: 'big-probe', nodes: 'full', reaction: 10,
    steps: [...LINK, 'M:deep_space_link', 'R:r_radiation', 'M:rtg', 'M:rtg', 'M:rtg', 'M:tmr', 'M:latchup_protection', 'M:ssr'] },
  { name: 'slow-hands', nodes: 'min', reaction: 25,
    steps: [...LINK, 'R:r_radiation', 'M:rtg', 'M:tmr', 'M:latchup_protection', 'M:ssr'] },
];

export interface MissionResult {
  plan: string; prepS: number; nodes: number; grade: string | null; ratio: number; safeModes: number; spares: number;
  minIntegrity: number; manual: number; sefi: number; burned: number; events: number; spent: number; error?: string;
}

/** Advance real time at speed x1 (preparation runs at the fixture's speed setting: x1). */
function wait(s: GameState, dt: number): void { advance(s, dt); }

export function prepare(s: GameState, p: MissionPlan): number {
  let t = 0;
  const step = 5;
  const LIMIT = 8 * 3600;
  for (const raw of p.steps) {
    const [kind, id] = raw.split(':');
    if (kind === 'R') {
      while (!researchDone(s, id) && t < LIMIT) {
        if (!s.research.active.some((a) => a.id === id)) {
          if (!researchAvailable(s, RESEARCH_BY_ID[id])) break;
          if (startResearch(s, id) === null) continue;
        }
        wait(s, step); t += step;
      }
    } else if (kind === 'G') {
      while (!(s.levels[id] ?? 0) && t < LIMIT) {
        const r = buy(s, id);
        if (r.ok || r.error !== 'funds') break;
        wait(s, step); t += step;
      }
    } else {
      while (t < LIMIT) {
        const e = missionBuyError(s, id);
        if (e === null) { buyMissionUpgrade(s, id); break; }
        if (e !== 'funds') break;
        wait(s, step); t += step;
      }
    }
  }
  return t;
}

export function configure(s: GameState, nodes: MissionPlan['nodes'], margin = 1.25): void {
  const full = configBounds(s, 'node_expansion').max;
  if (nodes === 'full' || nodes === undefined) return;
  if (typeof nodes === 'number') { setConfig(s, 'node_expansion', nodes); return; }
  const goal = goalRateOf(s);
  for (let n = configBounds(s, 'node_expansion').min; n <= full; n++) {
    setConfig(s, 'node_expansion', n);
    if (flightCalm(s).snap.successful >= goal * margin) return;
  }
  setConfig(s, 'node_expansion', full);
}

export function fly(base: GameState, p: MissionPlan, trace = false): MissionResult {
  const s = structuredClone(base);
  acceptMission(s);
  const prepS = prepare(s, p);
  configure(s, p.nodes, p.margin);
  const res: MissionResult = { plan: p.name, prepS, nodes: flightCalm(s).snap.nodes, grade: null, ratio: 0, safeModes: 0, spares: 0, minIntegrity: 100, manual: 0, sefi: 0, burned: 0, events: 0, spent: s.mission!.spent };
  const err = launchError(s);
  if (err) return { ...res, error: `launch: ${err} (calm ${flightCalm(s).snap.successful.toExponential(2)} < goal ${goalRateOf(s).toExponential(2)})` };
  launch(s);
  const m = () => s.mission!;
  let guard = 0;
  let lastWave = -2;
  const seenEvents = new Set<string>();
  while (m().phase !== 'done' && guard++ < 20000) {
    const mm = m();
    if (mm.phase === 'storm') {
      for (const e of mm.events) {
        const key = `${e.id}@${mm.clock - e.age}`;
        if (!seenEvents.has(key)) { seenEvents.add(key); res.events++; }
        if (e.age >= p.reaction - 1e-9) sendFix(s, e.id);
      }
      res.minIntegrity = Math.min(res.minIntegrity, mm.integrity);
      if (trace && (mm.wave !== lastWave || Math.round(mm.stormT) % 30 === 0)) {
        lastWave = mm.wave;
        const { snap } = flightEval(s);
        console.log(`t=${mm.stormT.toFixed(0).padStart(3)} ${WAVES[Math.max(0, mm.wave)].id.padEnd(8)} I=${mm.integrity.toFixed(0).padStart(3)} sci=${(mm.baseline > 0 ? mm.science / mm.baseline * 100 : 100).toFixed(0)}% ev=[${mm.events.map((e) => e.id).join(',')}] fault=${(snap.faultRate * 100).toFixed(1)}% bind=${snap.binding} f=${snap.fEffMHz.toFixed(0)}/${snap.fNomMHz.toFixed(0)} P=${(snap.powermW / 1000).toFixed(0)}/${(snap.supplymW / 1000).toFixed(0)}W T=${snap.tempC.toFixed(0)}`);
      }
    }
    if (mm.phase === 'safe') {
      res.safeModes++;
      resumeFromSafe(s);
      if (res.safeModes > 12) return { ...res, error: 'stuck in safe mode' };
      continue;
    }
    wait(s, 1);
  }
  const mm = m();
  return { ...res, grade: mm.grade, ratio: mm.ratio, manual: mm.manual, sefi: mm.sefi, burned: mm.burned, spent: mm.spent };
}

function describePlan(s: GameState, p: MissionPlan): string {
  const c = structuredClone(s);
  acceptMission(c);
  prepare(c, p);
  configure(c, p.nodes, p.margin);
  const calm = flightCalm(c).snap;
  const peak = flightPeak(c);
  return `calm ${calm.successful.toExponential(2)} (goal ${goalRateOf(c).toExponential(2)}) bind=${calm.binding} P=${(calm.powermW / 1000).toFixed(1)}/${(calm.supplymW / 1000).toFixed(0)}W ` +
    `T=${calm.tempC.toFixed(0)}C peakFault=${(peak.snap.faultRate * 100).toFixed(2)}% exposure=${peak.exposure.toFixed(3)}`;
}

const fmtT = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function table(results: MissionResult[]): void {
  console.log('plan | prep | nodes | grade | science | safe | spares | minI | manual | events | sefi | burned | spent');
  for (const r of results) {
    console.log([r.plan, fmtT(r.prepS), r.nodes, r.grade ?? '-', `${(r.ratio * 100).toFixed(0)}%`, r.safeModes, r.spares,
      r.minIntegrity.toFixed(0), r.manual, r.events, r.sefi, r.burned, `${(r.spent / 1e15).toFixed(1)}Qa`, r.error ?? ''].join(' | '));
  }
}

const mode = process.argv[2] ?? 'table';
const isMain = import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (isMain && mode === 'fixture') writeFixture();
else if (isMain) {
  const base = loadFixture();
  console.log(`fixture: income ${snapshotOf(base).income.toExponential(2)}/s, faultMult ${statsOf(base)['rel.faultMult'].toFixed(4)}, nodes ${snapshotOf(base).nodes}, ` +
    `ground parts ${['crc', 'ecc_memory', 'redundant_controller', 'fault_tolerance', 'mmu_protection', 'self_healing', 'watchdog_timer', 'fault_recovery', 'auto_fault_recovery'].filter((id) => base.levels[id]).join(',')}`);
  if (mode === 'trace') {
    const p = PLANS.find((x) => x.name === process.argv[3]) ?? PLANS[0];
    console.log(describePlan(base, p));
    table([fly(base, p, true)]);
  } else {
    for (const p of PLANS) console.log(`${p.name.padEnd(11)} ${describePlan(base, p)}`);
    const results = PLANS.map((p) => fly(base, p));
    table(results);
    if (mode === 'checks') {
      let ok = true;
      const check = (name: string, pass: boolean, detail: string) => { console.log(`  ${pass ? 'pass' : 'FAIL'} ${name}: ${detail}`); if (!pass) ok = false; };
      const by = (n: string) => results.find((r) => r.plan === n)!;
      const g = (r: MissionResult) => 'SABC'.indexOf(r.grade ?? 'X');
      check('sensible preparation within 45 min (x1)', by('prepared').prepS <= 45 * 60, fmtT(by('prepared').prepS));
      check('prepared passes first try with B or better', by('prepared').safeModes === 0 && g(by('prepared')) >= 0 && g(by('prepared')) <= 2, `${by('prepared').grade}, ${by('prepared').safeModes} safe modes`);
      check('unprepared fails first, then succeeds within 3 tries', by('unprepared').safeModes >= 1 && by('unprepared').safeModes <= 3 && by('unprepared').grade !== null, `${by('unprepared').safeModes} safe modes, ${by('unprepared').grade}`);
      check('hands-off reaches A or better', g(by('hands-off')) >= 0 && g(by('hands-off')) <= 1, `${by('hands-off').grade}`);
      check('minimal probe does not get a free S', by('minimal').grade !== 'S', `${by('minimal').grade}`);
      check('no dominant strategy (prepared vs hands-off within 15 points)', Math.abs(by('prepared').ratio - by('hands-off').ratio) <= 0.15, `${(by('prepared').ratio * 100).toFixed(0)}% vs ${(by('hands-off').ratio * 100).toFixed(0)}%`);
      check('every bot finishes', results.every((r) => r.grade !== null), results.filter((r) => r.grade === null).map((r) => `${r.plan}: ${r.error}`).join('; ') || 'all');
      process.exit(ok ? 0 : 1);
    }
  }
}

export { CONFIGURABLE, missionUpgradeCost };
