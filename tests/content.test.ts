// Content integrity: every id, stat and table referenced by the content exists and is consistent.
// These tests catch typos that would otherwise silently do nothing in the game.

import { describe, expect, it } from 'vitest';
import { BASE } from '../src/core/content/base.ts';
import { CATALOGUE, UPGRADE_BY_ID } from '../src/core/content/upgrades.ts';
import { RESEARCH, RESEARCH_BY_ID } from '../src/core/content/research.ts';
import { EVENTS } from '../src/core/content/events.ts';
import { ACHIEVEMENTS, BOARD_COLORS } from '../src/core/content/achievements.ts';
import { PERKS } from '../src/core/content/prestige.ts';
import { ENCYCLOPEDIA, entryForUpgrade } from '../src/core/content/encyclopedia.ts';
import { RESOURCES, modsAt, rawCost, type Mod } from '../src/core/sim/model.ts';
import { FLIGHT_EVENTS, MISSION_ENTRY, MISSION_UPGRADES, SPACE_ENV, STORM_EVENTS, STORM_S, WAVES } from '../src/core/content/mission.ts';
import { ENTRY_BY_ID } from '../src/core/content/encyclopedia.ts';

const unique = (xs: string[]) => new Set(xs).size === xs.length;
const allMods = (): { where: string; mod: Mod }[] => {
  const out: { where: string; mod: Mod }[] = [];
  for (const d of CATALOGUE) for (let l = 1; l <= d.maxLevel; l++) for (const mod of modsAt(d, l)) out.push({ where: `${d.id} L${l}`, mod });
  for (const p of PERKS) for (let l = 1; l <= p.maxLevel; l++) for (const mod of p.mods(l)) out.push({ where: `perk ${p.id} L${l}`, mod });
  for (const e of EVENTS) for (const mod of e.mods) out.push({ where: `event ${e.id}`, mod });
  for (const d of [SPACE_ENV, ...MISSION_UPGRADES]) for (let l = 1; l <= d.maxLevel; l++) for (const mod of modsAt(d, l)) out.push({ where: `${d.id} L${l}`, mod });
  for (const e of STORM_EVENTS) for (const mod of e.mods) out.push({ where: `storm event ${e.id}`, mod });
  return out;
};

describe('ids', () => {
  it('are unique within each content type', () => {
    expect(unique(CATALOGUE.map((d) => d.id))).toBe(true);
    expect(unique(RESEARCH.map((r) => r.id))).toBe(true);
    expect(unique(EVENTS.map((e) => e.id))).toBe(true);
    expect(unique(ACHIEVEMENTS.map((a) => a.id))).toBe(true);
    expect(unique(PERKS.map((p) => p.id))).toBe(true);
    expect(unique(ENCYCLOPEDIA.map((e) => e.id))).toBe(true);
    expect(unique(BOARD_COLORS.map((c) => c.id))).toBe(true);
  });

  it('every reference points to existing content', () => {
    for (const d of CATALOGUE) {
      for (const r of d.requires ?? []) expect(UPGRADE_BY_ID[r.id], `${d.id} requires ${r.id}`).toBeDefined();
      for (const reqs of Object.values(d.levelRequires ?? {})) for (const r of reqs) expect(UPGRADE_BY_ID[r.id], `${d.id} levelRequires ${r.id}`).toBeDefined();
      if (d.research) expect(RESEARCH_BY_ID[d.research], `${d.id} research ${d.research}`).toBeDefined();
      if (d.retiredBy) expect(UPGRADE_BY_ID[d.retiredBy], `${d.id} retiredBy`).toBeDefined();
    }
    for (const r of RESEARCH) {
      for (const id of r.requires ?? []) expect(RESEARCH_BY_ID[id], `${r.id} requires ${id}`).toBeDefined();
      for (const q of r.requiresUpgrades ?? []) expect(UPGRADE_BY_ID[q.id], `${r.id} requiresUpgrades ${q.id}`).toBeDefined();
    }
    const metricKeys = [...RESOURCES, 'flash', 'reliability', 'nodes', 'automation'];
    for (const e of ENCYCLOPEDIA) {
      for (const id of e.unlock.upgrades ?? []) expect(UPGRADE_BY_ID[id], `entry ${e.id} upgrade ${id}`).toBeDefined();
      for (const id of e.unlock.research ?? []) expect(RESEARCH_BY_ID[id], `entry ${e.id} research ${id}`).toBeDefined();
      for (const k of e.unlock.discovered ?? []) expect(metricKeys, `entry ${e.id} metric ${k}`).toContain(k);
    }
    for (const p of PERKS) for (const id of Object.keys(p.startLevels?.(p.maxLevel) ?? {})) expect(UPGRADE_BY_ID[id], `perk ${p.id} start ${id}`).toBeDefined();
  });
});

describe('stats', () => {
  it('every stat touched by an upgrade, perk or event exists in BASE', () => {
    for (const { where, mod } of allMods()) expect(BASE[mod.stat], `${where}: ${mod.stat}`).toBeTypeOf('number');
    for (const d of CATALOGUE) if (d.maxLevelStat) expect(BASE[d.maxLevelStat], `${d.id} maxLevelStat`).toBeTypeOf('number');
  });

  it('modifier values are finite numbers', () => {
    for (const { where, mod } of allMods()) expect(Number.isFinite(mod.v), `${where}: ${mod.stat}`).toBe(true);
  });
});

