// Firmware Architect: reference simulation model (design-phase prototype).
//
// This file is the executable version of docs/SIMULATION_MODEL.md.
// It is NOT game code: it exists to validate formulas and balance numbers.
// Phase 2 ports these formulas into src/core/sim with the same test scenarios.
//
// Design rules implemented here:
//   * Pure + deterministic: same upgrade levels -> same snapshot.
//   * Every limiter is converted to operations/second before comparison.
//   * The economy integrates a steady-state snapshot: income only changes when
//     the configuration changes (purchase), so FPS/tick rate cannot affect it.

export type Op = 'set' | 'add' | 'mul';
export interface Mod { stat: string; op: Op; v: number }
export type CostSpec = { base: number; growth: number } | { table: number[] };
export type EffectSpec = { perLevel: Mod[] } | { levels: Mod[][] };
export interface Req { id: string; level?: number }
export type Category =
  | 'sensing' | 'processing' | 'firmware' | 'memory'
  | 'communication' | 'energy' | 'cooling' | 'reliability';

export interface UpgradeDef {
  id: string;
  name: string;
  category: Category;
  kind: 'production' | 'infrastructure';
  era: number;
  maxLevel: number;        // absolute cap
  maxLevelStat?: string;   // dynamic cap supplied by the platform (MCU) stats
  cost: CostSpec;
  effects: EffectSpec;
  requires?: Req[];
  retiredBy?: string;      // hidden from the store once this upgrade is owned (effects stay)
  levelRequires?: Record<number, Req[]>; // extra prerequisites for specific target levels
  levelNames?: string[];
}

export type Levels = Record<string, number>;
export type Stats = Record<string, number>;
export type Resource = 'cpu' | 'power' | 'thermal' | 'memory' | 'comms';
export const RESOURCES: Resource[] = ['cpu', 'power', 'thermal', 'memory', 'comms'];

// ---------------------------------------------------------------------------
// Stat pipeline: base -> set -> add -> mul, catalogue order = deterministic.
// ---------------------------------------------------------------------------
export function computeStats(base: Stats, catalogue: UpgradeDef[], levels: Levels): Stats {
  const sets: Mod[] = [];
  const adds: Mod[] = [];
  const muls: Mod[] = [];
  for (const def of catalogue) {
    const lvl = levels[def.id] ?? 0;
    if (lvl <= 0) continue;
    for (const m of modsAt(def, lvl)) {
      if (m.op === 'set') sets.push(m);
      else if (m.op === 'add') adds.push(m);
      else muls.push(m);
    }
  }
  const s: Stats = { ...base };
  for (const m of sets) s[m.stat] = m.v;
  for (const m of adds) s[m.stat] = (s[m.stat] ?? 0) + m.v;
  for (const m of muls) s[m.stat] = (s[m.stat] ?? 1) * m.v;
  return s;
}

function modsAt(def: UpgradeDef, lvl: number): Mod[] {
  const e = def.effects;
  if ('perLevel' in e) {
    return e.perLevel.map((m) =>
      m.op === 'add' ? { ...m, v: m.v * lvl } : m.op === 'mul' ? { ...m, v: m.v ** lvl } : m);
  }
  return e.levels.slice(0, lvl).flat();
}

// ---------------------------------------------------------------------------
// Snapshot: everything the UI, economy and diagnostics need.
// ---------------------------------------------------------------------------
export interface CpuTime {            // seconds per operation, at effective clock
  compute: number; isr: number; copy: number; waitSensor: number; waitTx: number;
}

export interface Snapshot {
  demand: number;                     // ops/s requested by the workload
  throughput: number;                 // ops/s actually completed
  valuePerOp: number;                 // credits per completed op
  income: number;                     // credits/s (passive)
  potential: number;                  // credits/s if nothing limited throughput
  efficiency: number;                 // throughput / demand
  caps: Record<Resource, number>;     // ops/s each resource could sustain
  binding: Resource | null;           // primary bottleneck (null = demand-limited)
  lossOps: Record<Resource, number>;  // waterfall attribution of (demand - throughput)
  fNomMHz: number;
  fEffMHz: number;                    // after power/thermal limiting
  limitReason: 'none' | 'power' | 'thermal';
  uSched: number;                     // schedulable fraction of CPU time
  cpuLoad: number;                    // busy fraction at effective clock (0..1)
  cpuTime: CpuTime;
  ramCapB: number; ramStaticB: number; ramUsedB: number; ramDemandB: number;
  flashUsedKB: number; flashCapKB: number;
  linkBps: number; busUtil: number;
  powermW: number; supplymW: number; fixedmW: number; thermalCapmW: number;
  tempC: number;
  offlineEff: number;
  era: number;
}

