// Firmware Architect: MVP content (base stats + upgrade catalogue).
// Numbers here are the CURRENT BALANCE PROPOSAL documented in
// docs/UPGRADE_CATALOG.md and validated by sim.ts. Edit both together.

import type { Mod, Stats, UpgradeDef } from './model.ts';

const set = (stat: string, v: number): Mod => ({ stat, op: 'set', v });
const add = (stat: string, v: number): Mod => ({ stat, op: 'add', v });
const mul = (stat: string, v: number): Mod => ({ stat, op: 'mul', v });

// ---------------------------------------------------------------------------
// Starting system: 8-bit MCU on its internal 8 MHz RC oscillator, one analog
// sensor sampled at 10 Hz, blocking super-loop firmware, ASCII telemetry over
// UART @ 9600 baud, USB power, passive cooling in a sealed enclosure.
// ---------------------------------------------------------------------------
export const BASE: Stats = {
  'sys.era': 1,
  // platform: 8-bit MCU (AVR-class)
  'mcu.baseClockMHz': 8,
  'mcu.clockTrack': 8,          // which clock upgrade drives the clock
  'mcu.clockStep': 0.25,        // 8 -> 20 MHz in +2 MHz steps (within datasheet)
  'mcu.archFactor': 1,          // compute-cycle multiplier vs. 8-bit reference
  'mcu.isrFactor': 1,
  'mcu.nJPerCycle': 3.0,        // ~24 mW at 8 MHz, 5 V
  'mcu.sramKB': 2,
  'mcu.flashKB': 32,
  'mcu.sensorExpMax': 7,        // 8 ADC channels -> 7 extra sensors
  'mcu.samplingMaxLevel': 8,    // up to 200 Hz
  'mcu.stageMaxLevel': 4,
  'mcu.uartMaxLevel': 4,        // up to 115200 baud
  'mcu.sramMaxLevel': 3,
  'mcu.flashMaxLevel': 1,
  'clock.level8': 0,
  'clock.level32': 0,
  // workload: "sensor telemetry" stream
  'wl.sensors': 1,
  'wl.sampleHz': 10,
  'wl.valuePerOp': 0.1,
  'wl.computeCycles': 4000,     // soft-float filter + ASCII formatting (8-bit reference)
  'wl.bytesPerOp': 12,          // e.g. "S1:+023.45\r\n"
  'wl.ramPerOps': 3,            // buffer bytes per (op/s): Little's law, rate x residence time
  'wl.tasks': 2,                // sampling + telemetry
  // firmware & CPU
  'fw.blocking': 1,             // super loop busy-waits on ADC and UART
  'fw.waitScale': 1,
  'cpu.sensorWaitMs': 0.25,
  'cpu.isrPerSample': 800,       // interrupt-driven sensor bus transaction (8x oversampled)
  'cpu.sampleIsrMult': 1,
  'cpu.isrPerByte': 60,
  'cpu.dma': 0,
  'cpu.dmaSetupPerOp': 80,
  'cpu.copyPerByte': 8,
  'cpu.copyMult': 1,
  'cpu.compilerMult': 1,
  'cpu.fpuMult': 1,
  'cpu.overheadFrac': 0,
  'sched.k': 0.06,              // super-loop jitter per extra task
  // memory
  'mem.extSramKB': 0,
  'mem.staticB': 700,
  'mem.bufferMult': 1,
  'mem.flashExtKB': 0,
  'fw.flashKB': 18,              // runtime + float printf support
  'fw.flashMult': 1,
  // communication
  'link.uartBaud': 9600,
  'link.spiMbps': 0,
  // power
  'pwr.supplymW': 250,
  'pwr.boardmW': 25,
  'pwr.sensormW': 4,
  'pwr.linkmW': 10,
  'pwr.extramW': 0,
  'pwr.voltPerClockLevel': 0.06,
  'pwr.sleep': 0,
  'pwr.sleepRatio': 0.15,
  // thermal (sealed enclosure: high thermal resistance)
  'th.ambientC': 25,
  'th.maxC': 85,
  'th.rth': 150,                // degC per W
  // reliability
  'rel.offlineEff': 0.5,
};

const HZ = [10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000];
const BAUD = [9600, 19200, 38400, 57600, 115200, 230400];