describe('upgrades', () => {
  it('have consistent level tables, names and costs', () => {
    for (const d of CATALOGUE) {
      expect(d.era, d.id).toBeGreaterThanOrEqual(1);
      expect(d.era, d.id).toBeLessThanOrEqual(6);
      expect(d.desc.length, d.id).toBeGreaterThan(10);
      if ('levels' in d.effects) expect(d.effects.levels.length, `${d.id} effect levels`).toBeGreaterThanOrEqual(d.maxLevel);
      if ('table' in d.cost) expect(d.cost.table.length, `${d.id} cost table`).toBeGreaterThanOrEqual(d.maxLevel);
      if (d.levelNames) expect(d.levelNames.length, `${d.id} level names`).toBe(d.maxLevel);
      let prev = 0;
      for (let l = 0; l < d.maxLevel; l++) {
        const c = rawCost(d, l);
        expect(c > 0 && Number.isFinite(c), `${d.id} L${l + 1} cost`).toBe(true);
        expect(c, `${d.id} L${l + 1} cost is not lower than L${l}`).toBeGreaterThanOrEqual(prev);
        prev = c;
      }
    }
  });

  it('each era is entered by exactly one key upgrade, teased in the store', () => {
    const keys = new Map<number, string>();
    for (const d of CATALOGUE) {
      for (const m of modsAt(d, d.maxLevel)) {
        if (m.stat !== 'sys.era') continue;
        expect(keys.get(m.v) ?? d.id, `era ${m.v} set by two upgrades`).toBe(d.id);
        keys.set(m.v, d.id);
      }
    }
    expect([...keys.keys()].sort()).toEqual([2, 3, 4, 5, 6]);
    for (const id of keys.values()) expect(UPGRADE_BY_ID[id].teaser, `${id} is teased`).toBe(true);
  });

  it('exactly one upgrade completes the game', () => {
    const finals = CATALOGUE.filter((d) => modsAt(d, d.maxLevel).some((m) => m.stat === 'sys.complete'));
    expect(finals.map((d) => d.id)).toEqual(['custom_asic']);
  });

  it('research-gated upgrades are not older than their research', () => {
    for (const d of CATALOGUE) if (d.research) expect(RESEARCH_BY_ID[d.research].era, d.id).toBeLessThanOrEqual(d.era);
  });
});

describe('research tree', () => {
  it('has no cycles and every node can be completed', () => {
    const done = new Set<string>();
    let progress = true;
    while (progress) {
      progress = false;
      for (const r of RESEARCH) {
        if (!done.has(r.id) && (r.requires ?? []).every((id) => done.has(id))) { done.add(r.id); progress = true; }
      }
    }
    expect([...done].sort()).toEqual(RESEARCH.map((r) => r.id).sort());
  });

  it('every node unlocks an upgrade or leads to one that does', () => {
    const unlocks = new Set([...CATALOGUE, ...MISSION_UPGRADES].map((d) => d.research).filter(Boolean));
    const leads = new Set(RESEARCH.flatMap((r) => r.requires ?? []));
    for (const r of RESEARCH) expect(unlocks.has(r.id) || leads.has(r.id), r.id).toBe(true);
  });
});

describe('encyclopedia', () => {
  it('explains every era key technology', () => {
    for (const id of ['mcu_32bit', 'rtos', 'node_expansion', 'hp_soc', 'npu', 'custom_asic', 'interrupt_firmware', 'dma_controller']) {
      expect(entryForUpgrade(id), id).toBeDefined();
    }
  });

  it('entries are short enough to read in a game (spec §25: no long theory)', () => {
    for (const e of ENCYCLOPEDIA) {
      expect(e.short.length, e.id).toBeLessThanOrEqual(130);
      expect(e.body.length, e.id).toBeLessThanOrEqual(600);
      expect(e.inGame.length, e.id).toBeGreaterThan(10);
    }
  });
});

describe('final mission content', () => {
  it('mission upgrades are unique, consistent and gated by mission research', () => {
    const ids = [...CATALOGUE, SPACE_ENV, ...MISSION_UPGRADES].map((d) => d.id);
    expect(unique(ids)).toBe(true);
    for (const d of MISSION_UPGRADES) {
      expect(d.era, d.id).toBe(7);
      if ('levels' in d.effects) expect(d.effects.levels.length, d.id).toBeGreaterThanOrEqual(d.maxLevel);
      if ('table' in d.cost) expect(d.cost.table.length, d.id).toBeGreaterThanOrEqual(d.maxLevel);
      if (d.levelNames) expect(d.levelNames.length, d.id).toBe(d.maxLevel);
      if (d.research) expect(RESEARCH_BY_ID[d.research]?.era, d.id).toBe(7);
      expect(ENTRY_BY_ID[MISSION_ENTRY[d.id]], `${d.id} encyclopedia entry`).toBeDefined();
      for (let l = 0; l < d.maxLevel; l++) expect(rawCost(d, l) > 0, `${d.id} L${l + 1} cost`).toBe(true);
    }
  });

  it('the storm timeline covers 12 minutes without gaps', () => {
    expect(WAVES[0].start).toBe(0);
    for (let i = 1; i < WAVES.length; i++) expect(WAVES[i].start, WAVES[i].id).toBe(WAVES[i - 1].end);
    expect(WAVES[WAVES.length - 1].end).toBe(STORM_S);
    for (const w of WAVES) expect(w.start % 10, `${w.id} starts on an event roll`).toBe(0);
  });

  it('flight events are unique and each can happen in some storm phase', () => {
    expect(unique(FLIGHT_EVENTS.map((e) => e.id))).toBe(true);
    for (const e of FLIGHT_EVENTS) {
      expect(e.damage, e.id).toBeGreaterThan(0);
      expect(e.waves.length, e.id).toBeGreaterThan(0);
      for (const w of e.waves) expect(WAVES[w], `${e.id} wave ${w}`).toBeDefined();
      expect(e.fix.length && e.prevention.length && e.desc.length, e.id).toBeTruthy();
    }
  });
});
