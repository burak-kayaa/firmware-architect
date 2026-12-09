// Board hover card: every component the player can point at is found by the hit test and has a card
// (name, role, source upgrade) in both languages.

import { afterEach, describe, expect, it } from 'vitest';
import { CATALOGUE } from '../src/core/content/upgrades.ts';
import { newGame } from '../src/core/game/state.ts';
import { snapshotOf, statsOf } from '../src/core/game/engine.ts';
import type { Levels } from '../src/core/sim/model.ts';
import { buildLayout, hitPart, partFor } from '../src/render/layout.ts';
import { partInfo } from '../src/ui/partInfo.ts';
import { setLang } from '../src/i18n/index.ts';
import { applyContentLanguage } from '../src/i18n/content.ts';

function maxed(maxEra: number, exclude: string[] = []): Levels {
  const l: Levels = {};
  for (const d of CATALOGUE) if (d.era <= maxEra && !exclude.includes(d.id)) l[d.id] = d.maxLevel;
  return l;
}

const CASES: Record<string, Levels> = {
  'new game': {},
  'era 1, full breadboard': maxed(1, ['mcu_32bit']),
  'first PCB': { mcu_32bit: 1 },
  'era 2': maxed(2),
  'era 3': maxed(3),
  'era 4 with nodes': maxed(4),
  'era 5': maxed(5),
  'era 6 with NPU': maxed(6, ['custom_asic']),
  'complete (ASIC)': maxed(6),
};

const SILENT = new Set(['cap', 'res', 'breadboard']);
const STACKED = new Set(['heatsink', 'fan', 'coldplate']);   // sit on the processor and cover it

function setup(levels: Levels) {
  const s = newGame(0);
  s.levels = { ...levels };
  const stats = statsOf(s), snap = snapshotOf(s);
  return { s, L: buildLayout({ levels: s.levels, stats, snap }) };
}

afterEach(() => { setLang('en'); applyContentLanguage('en'); });

describe('board hover card', () => {
  for (const lang of ['en', 'tr'] as const) {
    for (const [name, levels] of Object.entries(CASES)) {
      it(`${lang}, ${name}: every component has a card`, () => {
        setLang(lang); applyContentLanguage(lang);
        const { s, L } = setup(levels);
        for (const p of L.parts) {
          if (SILENT.has(p.kind)) continue;
          const info = partInfo(s, L, p);
          expect(info, p.id).not.toBeNull();
          expect(info!.title.length, p.id).toBeGreaterThan(0);
          expect(info!.role.length, p.id).toBeGreaterThan(0);
          expect(info!.source.length, p.id).toBeGreaterThan(0);
        }
      });
    }
  }

  it('the hit test finds each component, the cooling stack as the processor, and ignores the bare board', () => {
    for (const levels of Object.values(CASES)) {
      const { L } = setup(levels);
      for (const p of L.parts) {
        if (SILENT.has(p.kind)) continue;
        const got = hitPart(L, p.x + p.w / 2, p.y + p.h / 2);
        // the cooling on the processor answers as the processor, whose card names the cooler
        expect(got?.id, p.id).toBe(STACKED.has(p.kind) ? L.core.id : p.id);
      }
      expect(hitPart(L, 1, 1)).toBeNull();
    }
  });

  it('names the upgrade behind a part and flags the bottleneck', () => {
    const { s, L } = setup(maxed(2));
    const fan = partInfo(s, L, L.byId.get('fan')!)!;
    expect(fan.source).toContain('Active Cooling');
    const core = partInfo(s, L, L.core)!;
    expect(core.rows.some((r) => r.label === 'Clock')).toBe(true);
    expect(core.rows.find((r) => r.label === 'Cooling')?.value).toBe('Fan');
    const fresh = setup({});
    expect(partInfo(fresh.s, fresh.L, fresh.L.core)!.source).toBe('Base equipment');
    let flagged = 0;
    for (const levels of Object.values(CASES)) {
      const c = setup(levels), b = snapshotOf(c.s).binding;
      if (!b) continue;
      const bp = partFor(c.L, b)!;
      const shown = hitPart(c.L, bp.x + bp.w / 2, bp.y + bp.h / 2)!;   // what the player actually points at
      expect(partInfo(c.s, c.L, shown)!.bottleneck, `${b} on ${bp.id}`).toContain('Bottleneck');
      flagged++;
    }
    expect(flagged).toBeGreaterThan(0);
  });
});
