// Firmware Architect: simulation model (production core).
//
// Generalisation of prototype/balance-model/model.ts to all six eras. With every new stat at its
// neutral default (1 node, 1 core, no accelerators, no memory traffic, no reliability terms) the
// results are identical to the prototype (tests/sim-golden.test.ts verifies this).
//
// Rules:
//   * Pure + deterministic: same stats -> same snapshot. No Date, no Math.random, no DOM.
//   * Every limiter is converted to operations/second before comparison (spec §9.2).
//   * Steady state: income only changes when the configuration changes, so credits += income * dt
//     is exact for any dt (tick rate and FPS cannot change the economy).

export type Op = 'set' | 'add' | 'mul';
export interface Mod { stat: string; op: Op; v: number }
export type CostSpec = { base: number; growth: number } | { table: number[] };
export type EffectSpec = { perLevel: Mod[] } | { levels: Mod[][] };
export interface Req { id: string; level?: number }
export type Category =
  | 'workload' | 'processing' | 'firmware' | 'memory' | 'communication'
  | 'energy' | 'cooling' | 'reliability' | 'acceleration' | 'automation';
export type Kind = 'production' | 'infrastructure' | 'automation';

export interface UpgradeDef {
  id: string;
  name: string;
  category: Category;
  kind: Kind;
  era: number;              // era the upgrade belongs to (disclosure + store grouping)
  maxLevel: number;         // absolute cap
  maxLevelStat?: string;    // dynamic cap supplied by the platform stats
  cost: CostSpec;
  effects: EffectSpec;
  requires?: Req[];         // upgrade prerequisites
  research?: string;        // research node that unlocks the upgrade
  retiredBy?: string;       // hidden from the store once this upgrade is owned (effects stay)
  levelRequires?: Record<number, Req[]>; // extra prerequisites for specific target levels
  levelNames?: string[];
  desc: string;             // one line for the store card
  tradeoff?: string;        // known downside, shown on the card
  firmware?: boolean;       // firmware/software technique (never drawn as a chip)
  teaser?: boolean;         // era key: shown locked before its requirements are met
}

export type Levels = Record<string, number>;
export type Stats = Record<string, number>;
export type Resource = 'cpu' | 'power' | 'thermal' | 'memory' | 'comms' | 'membw' | 'accel';
export const RESOURCES: Resource[] = ['cpu', 'power', 'thermal', 'memory', 'comms', 'membw', 'accel'];

// ---------------------------------------------------------------------------
// Stat pipeline: base -> set -> add -> mul. Catalogue order, then extra mods, resolve 'set'.
// ---------------------------------------------------------------------------
export function computeStats(base: Stats, catalogue: UpgradeDef[], levels: Levels, extra: Mod[] = []): Stats {
  const sets: Mod[] = [];
  const adds: Mod[] = [];
  const muls: Mod[] = [];
  const push = (m: Mod) => (m.op === 'set' ? sets : m.op === 'add' ? adds : muls).push(m);
  for (const def of catalogue) {
    const lvl = levels[def.id] ?? 0;
    if (lvl > 0) for (const m of modsAt(def, lvl)) push(m);
  }
  for (const m of extra) push(m);
  const s: Stats = { ...base };
  for (const m of sets) s[m.stat] = m.v;
  for (const m of adds) s[m.stat] = (s[m.stat] ?? 0) + m.v;
  for (const m of muls) s[m.stat] = (s[m.stat] ?? 1) * m.v;
  return s;
}

