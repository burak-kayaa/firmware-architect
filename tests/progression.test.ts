// Progression systems: events, automation, discovery, achievements, prestige, and the spec §31
// question "do wrong strategies create an economic deadlock?" answered with the balance bots.

import { describe, expect, it } from 'vitest';
import { advance, automationPick, checkAchievements } from '../src/core/game/advance.ts';
import {
  buy, buyPerk, entryUnlocked, fixEvent, perkCost, prestige, prestigeAvailable, snapshotOf, statsOf,
  storeCandidates, upgradeVisible,
} from '../src/core/game/engine.ts';
import { newGame, type GameState } from '../src/core/game/state.ts';
import { UPGRADE_BY_ID } from '../src/core/content/upgrades.ts';
import { ENTRY_BY_ID } from '../src/core/content/encyclopedia.ts';
import { prestigePointsFor } from '../src/core/content/prestige.ts';
import { BOTS, RANDOM_BOTS, run } from '../tools/balance/bots.ts';

function game(levels: Record<string, number> = {}, credits = 0): GameState {
  const s = newGame(0);
  s.started = true;
  s.levels = { ...levels };
  s.credits = credits;
  return s;
}

const ERA3: Record<string, number> = {
  sensor_expansion: 15, sampling_rate: 11, processing_task: 7, interrupt_firmware: 1, state_machine: 1, sram_expansion: 5,
  flash_expansion: 2, uart_upgrade: 5, binary_protocol: 2, power_supply: 3, watchdog_timer: 1, mcu_32bit: 1, clock_speed_32: 8,
  dma_controller: 1, spi_link: 2, rtos: 1, fpu_enable: 1,
};

describe('system events', () => {
  it('only happen when the design makes them plausible', () => {
    // a fresh 8-bit system has no RTOS, one node and no memory pressure: nothing can go wrong
    const s = game();
    advance(s, 3600);
    expect(s.stats.eventsTotal).toBe(0);
  });

  it('are deterministic for a given seed, temporary, and fixable by hand', () => {
    const a = game(ERA3), b = game(ERA3);
    advance(a, 1800);
    advance(b, 1800);
    expect(a.stats.eventsTotal).toBe(b.stats.eventsTotal);
    expect(a.stats.eventsTotal).toBeGreaterThan(0);           // RTOS without a memory pool leaks memory
    const s = game(ERA3);
    s.events.active = [{ id: 'memory_leak', remaining: 240, age: 0 }];
    const hurt = snapshotOf(s);
    expect(fixEvent(s, 'memory_leak')).toBe(true);
    expect(s.stats.eventsFixed).toBe(1);
    expect(snapshotOf(s).caps.memory).toBeGreaterThan(hurt.caps.memory);
    expect(fixEvent(s, 'memory_leak')).toBe(false);
  });

  it('expire on their own', () => {
    const s = game(ERA3);
    s.events.active = [{ id: 'bus_congestion', remaining: 60, age: 0 }];
    advance(s, 61, { events: false });
    expect(s.events.active).toEqual([]);
  });

  it('can be prevented by the upgrade they name', () => {
    const s = game({ ...ERA3, memory_pool: 1, task_sync: 1, priority_scheduling: 1 });
    advance(s, 3600);
    expect(s.log.some((l) => l.text.startsWith('Memory Leak'))).toBe(false);
  });
});

describe('automation', () => {
  it('does nothing until the automation upgrade is owned', () => {
    const s = game(ERA3, 1e9);
    expect(automationPick(s)).toBeNull();
  });

  it('respects the switch and the spending limit', () => {
    const s = game({ auto_buyer_prod: 1 }, 1e4);
    const pick = automationPick(s);
    expect(pick).not.toBeNull();
    expect(pick!.def.kind).toBe('production');
    expect(pick!.cost).toBeLessThanOrEqual(1e4 * s.settings.autoSpend);
    s.settings.autoProd = false;
    expect(automationPick(s)).toBeNull();
    s.settings.autoProd = true;
    s.settings.autoSpend = 0;
    expect(automationPick(s)).toBeNull();
  });

  it('buys while the game runs, and only upgrades that raise income', () => {
    const s = game({ auto_buyer_prod: 1 }, 1e4);
    const income = snapshotOf(s).income;
    advance(s, 5);
    expect(s.stats.purchases).toBeGreaterThan(0);
    expect(snapshotOf(s).income).toBeGreaterThan(income);
  });
});