// Catalogue order matters only for 'set' modifiers: later entries override.
export const CATALOGUE: UpgradeDef[] = [
  // ======================= PRODUCTION =======================
  {
    id: 'sensor_expansion', name: 'Sensor Expansion', category: 'sensing',
    kind: 'production', era: 1, maxLevel: 15, maxLevelStat: 'mcu.sensorExpMax',
    cost: { base: 10, growth: 2.2 },
    effects: { perLevel: [add('wl.sensors', 1)] },
  },
  {
    id: 'sampling_rate', name: 'Sampling Rate Upgrade', category: 'sensing',
    kind: 'production', era: 1, maxLevel: 12, maxLevelStat: 'mcu.samplingMaxLevel',
    cost: { table: [25, 70, 200, 600, 2000, 6000, 30000, 80000, 100000, 300000, 900000, 2.5e6] },
    effects: { levels: HZ.slice(1).map((hz) => [set('wl.sampleHz', hz)]) },
    levelNames: HZ.slice(1).map((hz) => `${hz} Hz`),
  },
  {
    id: 'processing_task', name: 'Additional Processing Task', category: 'sensing',
    kind: 'production', era: 1, maxLevel: 7, maxLevelStat: 'mcu.stageMaxLevel',
    cost: { table: [120, 1200, 10000, 100000, 400000, 2.5e6, 8e6] },
    effects: {
      levels: [
        [add('wl.computeCycles', 1500), mul('wl.valuePerOp', 1.5), add('wl.ramPerOps', 0.5), add('wl.tasks', 1), add('fw.flashKB', 1)],
        [add('wl.computeCycles', 2500), mul('wl.valuePerOp', 1.6), add('wl.tasks', 1), add('fw.flashKB', 2)],
        [add('wl.computeCycles', 2000), mul('wl.valuePerOp', 1.4), mul('wl.bytesPerOp', 0.6), add('wl.tasks', 1), add('fw.flashKB', 1.5)],
        [add('wl.computeCycles', 3500), mul('wl.valuePerOp', 1.5), add('wl.ramPerOps', 1), add('wl.tasks', 1), add('fw.flashKB', 2)],
        [add('wl.computeCycles', 3000), mul('wl.valuePerOp', 1.4), mul('wl.bytesPerOp', 0.5), add('wl.ramPerOps', 2), add('wl.tasks', 1), add('fw.flashKB', 3)],
        [add('wl.computeCycles', 15000), mul('wl.valuePerOp', 2.1), add('wl.ramPerOps', 2), add('wl.tasks', 1), add('fw.flashKB', 12)],
        [add('wl.computeCycles', 60000), mul('wl.valuePerOp', 3.2), mul('wl.bytesPerOp', 2), add('wl.ramPerOps', 8), add('wl.tasks', 1), add('fw.flashKB', 24)],
      ],
    },
    levelNames: ['Moving Average Filter', 'Calibration & Linearization', 'Event Detection',
      'Signal Statistics', 'Data Aggregation', 'Sensor Fusion', 'Spectral Analysis (FFT)'],
  },

  // ======================= PROCESSING =======================
  {
    id: 'clock_speed', name: 'Clock Speed Upgrade', category: 'processing',
    kind: 'infrastructure', era: 1, maxLevel: 6, retiredBy: 'mcu_32bit',
    cost: { base: 50, growth: 2.1 },
    effects: { perLevel: [add('clock.level8', 1)] },
    levelNames: ['10 MHz', '12 MHz', '14 MHz', '16 MHz', '18 MHz', '20 MHz'],
  },
  {
    id: 'compiler_optimization', name: 'Compiler Optimization', category: 'processing',
    kind: 'infrastructure', era: 1, maxLevel: 3,
    cost: { table: [6000, 80000, 2e6] },
    effects: {
      levels: [
        [mul('cpu.compilerMult', 0.8), mul('fw.flashMult', 0.95)],
        [mul('cpu.compilerMult', 0.85), mul('fw.flashMult', 1.12)],
        [mul('cpu.compilerMult', 0.9), mul('fw.flashMult', 1.12)],
      ],
    },
    levelNames: ['-O1', '-O2', '-O3 + LTO'],
  },
  {
    id: 'mcu_32bit', name: '32-bit MCU Upgrade', category: 'processing',
    kind: 'infrastructure', era: 1, maxLevel: 1,
    cost: { table: [250000] },
    effects: {
      levels: [[
        set('sys.era', 2), set('mcu.baseClockMHz', 16), set('mcu.clockTrack', 32), set('mcu.clockStep', 0.95),
        set('mcu.archFactor', 0.4), set('mcu.isrFactor', 0.7), set('mcu.nJPerCycle', 2.0), set('pwr.voltPerClockLevel', 0.1),
        set('mcu.sramKB', 32), set('mcu.flashKB', 64), set('mcu.sensorExpMax', 15),
        set('mcu.samplingMaxLevel', 12), set('mcu.stageMaxLevel', 7), set('mcu.uartMaxLevel', 5),
        set('mcu.sramMaxLevel', 6), set('mcu.flashMaxLevel', 2), set('pwr.boardmW', 40),
      ]],
    },
  },
  {
    id: 'clock_speed_32', name: 'Clock Speed Upgrade (PLL)', category: 'processing',
    kind: 'infrastructure', era: 2, maxLevel: 10, requires: [{ id: 'mcu_32bit' }],
    cost: { base: 20000, growth: 1.6 },
    effects: { perLevel: [add('clock.level32', 1)] },
    levelNames: ['31 MHz', '46 MHz', '62 MHz', '77 MHz', '92 MHz', '107 MHz', '122 MHz', '138 MHz', '153 MHz', '168 MHz'],
  },
  {
    id: 'fpu_enable', name: 'Hardware FPU', category: 'processing',
    kind: 'infrastructure', era: 2, maxLevel: 1, requires: [{ id: 'mcu_32bit' }],
    cost: { table: [4e6] },
    effects: { levels: [[mul('cpu.fpuMult', 0.55), add('fw.flashKB', -1)]] },
  },

  // ======================= FIRMWARE =======================
  {
    id: 'polling_optimization', name: 'Polling Optimization', category: 'firmware',
    kind: 'infrastructure', era: 1, maxLevel: 2, retiredBy: 'interrupt_firmware',
    cost: { table: [150, 2500] },
    effects: { levels: [[mul('fw.waitScale', 0.7)], [mul('fw.waitScale', 0.8)]] },
    levelNames: ['Non-blocking Polling', 'Adaptive Polling'],
  },
  {
    id: 'interrupt_firmware', name: 'Interrupt-driven Firmware', category: 'firmware',
    kind: 'infrastructure', era: 1, maxLevel: 1,
    cost: { table: [8000] },
    effects: { levels: [[set('fw.blocking', 0), add('fw.flashKB', 2), add('mem.staticB', 128)]] },
  },
  {
    id: 'state_machine', name: 'State Machine Firmware', category: 'firmware',
    kind: 'infrastructure', era: 1, maxLevel: 1, requires: [{ id: 'interrupt_firmware' }],
    cost: { table: [30000] },
    effects: { levels: [[set('sched.k', 0.04), add('fw.flashKB', 3), add('mem.staticB', 192)]] },
  },
  {
    id: 'dma_controller', name: 'DMA Controller', category: 'firmware',
    kind: 'infrastructure', era: 2, maxLevel: 1,
    requires: [{ id: 'mcu_32bit' }, { id: 'interrupt_firmware' }],
    cost: { table: [1.5e6] },
    effects: {
      levels: [[
        set('cpu.dma', 1), mul('cpu.copyMult', 0.2), mul('cpu.sampleIsrMult', 0.2),
        add('mem.staticB', 1024), mul('wl.ramPerOps', 1.1), add('fw.flashKB', 3),
      ]],
    },
  },
  {
    id: 'rtos', name: 'RTOS', category: 'firmware',
    kind: 'infrastructure', era: 2, maxLevel: 1,
    requires: [{ id: 'mcu_32bit' }, { id: 'state_machine' }],
    cost: { table: [10e6] },
    effects: {
      levels: [[
        set('sys.era', 3), set('sched.k', 0.008), add('cpu.overheadFrac', 0.03),
        add('mem.staticB', 6144), add('fw.flashKB', 16),
      ]],
    },
  },

  // ======================= MEMORY =======================
  {
    id: 'sram_expansion', name: 'SRAM Expansion', category: 'memory',
    kind: 'infrastructure', era: 1, maxLevel: 6, maxLevelStat: 'mcu.sramMaxLevel',
    cost: { table: [800, 6000, 40000, 400000, 2.5e6, 12e6] },
    effects: { levels: [2, 4, 8, 16, 32, 64].map((kb, i) => (i < 3 ? [add('mem.extSramKB', kb)] : [add('mem.extSramKB', kb), add('pwr.extramW', 10)])) },
  },
  {
    id: 'flash_expansion', name: 'Flash Expansion', category: 'memory',
    kind: 'infrastructure', era: 1, maxLevel: 2, maxLevelStat: 'mcu.flashMaxLevel',
    cost: { table: [15000, 400000] },
    effects: { levels: [32, 64].map((kb) => [add('mem.flashExtKB', kb)]) },
  },
  {
    id: 'buffer_optimization', name: 'Buffer Optimization', category: 'memory',
    kind: 'infrastructure', era: 1, maxLevel: 3,
    cost: { table: [2500, 40000, 800000] },
    effects: {
      levels: [
        [mul('mem.bufferMult', 0.7), add('fw.flashKB', 0.5)],
        [mul('mem.bufferMult', 0.75), add('fw.flashKB', 0.5)],
        [mul('mem.bufferMult', 0.8), add('wl.computeCycles', 300), add('fw.flashKB', 1)],
      ],
    },
    levelNames: ['Ring Buffers', 'Packed Samples', 'In-place Processing'],
  },

  // ======================= COMMUNICATION =======================
  {
    id: 'uart_upgrade', name: 'UART Upgrade', category: 'communication',
    kind: 'infrastructure', era: 1, maxLevel: 5, maxLevelStat: 'mcu.uartMaxLevel',
    cost: { table: [50, 300, 1500, 8000, 120000] },
    effects: { levels: BAUD.slice(1).map((b) => [set('link.uartBaud', b), add('pwr.linkmW', 1)]) },
    levelNames: BAUD.slice(1).map((b) => `${b} baud`),
  },
  {
    id: 'binary_protocol', name: 'Protocol Optimization', category: 'communication',
    kind: 'infrastructure', era: 1, maxLevel: 2,
    cost: { table: [20000, 2e6] },
    effects: {
      levels: [
        [mul('wl.bytesPerOp', 0.5), add('wl.computeCycles', 100), add('fw.flashKB', 1)],
        [mul('wl.bytesPerOp', 0.7), add('wl.computeCycles', 400), add('fw.flashKB', 1.5)],
      ],
    },
    levelNames: ['Binary Framing', 'Delta Encoding'],
  },
  {
    id: 'spi_link', name: 'SPI Communication', category: 'communication',
    kind: 'infrastructure', era: 2, maxLevel: 2, requires: [{ id: 'mcu_32bit' }],
    cost: { table: [2e6, 8e6] },
    effects: {
      levels: [
        [set('link.spiMbps', 2), add('pwr.linkmW', 120), add('fw.flashKB', 20)],
        [set('link.spiMbps', 8), add('pwr.linkmW', 20)],
      ],
    },
    levelRequires: { 2: [{ id: 'dma_controller' }] },
    levelNames: ['SPI @ 2 MHz', 'SPI @ 8 MHz (DMA)'],
  },

  // ======================= ENERGY =======================
  {
    id: 'power_supply', name: 'Improved Power Supply', category: 'energy',
    kind: 'infrastructure', era: 1, maxLevel: 3,
    cost: { table: [150000, 800000, 5e6] },
    effects: { levels: [500, 1000, 2000].map((mw) => [set('pwr.supplymW', mw)]) },
  },
  {
    id: 'power_management', name: 'Power Management', category: 'energy',
    kind: 'infrastructure', era: 2, maxLevel: 1, requires: [{ id: 'interrupt_firmware' }],
    cost: { table: [2e6] },
    effects: { levels: [[set('pwr.sleep', 1), add('cpu.isrPerSample', 40), add('fw.flashKB', 3)]] },
  },
  {
    id: 'dynamic_clock_scaling', name: 'Dynamic Clock Scaling', category: 'energy',
    kind: 'infrastructure', era: 2, maxLevel: 1,
    requires: [{ id: 'power_management' }, { id: 'mcu_32bit' }],
    cost: { table: [8e6] },
    effects: { levels: [[mul('pwr.voltPerClockLevel', 0.4), add('fw.flashKB', 2)]] },
  },

  // ======================= COOLING =======================
  {
    id: 'heat_sink', name: 'Heat Sink', category: 'cooling',
    kind: 'infrastructure', era: 2, maxLevel: 1,
    cost: { table: [600000] },
    effects: { levels: [[mul('th.rth', 0.55)]] },
  },
  {
    id: 'active_cooling', name: 'Active Cooling', category: 'cooling',
    kind: 'infrastructure', era: 2, maxLevel: 1, requires: [{ id: 'heat_sink' }],
    cost: { table: [4e6] },
    effects: { levels: [[mul('th.rth', 0.45), add('pwr.extramW', 150)]] },
    levelNames: ['Cooling Fan'],
  },

  // ======================= RELIABILITY =======================
  {
    id: 'watchdog_timer', name: 'Watchdog Timer', category: 'reliability',
    kind: 'infrastructure', era: 1, maxLevel: 1,
    cost: { table: [15000] },
    effects: { levels: [[add('rel.offlineEff', 0.25), add('cpu.overheadFrac', 0.005), add('fw.flashKB', 0.5)]] },
  },
];

export const BY_ID: Record<string, UpgradeDef> = Object.fromEntries(CATALOGUE.map((d) => [d.id, d]));
