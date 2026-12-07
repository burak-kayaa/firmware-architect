// Diagnostics (spec §16-17): what the UI shows about the system, as pure functions of the state.
// Kept out of the components so the "why" and the recommendations are unit-testable.

import { RESOURCES, type Resource, type Snapshot, type Stats } from '../sim/model.ts';
import { isDiscovered, snapshotOf, statsOf, storeCandidates, type Candidate } from './engine.ts';
import type { GameState } from './state.ts';

export type Status = 'ok' | 'warn' | 'next' | 'bad';

/** Thresholds from the art direction (G.2.2): healthy < 70 %, approaching < 90 %, then potential bottleneck. */
export function statusOf(ratio: number, binding: boolean): Status {
  if (binding) return 'bad';
  if (ratio >= 0.9) return 'next';
  if (ratio >= 0.7) return 'warn';
  return 'ok';
}

export const RESOURCE_NAMES: Record<Resource, string> = {
  cpu: 'CPU', memory: 'RAM', comms: 'Bus', power: 'Power', thermal: 'Temperature', membw: 'Memory bus', accel: 'Accelerators',
};

export interface ResourceRow {
  key: Resource | 'flash' | 'reliability';
  name: string;
  ratio: number;            // 0..n (demand ratios can exceed 1)
  status: Status;
  value: string;            // formatted by the UI from `kind`
  kind: 'ratio' | 'temp' | 'pct';
  note?: string;            // e.g. "capping clock"
}

