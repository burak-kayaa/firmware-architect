// Board layout sanity: for the most crowded configuration of every era, every component stays on the
// canvas, no two components overlap (cooling parts may sit on the processor), and data paths stay on
// the canvas.

import { describe, expect, it } from 'vitest';
import { BASE } from '../src/core/content/base.ts';
import { CATALOGUE } from '../src/core/content/upgrades.ts';
import { computeStats, evaluate, type Levels } from '../src/core/sim/model.ts';
import { buildLayout, H, Path, W, partFor, type Part } from '../src/render/layout.ts';

function maxed(maxEra: number, exclude: string[] = []): Levels {
  const l: Levels = {};
  for (const d of CATALOGUE) if (d.era <= maxEra && !exclude.includes(d.id)) l[d.id] = d.maxLevel;
  return l;
}

function layoutOf(levels: Levels) {
  const stats = computeStats(BASE, CATALOGUE, levels);
  return buildLayout({ levels, stats, snap: evaluate(stats) });
}

const OVERLAY = new Set(['heatsink', 'fan', 'coldplate', 'breadboard']);
const overlaps = (a: Part, b: Part) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const CASES: Record<string, Levels> = {
  'new game': {},
  'era 1, full breadboard': maxed(1, ['mcu_32bit']),
  'era 2': maxed(2),
  'era 3': maxed(3),
  'era 4 with nodes': maxed(4),
  'era 5': maxed(5),
  'era 6 with NPU': maxed(6, ['custom_asic']),
  'complete (ASIC)': maxed(6),
};

describe('board layout', () => {
  for (const [name, levels] of Object.entries(CASES)) {
    it(`${name}: parts on the canvas and not overlapping`, () => {
      const L = layoutOf(levels);
      for (const p of L.parts) {
        expect(p.x, p.id).toBeGreaterThanOrEqual(0);
        expect(p.y, p.id).toBeGreaterThanOrEqual(0);
        expect(p.x + p.w, p.id).toBeLessThanOrEqual(W);
        expect(p.y + p.h, p.id).toBeLessThanOrEqual(H);
      }
      const solid = L.parts.filter((p) => !OVERLAY.has(p.kind));
      const clashes: string[] = [];
      for (let i = 0; i < solid.length; i++) {
        for (let j = i + 1; j < solid.length; j++) if (overlaps(solid[i], solid[j])) clashes.push(`${solid[i].id} × ${solid[j].id}`);
      }
      expect(clashes).toEqual([]);
      const paths: Path[] = [...L.inPaths, ...L.dmaPaths, ...L.outPaths, ...L.accelPaths, ...L.nodePaths, ...(L.cable ? [L.cable] : [])];
      expect(L.inPaths.length).toBeGreaterThan(0);
      expect(L.outPaths.length).toBeGreaterThan(0);
      for (const path of paths) {
        expect(path.len).toBeGreaterThan(0);
        for (const [x, y] of path.pts) {
          expect(x).toBeGreaterThanOrEqual(0);
          expect(x).toBeLessThanOrEqual(W);
          expect(y).toBeGreaterThanOrEqual(0);
          expect(y).toBeLessThanOrEqual(H);
        }
      }
    });
  }

  it('evolves through the stages: breadboard, PCB, rack, SoC, ASIC', () => {
    expect(layoutOf({}).stage).toBe('breadboard');
    expect(layoutOf(maxed(2)).stage).toBe('pcb');
    expect(layoutOf(maxed(3)).rack).toBe(false);
    expect(layoutOf(maxed(4)).rack).toBe(true);
    expect(layoutOf(maxed(4)).nodes.length).toBe(7);
    expect(layoutOf(maxed(5)).core.kind).toBe('soc');
    expect(layoutOf(maxed(6, ['custom_asic'])).byId.has('npu')).toBe(true);
    expect(layoutOf(maxed(6)).core.kind).toBe('asic');
  });

  it('every resource maps to a component for the bottleneck outline', () => {
    const L = layoutOf(maxed(6, ['custom_asic']));
    for (const r of ['cpu', 'memory', 'comms', 'power', 'thermal', 'membw', 'accel']) expect(partFor(L, r), r).not.toBeNull();
    expect(partFor(L, null)).toBeNull();
  });

  it('paths interpolate along their segments', () => {
    const p = new Path([[0, 0], [10, 0], [10, 5]]);
    expect(p.len).toBe(15);
    expect(p.at(5)).toEqual([5, 0]);
    expect(p.at(12)).toEqual([10, 2]);
    expect(p.at(99)).toEqual([10, 5]);
  });
});
