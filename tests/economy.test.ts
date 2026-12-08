// Spec §31 test strategy: economy and simulation questions, answered without any UI.

import { describe, expect, it } from 'vitest';
import { BASE } from '../src/core/content/base.ts';
import { CATALOGUE, UPGRADE_BY_ID } from '../src/core/content/upgrades.ts';
import { computeStats, costOf, evaluate, type Levels, type Mod } from '../src/core/sim/model.ts';
import { advance, tick } from '../src/core/game/advance.ts';
import { buy, costFor, preview, purchaseError, snapshotOf, startResearch } from '../src/core/game/engine.ts';
import { newGame, type GameState } from '../src/core/game/state.ts';

const set = (stat: string, v: number): Mod => ({ stat, op: 'set', v });
const snap = (levels: Levels = {}, extra: Mod[] = []) => evaluate(computeStats(BASE, CATALOGUE, levels, extra));
/** Removes power and thermal limits so a test can isolate one resource. */
const NO_LIMITS = [set('pwr.supplymW', 1e12), set('th.rth', 1e-9)];

function game(levels: Levels = {}, credits = 0): GameState {
  const s = newGame(0);
  s.started = true;
  s.levels = { ...levels };
  s.credits = credits;
  return s;
}

/** A mid-Era-2 configuration that exercises CPU, memory, comms, power and thermal. */
const ERA2: Levels = {
  sensor_expansion: 10, sampling_rate: 8, processing_task: 4, clock_speed: 6, compiler_optimization: 2,
  interrupt_firmware: 1, state_machine: 1, sram_expansion: 3, flash_expansion: 1, uart_upgrade: 5,
  binary_protocol: 1, power_supply: 2, watchdog_timer: 1, mcu_32bit: 1, clock_speed_32: 4,
};

describe('passive income', () => {
  it('accrues exactly income x time between configuration changes', () => {
    const s = game(ERA2);
    const income = snapshotOf(s).income;
    expect(income).toBeGreaterThan(0);
    advance(s, 10, { events: false, automation: false });
    expect(s.credits).toBeCloseTo(income * 10, 6);
  });

  it('is independent of the frame rate (same time, different FPS, same income)', () => {
    const run = (fps: number) => {
      const s = game(ERA2);
      const frames = 120 * fps;
      for (let i = 0; i < frames; i++) tick(s, 1 / fps);
      return s;
    };
    const a = run(30), b = run(60), c = run(144);
    expect(b.credits).toBeCloseTo(a.credits, 3);
    expect(c.credits).toBeCloseTo(a.credits, 3);
    // events are rolled on the game-time grid, so even the random events match
    expect(b.stats.eventsTotal).toBe(a.stats.eventsTotal);
    expect(c.stats.eventsTotal).toBe(a.stats.eventsTotal);
  });

  it('one big step equals many small steps (piecewise-exact integration)', () => {
    const a = game(ERA2), b = game(ERA2);
    advance(a, 600);
    for (let i = 0; i < 6000; i++) advance(b, 0.1);
    expect(b.credits / a.credits).toBeCloseTo(1, 9);
    expect(b.events.seed).toBe(a.events.seed);
  });

  it('game speed multiplies game time: 10 real seconds at x3 = 30 game seconds at x1', () => {
    const fast = game(ERA2), slow = game(ERA2);
    fast.settings.speed = 3;
    tick(fast, 10);
    tick(slow, 30);
    expect(fast.credits).toBeCloseTo(slow.credits, 6);
    expect(fast.stats.gameTime).toBeCloseTo(30, 9);
    expect(fast.stats.realTime).toBeCloseTo(10, 9);
  });
});