/** Resource rows for the system panel, only for discovered metrics. */
export function resourceRows(state: GameState, snap = snapshotOf(state), stats = statsOf(state)): ResourceRow[] {
  const rows: ResourceRow[] = [];
  const binding = snap.binding;
  const ratioOf = (r: Resource) => (Number.isFinite(snap.caps[r]) && snap.caps[r] > 0 ? snap.demand / snap.caps[r] : 0);
  rows.push({ key: 'cpu', name: 'CPU', ratio: ratioOf('cpu'), status: statusOf(ratioOf('cpu'), binding === 'cpu'), value: '', kind: 'ratio' });
  if (isDiscovered(state, 'memory')) {
    const r = snap.ramCapB > 0 ? snap.ramDemandB / snap.ramCapB : 0;
    rows.push({ key: 'memory', name: 'RAM', ratio: r, status: statusOf(r, binding === 'memory'), value: '', kind: 'ratio' });
  }
  if (isDiscovered(state, 'flash')) {
    const r = snap.flashCapKB > 0 ? snap.flashUsedKB / snap.flashCapKB : 0;
    rows.push({ key: 'flash', name: 'Flash', ratio: r, status: statusOf(r, false), value: '', kind: 'ratio' });
  }
  if (isDiscovered(state, 'comms')) {
    const r = snap.linkBps > 0 ? (snap.demand * snap.bytesPerOp) / snap.linkBps : 0;
    rows.push({ key: 'comms', name: 'Bus', ratio: r, status: statusOf(r, binding === 'comms'), value: '', kind: 'ratio' });
  }
  if (isDiscovered(state, 'power')) {
    const r = snap.supplymW > 0 ? snap.powermW / snap.supplymW : 0;
    rows.push({
      key: 'power', name: 'Power', ratio: r, status: statusOf(r, binding === 'power'), value: '', kind: 'ratio',
      note: snap.limitReason === 'power' ? 'capping clock' : undefined,
    });
  }
  if (isDiscovered(state, 'thermal')) {
    const amb = stats['th.ambientC'], max = stats['th.maxC'];
    const r = max > amb ? (snap.tempC - amb) / (max - amb) : 0;
    rows.push({
      key: 'thermal', name: 'Temperature', ratio: r, status: statusOf(r, binding === 'thermal'), value: '', kind: 'temp',
      note: snap.limitReason === 'thermal' ? 'throttling' : undefined,
    });
  }
  if (isDiscovered(state, 'membw')) rows.push({ key: 'membw', name: 'Memory bus', ratio: ratioOf('membw'), status: statusOf(ratioOf('membw'), binding === 'membw'), value: '', kind: 'ratio' });
  if (isDiscovered(state, 'accel')) rows.push({ key: 'accel', name: 'Accelerators', ratio: ratioOf('accel'), status: statusOf(ratioOf('accel'), binding === 'accel'), value: '', kind: 'ratio' });
  if (isDiscovered(state, 'reliability')) {
    const r = 1 - snap.reliability;
    rows.push({ key: 'reliability', name: 'Reliability', ratio: snap.reliability, status: r > 0.1 ? 'next' : r > 0.03 ? 'warn' : 'ok', value: '', kind: 'pct' });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Constraint Ladder (G.2.3): demand, then every capacity below demand, smallest last.
// ---------------------------------------------------------------------------
export interface LadderStep { key: Resource | 'demand'; name: string; ops: number; lost: number; binding: boolean }

export function ladder(snap: Snapshot): LadderStep[] {
  const steps: LadderStep[] = [{ key: 'demand', name: 'Demand', ops: snap.demand, lost: 0, binding: false }];
  const below = RESOURCES.filter((r) => snap.caps[r] < snap.demand).sort((a, b) => snap.caps[b] - snap.caps[a]);
  for (const r of below) {
    steps.push({ key: r, name: RESOURCE_NAMES[r], ops: snap.caps[r], lost: snap.lossOps[r] * snap.valuePerOp * snap.reliability, binding: r === snap.binding });
  }
  return steps;
}

// ---------------------------------------------------------------------------
// Diagnosis (G.4.2): what limits the system, why, and the options sorted by payback.
// ---------------------------------------------------------------------------
export interface WhyPart { label: string; share: number; note?: string }
export interface Option {
  candidate: Candidate;
  payback: number;          // seconds of the income gain to repay the cost
  afterBinding: Resource | null;
  fixes: boolean;           // the binding resource stops binding
}
export interface Diagnosis {
  resource: Resource;
  title: string;
  lossIncome: number;       // credits/s lost to the binding resource alone
  lossShare: number;        // of potential income
  totalLoss: number;        // potential - income: everything the system leaves on the table
  totalShare: number;
  stacked: Resource[];      // other resources over capacity, largest capacity first (constraints behind the binding one)
  summary: string;
  why: WhyPart[];
  whyNote: string;
  options: Option[];
  watchNext: { resource: Resource; ratio: number } | null;
}

export function diagnose(state: GameState, snap = snapshotOf(state), stats = statsOf(state), candidates?: Candidate[]): Diagnosis | null {
  const b = snap.binding;
  if (!b) return null;
  const lossIncome = snap.lossOps[b] * snap.valuePerOp * snap.reliability;
  const { why, note } = whyFor(b, snap, stats);
  const cs = (candidates ?? storeCandidates(state)).filter((c) => c.error !== 'maxed' && c.after.caps[b] > c.before.caps[b] * 1.0001 && c.delta > 0);
  const options = cs
    .map((c) => ({ candidate: c, payback: c.cost / c.delta, afterBinding: c.after.binding, fixes: c.after.binding !== b }))
    .sort((x, y) => x.payback - y.payback)
    .slice(0, 5);
  const stacked = RESOURCES.filter((r) => r !== b && snap.caps[r] < snap.demand).sort((x, y) => snap.caps[y] - snap.caps[x]);
  const totalLoss = Math.max(0, snap.potential - snap.income);
  let watchNext: Diagnosis['watchNext'] = null;
  for (const r of RESOURCES) {
    if (r === b || stacked.includes(r) || !Number.isFinite(snap.caps[r])) continue;
    const ratio = snap.demand / snap.caps[r];
    if (ratio >= 0.85 && (!watchNext || ratio > watchNext.ratio)) watchNext = { resource: r, ratio };
  }
  return {
    resource: b,
    title: `${RESOURCE_NAMES[b]} bottleneck`,
    lossIncome,
    lossShare: snap.potential > 0 ? lossIncome / snap.potential : 0,
    totalLoss,
    totalShare: snap.potential > 0 ? totalLoss / snap.potential : 0,
    stacked,
    summary: summaryFor(b, snap),
    why,
    whyNote: note,
    options,
    watchNext,
  };
}

function summaryFor(b: Resource, s: Snapshot): string {
  const d = Math.round(s.demand).toLocaleString('en-US');
  switch (b) {
    case 'cpu': return `Your processor cannot keep up with ${d} samples per second.`;
    case 'memory': return `There is not enough RAM to buffer ${d} samples per second in flight.`;
    case 'comms': return `The link cannot carry the data of ${d} samples per second.`;
    case 'power': return 'The power supply limits how fast the CPU may run.';
    case 'thermal': return `The chip reached its temperature limit; the clock is throttled to ${s.fEffMHz.toFixed(0)} MHz.`;
    case 'membw': return 'The memory bus cannot move data as fast as the cores consume it.';
    case 'accel': return 'The accelerators are saturated.';
  }
}

function whyFor(b: Resource, s: Snapshot, st: Stats): { why: WhyPart[]; note: string } {
  switch (b) {
    case 'cpu': {
      const t = s.cpuTime;
      const total = t.compute + t.isr + t.copy + t.waitSensor + t.waitTx;
      const parts: WhyPart[] = [
        { label: 'Compute', share: t.compute / total },
        { label: 'Interrupts', share: t.isr / total },
        { label: 'Copying', share: t.copy / total },
        { label: 'ADC wait', share: t.waitSensor / total },
        { label: 'Transmit wait', share: t.waitTx / total },
      ].filter((p) => p.share > 0.005);
      const waits = (t.waitSensor + t.waitTx) / total;
      const biggest = parts.reduce((a, x) => (x.share > a.share ? x : a), parts[0]);
      let note = `${Math.round(biggest.share * 100)} % of CPU time per sample goes to ${biggest.label.toLowerCase()}.`;
      if (waits > 0.5) note += ' Waiting dominates: a faster clock barely helps.';
      if (s.uSched < 0.95) note += ` Task switching leaves ${Math.round(s.uSched * 100)} % of the CPU usable.`;
      if (s.nodes * s.cores > 1) note += ` Parallel efficiency is ${Math.round(s.parEff * 100)} %.`;
      if (s.limitReason !== 'none') note += ` The ${s.limitReason} limit holds the clock at ${s.fEffMHz.toFixed(0)} of ${s.fNomMHz.toFixed(0)} MHz.`;
      return { why: parts, note };
    }
    case 'memory': {
      const perNode = s.demand / s.nodes;
      const buffer = Math.max(0, s.ramDemandB - s.ramStaticB);
      const total = s.ramStaticB + buffer;
      return {
        why: [{ label: 'Static data', share: s.ramStaticB / total }, { label: 'Buffers in flight', share: buffer / total }],
        note: `Each sample per second needs ${(buffer / Math.max(perNode, 1e-9)).toFixed(1)} bytes of buffer. Static allocations use ${Math.round(s.ramStaticB / 1024 * 10) / 10} KB of ${Math.round(s.ramCapB / 1024)} KB.`,
      };
    }
    case 'comms': {
      const link = st['net.mbps'] > 0 && s.linkBps >= (st['net.mbps'] * 1e6 / 8) * st['net.eff'] * 0.999 ? `a ${st['net.mbps'] >= 1000 ? `${st['net.mbps'] / 1000} Gbit/s` : `${st['net.mbps']} Mbit/s`} network`
        : st['link.spiMbps'] > 0 && s.linkBps >= (st['link.spiMbps'] * 1e6 / 8) * 0.9 * 0.999 ? `SPI at ${st['link.spiMbps']} Mbit/s`
          : `a UART at ${st['link.uartBaud'].toLocaleString('en-US')} baud`;
      const overhead = s.nodes > 1 ? s.bytesPerOp / st['wl.bytesPerOp'] - 1 : 0;
      return {
        why: overhead > 0
          ? [{ label: 'Payload', share: 1 / (1 + overhead) }, { label: 'Coordination traffic', share: overhead / (1 + overhead) }]
          : [{ label: 'Payload', share: 1 }],
        note: `Every operation sends ${s.bytesPerOp.toFixed(1)} bytes over ${link}.`,
      };
    }
    case 'power': {
      const cpu = Math.max(0, s.powermW - s.fixedmW);
      return {
        why: [{ label: 'CPU (dynamic)', share: cpu / s.powermW }, { label: 'Peripherals and sensors', share: s.fixedmW / s.powermW }],
        note: `The system draws ${Math.round(s.powermW)} of ${Math.round(s.supplymW)} mW. The clock may not exceed ${s.fEffMHz.toFixed(0)} MHz.`,
      };
    }
    case 'thermal': {
      const cpu = Math.max(0, s.nodePowermW - s.nodeFixedmW);
      return {
        why: [{ label: 'CPU heat', share: cpu / s.nodePowermW }, { label: 'Peripheral heat', share: s.nodeFixedmW / s.nodePowermW }],
        note: `${s.tempC.toFixed(0)} °C at ${st['th.rth'].toFixed(st['th.rth'] < 10 ? 1 : 0)} °C/W. ${st['pwr.sleep'] >= 1 ? 'The CPU sleeps when idle.' : 'The CPU never sleeps: idle time still heats the chip.'}`,
      };
    }
    case 'membw': {
      return {
        why: [{ label: 'Memory traffic', share: 1 }],
        note: `Each operation moves ${Math.round(s.memTrafficB).toLocaleString('en-US')} bytes through main memory at ${(s.memBwBps / 1e9).toFixed(1)} GB/s per node.`,
      };
    }
    case 'accel': {
      const dsp = Number.isFinite(s.capDsp) ? s.capDsp : Infinity;
      const npu = Number.isFinite(s.capNpu) ? s.capNpu : Infinity;
      return {
        why: [{ label: npu < dsp ? 'NPU saturated' : 'DSP saturated', share: 1 }],
        note: npu < dsp ? 'Neural-network work per operation exceeds the NPU capacity.' : 'Signal-processing work per operation exceeds the DSP capacity.',
      };
    }
  }
}

/** "Bus and CPU" for the constraints stacked behind the binding one. */
export function namesOf(rs: Resource[]): string {
  const n = rs.map((r) => RESOURCE_NAMES[r]);
  return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

/** Upgrades that raise the binding capacity and income: the "Fixes bottleneck" lane. */
export function fixesBottleneck(snap: Snapshot, c: Candidate): boolean {
  const b = snap.binding;
  return b !== null && c.delta > 0 && c.after.caps[b] > c.before.caps[b] * 1.0001;
}

/** Best-payback upgrade, marked by the Bottleneck Analyzer (auto.advisor). */
export function recommendation(state: GameState, candidates: Candidate[]): string | null {
  if (statsOf(state)['auto.advisor'] < 1) return null;
  const income = snapshotOf(state).income;
  let best: Candidate | null = null;
  let bestScore = Infinity;
  for (const c of candidates) {
    if (c.error !== null && c.error !== 'funds') continue;
    if (!(c.delta > 0) || c.def.kind === 'automation') continue;
    const wait = Math.max(0, (c.cost - state.credits) / Math.max(income, 1e-9));
    const score = wait + c.cost / c.delta;
    if (score < bestScore) { bestScore = score; best = c; }
  }
  return best?.def.id ?? null;
}