describe('progressive disclosure', () => {
  it('a new player sees only the CPU and a handful of upgrades', () => {
    const s = game();
    expect(s.discovered).toEqual(['cpu']);
    const visible = storeCandidates(s).map((c) => c.def.id);
    expect(visible).toContain('sensor_expansion');
    expect(visible).not.toContain('power_supply');          // energy category hidden until power matters
    expect(visible).not.toContain('rtos');                  // Era 3 key is not teased in Era 1
    expect(upgradeVisible(s, UPGRADE_BY_ID.mcu_32bit)).toBe(true);   // next era key is teased
  });

  it('the encyclopedia opens entries as technologies appear', () => {
    const s = game();
    expect(entryUnlocked(s, ENTRY_BY_ID.bottleneck)).toBe(true);
    expect(entryUnlocked(s, ENTRY_BY_ID.npu)).toBe(false);
    expect(entryUnlocked(s, ENTRY_BY_ID.dma)).toBe(false);
    const t = game({ mcu_32bit: 1, interrupt_firmware: 1 });
    expect(entryUnlocked(t, ENTRY_BY_ID.dma)).toBe(true);
  });
});

describe('achievements', () => {
  it('unlock once and are kept', () => {
    const s = game({}, 100);
    buy(s, 'sensor_expansion');
    const got = checkAchievements(s);
    expect(got).toContain('first_upgrade');
    expect(checkAchievements(s)).not.toContain('first_upgrade');
  });
});

describe('prestige: next-generation architecture', () => {
  it('needs a distributed system and enough lifetime credits', () => {
    const s = game(ERA3, 0);
    s.totalCredits = 1e15;
    expect(prestigeAvailable(s)).toBe(false);                // Era 3
    s.levels = { ...s.levels, can_bus: 1, node_expansion: 1 };
    expect(snapshotOf(s).era).toBe(4);
    expect(prestigeAvailable(s)).toBe(true);
  });

  it('resets the system, keeps achievements and settings, grants points, and perks apply', () => {
    const s = game({ ...ERA3, can_bus: 1, node_expansion: 1 }, 5e9);
    s.totalCredits = 1e15;
    s.achievements = { hello_world: 1 };
    s.settings.speed = 10;
    const ap = prestigePointsFor(s.totalCredits);
    expect(prestige(s, 1000)).toBe(ap);
    expect(s.levels).toEqual({});
    expect(s.credits).toBe(0);
    expect(s.prestige.generation).toBe(2);
    expect(s.prestige.points).toBe(ap);
    expect(s.achievements).toEqual({ hello_world: 1 });
    expect(s.settings.speed).toBe(10);
    const before = snapshotOf(s).valuePerOp;
    const cost = perkCost(s, 'node_shrink');
    expect(buyPerk(s, 'node_shrink')).toBe(true);
    expect(s.prestige.points).toBe(ap - cost);
    expect(snapshotOf(s).valuePerOp).toBeCloseTo(before * 1.25, 12);
    expect(statsOf(s)['econ.incomeMult']).toBeCloseTo(1.25, 12);
  });
});

describe('economic deadlock (spec §31)', () => {
  it('an engaged player can finish the whole game', () => {
    const r = run(BOTS.find((b) => b.name === 'greedy-noclick')!, 3 * 3600, 10, { stopWhenComplete: true });
    expect(r.completedAt).not.toBeNull();
    expect(r.maxGapAfter60s).toBeLessThan(20 * 60 / 10 + 60);
  }, 60_000);

  it('random strategies keep progressing (no dead end)', () => {
    for (const bot of RANDOM_BOTS(3)) {
      const r = run(bot, 10 * 3600, 1, { stopWhenComplete: true });
      expect(r.eraAt[4], bot.name).toBeDefined();
      expect(r.maxGapAfter60s, bot.name).toBeLessThanOrEqual(60 * 60);
    }
  }, 120_000);
});
