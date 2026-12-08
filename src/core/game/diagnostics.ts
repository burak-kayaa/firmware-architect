// Diagnostics (spec §16-17): what the UI shows about the system, as pure functions of the state.
// Kept out of the components so the "why" and the recommendations are unit-testable.

import { RESOURCES, type Resource, type Snapshot, type Stats } from '../sim/model.ts';
import { isDiscovered, snapshotOf, statsOf, storeCandidates, type Candidate } from './engine.ts';
import type { GameState } from './state.ts';
import { t } from '../../i18n/index.ts';

export type Status = 'ok' | 'warn' | 'next' | 'bad';

/** Thresholds from the art direction (G.2.2): healthy < 70 %, approaching < 90 %, then potential bottleneck. */
export function statusOf(ratio: number, binding: boolean): Status {
  if (binding) return 'bad';
  if (ratio >= 0.9) return 'next';
  if (ratio >= 0.7) return 'warn';
  return 'ok';
}

/** Resource names in the current language (a live view of the dictionary). */
export const RESOURCE_NAMES: Record<Resource, string> = new Proxy({} as Record<Resource, string>, {
  get: (_o, k) => t.res[k as Resource],
  ownKeys: () => Object.keys(t.res),
  getOwnPropertyDescriptor: (_o, k) => ({ enumerable: true, configurable: true, value: t.res[k as Resource] }),
});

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
  rows.push({ key: 'cpu', name: t.res.cpu, ratio: ratioOf('cpu'), status: statusOf(ratioOf('cpu'), binding === 'cpu'), value: '', kind: 'ratio' });
  if (isDiscovered(state, 'memory')) {
    const r = snap.ramCapB > 0 ? snap.ramDemandB / snap.ramCapB : 0;
    rows.push({ key: 'memory', name: t.res.memory, ratio: r, status: statusOf(r, binding === 'memory'), value: '', kind: 'ratio' });
  }
  if (isDiscovered(state, 'flash')) {
    const r = snap.flashCapKB > 0 ? snap.flashUsedKB / snap.flashCapKB : 0;
    rows.push({ key: 'flash', name: t.res.flash, ratio: r, status: statusOf(r, false), value: '', kind: 'ratio' });
  }
  if (isDiscovered(state, 'comms')) {
    const r = snap.linkBps > 0 ? (snap.demand * snap.bytesPerOp) / snap.linkBps : 0;
    rows.push({ key: 'comms', name: t.res.comms, ratio: r, status: statusOf(r, binding === 'comms'), value: '', kind: 'ratio' });
  }
  if (isDiscovered(state, 'power')) {
    const r = snap.supplymW > 0 ? snap.powermW / snap.supplymW : 0;
    rows.push({
      key: 'power', name: t.res.power, ratio: r, status: statusOf(r, binding === 'power'), value: '', kind: 'ratio',
      note: snap.limitReason === 'power' ? t.diag.cappingClock : undefined,
    });
  }
  if (isDiscovered(state, 'thermal')) {
    const amb = stats['th.ambientC'], max = stats['th.maxC'];
    const r = max > amb ? (snap.tempC - amb) / (max - amb) : 0;
    rows.push({
      key: 'thermal', name: t.res.thermal, ratio: r, status: statusOf(r, binding === 'thermal'), value: '', kind: 'temp',
      note: snap.limitReason === 'thermal' ? t.diag.throttling : undefined,
    });
  }
  if (isDiscovered(state, 'membw')) rows.push({ key: 'membw', name: t.res.membw, ratio: ratioOf('membw'), status: statusOf(ratioOf('membw'), binding === 'membw'), value: '', kind: 'ratio' });
  if (isDiscovered(state, 'accel')) rows.push({ key: 'accel', name: t.res.accel, ratio: ratioOf('accel'), status: statusOf(ratioOf('accel'), binding === 'accel'), value: '', kind: 'ratio' });
  if (isDiscovered(state, 'reliability')) {
    const r = 1 - snap.reliability;
    rows.push({ key: 'reliability', name: t.res.reliability, ratio: snap.reliability, status: r > 0.1 ? 'next' : r > 0.03 ? 'warn' : 'ok', value: '', kind: 'pct' });
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Constraint Ladder (G.2.3): demand, then every capacity below demand, smallest last.
// ---------------------------------------------------------------------------
export interface LadderStep { key: Resource | 'demand'; name: string; ops: number; lost: number; binding: boolean }

export function ladder(snap: Snapshot): LadderStep[] {
  const steps: LadderStep[] = [{ key: 'demand', name: t.diag.demand, ops: snap.demand, lost: 0, binding: false }];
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
    title: t.diag.title(RESOURCE_NAMES[b]),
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
  return t.diag.summary[b](d, s.fEffMHz.toFixed(0));
}

function whyFor(b: Resource, s: Snapshot, st: Stats): { why: WhyPart[]; note: string } {
  const w = t.diag.why;
  switch (b) {
    case 'cpu': {
      const ct = s.cpuTime;
      const total = ct.compute + ct.isr + ct.copy + ct.waitSensor + ct.waitTx;
      const parts: WhyPart[] = [
        { label: w.compute, share: ct.compute / total },
        { label: w.isr, share: ct.isr / total },
        { label: w.copy, share: ct.copy / total },
        { label: w.adc, share: ct.waitSensor / total },
        { label: w.tx, share: ct.waitTx / total },
      ].filter((p) => p.share > 0.005);
      const waits = (ct.waitSensor + ct.waitTx) / total;
      const biggest = parts.reduce((a, x) => (x.share > a.share ? x : a), parts[0]);
      let note = t.diag.cpuShare(Math.round(biggest.share * 100), biggest.label);
      if (waits > 0.5) note += t.diag.waits;
      if (s.uSched < 0.95) note += t.diag.sched(Math.round(s.uSched * 100));
      if (s.nodes * s.cores > 1) note += t.diag.par(Math.round(s.parEff * 100));
      if (s.limitReason !== 'none') note += t.diag.limit(s.limitReason, s.fEffMHz.toFixed(0), s.fNomMHz.toFixed(0));
      return { why: parts, note };
    }
    case 'memory': {
      const perNode = s.demand / s.nodes;
      const buffer = Math.max(0, s.ramDemandB - s.ramStaticB);
      const total = s.ramStaticB + buffer;
      return {
        why: [{ label: w.static, share: s.ramStaticB / total }, { label: w.buffers, share: buffer / total }],
        note: t.diag.memory((buffer / Math.max(perNode, 1e-9)).toFixed(1), Math.round(s.ramStaticB / 1024 * 10) / 10, Math.round(s.ramCapB / 1024)),
      };
    }
    case 'comms': {
      const link = st['net.mbps'] > 0 && s.linkBps >= (st['net.mbps'] * 1e6 / 8) * st['net.eff'] * 0.999 ? t.diag.linkNet(st['net.mbps'] >= 1000 ? `${st['net.mbps'] / 1000} Gbit/s` : `${st['net.mbps']} Mbit/s`)
        : st['link.spiMbps'] > 0 && s.linkBps >= (st['link.spiMbps'] * 1e6 / 8) * 0.9 * 0.999 ? t.diag.linkSpi(st['link.spiMbps'])
          : t.diag.linkUart(st['link.uartBaud'].toLocaleString('en-US'));
      const overhead = s.nodes > 1 ? s.bytesPerOp / st['wl.bytesPerOp'] - 1 : 0;
      return {
        why: overhead > 0
          ? [{ label: w.payload, share: 1 / (1 + overhead) }, { label: w.coord, share: overhead / (1 + overhead) }]
          : [{ label: w.payload, share: 1 }],
        note: t.diag.comms(s.bytesPerOp.toFixed(1), link),
      };
    }
    case 'power': {
      const cpu = Math.max(0, s.powermW - s.fixedmW);
      return {
        why: [{ label: w.cpuDyn, share: cpu / s.powermW }, { label: w.periph, share: s.fixedmW / s.powermW }],
        note: t.diag.power(Math.round(s.powermW), Math.round(s.supplymW), s.fEffMHz.toFixed(0)),
      };
    }
    case 'thermal': {
      const cpu = Math.max(0, s.nodePowermW - s.nodeFixedmW);
      return {
        why: [{ label: w.cpuHeat, share: cpu / s.nodePowermW }, { label: w.periphHeat, share: s.nodeFixedmW / s.nodePowermW }],
        note: t.diag.thermal(s.tempC.toFixed(0), st['th.rth'].toFixed(st['th.rth'] < 10 ? 1 : 0), st['pwr.sleep'] >= 1),
      };
    }
    case 'membw': {
      return {
        why: [{ label: w.memTraffic, share: 1 }],
        note: t.diag.membw(Math.round(s.memTrafficB).toLocaleString('en-US'), (s.memBwBps / 1e9).toFixed(1)),
      };
    }
    case 'accel': {
      const dsp = Number.isFinite(s.capDsp) ? s.capDsp : Infinity;
      const npu = Number.isFinite(s.capNpu) ? s.capNpu : Infinity;
      return {
        why: [{ label: npu < dsp ? w.npu : w.dsp, share: 1 }],
        note: npu < dsp ? t.diag.npu : t.diag.dsp,
      };
    }
  }
}

/** "Bus and CPU" for the constraints stacked behind the binding one. */
export function namesOf(rs: Resource[]): string {
  return t.list(rs.map((r) => RESOURCE_NAMES[r]));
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