describe('purchases', () => {
  it('cannot buy with insufficient credits, and nothing changes', () => {
    const s = game({}, 5);
    const before = JSON.stringify(s);
    const r = buy(s, 'sensor_expansion');      // costs 10
    expect(r.ok).toBe(false);
    expect(r.error).toBe('funds');
    expect(JSON.stringify(s)).toBe(before);
  });

  it('deducts exactly the cost', () => {
    const s = game({}, 1000);
    const cost = costFor(s, UPGRADE_BY_ID.sensor_expansion);
    const r = buy(s, 'sensor_expansion');
    expect(r.ok).toBe(true);
    expect(r.cost).toBe(cost);
    expect(s.credits).toBe(1000 - cost);
    expect(s.levels.sensor_expansion).toBe(1);
  });

  it('cost grows geometrically with level (and rounds up)', () => {
    const def = UPGRADE_BY_ID.sensor_expansion;      // base 10, growth 2.2
    const costs = [0, 1, 2, 3, 4].map((l) => costOf(def, l));
    expect(costs).toEqual([10, 22, 49, 107, 235]);      // 10, 22, 48.4, 106.48, 234.26 rounded up
    // float artefacts never add a credit: 20000 * 1.6^2 = 51200.000000000004 costs 51200
    expect(costOf(UPGRADE_BY_ID.clock_speed_32, 2)).toBe(51200);
  });

  it('cannot exceed the maximum level', () => {
    const def = UPGRADE_BY_ID.clock_speed;
    const s = game({ clock_speed: def.maxLevel }, 1e12);
    expect(purchaseError(s, 'clock_speed')).toBe('maxed');
    expect(buy(s, 'clock_speed').ok).toBe(false);
    expect(s.levels.clock_speed).toBe(def.maxLevel);
  });

  it('dynamic maximum: an 8-bit MCU has only 8 ADC channels', () => {
    const s = game({ sensor_expansion: 7 }, 1e12);
    expect(purchaseError(s, 'sensor_expansion')).toBe('maxed');
    s.levels = { ...s.levels, mcu_32bit: 1 };      // 32-bit MCU: more channels
    expect(purchaseError(s, 'sensor_expansion')).toBeNull();
  });

  it('cannot buy upgrades whose prerequisites are missing', () => {
    const s = game({}, 1e12);
    expect(purchaseError(s, 'state_machine')).toBe('requirements');      // needs interrupt firmware
    expect(purchaseError(s, 'rtos')).toBe('research');                  // needs research first
    expect(buy(s, 'dma_controller').ok).toBe(false);                     // needs 32-bit MCU + interrupts
    expect(s.levels.dma_controller).toBeUndefined();
  });

  it('refuses purchases that cannot physically fit (install gates)', () => {
    // 30.5 of 32 KB flash used: sleep-mode firmware does not fit until the flash is expanded
    const s = game({ interrupt_firmware: 1, state_machine: 1, processing_task: 4, binary_protocol: 1 }, 1e12);
    expect(purchaseError(s, 'power_management')).toBe('blocked:flash');
    expect(buy(s, 'power_management').ok).toBe(false);
    expect(buy(s, 'flash_expansion').ok).toBe(true);
    expect(purchaseError(s, 'power_management')).toBeNull();
  });
});

