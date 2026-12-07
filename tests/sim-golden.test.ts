// The production model must reproduce the Phase 0 reference model exactly (spec §31: deterministic,
// testable simulation; docs/BALANCING.md numbers stay valid for Era 1-2).
import { describe, expect, test } from 'vitest';
import * as proto from '../prototype/balance-model/model.ts';
import { BASE as PBASE, CATALOGUE as PCAT } from '../prototype/balance-model/content.ts';
import { computeStats, evaluate, type Snapshot, type UpgradeDef } from '../src/core/sim/model.ts';
import { BASE } from '../src/core/content/base.ts';
import { CATALOGUE } from '../src/core/content/upgrades.ts';
import { mulberry32 } from '../src/core/rng.ts';

const PCATALOGUE = PCAT as unknown as UpgradeDef[];

function randomLevels(rnd: () => number): Record<string, number> {
  const lv: Record<string, number> = {};
  for (const d of PCAT) {
    const max = d.maxLevel;
    if (rnd() < 0.6) lv[d.id] = Math.floor(rnd() * (max + 1));
  }
  return lv;
}

const FIELDS = ['demand', 'throughput', 'income', 'potential', 'efficiency', 'fNomMHz', 'fEffMHz', 'uSched', 'cpuLoad',
  'ramCapB', 'ramStaticB', 'ramUsedB', 'ramDemandB', 'flashUsedKB', 'flashCapKB', 'linkBps', 'busUtil', 'powermW',
  'supplymW', 'fixedmW', 'thermalCapmW', 'tempC', 'offlineEff', 'era'] as const;

function close(a: number, b: number) {
  if (a === b) return true;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return a === b;
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
}

function compare(p: proto.Snapshot, n: Snapshot, ctx: string) {
  for (const f of FIELDS) expect(close(p[f] as number, n[f] as number), `${ctx} ${f}: ${p[f]} vs ${n[f]}`).toBe(true);
  for (const r of proto.RESOURCES) {
    expect(close(p.caps[r], n.caps[r]), `${ctx} cap ${r}`).toBe(true);
    expect(close(p.lossOps[r], n.lossOps[r]), `${ctx} loss ${r}`).toBe(true);
  }
  expect(n.binding, ctx).toBe(p.binding);
  expect(n.limitReason, ctx).toBe(p.limitReason);
  for (const k of ['compute', 'isr', 'copy', 'waitSensor', 'waitTx'] as const) expect(close(p.cpuTime[k], n.cpuTime[k]), `${ctx} cpuTime.${k}`).toBe(true);
}

describe('golden: production model == Phase 0 reference model', () => {
  test('on the reference content (300 random configurations + every single upgrade maxed)', () => {
    const rnd = mulberry32(42);
    const configs: Record<string, number>[] = [{}];
    for (let i = 0; i < 300; i++) configs.push(randomLevels(rnd));
    for (const d of PCAT) configs.push({ [d.id]: d.maxLevel });
    for (const lv of configs) {
      const p = proto.evaluate(proto.computeStats(PBASE, PCAT, lv));
      const n = evaluate(computeStats(PBASE, PCATALOGUE, lv));
      compare(p, n, JSON.stringify(lv));
      expect(n.reliability).toBe(1);
      expect(n.caps.membw).toBe(Infinity);
      expect(n.caps.accel).toBe(Infinity);
    }
  });

  test('the game content reproduces the reference Era 1-2 balance', () => {
    const rnd = mulberry32(7);
    for (let i = 0; i < 300; i++) {
      const lv = randomLevels(rnd);
      const p = proto.evaluate(proto.computeStats(PBASE, PCAT, lv));
      const n = evaluate(computeStats(BASE, CATALOGUE, lv));
      compare(p, n, JSON.stringify(lv));
    }
  });
});