export function evaluate(s: Stats): Snapshot {
  // ---- workload -----------------------------------------------------------
  const demand = s['wl.sensors'] * s['wl.sampleHz'];
  const valuePerOp = s['wl.valuePerOp'];
  const bytesPerOp = s['wl.bytesPerOp'];

  // ---- communication (uplink) --------------------------------------------
  const uartBps = s['link.uartBaud'] / 10;          // 8N1 framing: 10 bits/byte
  const spiBps = (s['link.spiMbps'] * 1e6) / 8 * 0.9; // 90 % framing efficiency
  const linkBps = Math.max(uartBps, spiBps);
  const capComms = linkBps / bytesPerOp;

  // ---- CPU: time per op = cycles/f + blocking wait -------------------------
  // Each MCU family has its own clock track (crystal steps on 8-bit, PLL steps on 32-bit).
  const clockLevel = s[`clock.level${s['mcu.clockTrack']}`] ?? 0;
  const fNom = s['mcu.baseClockMHz'] * 1e6 * (1 + s['mcu.clockStep'] * clockLevel);
  const blocking = s['fw.blocking'] >= 1;
  const dma = s['cpu.dma'] >= 1;
  const computeCyc = s['wl.computeCycles'] * s['mcu.archFactor'] * s['cpu.compilerMult'] * s['cpu.fpuMult'];
  const isrCyc = blocking
    ? 0
    : s['mcu.isrFactor'] * (s['cpu.isrPerSample'] * s['cpu.sampleIsrMult'] +
        (dma ? s['cpu.dmaSetupPerOp'] : s['cpu.isrPerByte'] * bytesPerOp));
  const copyCyc = s['cpu.copyPerByte'] * bytesPerOp * s['cpu.copyMult'];
  const waitSensor = blocking ? (s['cpu.sensorWaitMs'] / 1000) * s['fw.waitScale'] : 0;
  const waitTx = blocking ? (bytesPerOp / linkBps) * s['fw.waitScale'] : 0;
  const cyclesPerOp = computeCyc + isrCyc + copyCyc;
  const waitPerOp = waitSensor + waitTx;
  const uSched = 1 / (1 + s['sched.k'] * Math.max(0, s['wl.tasks'] - 1));
  const usable = 1 - s['cpu.overheadFrac'];
  const capRaw = (f: number) => usable / (cyclesPerOp / f + waitPerOp);
  const capCpuAt = (f: number) => capRaw(f) * uSched;

  // ---- memory --------------------------------------------------------------
  const ramCapB = (s['mcu.sramKB'] + s['mem.extSramKB']) * 1024;
  const ramStaticB = s['mem.staticB'];
  const ramPerOps = s['wl.ramPerOps'] * s['mem.bufferMult']; // bytes per (op/s)
  const capMemory = Math.max(0, ramCapB - ramStaticB) / ramPerOps;

  // ---- power & thermal: both cap the CPU clock -----------------------------
  const xNonCpu = Math.min(demand, capMemory, capComms);
  const fixedmW = s['pwr.boardmW'] + s['wl.sensors'] * s['pwr.sensormW'] + s['pwr.linkmW'] + s['pwr.extramW'];
  const nJ = s['mcu.nJPerCycle'] * (1 + s['pwr.voltPerClockLevel'] * clockLevel);
  const sleep = s['pwr.sleep'] >= 1;
  const activityAt = (f: number) => {
    if (!sleep) return 1;              // super loop never idles: always active
    const x = Math.min(xNonCpu, capCpuAt(f));
    const u = x / capRaw(f);
    return u + (1 - u) * s['pwr.sleepRatio'];
  };
  const powerAt = (f: number) => fixedmW + nJ * (f / 1e6) * activityAt(f);
  const supplymW = s['pwr.supplymW'];
  const thermalCapmW = ((s['th.maxC'] - s['th.ambientC']) / s['th.rth']) * 1000;
  const fPower = solveMaxF(powerAt, supplymW, fNom);
  const fThermal = solveMaxF(powerAt, thermalCapmW, fNom);
  const fFloor = 0.1 * fNom;           // emergency floor: income never hits zero
  const fEff = Math.max(fFloor, Math.min(fNom, fPower, fThermal));
  const limitReason: Snapshot['limitReason'] =
    fEff >= fNom ? 'none' : fThermal <= fPower ? 'thermal' : 'power';

  const caps: Record<Resource, number> = {
    cpu: capCpuAt(fNom),
    power: Number.isFinite(fPower) ? capCpuAt(Math.max(fPower, fFloor)) : Infinity,
    thermal: Number.isFinite(fThermal) ? capCpuAt(Math.max(fThermal, fFloor)) : Infinity,
    memory: capMemory,
    comms: capComms,
  };
  const throughput = Math.min(demand, caps.cpu, caps.power, caps.thermal, caps.memory, caps.comms);

  // ---- waterfall loss attribution -----------------------------------------
  const below = RESOURCES
    .map((r) => [r, caps[r]] as [Resource, number])
    .filter(([, c]) => c < demand)
    .sort((a, b) => a[1] - b[1]);
  const lossOps: Record<Resource, number> = { cpu: 0, power: 0, thermal: 0, memory: 0, comms: 0 };
  for (let i = 0; i < below.length; i++) {
    const next = i + 1 < below.length ? below[i + 1][1] : demand;
    lossOps[below[i][0]] = next - below[i][1];
  }

  const busy = throughput / capRaw(fEff);
  const powermW = powerAt(fEff);
  return {
    demand,
    throughput,
    valuePerOp,
    income: throughput * valuePerOp,
    potential: demand * valuePerOp,
    efficiency: throughput / demand,
    caps,
    binding: below.length ? below[0][0] : null,
    lossOps,
    fNomMHz: fNom / 1e6,
    fEffMHz: fEff / 1e6,
    limitReason,
    uSched,
    cpuLoad: Math.min(1, busy),
    cpuTime: {
      compute: computeCyc / fEff,
      isr: isrCyc / fEff,
      copy: copyCyc / fEff,
      waitSensor,
      waitTx,
    },
    ramCapB,
    ramStaticB,
    ramUsedB: ramStaticB + throughput * ramPerOps,
    ramDemandB: ramStaticB + demand * ramPerOps,
    flashUsedKB: s['fw.flashKB'] * s['fw.flashMult'],
    flashCapKB: s['mcu.flashKB'] + s['mem.flashExtKB'],
    linkBps,
    busUtil: (throughput * bytesPerOp) / linkBps,
    powermW,
    supplymW,
    fixedmW,
    thermalCapmW,
    tempC: s['th.ambientC'] + (s['th.rth'] * powermW) / 1000,
    offlineEff: Math.min(1, s['rel.offlineEff']),
    era: s['sys.era'],
  };
}