describe('simulation', () => {
  it('a CPU bottleneck limits throughput to the CPU capacity', () => {
    const s = snap({}, [set('wl.sampleHz', 5000), set('link.uartBaud', 1e9), set('mcu.sramKB', 1e6), ...NO_LIMITS]);
    expect(s.binding).toBe('cpu');
    expect(s.throughput).toBeCloseTo(s.caps.cpu, 9);
    const t = s.cpuTime;
    const perOp = (t.compute + t.isr + t.copy) * (s.fEffMHz / s.fNomMHz) + t.waitSensor + t.waitTx;
    expect(s.caps.cpu).toBeCloseTo((1 / perOp) * s.uSched * s.parEff, 6);
  });

  it('RAM is a Little\'s-law capacity: free buffer bytes / bytes per (op/s)', () => {
    const s = snap({ interrupt_firmware: 1 }, [set('wl.sampleHz', 5000), set('link.uartBaud', 1e9), set('mcu.baseClockMHz', 1e4), ...NO_LIMITS]);
    expect(s.binding).toBe('memory');
    const ramPerOps = BASE['wl.ramPerOps'] * BASE['mem.bufferMult'];
    expect(s.caps.memory).toBeCloseTo((s.ramCapB - s.ramStaticB) / ramPerOps, 9);
    expect(s.throughput).toBeCloseTo(s.caps.memory, 9);
    expect(s.ramUsedB).toBeLessThanOrEqual(s.ramCapB + 1e-9);
  });

  it('a new sensor adds exactly one sensor\'s sample stream to the workload', () => {
    const a = snap({ sampling_rate: 3 });
    const b = snap({ sampling_rate: 3, sensor_expansion: 1 });
    expect(b.demand - a.demand).toBeCloseTo(a.demand / 1, 9);    // 1 -> 2 sensors at the same rate
    const c = snap({ sampling_rate: 3, sensor_expansion: 2 });
    expect(c.demand - b.demand).toBeCloseTo(b.demand - a.demand, 9);
  });

  it('DMA only reduces the data-transfer load, not the computation', () => {
    const base: Levels = { mcu_32bit: 1, interrupt_firmware: 1, sensor_expansion: 8, sampling_rate: 8, uart_upgrade: 5 };
    const a = snap(base), b = snap({ ...base, dma_controller: 1 });
    expect(b.cpuTime.compute).toBeCloseTo(a.cpuTime.compute * (a.fEffMHz / b.fEffMHz), 12);
    expect(b.cpuTime.isr).toBeLessThan(a.cpuTime.isr);
    expect(b.cpuTime.copy).toBeLessThan(a.cpuTime.copy);
    expect(b.caps.comms).toBe(a.caps.comms);            // the bus does not get faster
    expect(b.demand).toBe(a.demand);                    // the workload does not change
    expect(b.caps.memory).toBeLessThan(a.caps.memory);  // ...and DMA buffers cost RAM (trade-off)
  });

  it('idle capacity does not create income', () => {
    // demand-limited system: a faster clock adds capacity but no income
    const a = snap({ clock_speed: 1 }), b = snap({ clock_speed: 6 });
    expect(a.binding).toBeNull();
    expect(b.caps.cpu).toBeGreaterThan(a.caps.cpu);
    expect(b.income).toBeCloseTo(a.income, 12);
  });

  it('solving the binding bottleneck raises income', () => {
    const lv: Levels = { sensor_expansion: 7, sampling_rate: 6 };
    const a = snap(lv);
    expect(a.binding).not.toBeNull();
    const fix: Levels = a.binding === 'cpu' ? { interrupt_firmware: 1 } : a.binding === 'comms' ? { uart_upgrade: 3 } : { sram_expansion: 2 };
    const b = snap({ ...lv, ...fix });
    expect(b.income).toBeGreaterThan(a.income);
  });

  it('multiple bottlenecks: throughput is the minimum, losses are attributed in a waterfall', () => {
    // interrupt firmware on a very fast core: only the bus (160 ops/s) and RAM (748 ops/s) limit 5000 ops/s of demand
    const common = [set('wl.sampleHz', 5000), set('mcu.baseClockMHz', 1e4), set('mcu.sramKB', 3), ...NO_LIMITS];
    const s = snap({ interrupt_firmware: 1 }, [...common, set('link.uartBaud', 19200)]);
    expect(s.binding).toBe('comms');
    expect(s.caps.comms).toBeCloseTo(160, 9);
    expect(s.caps.memory).toBeCloseTo(748, 9);
    expect(s.throughput).toBeCloseTo(160, 9);
    expect(s.lossOps.comms).toBeCloseTo(748 - 160, 9);       // what the bus costs on top of RAM
    expect(s.lossOps.memory).toBeCloseTo(5000 - 748, 9);     // what RAM costs on top of demand
    const lost = Object.values(s.lossOps).reduce((x, y) => x + y, 0);
    expect(lost).toBeCloseTo(s.demand - s.throughput, 6);
    // fixing only the bus moves throughput to the next bottleneck, not to full demand
    const relaxed = snap({ interrupt_firmware: 1 }, [...common, set('link.uartBaud', 1e9)]);
    expect(relaxed.binding).toBe('memory');
    expect(relaxed.throughput).toBeCloseTo(748, 9);
  });

  it('thermal throttling caps the clock so the die stays at its limit', () => {
    const s = snap({ mcu_32bit: 1, clock_speed_32: 10, sensor_expansion: 10, sampling_rate: 10 }, [set('th.rth', 100), set('pwr.supplymW', 1e6)]);
    expect(s.limitReason).toBe('thermal');
    expect(s.fEffMHz).toBeLessThan(s.fNomMHz);
    expect(s.tempC).toBeLessThanOrEqual(BASE['th.maxC'] + 1e-6);
    expect(s.tempC).toBeGreaterThan(BASE['th.maxC'] - 0.5);
    // a heat sink lowers the temperature at the same power, allowing more clock
    const cooled = snap({ mcu_32bit: 1, clock_speed_32: 10, sensor_expansion: 10, sampling_rate: 10, heat_sink: 1 }, [set('th.rth', 100), set('pwr.supplymW', 1e6)]);
    expect(cooled.fEffMHz).toBeGreaterThan(s.fEffMHz);
  });

  it('is deterministic', () => {
    expect(JSON.stringify(snap(ERA2))).toBe(JSON.stringify(snap(ERA2)));
  });
});