export function modsAt(def: UpgradeDef, lvl: number): Mod[] {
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
export interface CpuTime {            // seconds per operation on one core, at effective clock
  compute: number; isr: number; copy: number; waitSensor: number; waitTx: number;
}

export interface Snapshot {
  demand: number;                     // ops/s requested by the workload
  throughput: number;                 // ops/s completed (before reliability)
  successful: number;                 // ops/s completed on time and without faults
  valuePerOp: number;                 // credits per successful op (incl. global multiplier)
  income: number;                     // credits/s (passive)
  potential: number;                  // credits/s if nothing limited the system
  efficiency: number;                 // income / potential
  caps: Record<Resource, number>;     // ops/s each resource could sustain
  binding: Resource | null;           // primary capacity bottleneck (null = demand-limited)
  lossOps: Record<Resource, number>;  // waterfall attribution of (demand - throughput)
  reliability: number;                // successful / throughput
  missRate: number;                   // deadline miss fraction
  faultRate: number;                  // fault (corruption/reset) fraction
  lossDeadlineOps: number;
  lossFaultOps: number;
  nodes: number;
  cores: number;
  parEff: number;                     // parallel efficiency (sync/coordination)
  fNomMHz: number;
  fEffMHz: number;                    // after power/thermal limiting
  limitReason: 'none' | 'power' | 'thermal';
  uSched: number;                     // schedulable fraction of CPU time
  cpuLoad: number;                    // busy fraction of raw CPU capacity (0..1)
  cpuPressure: number;                // throughput / effective CPU capacity (0..1)
  cpuTime: CpuTime;
  cyclesPerOp: number;
  ramCapB: number; ramStaticB: number; ramUsedB: number; ramDemandB: number; // per node
  flashUsedKB: number; flashCapKB: number;
  linkBps: number; bytesPerOp: number; busUtil: number;
  memBwBps: number; memTrafficB: number; // per node
  capDsp: number; capNpu: number;
  powermW: number; supplymW: number; fixedmW: number; nodePowermW: number; nodeFixedmW: number;
  thermalCapmW: number;               // per node
  tempC: number;                      // hottest (any) node
  offlineEff: number;
  era: number;
}

const ZERO_LOSS = (): Record<Resource, number> =>
  ({ cpu: 0, power: 0, thermal: 0, memory: 0, comms: 0, membw: 0, accel: 0 });

export function evaluate(s: Stats): Snapshot {
  const nodes = Math.max(1, Math.round(s['sys.nodes'] ?? 1));
  const cores = Math.max(1, Math.round(s['cpu.cores'] ?? 1));

  // ---- workload -----------------------------------------------------------
  const demand = nodes * s['wl.sensors'] * s['wl.sampleHz'];
  const valuePerOp = s['wl.valuePerOp'] * (s['econ.incomeMult'] ?? 1);
  const bytesUp = s['wl.bytesPerOp'];                       // per op, leaving its node

  // ---- communication: one shared uplink/network carries all telemetry --------
  const uartBps = s['link.uartBaud'] / 10;                  // 8N1 framing: 10 bits/byte
  const spiBps = (s['link.spiMbps'] * 1e6) / 8 * 0.9;       // 90 % framing efficiency
  const netBps = ((s['net.mbps'] ?? 0) * 1e6) / 8 * (s['net.eff'] ?? 0.5);
  const dsBps = (s['link.dsMBps'] ?? 0) * 1e6;                // deep-space downlink (final mission only)
  const linkBps = Math.max(uartBps, spiBps, netBps, dsBps) * (s['link.mult'] ?? 1);
  const bytesPerOp = bytesUp * (1 + (s['net.overhead'] ?? 0) * (nodes - 1)); // + coordination traffic
  const capComms = linkBps / bytesPerOp;

  // ---- CPU (per core): time per op = cycles/f + blocking waits ---------------
  const clockLevel = s[`clock.level${s['mcu.clockTrack']}`] ?? 0;
  const fNom = s['mcu.baseClockMHz'] * 1e6 * (1 + s['mcu.clockStep'] * clockLevel);
  const blocking = s['fw.blocking'] >= 1;
  const dma = s['cpu.dma'] >= 1;
  const dspAcc = (s['acc.dsp'] ?? 0) >= 1;
  const npuAcc = (s['acc.npu'] ?? 0) >= 1;
  const dspWork = s['wl.dspCycles'] ?? 0;                   // CPU-equivalent cycles of DSP-class work
  const nnMacs = s['wl.nnMacs'] ?? 0;                       // multiply-accumulates of NN inference
  const cpuWorkCyc =
    s['wl.computeCycles'] +
    (dspAcc ? 0 : dspWork * (s['cpu.dspMult'] ?? 1)) +
    (npuAcc ? 0 : nnMacs * (s['cpu.cyclesPerMac'] ?? 4));
  const computeCyc = cpuWorkCyc * s['mcu.archFactor'] * s['cpu.compilerMult'] * s['cpu.fpuMult'];
  const isrCyc = blocking
    ? 0
    : s['mcu.isrFactor'] * (s['cpu.isrPerSample'] * s['cpu.sampleIsrMult'] +
        (dma ? s['cpu.dmaSetupPerOp'] : s['cpu.isrPerByte'] * bytesUp));
  const copyCyc = s['cpu.copyPerByte'] * bytesUp * s['cpu.copyMult'];
  const waitSensor = blocking ? (s['cpu.sensorWaitMs'] / 1000) * s['fw.waitScale'] : 0;
  const waitTx = blocking ? (bytesUp / linkBps) * s['fw.waitScale'] : 0;
  const cyclesPerOp = computeCyc + isrCyc + copyCyc;
  const waitPerOp = waitSensor + waitTx;
  const uSched = 1 / (1 + s['sched.k'] * Math.max(0, s['wl.tasks'] - 1));
  const P = nodes * cores;
  const parEff = 1 / (1 + (s['par.sync'] ?? 0) * (P - 1));
  const usable = 1 - s['cpu.overheadFrac'];
  const capRawNode = (f: number) => (cores * usable) / (cyclesPerOp / f + waitPerOp);
  const capCpuAt = (f: number) => nodes * capRawNode(f) * uSched * parEff;

  // ---- memory capacity (Little's law) and bandwidth, per node ----------------
  const ramCapB = (s['mcu.sramKB'] + s['mem.extSramKB']) * 1024;
  const ramStaticB = s['mem.staticB'];
  const ramPerOps = s['wl.ramPerOps'] * s['mem.bufferMult'];          // bytes per (op/s)
  const capMemory = (nodes * Math.max(0, ramCapB - ramStaticB)) / ramPerOps;
  const memTrafficB = (s['wl.memTraffic'] ?? 0) * (s['mem.trafficMult'] ?? 1);
  const memBwBps = (s['mem.bwMBps'] ?? 0) * 1e6;
  const capMemBw = memTrafficB > 0 ? (nodes * memBwBps) / memTrafficB : Infinity;

  // ---- accelerators (heterogeneous computing) --------------------------------
  const capDsp = dspAcc && dspWork > 0 ? (nodes * (s['acc.dspRate'] ?? 0)) / dspWork : Infinity;
  const capNpu = npuAcc && nnMacs > 0 ? (nodes * (s['acc.npuMacs'] ?? 0)) / nnMacs : Infinity;
  const capAccel = Math.min(capDsp, capNpu);

  // ---- power & thermal: both cap the CPU clock -------------------------------
  const xNonCpu = Math.min(demand, capMemory, capComms, capMemBw, capAccel);
  const accelUtil = (cap: number) => (Number.isFinite(cap) ? Math.min(1, xNonCpu / cap) : 0);
  const gate = s['pwr.accelGating'] ?? 1;                    // 1 = always on; <1 = idle power share
  const accelmW =
    (dspAcc ? (s['acc.dspmW'] ?? 0) * (gate + (1 - gate) * accelUtil(capDsp)) : 0) +
    (npuAcc ? (s['acc.npumW'] ?? 0) * (gate + (1 - gate) * accelUtil(capNpu)) : 0);
  const nodeFixedmW = s['pwr.boardmW'] + s['wl.sensors'] * s['pwr.sensormW'] + s['pwr.linkmW'] + s['pwr.extramW'] + accelmW;
  const sharedmW = s['pwr.sharedmW'] ?? 0;
  const fixedmW = nodes * nodeFixedmW + sharedmW;
  const nJ = s['mcu.nJPerCycle'] * (1 + s['pwr.voltPerClockLevel'] * clockLevel);
  const sleep = s['pwr.sleep'] >= 1;
  const activityAt = (f: number) => {
    if (!sleep) return 1;                // super loop never idles: always active
    const x = Math.min(xNonCpu, capCpuAt(f));
    const u = x / (nodes * capRawNode(f));
    return u + (1 - u) * s['pwr.sleepRatio'];
  };
  const nodePowerAt = (f: number) => nodeFixedmW + cores * nJ * (f / 1e6) * activityAt(f);
  const powerAt = (f: number) => nodes * nodePowerAt(f) + sharedmW;
  const supplymW = s['pwr.supplymW'];
  const thermalCapmW = ((s['th.maxC'] - s['th.ambientC']) / s['th.rth']) * 1000;
  const fPower = solveMaxF(powerAt, supplymW, fNom);
  const fThermal = solveMaxF(nodePowerAt, thermalCapmW, fNom);
  const fFloor = 0.1 * fNom;             // emergency floor: income never hits zero
  const fEff = Math.max(fFloor, Math.min(fNom, fPower, fThermal));
  const limitReason: Snapshot['limitReason'] =
    fEff >= fNom ? 'none' : fThermal <= fPower ? 'thermal' : 'power';

  const caps: Record<Resource, number> = {
    cpu: capCpuAt(fNom),
    power: Number.isFinite(fPower) ? capCpuAt(Math.max(fPower, fFloor)) : Infinity,
    thermal: Number.isFinite(fThermal) ? capCpuAt(Math.max(fThermal, fFloor)) : Infinity,
    memory: capMemory,
    comms: capComms,
    membw: capMemBw,
    accel: capAccel,
  };
  let throughput = demand;
  for (const r of RESOURCES) throughput = Math.min(throughput, caps[r]);

  // ---- waterfall loss attribution -----------------------------------------
  const below = RESOURCES
    .map((r) => [r, caps[r]] as [Resource, number])
    .filter(([, c]) => c < demand)
    .sort((a, b) => a[1] - b[1]);
  const lossOps = ZERO_LOSS();
  for (let i = 0; i < below.length; i++) {
    const next = i + 1 < below.length ? below[i + 1][1] : demand;
    lossOps[below[i][0]] = next - below[i][1];
  }

  // ---- reliability: deadline misses and faults (Era 3+) ----------------------
  const capCpuEff = capCpuAt(fEff);
  const cpuPressure = Math.min(1, throughput / capCpuEff);
  const extraTasks = Math.max(0, s['wl.tasks'] - 2);
  const missRate = Math.min(0.5,
    (s['rel.deadlineBase'] ?? 0) * (s['rel.deadlineMult'] ?? 1) * extraTasks * cpuPressure * cpuPressure);
  // Radiation (final mission): env.flux is 0 on the ground, so the storm term vanishes there.
  const stormFault = (s['rel.stormFault'] ?? 0) * (s['env.flux'] ?? 0) * (s['env.shield'] ?? 1) * (s['rel.stormMult'] ?? 1);
  const faultRate = Math.min(0.5, ((s['rel.faultBase'] ?? 0) + stormFault) * (s['rel.faultMult'] ?? 1) * Math.sqrt(nodes));
  const extraLoss = Math.min(0.9, Math.max(0, s['rel.extraLoss'] ?? 0)); // temporary event effects
  const reliability = (1 - missRate) * (1 - faultRate) * (1 - extraLoss);
  const successful = throughput * reliability;

  const busy = throughput / (nodes * capRawNode(fEff));
  const powermW = powerAt(fEff);
  const nodePowermW = nodePowerAt(fEff);
  const potential = demand * valuePerOp;
  const outage = Math.min(1, Math.max(0, s['econ.outage'] ?? 0));      // system restarting
  const income = successful * valuePerOp * (1 - outage);
  return {
    demand,
    throughput,
    successful,
    valuePerOp,
    income,
    potential,
    efficiency: potential > 0 ? income / potential : 1,
    caps,
    binding: below.length ? below[0][0] : null,
    lossOps,
    reliability,
    missRate,
    faultRate,
    lossDeadlineOps: throughput * missRate,
    lossFaultOps: throughput * (1 - missRate) * (1 - (1 - faultRate) * (1 - extraLoss)),
    nodes,
    cores,
    parEff,
    fNomMHz: fNom / 1e6,
    fEffMHz: fEff / 1e6,
    limitReason,
    uSched,
    cpuLoad: Math.min(1, busy),
    cpuPressure,
    cpuTime: {
      compute: computeCyc / fEff,
      isr: isrCyc / fEff,
      copy: copyCyc / fEff,
      waitSensor,
      waitTx,
    },
    cyclesPerOp,
    ramCapB,
    ramStaticB,
    ramUsedB: ramStaticB + (throughput / nodes) * ramPerOps,
    ramDemandB: ramStaticB + (demand / nodes) * ramPerOps,
    flashUsedKB: s['fw.flashKB'] * s['fw.flashMult'],
    flashCapKB: s['mcu.flashKB'] + s['mem.flashExtKB'],
    linkBps,
    bytesPerOp,
    busUtil: linkBps > 0 ? (throughput * bytesPerOp) / linkBps : 1,
    memBwBps,
    memTrafficB,
    capDsp,
    capNpu,
    powermW,
    supplymW,
    fixedmW,
    nodePowermW,
    nodeFixedmW,
    thermalCapmW,
    tempC: s['th.ambientC'] + (s['th.rth'] * nodePowermW) / 1000,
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
  for (let i = 0; i < 64; i++) {        // fixed iteration count: deterministic
    const mid = (lo + hi) / 2;
    if (powerAt(mid) <= capmW) lo = mid; else hi = mid;
  }
  return lo;
}

// ---------------------------------------------------------------------------
// Install rules: a purchase is refused if the resulting board cannot physically exist.
// These are gates, not throughput penalties.
// ---------------------------------------------------------------------------
export const RAM_STATIC_LIMIT = 0.85;   // keep >= 15 % SRAM for buffers & stack
export const FIXED_POWER_LIMIT = 0.7;   // peripherals may use <= 70 % of supply / thermal budget
export type Violation = 'flash' | 'sram' | 'power' | 'thermal';

export function violations(snap: Snapshot): Violation[] {
  const v: Violation[] = [];
  if (snap.flashUsedKB > snap.flashCapKB + 1e-9) v.push('flash');
  if (snap.ramStaticB > RAM_STATIC_LIMIT * snap.ramCapB + 1e-9) v.push('sram');
  if (snap.fixedmW > FIXED_POWER_LIMIT * snap.supplymW + 1e-9) v.push('power');
  if (snap.nodeFixedmW > FIXED_POWER_LIMIT * snap.thermalCapmW + 1e-9) v.push('thermal');
  return v;
}

// ---------------------------------------------------------------------------
// Economy helpers
// ---------------------------------------------------------------------------
export function rawCost(def: UpgradeDef, level: number): number {
  const c = def.cost;
  if ('table' in c) return c.table[level] ?? Infinity;
  return c.base * c.growth ** level;
}

/** Price of buying level+1. costMult comes from prestige perks (1 = none). */
export function costOf(def: UpgradeDef, level: number, costMult = 1): number {
  const raw = rawCost(def, level);
  if (!Number.isFinite(raw)) return Infinity;
  // epsilon guards against float artefacts: 20000 * 1.6 ** 2 = 51200.000000000004 must cost 51200, not 51201
  return Math.ceil(raw * costMult - 1e-6);
}

export function maxLevelOf(def: UpgradeDef, stats: Stats): number {
  if (!def.maxLevelStat) return def.maxLevel;
  return Math.max(0, Math.min(def.maxLevel, stats[def.maxLevelStat] ?? 0));
}

export function reqsFor(def: UpgradeDef, levels: Levels): Req[] {
  const target = (levels[def.id] ?? 0) + 1;
  return [...(def.requires ?? []), ...(def.levelRequires?.[target] ?? [])];
}

export function reqsMet(def: UpgradeDef, levels: Levels): boolean {
  return reqsFor(def, levels).every((r) => (levels[r.id] ?? 0) >= (r.level ?? 1));
}

export function isRetired(def: UpgradeDef, levels: Levels): boolean {
  return def.retiredBy !== undefined && (levels[def.retiredBy] ?? 0) > 0;
}