/** Largest clock f with powerAt(f) <= cap. Infinity = this cap never binds. */
function solveMaxF(powerAt: (f: number) => number, capmW: number, fNom: number): number {
  const hi0 = fNom * 64;
  if (powerAt(hi0) <= capmW) return Infinity;
  let lo = fNom * 1e-6;
  if (powerAt(lo) > capmW) return 0;
  let hi = hi0;
  for (let i = 0; i < 64; i++) {      // fixed iteration count: deterministic
    const mid = (lo + hi) / 2;
    if (powerAt(mid) <= capmW) lo = mid; else hi = mid;
  }
  return lo;
}

// ---------------------------------------------------------------------------
// Install rules: a purchase is refused if the resulting firmware/board cannot
// physically exist. These are gates, not throughput penalties.
// ---------------------------------------------------------------------------
export const RAM_STATIC_LIMIT = 0.85;   // keep >= 15 % SRAM for buffers & stack
export const FIXED_POWER_LIMIT = 0.7;   // peripherals may use <= 70 % of supply / thermal budget

export function violations(snap: Snapshot): string[] {
  const v: string[] = [];
  if (snap.flashUsedKB > snap.flashCapKB + 1e-9) v.push('flash');
  if (snap.ramStaticB > RAM_STATIC_LIMIT * snap.ramCapB + 1e-9) v.push('sram');
  if (snap.fixedmW > FIXED_POWER_LIMIT * snap.supplymW + 1e-9) v.push('power');
  if (snap.fixedmW > FIXED_POWER_LIMIT * snap.thermalCapmW + 1e-9) v.push('thermal');
  return v;
}

// ---------------------------------------------------------------------------
// Economy helpers
// ---------------------------------------------------------------------------
export function costOf(def: UpgradeDef, level: number): number {
  const c = def.cost;
  if ('table' in c) return c.table[level] ?? Infinity;
  // epsilon guards against float artefacts: 20000 * 1.6 ** 2 = 51200.000000000004 must cost 51200, not 51201
  return Math.ceil(c.base * c.growth ** level - 1e-6);
}

export function maxLevelOf(def: UpgradeDef, stats: Stats): number {
  if (!def.maxLevelStat) return def.maxLevel;
  return Math.min(def.maxLevel, stats[def.maxLevelStat] ?? 0);
}

export function reqsMet(def: UpgradeDef, levels: Levels): boolean {
  const target = (levels[def.id] ?? 0) + 1;
  const reqs = [...(def.requires ?? []), ...(def.levelRequires?.[target] ?? [])];
  return reqs.every((r) => (levels[r.id] ?? 0) >= (r.level ?? 1));
}

export function isRetired(def: UpgradeDef, levels: Levels): boolean {
  return def.retiredBy !== undefined && (levels[def.retiredBy] ?? 0) > 0;
}

export const CLICK_BASE = 1;
export const CLICK_PCT_OF_INCOME = 0.02;
export const CLICK_MAX_PER_SEC = 15;    // "debounce": higher rates are ignored

export function clickValue(snap: Snapshot): number {
  return CLICK_BASE + CLICK_PCT_OF_INCOME * snap.income;
}

export const OFFLINE_CAP_S = 8 * 3600;

export function offlineEarnings(snap: Snapshot, elapsedS: number): number {
  const t = Math.min(Math.max(0, elapsedS), OFFLINE_CAP_S); // negative time -> 0
  return snap.income * t * snap.offlineEff;
}