describe('upgrade preview (what-if)', () => {
  it('does not change the game state', () => {
    const s = game(ERA2, 1e7);
    const before = JSON.stringify(s);
    for (const d of CATALOGUE) preview(s, d.id);
    expect(JSON.stringify(s)).toBe(before);
  });

  it('matches the real purchase exactly', () => {
    const s = game(ERA2, 1e9);
    for (const id of ['sensor_expansion', 'clock_speed_32', 'dma_controller', 'sram_expansion', 'processing_task']) {
      if (purchaseError(s, id) !== null) continue;
      const p = preview(s, id)!;
      const r = buy(s, id);
      expect(r.ok).toBe(true);
      expect(r.cost).toBe(p.cost);
      expect(snapshotOf(s).income).toBe(p.after.income);
      expect(snapshotOf(s).binding).toBe(p.after.binding);
    }
  });
});

describe('research', () => {
  it('costs credits up front and unlocks its upgrades after its duration', () => {
    const s = game({ ...ERA2, state_machine: 1 }, 1e8);
    expect(purchaseError(s, 'rtos')).toBe('research');
    const credits = s.credits;
    expect(startResearch(s, 'r_rtos')).toBeNull();
    expect(s.credits).toBeLessThan(credits);
    advance(s, 89, { events: false, automation: false });
    expect(s.research.done).not.toContain('r_rtos');
    advance(s, 2, { events: false, automation: false });
    expect(s.research.done).toContain('r_rtos');
    expect(purchaseError(s, 'rtos')).not.toBe('research');
  });
});

describe('pause', () => {
  it('freezes game time: no income, research progress or play time while paused', () => {
    const s = game({ ...ERA2, state_machine: 1 }, 1e8);
    expect(startResearch(s, 'r_rtos')).toBeNull();
    s.settings.paused = true;
    const before = structuredClone(s);
    for (let i = 0; i < 600; i++) tick(s, 0.1);
    expect(s).toEqual(before);
    s.settings.paused = false;
    tick(s, 1);
    expect(s.credits).toBeGreaterThan(before.credits);
    expect(s.research.active[0].progress).toBeGreaterThan(0);
  });

  it('still allows installing upgrades with the credits on hand', () => {
    const s = game({}, 1e6);
    s.settings.paused = true;
    expect(buy(s, 'sensor_expansion').ok).toBe(true);
    expect(s.levels.sensor_expansion).toBe(1);
  });
});
