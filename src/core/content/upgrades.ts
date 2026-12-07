// Upgrade catalogue for all six eras.
//
// Era 1-2 numbers are the validated Phase 0 balance (prototype/balance-model/content.ts); DSP-class work
// of the processing stages is booked in wl.dspCycles, which costs the CPU exactly the same until a DSP
// accelerator exists. Later eras were tuned with tools/balance (see docs/BALANCING.md).
//
// ORDER MATTERS for 'set' modifiers: the catalogue is ordered by era so later platforms override
// earlier ones (e.g. hp_soc sets the clock after mcu_32bit did).

import type { Mod, UpgradeDef } from '../sim/model.ts';

const set = (stat: string, v: number): Mod => ({ stat, op: 'set', v });
const add = (stat: string, v: number): Mod => ({ stat, op: 'add', v });
const mul = (stat: string, v: number): Mod => ({ stat, op: 'mul', v });

export const HZ = [10, 15, 20, 30, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 1500, 2000, 3000, 5000, 7500, 10000, 15000, 20000];
export const BAUD = [9600, 19200, 38400, 57600, 115200, 230400];
const KB = 1024;
const MB = 1024 * 1024;

export const CATALOGUE: UpgradeDef[] = [
  // ===================================================================== ERA 1: BARE METAL
  {
    id: 'sensor_expansion', name: 'Sensor Expansion', category: 'workload', kind: 'production', era: 1,
    maxLevel: 30, maxLevelStat: 'mcu.sensorExpMax', cost: { base: 10, growth: 2.2 },
    effects: { perLevel: [add('wl.sensors', 1)] },
    desc: 'Adds another sensor channel. More samples per second means more work, and more income.',
    tradeoff: 'More CPU, memory, bus and power load.',
  },
  {
    id: 'sampling_rate', name: 'Sampling Rate Upgrade', category: 'workload', kind: 'production', era: 1,
    maxLevel: 20, maxLevelStat: 'mcu.samplingMaxLevel',
    cost: { table: [25, 70, 200, 600, 2000, 6000, 30000, 80000, 100000, 300000, 900000, 2.5e6, 8e6, 3e7, 1.2e8, 5e8, 1e11, 4e11, 1.5e12, 5e12] },
    effects: { levels: HZ.slice(1).map((hz) => [set('wl.sampleHz', hz)]) },
    levelNames: HZ.slice(1).map((hz) => (hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`)),
    desc: 'Samples every sensor more often. Directly multiplies the workload.',
    tradeoff: 'Every resource has to keep up with the higher rate.',
  },
  {
    id: 'processing_task', name: 'Additional Processing Task', category: 'workload', kind: 'production', era: 1,
    maxLevel: 7, maxLevelStat: 'mcu.stageMaxLevel',
    cost: { table: [120, 1200, 10000, 100000, 400000, 2.5e6, 8e6] },
    effects: {
      levels: [
        [add('wl.dspCycles', 1500), mul('wl.valuePerOp', 1.5), add('wl.ramPerOps', 0.5), add('wl.tasks', 1), add('fw.flashKB', 1)],
        [add('wl.computeCycles', 2500), mul('wl.valuePerOp', 1.6), add('wl.tasks', 1), add('fw.flashKB', 2)],
        [add('wl.computeCycles', 2000), mul('wl.valuePerOp', 1.4), mul('wl.bytesPerOp', 0.6), add('wl.tasks', 1), add('fw.flashKB', 1.5)],
        [add('wl.dspCycles', 3500), mul('wl.valuePerOp', 1.5), add('wl.ramPerOps', 1), add('wl.tasks', 1), add('fw.flashKB', 2)],
        [add('wl.computeCycles', 3000), mul('wl.valuePerOp', 1.4), mul('wl.bytesPerOp', 0.5), add('wl.ramPerOps', 2), add('wl.tasks', 1), add('fw.flashKB', 3)],
        [add('wl.dspCycles', 15000), mul('wl.valuePerOp', 2.1), add('wl.ramPerOps', 2), add('wl.tasks', 1), add('fw.flashKB', 12)],
        [add('wl.dspCycles', 60000), mul('wl.valuePerOp', 3.2), mul('wl.bytesPerOp', 2), add('wl.ramPerOps', 8), add('wl.tasks', 1), add('fw.flashKB', 24)],
      ],
    },
    levelNames: ['Moving Average Filter', 'Calibration & Linearization', 'Event Detection',
      'Signal Statistics', 'Data Aggregation', 'Sensor Fusion', 'Spectral Analysis (FFT)'],
    desc: 'Turns raw samples into more valuable information. Each stage raises the value of every operation.',
    tradeoff: 'More CPU cycles, firmware size and memory per operation.',
  },
  {
    id: 'clock_speed', name: 'Clock Speed Upgrade', category: 'processing', kind: 'infrastructure', era: 1,
    maxLevel: 6, retiredBy: 'mcu_32bit', cost: { base: 50, growth: 2.1 },
    effects: { perLevel: [add('clock.level8', 1)] },
    levelNames: ['10 MHz', '12 MHz', '14 MHz', '16 MHz', '18 MHz', '20 MHz'],
    desc: 'Runs the MCU from a faster crystal. More cycles per second for computation.',
    tradeoff: 'More power and heat. Does not shorten blocking waits.',
  },
  {
    id: 'compiler_optimization', name: 'Compiler Optimization', category: 'processing', kind: 'infrastructure', era: 1,
    maxLevel: 3, firmware: true, cost: { table: [6000, 80000, 2e6] },
    effects: {
      levels: [
        [mul('cpu.compilerMult', 0.8), mul('fw.flashMult', 0.95)],
        [mul('cpu.compilerMult', 0.85), mul('fw.flashMult', 1.12)],
        [mul('cpu.compilerMult', 0.9), mul('fw.flashMult', 1.12)],
      ],
    },
    levelNames: ['-O1', '-O2', '-O3 + LTO'],
    desc: 'Lets the compiler generate faster code. Fewer cycles for the same work.',
    tradeoff: 'Higher levels inline more code and grow the firmware.',
  },
  {
    id: 'polling_optimization', name: 'Polling Optimization', category: 'firmware', kind: 'infrastructure', era: 1,
    maxLevel: 2, firmware: true, retiredBy: 'interrupt_firmware', cost: { table: [150, 2500] },
    effects: { levels: [[mul('fw.waitScale', 0.7)], [mul('fw.waitScale', 0.8)]] },
    levelNames: ['Non-blocking Polling', 'Adaptive Polling'],
    desc: 'Wastes less time busy-waiting on the ADC and the UART.',
  },
  {
    id: 'interrupt_firmware', name: 'Interrupt-driven Firmware', category: 'firmware', kind: 'infrastructure', era: 1,
    maxLevel: 1, firmware: true, cost: { table: [8000] },
    effects: { levels: [[set('fw.blocking', 0), add('fw.flashKB', 2), add('mem.staticB', 128)]] },
    desc: 'Peripherals notify the CPU instead of being polled. Blocking waits disappear.',
    tradeoff: 'Every sample and byte now costs interrupt cycles.',
  },
  {
    id: 'state_machine', name: 'State Machine Firmware', category: 'firmware', kind: 'infrastructure', era: 1,
    maxLevel: 1, firmware: true, requires: [{ id: 'interrupt_firmware' }], cost: { table: [30000] },
    effects: { levels: [[set('sched.k', 0.04), add('fw.flashKB', 3), add('mem.staticB', 192)]] },
    desc: 'Structures tasks as explicit states. Less jitter when many tasks share the loop.',
  },
  {
    id: 'sram_expansion', name: 'SRAM Expansion', category: 'memory', kind: 'infrastructure', era: 1,
    maxLevel: 6, maxLevelStat: 'mcu.sramMaxLevel', cost: { table: [800, 6000, 40000, 400000, 2.5e6, 12e6] },
    effects: { levels: [2, 4, 8, 16, 32, 64].map((kb, i) => (i < 3 ? [add('mem.extSramKB', kb)] : [add('mem.extSramKB', kb), add('pwr.extramW', 10)])) },
    levelNames: ['+2 KB', '+4 KB', '+8 KB', '+16 KB', '+32 KB', '+64 KB'],
    desc: 'More working memory for sample buffers in flight.',
    tradeoff: 'Large banks draw extra power.',
  },
  {
    id: 'flash_expansion', name: 'Flash Expansion', category: 'memory', kind: 'infrastructure', era: 1,
    maxLevel: 4, maxLevelStat: 'mcu.flashMaxLevel', cost: { table: [15000, 400000, 2e7, 5e9] },
    levelRequires: { 3: [{ id: 'rtos' }], 4: [{ id: 'node_expansion' }] },
    effects: { levels: [32, 64, 1024, 16384].map((kb) => [add('mem.flashExtKB', kb)]) },
    levelNames: ['+32 KB', '+64 KB', '+1 MB QSPI Flash', '+16 MB eMMC'],
    desc: 'Room for a bigger firmware image. Unblocks upgrades that do not fit.',
  },
  {
    id: 'buffer_optimization', name: 'Buffer Optimization', category: 'memory', kind: 'infrastructure', era: 1,
    maxLevel: 3, firmware: true, cost: { table: [2500, 40000, 800000] },
    effects: {
      levels: [
        [mul('mem.bufferMult', 0.7), add('fw.flashKB', 0.5)],
        [mul('mem.bufferMult', 0.75), add('fw.flashKB', 0.5)],
        [mul('mem.bufferMult', 0.8), add('wl.computeCycles', 300), add('fw.flashKB', 1)],
      ],
    },
    levelNames: ['Ring Buffers', 'Packed Samples', 'In-place Processing'],
    desc: 'Each operation in flight needs less RAM.',
    tradeoff: 'In-place processing costs a few extra cycles.',
  },
  {
    id: 'uart_upgrade', name: 'UART Upgrade', category: 'communication', kind: 'infrastructure', era: 1,
    maxLevel: 5, maxLevelStat: 'mcu.uartMaxLevel', cost: { table: [50, 300, 1500, 8000, 120000] },
    effects: { levels: BAUD.slice(1).map((b) => [set('link.uartBaud', b), add('pwr.linkmW', 1)]) },
    levelNames: BAUD.slice(1).map((b) => `${b} baud`),
    desc: 'Faster serial link to the host. More telemetry bytes per second.',
  },
  {
    id: 'binary_protocol', name: 'Protocol Optimization', category: 'communication', kind: 'infrastructure', era: 1,
    maxLevel: 2, firmware: true, cost: { table: [20000, 2e6] },
    effects: {
      levels: [
        [mul('wl.bytesPerOp', 0.5), add('wl.computeCycles', 100), add('fw.flashKB', 1)],
        [mul('wl.bytesPerOp', 0.7), add('wl.computeCycles', 400), add('fw.flashKB', 1.5)],
      ],
    },
    levelNames: ['Binary Framing', 'Delta Encoding'],
    desc: 'Sends fewer bytes per operation.',
    tradeoff: 'Encoding costs CPU cycles.',
  },
  {
    id: 'power_supply', name: 'Improved Power Supply', category: 'energy', kind: 'infrastructure', era: 1,
    maxLevel: 4, cost: { table: [150000, 800000, 5e6, 1e8] }, levelRequires: { 4: [{ id: 'rtos' }] },
    effects: { levels: [500, 1000, 2000, 5000].map((mw) => [set('pwr.supplymW', mw)]) },
    levelNames: ['500 mW', '1 W', '2 W', '5 W'],
    desc: 'A stronger regulator. Raises the power budget.',
  },
  {
    id: 'watchdog_timer', name: 'Watchdog Timer', category: 'reliability', kind: 'infrastructure', era: 1,
    maxLevel: 1, cost: { table: [15000] },
    effects: { levels: [[add('rel.offlineEff', 0.25), add('cpu.overheadFrac', 0.005), add('fw.flashKB', 0.5)]] },
    desc: 'Resets a hung system automatically. The system keeps running better while you are away.',
    tradeoff: 'Feeding the watchdog costs a little CPU time.',
  },
  {
    id: 'mcu_32bit', name: '32-bit MCU Upgrade', category: 'processing', kind: 'infrastructure', era: 1,
    maxLevel: 1, teaser: true, cost: { table: [250000] },
    effects: {
      levels: [[
        set('sys.era', 2), set('mcu.baseClockMHz', 16), set('mcu.clockTrack', 32), set('mcu.clockStep', 0.95),
        set('mcu.archFactor', 0.4), set('mcu.isrFactor', 0.7), set('mcu.nJPerCycle', 2.0), set('pwr.voltPerClockLevel', 0.1),
        set('mcu.sramKB', 32), set('mcu.flashKB', 64), set('mcu.sensorExpMax', 15),
        set('mcu.samplingMaxLevel', 12), set('mcu.stageMaxLevel', 7), set('mcu.uartMaxLevel', 5),
        set('mcu.sramMaxLevel', 6), set('mcu.flashMaxLevel', 4), set('pwr.boardmW', 40), set('mem.bwMBps', 100),
      ]],
    },
    desc: 'Moves the system to a 32-bit ARM Cortex-M class MCU: wider data path, PLL clock, more memory and peripherals.',
    tradeoff: 'Starts at 16 MHz: clock upgrades start over on the new chip.',
  },

  // ===================================================================== ERA 2: ADVANCED MICROCONTROLLER
  {
    id: 'clock_speed_32', name: 'Clock Speed Upgrade (PLL)', category: 'processing', kind: 'infrastructure', era: 2,
    maxLevel: 14, maxLevelStat: 'mcu.clock32Max', requires: [{ id: 'mcu_32bit' }], retiredBy: 'hp_soc', cost: { base: 20000, growth: 1.6 },
    effects: { perLevel: [add('clock.level32', 1)] },
    desc: 'Raises the PLL multiplier of the 32-bit core.',
    tradeoff: 'Higher clocks need higher core voltage: power grows faster than speed.',
  },
  {
    id: 'fpu_enable', name: 'Hardware FPU', category: 'processing', kind: 'infrastructure', era: 2,
    maxLevel: 1, requires: [{ id: 'mcu_32bit' }], cost: { table: [4e6] },
    effects: { levels: [[mul('cpu.fpuMult', 0.55), add('fw.flashKB', -1)]] },
    desc: 'Floating-point math in hardware instead of software emulation.',
  },
  {
    id: 'dma_controller', name: 'DMA Controller', category: 'firmware', kind: 'infrastructure', era: 2,
    maxLevel: 1, requires: [{ id: 'mcu_32bit' }, { id: 'interrupt_firmware' }], cost: { table: [1.5e6] },
    effects: {
      levels: [[
        set('cpu.dma', 1), mul('cpu.copyMult', 0.2), mul('cpu.sampleIsrMult', 0.2),
        add('mem.staticB', 1024), mul('wl.ramPerOps', 1.1), add('fw.flashKB', 3),
      ]],
    },
    desc: 'Moves peripheral data into memory without continuous CPU involvement.',
    tradeoff: 'DMA descriptors and buffers need RAM.',
  },
  {
    id: 'rtos', name: 'RTOS', category: 'firmware', kind: 'infrastructure', era: 2, firmware: true, teaser: true,
    maxLevel: 1, requires: [{ id: 'mcu_32bit' }, { id: 'state_machine' }], research: 'r_rtos', cost: { table: [10e6] },
    effects: {
      levels: [[
        set('sys.era', 3), set('sched.k', 0.008), add('cpu.overheadFrac', 0.03),
        add('mem.staticB', 6144), add('fw.flashKB', 16),
      ]],
    },
    desc: 'A real-time kernel schedules many tasks with almost no jitter.',
    tradeoff: 'Kernel RAM, flash and a constant scheduling overhead.',
  },
  {
    id: 'spi_link', name: 'SPI Communication', category: 'communication', kind: 'infrastructure', era: 2,
    maxLevel: 2, requires: [{ id: 'mcu_32bit' }], levelRequires: { 2: [{ id: 'dma_controller' }] },
    cost: { table: [2e6, 8e6] },
    effects: {
      levels: [
        [set('link.spiMbps', 2), add('pwr.linkmW', 120), add('fw.flashKB', 20)],
        [set('link.spiMbps', 8), add('pwr.linkmW', 20)],
      ],
    },
    levelNames: ['SPI @ 2 MHz', 'SPI @ 8 MHz (DMA)'],
    desc: 'A synchronous high-speed link to the host.',
    tradeoff: 'The transceiver and its driver cost power and flash.',
  },
  {
    id: 'power_management', name: 'Power Management', category: 'energy', kind: 'infrastructure', era: 2,
    maxLevel: 1, firmware: true, requires: [{ id: 'interrupt_firmware' }], cost: { table: [2e6] },
    effects: { levels: [[set('pwr.sleep', 1), add('cpu.isrPerSample', 40), add('fw.flashKB', 3)]] },
    desc: 'The CPU sleeps whenever it has nothing to do.',
    tradeoff: 'Waking up costs a few cycles per sample.',
  },
  {
    id: 'dynamic_clock_scaling', name: 'Dynamic Clock Scaling', category: 'energy', kind: 'infrastructure', era: 2,
    maxLevel: 1, firmware: true, requires: [{ id: 'power_management' }, { id: 'mcu_32bit' }], cost: { table: [8e6] },
    effects: { levels: [[mul('pwr.voltPerClockLevel', 0.4), add('fw.flashKB', 2)]] },
    desc: 'Scales voltage with the clock (DVFS). High clocks cost less energy.',
  },
  {
    id: 'heat_sink', name: 'Heat Sink', category: 'cooling', kind: 'infrastructure', era: 2,
    maxLevel: 1, cost: { table: [600000] },
    effects: { levels: [[mul('th.rth', 0.55)]] },
    desc: 'Aluminium fins spread the heat. The chip stays cooler at the same power.',
  },
  {
    id: 'active_cooling', name: 'Active Cooling', category: 'cooling', kind: 'infrastructure', era: 2,
    maxLevel: 1, requires: [{ id: 'heat_sink' }], cost: { table: [4e6] },
    effects: { levels: [[mul('th.rth', 0.45), add('pwr.extramW', 150)]] },
    levelNames: ['Cooling Fan'],
    desc: 'A fan pushes air through the heat sink.',
    tradeoff: 'The fan itself needs power.',
  },
  {
    id: 'bottleneck_analyzer', name: 'Bottleneck Analyzer', category: 'automation', kind: 'automation', era: 2,
    maxLevel: 1, firmware: true, requires: [{ id: 'mcu_32bit' }], cost: { table: [50000] },
    effects: { levels: [[set('auto.advisor', 1)]] },
    desc: 'Profiles the system and marks the upgrade with the fastest payback as Recommended.',
  },

  // ===================================================================== ERA 3: REAL-TIME SYSTEMS
  {
    id: 'sensor_hub', name: 'I2C Sensor Bus Expansion', category: 'workload', kind: 'infrastructure', era: 3,
    maxLevel: 1, requires: [{ id: 'rtos' }], cost: { table: [1e7] },
    effects: { levels: [[add('mcu.sensorExpMax', 16), add('pwr.boardmW', 10), add('fw.flashKB', 2)]] },
    desc: 'Port expanders and an I2C sensor bus: room for 16 more sensors.',
  },
  {
    id: 'high_speed_adc', name: 'High-speed ADC', category: 'workload', kind: 'infrastructure', era: 3,
    maxLevel: 1, requires: [{ id: 'rtos' }], research: 'r_hs_adc', cost: { table: [3e7] },
    effects: { levels: [[add('mcu.samplingMaxLevel', 4), add('pwr.sensormW', 1), add('fw.flashKB', 2)]] },
    desc: 'A faster converter allows sampling rates up to 5 kHz.',
    tradeoff: 'Each sensor channel draws a little more power.',
  },
  {
    id: 'rt_control', name: 'Real-time Control Loop', category: 'workload', kind: 'production', era: 3,
    maxLevel: 4, requires: [{ id: 'rtos' }], research: 'r_rt_control', cost: { table: [1.5e7, 8e7, 4e8, 1.5e9] },
    effects: {
      levels: [
        [add('wl.computeCycles', 6000), mul('wl.valuePerOp', 1.8), add('wl.tasks', 1), add('rel.deadlineBase', 0.012), add('fw.flashKB', 4), add('wl.memTraffic', 128)],
        [add('wl.dspCycles', 12000), mul('wl.valuePerOp', 1.8), add('wl.tasks', 1), add('fw.flashKB', 6), add('wl.memTraffic', 256)],
        [add('wl.computeCycles', 40000), mul('wl.valuePerOp', 2.4), add('wl.ramPerOps', 4), add('wl.tasks', 1), add('fw.flashKB', 10), add('wl.memTraffic', 1024)],
        [add('wl.computeCycles', 8000), mul('wl.valuePerOp', 1.6), add('wl.tasks', 1), add('fw.flashKB', 8)],
      ],
    },
    levelNames: ['PID Control Loop', 'Field-oriented Motor Control', 'Model Predictive Control', 'Safety Monitor (SIL 2)'],
    desc: 'Closes the loop: the system now drives actuators, with hard deadlines.',
    tradeoff: 'Real-time tasks miss deadlines when the CPU runs near 100 %.',
  },
  {
    id: 'priority_scheduling', name: 'Priority Scheduling', category: 'firmware', kind: 'infrastructure', era: 3,
    maxLevel: 2, firmware: true, requires: [{ id: 'rtos' }], research: 'r_scheduling', cost: { table: [6e6, 6e7] },
    effects: {
      levels: [
        [mul('sched.k', 0.75), mul('rel.deadlineMult', 0.45), add('fw.flashKB', 2)],
        [mul('sched.k', 0.8), mul('rel.deadlineMult', 0.5), add('cpu.overheadFrac', 0.004), add('fw.flashKB', 3)],
      ],
    },
    levelNames: ['Fixed-priority Preemptive', 'Earliest Deadline First'],
    desc: 'Urgent tasks preempt less urgent ones, so deadlines are met under load.',
    tradeoff: 'EDF needs a little more kernel bookkeeping.',
  },
  {
    id: 'message_queues', name: 'Message Queues', category: 'firmware', kind: 'infrastructure', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'rtos' }], research: 'r_ipc', cost: { table: [1.2e7] },
    effects: { levels: [[mul('par.sync', 0.7), mul('rel.deadlineMult', 0.8), add('mem.staticB', 2048), add('fw.flashKB', 3)]] },
    desc: 'Tasks hand data over through queues instead of shared variables.',
    tradeoff: 'Queue storage needs static RAM.',
  },
  {
    id: 'task_sync', name: 'Task Synchronization', category: 'firmware', kind: 'infrastructure', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'rtos' }], research: 'r_ipc', cost: { table: [2e7] },
    effects: { levels: [[mul('par.sync', 0.7), mul('sched.k', 0.9), add('mem.staticB', 512), add('fw.flashKB', 2)]] },
    desc: 'Mutexes with priority inheritance and semaphores. Prevents deadlocks and priority inversion.',
  },
  {
    id: 'memory_pool', name: 'Memory Pool Allocator', category: 'memory', kind: 'infrastructure', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'rtos' }], research: 'r_memory_mgmt', cost: { table: [8e6] },
    effects: { levels: [[mul('mem.staticB', 0.85), mul('wl.ramPerOps', 0.9), add('fw.flashKB', 2)]] },
    desc: 'Fixed-size blocks instead of malloc: no fragmentation, no leaks.',
  },
  {
    id: 'zero_copy', name: 'Zero-copy Processing', category: 'firmware', kind: 'infrastructure', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'rtos' }], research: 'r_memory_mgmt', cost: { table: [3e7] },
    effects: { levels: [[mul('cpu.copyMult', 0.2), mul('wl.ramPerOps', 0.75), mul('mem.trafficMult', 0.7), add('fw.flashKB', 2)]] },
    desc: 'Tasks pass pointers to buffers instead of copying the data.',
  },
  {
    id: 'external_memory', name: 'External SDRAM', category: 'memory', kind: 'infrastructure', era: 3,
    maxLevel: 2, requires: [{ id: 'rtos' }], research: 'r_memory_mgmt', cost: { table: [5e7, 6e8] },
    effects: {
      levels: [
        [add('mem.extSramKB', 256), add('pwr.extramW', 40), add('rel.faultBase', 0.004)],
        [add('mem.extSramKB', 1024), add('pwr.extramW', 60)],
      ],
    },
    levelNames: ['+256 KB SDRAM', '+1 MB SDRAM'],
    desc: 'A large external memory chip on the memory bus.',
    tradeoff: 'Power, and occasional bit flips (faults).',
  },
  {
    id: 'cache', name: 'Instruction & Data Cache', category: 'memory', kind: 'infrastructure', era: 3,
    maxLevel: 1, requires: [{ id: 'rtos' }], cost: { table: [4e7] },
    effects: { levels: [[mul('mcu.archFactor', 0.85), mul('mem.trafficMult', 0.6)]] },
    desc: 'Keeps hot code and data close to the core: fewer stall cycles and less memory traffic.',
  },
  {
    id: 'mcu_m7', name: 'Superscalar MCU Upgrade', category: 'processing', kind: 'infrastructure', era: 3,
    maxLevel: 1, requires: [{ id: 'rtos' }], research: 'r_mcu_arch', cost: { table: [4e7] },
    effects: {
      levels: [[
        set('mcu.archFactor', 0.28), set('mcu.clockStep', 1.4), set('mcu.nJPerCycle', 1.6), set('pwr.voltPerClockLevel', 0.06),
        set('mcu.clock32Max', 14), set('mcu.sramKB', 512), set('mem.bwMBps', 400), add('pwr.boardmW', 20),
      ]],
    },
    desc: 'A dual-issue Cortex-M7 class core with a faster PLL: up to 330 MHz and 512 KB SRAM.',
    tradeoff: 'More power per MHz at the top of the clock range.',
  },
  {
    id: 'thermal_pad', name: 'Thermal Interface Pads', category: 'cooling', kind: 'infrastructure', era: 3,
    maxLevel: 1, requires: [{ id: 'rtos' }], cost: { table: [3e7] },
    effects: { levels: [[mul('th.rth', 0.85)]] },
    desc: 'Better thermal contact between chips and the heat sink.',
  },
  {
    id: 'instruction_optimization', name: 'Hot-path Optimization', category: 'processing', kind: 'infrastructure', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'rtos' }], cost: { table: [2.5e7] },
    effects: { levels: [[mul('wl.computeCycles', 0.85), mul('wl.dspCycles', 0.85), add('fw.flashKB', 2)]] },
    desc: 'Profiles the firmware and rewrites the hottest loops by hand.',
  },
  {
    id: 'dsp_extension', name: 'DSP Instruction Extension', category: 'processing', kind: 'infrastructure', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'rtos' }], research: 'r_simd', cost: { table: [6e7] },
    effects: { levels: [[mul('cpu.dspMult', 0.5), mul('cpu.cyclesPerMac', 0.5), add('fw.flashKB', 4)]] },
    desc: 'SIMD multiply-accumulate instructions halve the cost of signal-processing code.',
  },
  {
    id: 'dual_core', name: 'Dual-core MCU', category: 'processing', kind: 'infrastructure', era: 3,
    maxLevel: 1, requires: [{ id: 'rtos' }], research: 'r_smp', cost: { table: [1.5e8] },
    effects: { levels: [[set('cpu.cores', 2), add('pwr.boardmW', 25), add('mcu.sramKB', 64)]] },
    desc: 'A second core; the RTOS runs tasks on both (SMP).',
    tradeoff: 'Cores must synchronise: parallel efficiency below 100 %. Double dynamic power.',
  },
  {
    id: 'crc', name: 'CRC Error Detection', category: 'reliability', kind: 'infrastructure', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'rtos' }], research: 'r_error_detection', cost: { table: [2.5e7] },
    effects: { levels: [[mul('rel.faultMult', 0.5), add('wl.computeCycles', 150), add('fw.flashKB', 1)]] },
    desc: 'Checksums detect corrupted frames so they can be resent instead of trusted.',
  },
  {
    id: 'fault_recovery', name: 'Fault Recovery', category: 'reliability', kind: 'infrastructure', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'watchdog_timer' }, { id: 'rtos' }], research: 'r_error_detection', cost: { table: [1e8] },
    effects: { levels: [[mul('rel.faultMult', 0.8), add('rel.offlineEff', 0.05), add('fw.flashKB', 4)]] },
    desc: 'Restarts only the failed task instead of the whole system. Resets cost much less time.',
  },
  {
    id: 'can_bus', name: 'CAN Bus', category: 'communication', kind: 'infrastructure', era: 3,
    maxLevel: 2, requires: [{ id: 'rtos' }], research: 'r_fieldbus', cost: { table: [4e7, 5e8] },
    effects: {
      levels: [
        [set('net.mbps', 1), set('net.eff', 0.5), add('pwr.linkmW', 30), add('fw.flashKB', 6), mul('par.sync', 0.9)],
        [set('net.mbps', 5), set('net.eff', 0.6), add('pwr.linkmW', 10), mul('rel.faultMult', 0.9)],
      ],
    },
    levelNames: ['CAN 2.0 (1 Mbit/s)', 'CAN FD (5 Mbit/s)'],
    desc: 'A robust multi-node fieldbus. Required before more controllers can join the system.',
    tradeoff: 'Slow compared to SPI; its value is reliability and arbitration.',
  },
  {
    id: 'rnd_lab', name: 'R&D Lab', category: 'automation', kind: 'automation', era: 3,
    maxLevel: 3, requires: [{ id: 'rtos' }], cost: { table: [5e7, 3e9, 3e11] },
    effects: { levels: [[add('rnd.slots', 1)], [mul('rnd.speed', 1.5)], [mul('rnd.speed', 1.5)]] },
    levelNames: ['Second Research Slot', 'Lab Equipment', 'Simulation Cluster'],
    desc: 'More engineers: research runs in parallel and finishes sooner.',
  },
  {
    id: 'auto_buyer_prod', name: 'Auto-buyer: Workload', category: 'automation', kind: 'automation', era: 3,
    maxLevel: 1, firmware: true, requires: [{ id: 'rtos' }], research: 'r_auto_buy', cost: { table: [2e8] },
    effects: { levels: [[set('auto.buyProd', 1)]] },
    desc: 'Buys workload upgrades automatically when they raise income and fit your spending limit.',
  },

  // ===================================================================== ERA 4: DISTRIBUTED SYSTEMS
  {
    id: 'node_expansion', name: 'Additional Controller Node', category: 'workload', kind: 'production', era: 4, teaser: true,
    maxLevel: 7, requires: [{ id: 'can_bus' }], research: 'r_distributed', cost: { base: 1e9, growth: 2.6 },
    effects: {
      levels: [1, 2, 3, 4, 5, 6, 7].map((n) => [
        ...(n === 1 ? [set('sys.era', 4)] : []), add('sys.nodes', 1), add('rel.faultBase', 0.004),
      ]),
    },
    levelNames: ['2 nodes', '3 nodes', '4 nodes', '5 nodes', '6 nodes', '7 nodes', '8 nodes'],
    desc: 'Another controller board with its own sensors joins the system over the fieldbus.',
    tradeoff: 'Nodes must coordinate (parallel efficiency), share the network and the power supply, and add failure points.',
  },
  {
    id: 'distributed_apps', name: 'Distributed Applications', category: 'workload', kind: 'production', era: 4,
    maxLevel: 3, requires: [{ id: 'node_expansion' }], research: 'r_dist_apps', cost: { table: [4e9, 1.5e10, 3.5e10] },
    effects: {
      levels: [
        [add('wl.computeCycles', 20000), mul('wl.valuePerOp', 2.0), mul('wl.bytesPerOp', 1.5), add('wl.tasks', 1), add('fw.flashKB', 16), add('wl.memTraffic', 2 * KB)],
        [add('wl.dspCycles', 30000), mul('wl.valuePerOp', 2.2), add('wl.tasks', 1), add('fw.flashKB', 24), add('wl.memTraffic', 4 * KB)],
        [add('wl.computeCycles', 25000), mul('wl.valuePerOp', 2.5), mul('net.overhead', 1.3), add('wl.tasks', 1), add('fw.flashKB', 32)],
      ],
    },
    levelNames: ['Cross-node Sensor Fusion', 'Predictive Maintenance', 'Fleet Coordination'],
    desc: 'Applications that combine data from every node into higher-value results.',
    tradeoff: 'More cycles, network traffic and tasks per operation.',
  },
  {
    id: 'ethernet', name: 'Industrial Ethernet', category: 'communication', kind: 'infrastructure', era: 4,
    maxLevel: 2, requires: [{ id: 'node_expansion' }], research: 'r_ethernet', cost: { table: [2e9, 3e10] },
    effects: {
      levels: [
        [set('net.mbps', 100), set('net.eff', 0.8), add('pwr.linkmW', 150), add('fw.flashKB', 48), add('mem.staticB', 16384)],
        [set('net.mbps', 1000), add('pwr.linkmW', 300)],
      ],
    },
    levelNames: ['100 Mbit/s', 'Gigabit'],
    desc: 'A switched Ethernet backbone between the nodes and the host.',
    tradeoff: 'The TCP/IP stack needs RAM and flash; PHYs need power.',
  },
  {
    id: 'time_sync', name: 'Clock Synchronization (PTP)', category: 'firmware', kind: 'infrastructure', era: 4,
    maxLevel: 1, firmware: true, requires: [{ id: 'node_expansion' }], research: 'r_time_sync', cost: { table: [8e9] },
    effects: { levels: [[mul('par.sync', 0.6), mul('rel.deadlineMult', 0.7), add('fw.flashKB', 8)]] },
    desc: 'All nodes share one microsecond-accurate time base, so they coordinate with less waiting.',
  },
  {
    id: 'dedicated_controller', name: 'Dedicated I/O Controller', category: 'processing', kind: 'infrastructure', era: 4,
    maxLevel: 1, requires: [{ id: 'node_expansion' }], research: 'r_offload', cost: { table: [6e9] },
    effects: { levels: [[mul('mcu.isrFactor', 0.3), mul('rel.deadlineMult', 0.6), add('pwr.boardmW', 30)]] },
    desc: 'A small co-processor on each node handles sensor interrupts so the main core does not have to.',
    tradeoff: 'One more chip per node to power.',
  },
  {
    id: 'comm_offload', name: 'Communication Offloading', category: 'communication', kind: 'infrastructure', era: 4,
    maxLevel: 1, requires: [{ id: 'node_expansion' }], research: 'r_offload', cost: { table: [2e10] },
    effects: { levels: [[mul('cpu.isrPerByte', 0.2), mul('cpu.copyMult', 0.5), mul('net.eff', 1.15), mul('net.overhead', 0.6)]] },
    desc: 'The network controller handles framing and checksums in hardware.',
  },
  {
    id: 'load_balancer', name: 'Distributed Load Balancing', category: 'firmware', kind: 'infrastructure', era: 4,
    maxLevel: 1, firmware: true, requires: [{ id: 'node_expansion' }], research: 'r_dist_apps', cost: { table: [3e10] },
    effects: { levels: [[mul('par.sync', 0.7), add('fw.flashKB', 12)]] },
    desc: 'Moves work to whichever node has spare capacity.',
  },
  {
    id: 'redundant_controller', name: 'Redundant Controller', category: 'reliability', kind: 'infrastructure', era: 4,
    maxLevel: 1, requires: [{ id: 'node_expansion' }], research: 'r_fault_tolerance', cost: { table: [1.5e10] },
    effects: { levels: [[mul('rel.faultMult', 0.5), add('pwr.boardmW', 60)]] },
    desc: 'A hot-standby controller takes over when a node fails.',
    tradeoff: 'Standby hardware draws power on every node.',
  },
  {
    id: 'fault_tolerance', name: 'Fault-tolerant Firmware', category: 'reliability', kind: 'infrastructure', era: 4,
    maxLevel: 1, firmware: true, requires: [{ id: 'node_expansion' }], research: 'r_fault_tolerance', cost: { table: [4e10] },
    effects: { levels: [[mul('rel.faultMult', 0.5), mul('rel.deadlineMult', 0.9), add('cpu.overheadFrac', 0.01), add('fw.flashKB', 20)]] },
    desc: 'Checkpoints, voting and graceful degradation keep results correct when parts fail.',
    tradeoff: 'Checks cost about 1 % CPU time.',
  },
  {
    id: 'ecc_memory', name: 'ECC Memory', category: 'memory', kind: 'infrastructure', era: 4,
    maxLevel: 1, requires: [{ id: 'node_expansion' }], research: 'r_ecc', cost: { table: [1e10] },
    effects: { levels: [[mul('rel.faultMult', 0.6), mul('wl.ramPerOps', 1.05)]] },
    desc: 'Error-correcting codes repair single-bit flips in memory.',
    tradeoff: 'Check bits use some memory.',
  },
  {
    id: 'power_distribution', name: 'Power Distribution Network', category: 'energy', kind: 'infrastructure', era: 4,
    maxLevel: 5, requires: [{ id: 'can_bus' }], research: 'r_power_dist', cost: { table: [8e8, 1.5e10, 1.5e11, 2e12, 5e13] },
    levelRequires: { 4: [{ id: 'hp_soc' }], 5: [{ id: 'npu' }] },
    effects: { levels: [8000, 30000, 120000, 500000, 2000000].map((mw) => [set('pwr.supplymW', mw)]) },
    levelNames: ['8 W bus', '30 W bus', '120 W bus', '500 W rack supply', '2 kW rack supply'],
    desc: 'A 24 V backbone with point-of-load converters feeds every node.',
  },
  {
    id: 'voltage_regulator', name: 'Efficient Voltage Regulators', category: 'energy', kind: 'infrastructure', era: 4,
    maxLevel: 1, requires: [{ id: 'node_expansion' }], cost: { table: [3e9] },
    effects: { levels: [[mul('mcu.nJPerCycle', 0.8), mul('pwr.boardmW', 0.85)]] },
    desc: 'Switching regulators with tighter voltage margins waste less energy.',
  },
  {
    id: 'auto_buyer_infra', name: 'Auto-buyer: Infrastructure', category: 'automation', kind: 'automation', era: 4,
    maxLevel: 1, firmware: true, requires: [{ id: 'node_expansion' }], research: 'r_auto_infra', cost: { table: [1e10] },
    effects: { levels: [[set('auto.buyInfra', 1)]] },
    desc: 'IF a resource is the bottleneck AND an upgrade relieves it within your spending limit THEN buy it.',
  },
  {
    id: 'auto_fault_recovery', name: 'Automatic Fault Recovery', category: 'automation', kind: 'automation', era: 4,
    maxLevel: 1, firmware: true, requires: [{ id: 'node_expansion' }], research: 'r_auto_recovery', cost: { table: [1.5e10] },
    effects: { levels: [[set('auto.faultRecovery', 1)]] },
    desc: 'System events are diagnosed and fixed automatically within seconds.',
  },

  // ===================================================================== ERA 5: HIGH-PERFORMANCE EMBEDDED
  {
    id: 'hp_soc', name: 'High-performance SoC', category: 'processing', kind: 'infrastructure', era: 5, teaser: true,
    maxLevel: 1, requires: [{ id: 'node_expansion', level: 3 }], research: 'r_soc', cost: { table: [1.2e11] },
    effects: {
      levels: [[
        set('sys.era', 5), set('mcu.baseClockMHz', 400), set('mcu.clockTrack', 64), set('mcu.clockStep', 0.25),
        set('cpu.cores', 4), set('mcu.archFactor', 0.2), set('mcu.isrFactor', 0.5), set('mcu.nJPerCycle', 0.6),
        set('pwr.voltPerClockLevel', 0.06), set('mcu.sramKB', 2048), set('mcu.flashKB', 65536),
        set('mem.bwMBps', 3200), set('pwr.boardmW', 600), set('mcu.samplingMaxLevel', 12), set('th.maxC', 105), mul('th.rth', 0.5),
      ]],
    },
    desc: 'Each node gets a quad-core application processor with caches, an on-chip interconnect and industrial-grade silicon.',
    tradeoff: 'Restarts at 400 MHz; a much bigger power and heat budget per node.',
  },
  {
    id: 'clock_speed_soc', name: 'SoC Clock Scaling', category: 'processing', kind: 'infrastructure', era: 5,
    maxLevel: 12, requires: [{ id: 'hp_soc' }], cost: { base: 5e10, growth: 1.45 },
    effects: { perLevel: [add('clock.level64', 1)] },
    levelNames: [500, 600, 700, 800, 900, 1000, 1100, 1200, 1300, 1400, 1500, 1600].map((m) => `${m} MHz`),
    desc: 'Higher operating points for the SoC cores.',
    tradeoff: 'Power grows with clock and voltage; heat follows.',
  },
  {
    id: 'multi_core', name: 'Many-core Processing', category: 'processing', kind: 'infrastructure', era: 5,
    maxLevel: 2, requires: [{ id: 'hp_soc' }], research: 'r_multicore', cost: { table: [3e11, 3e12] },
    effects: {
      levels: [
        [set('cpu.cores', 8), add('pwr.boardmW', 400)],
        [set('cpu.cores', 16), add('pwr.boardmW', 800)],
      ],
    },
    levelNames: ['8 cores', '16 cores'],
    desc: 'More cores per node for parallel tasks.',
    tradeoff: 'Synchronisation overhead grows with every core.',
  },
  {
    id: 'sampling_hs', name: 'Ultra-high-speed Acquisition', category: 'workload', kind: 'infrastructure', era: 5,
    maxLevel: 1, requires: [{ id: 'hp_soc' }], research: 'r_hp_apps', cost: { table: [1e11] },
    effects: { levels: [[add('mcu.samplingMaxLevel', 4), add('pwr.sensormW', 2)]] },
    desc: 'Sigma-delta front ends allow sampling rates up to 20 kHz.',
  },
  {
    id: 'hp_dsp_pipeline', name: 'Advanced Signal Chains', category: 'workload', kind: 'production', era: 5,
    maxLevel: 3, requires: [{ id: 'hp_soc' }], research: 'r_hp_apps', cost: { table: [2e11, 1.5e12, 8e12] },
    effects: {
      levels: [
        [add('wl.dspCycles', 200000), mul('wl.valuePerOp', 2.2), add('wl.memTraffic', 64 * KB), add('wl.tasks', 1), add('fw.flashKB', 256)],
        [add('wl.dspCycles', 600000), mul('wl.valuePerOp', 2.4), add('wl.memTraffic', 256 * KB), add('wl.tasks', 1), add('fw.flashKB', 512)],
        [add('wl.dspCycles', 2000000), mul('wl.valuePerOp', 3.0), mul('wl.bytesPerOp', 3), add('wl.memTraffic', 1 * MB), add('wl.tasks', 1), add('fw.flashKB', 1024)],
      ],
    },
    levelNames: ['Vibration Spectrum Analysis', 'Adaptive Beamforming', 'Radar Imaging'],
    desc: 'Heavy signal processing that turns raw waveforms into high-value insight.',
    tradeoff: 'Huge DSP load and memory traffic per operation.',
  },
  {
    id: 'dsp_coprocessor', name: 'DSP Coprocessor', category: 'acceleration', kind: 'infrastructure', era: 5,
    maxLevel: 2, requires: [{ id: 'hp_soc' }], research: 'r_dsp', cost: { table: [1.5e11, 1.5e12] },
    effects: {
      levels: [
        [set('acc.dsp', 1), set('acc.dspRate', 2e12), set('acc.dspmW', 800)],
        [mul('acc.dspRate', 2), mul('acc.dspmW', 1.8)],
      ],
    },
    levelNames: ['DSP Core', 'Dual DSP Cores'],
    desc: 'A dedicated signal processor takes all DSP-class work off the CPU.',
    tradeoff: 'Becomes its own bottleneck (Accelerator) and draws power.',
  },
  {
    id: 'fpga_fabric', name: 'FPGA Accelerator', category: 'acceleration', kind: 'infrastructure', era: 5,
    maxLevel: 1, requires: [{ id: 'dsp_coprocessor' }], research: 'r_fpga', cost: { table: [4e12] },
    effects: { levels: [[mul('acc.dspRate', 6), add('acc.dspmW', 2500)]] },
    desc: 'Signal chains are synthesised into reconfigurable logic: massively parallel pipelines.',
    tradeoff: 'Expensive and power hungry.',
  },
  {
    id: 'ddr_memory', name: 'DDR Memory', category: 'memory', kind: 'infrastructure', era: 5,
    maxLevel: 2, requires: [{ id: 'hp_soc' }], research: 'r_ddr', cost: { table: [2e11, 2e12] },
    effects: {
      levels: [
        [set('mem.bwMBps', 12800), add('mem.extSramKB', 1048576), add('pwr.extramW', 1500)],
        [set('mem.bwMBps', 51200), add('pwr.extramW', 500)],
      ],
    },
    levelNames: ['DDR4 (12.8 GB/s)', 'LPDDR5 (51.2 GB/s)'],
    desc: 'Gigabytes of external memory with a wide, fast interface.',
    tradeoff: 'Memory chips and their PHY draw significant power.',
  },
  {
    id: 'cache_hierarchy', name: 'Multi-level Cache', category: 'memory', kind: 'infrastructure', era: 5,
    maxLevel: 1, requires: [{ id: 'hp_soc' }], research: 'r_ddr', cost: { table: [3e11] },
    effects: { levels: [[mul('mem.trafficMult', 0.5), mul('mcu.archFactor', 0.9)]] },
    desc: 'Shared L2/L3 caches keep working sets on chip.',
  },
  {
    id: 'memory_compression', name: 'Memory Compression', category: 'memory', kind: 'infrastructure', era: 5,
    maxLevel: 1, firmware: true, requires: [{ id: 'hp_soc' }], research: 'r_ddr', cost: { table: [8e11] },
    effects: { levels: [[mul('mem.trafficMult', 0.7), add('wl.computeCycles', 5000)]] },
    desc: 'Compresses data structures in memory: fewer bytes cross the memory bus.',
    tradeoff: 'Compression costs CPU cycles.',
  },
  {
    id: 'mmu_protection', name: 'Memory Management Unit', category: 'reliability', kind: 'infrastructure', era: 5,
    maxLevel: 1, firmware: true, requires: [{ id: 'hp_soc' }], cost: { table: [4e11] },
    effects: { levels: [[mul('rel.faultMult', 0.8), add('cpu.overheadFrac', 0.005)]] },
    desc: 'Isolates tasks in protected address spaces: a bug in one cannot corrupt another.',
    tradeoff: 'Address translation costs a little CPU time.',
  },
  {
    id: 'hs_interconnect', name: 'High-speed Interconnect', category: 'communication', kind: 'infrastructure', era: 5,
    maxLevel: 1, requires: [{ id: 'hp_soc' }, { id: 'ethernet' }], research: 'r_interconnect', cost: { table: [1e12] },
    effects: { levels: [[set('net.mbps', 10000), set('net.eff', 0.9), add('pwr.linkmW', 500)]] },
    desc: 'A 10 Gbit/s time-sensitive network backbone.',
  },
  {
    id: 'advanced_heat_sink', name: 'Advanced Heat Sink', category: 'cooling', kind: 'infrastructure', era: 5,
    maxLevel: 1, requires: [{ id: 'hp_soc' }], research: 'r_cooling', cost: { table: [3e11] },
    effects: { levels: [[mul('th.rth', 0.3)]] },
    desc: 'Heat pipes and a vapour chamber spread heat across a large fin stack.',
  },
  {
    id: 'liquid_cooling', name: 'Liquid Cooling', category: 'cooling', kind: 'infrastructure', era: 5,
    maxLevel: 1, requires: [{ id: 'advanced_heat_sink' }], research: 'r_cooling', cost: { table: [1.5e12] },
    effects: { levels: [[mul('th.rth', 0.25), add('pwr.sharedmW', 2000)]] },
    desc: 'Cold plates and a pump carry heat away from every node.',
    tradeoff: 'The pump needs power.',
  },
  {
    id: 'power_gating', name: 'Power Gating', category: 'energy', kind: 'infrastructure', era: 5,
    maxLevel: 1, requires: [{ id: 'hp_soc' }], research: 'r_power_gating', cost: { table: [5e11] },
    effects: { levels: [[set('pwr.accelGating', 0.3), mul('pwr.sleepRatio', 0.5)]] },
    desc: 'Switches off idle accelerators and cores completely.',
  },
  {
    id: 'research_queue', name: 'Research Automation', category: 'automation', kind: 'automation', era: 5,
    maxLevel: 1, firmware: true, requires: [{ id: 'hp_soc' }], research: 'r_auto_research', cost: { table: [1e12] },
    effects: { levels: [[set('auto.research', 1)]] },
    desc: 'Starts the next affordable research automatically whenever a slot is free.',
  },

  // ===================================================================== ERA 6: INTELLIGENT SYSTEMS
  {
    id: 'npu', name: 'Neural Processing Unit', category: 'acceleration', kind: 'infrastructure', era: 6, teaser: true,
    maxLevel: 1, requires: [{ id: 'hp_soc' }], research: 'r_npu', cost: { table: [1e13] },
    effects: {
      levels: [[
        set('sys.era', 6), set('acc.npu', 1), set('acc.npuMacs', 2e12), set('acc.npumW', 3000),
        add('wl.nnMacs', 5e5), mul('wl.valuePerOp', 2.5), add('wl.tasks', 1), add('wl.memTraffic', 64 * KB), add('fw.flashKB', 4096),
      ]],
    },
    desc: 'A neural accelerator on every node runs its first model: anomaly detection on the sensor stream.',
    tradeoff: 'Model weights flood the memory bus; the NPU needs watts.',
  },
  {
    id: 'ai_models', name: 'Edge AI Models', category: 'workload', kind: 'production', era: 6,
    maxLevel: 3, requires: [{ id: 'npu' }], research: 'r_ai_apps', cost: { table: [2e13, 1.5e14, 1e15] },
    effects: {
      levels: [
        [add('wl.nnMacs', 2e6), mul('wl.valuePerOp', 2.2), add('wl.memTraffic', 128 * KB), add('wl.tasks', 1)],
        [add('wl.nnMacs', 1e7), mul('wl.valuePerOp', 2.5), add('wl.memTraffic', 512 * KB), add('wl.tasks', 1)],
        [add('wl.nnMacs', 1e8), mul('wl.valuePerOp', 3.5), add('wl.memTraffic', 2 * MB), add('wl.tasks', 1)],
      ],
    },
    levelNames: ['Pattern Recognition', 'Predictive Digital Twin', 'Sensor Foundation Model'],
    desc: 'Larger neural networks extract far more value from every sample.',
    tradeoff: 'Orders of magnitude more MACs and memory traffic.',
  },
  {
    id: 'vision_pipeline', name: 'Computer Vision', category: 'workload', kind: 'production', era: 6,
    maxLevel: 2, requires: [{ id: 'npu' }], research: 'r_vision', cost: { table: [2e14, 8e14] },
    effects: {
      levels: [
        [mul('wl.bytesPerOp', 4), mul('wl.valuePerOp', 3), add('wl.nnMacs', 2e7), add('wl.memTraffic', 256 * KB), add('wl.tasks', 1)],
        [add('wl.nnMacs', 1e8), mul('wl.valuePerOp', 2.5), add('wl.memTraffic', 1 * MB), add('wl.tasks', 1)],
      ],
    },
    levelNames: ['Camera Sensor Fusion', 'Object Detection & Tracking'],
    desc: 'Cameras join the sensor stream; networks understand the scene.',
    tradeoff: 'Image data is heavy on the network and the memory bus.',
  },
  {
    id: 'npu_scaling', name: 'NPU Scaling', category: 'acceleration', kind: 'infrastructure', era: 6,
    maxLevel: 5, requires: [{ id: 'npu' }], cost: { base: 4e13, growth: 3 },
    effects: { perLevel: [mul('acc.npuMacs', 2), mul('acc.npumW', 1.5)] },
    levelNames: ['4 TOPS', '8 TOPS', '16 TOPS', '32 TOPS', '64 TOPS'],
    desc: 'More neural compute tiles per node.',
    tradeoff: 'Each doubling costs 50 % more NPU power.',
  },
  {
    id: 'quantization', name: 'INT8 Quantization', category: 'acceleration', kind: 'infrastructure', era: 6,
    maxLevel: 1, firmware: true, requires: [{ id: 'npu' }], research: 'r_quantization', cost: { table: [5e13] },
    effects: { levels: [[mul('acc.npuMacs', 2), mul('mem.trafficMult', 0.5), mul('wl.valuePerOp', 0.97)]] },
    desc: '8-bit integer weights: twice the NPU throughput and half the memory traffic.',
    tradeoff: 'Slightly lower model accuracy (-3 % value per operation).',
  },
  {
    id: 'pruning', name: 'Model Pruning', category: 'acceleration', kind: 'infrastructure', era: 6,
    maxLevel: 1, firmware: true, requires: [{ id: 'npu' }], research: 'r_quantization', cost: { table: [4e14] },
    effects: { levels: [[mul('wl.nnMacs', 0.6), mul('wl.valuePerOp', 0.98)]] },
    desc: 'Removes weights that barely matter: 40 % fewer MACs.',
    tradeoff: 'Slightly lower model accuracy (-2 % value per operation).',
  },
  {
    id: 'hbm_memory', name: 'HBM Stacked Memory', category: 'memory', kind: 'infrastructure', era: 6,
    maxLevel: 1, requires: [{ id: 'npu' }], research: 'r_hbm', cost: { table: [3e14] },
    effects: { levels: [[set('mem.bwMBps', 400000), add('pwr.extramW', 3000)]] },
    desc: 'Memory dies stacked next to the processor: hundreds of GB/s.',
    tradeoff: 'Power hungry.',
  },
  {
    id: 'heterogeneous_computing', name: 'Heterogeneous Scheduler', category: 'firmware', kind: 'infrastructure', era: 6,
    maxLevel: 1, firmware: true, requires: [{ id: 'npu' }], research: 'r_heterogeneous', cost: { table: [8e14] },
    effects: { levels: [[mul('par.sync', 0.5), mul('rel.deadlineMult', 0.5), mul('wl.computeCycles', 0.8)]] },
    desc: 'Every task runs on the engine that suits it best: CPU, DSP, FPGA or NPU.',
  },
  {
    id: 'self_healing', name: 'Self-healing Firmware', category: 'reliability', kind: 'infrastructure', era: 6,
    maxLevel: 1, firmware: true, requires: [{ id: 'npu' }], cost: { table: [5e14] },
    effects: { levels: [[mul('rel.faultMult', 0.3), add('rel.offlineEff', 0.1)]] },
    desc: 'Learns failure signatures and repairs state before faults spread.',
  },
  {
    id: 'autonomous_optimization', name: 'Autonomous Optimization', category: 'automation', kind: 'automation', era: 6,
    maxLevel: 1, firmware: true, requires: [{ id: 'npu' }], research: 'r_autonomy', cost: { table: [2e15] },
    effects: { levels: [[mul('pwr.voltPerClockLevel', 0.5), add('th.maxC', 5), set('rel.offlineEff', 1)]] },
    desc: 'The system tunes its own voltages, clocks and thermal limits. Runs at full efficiency while you are away.',
  },
  {
    id: 'custom_asic', name: 'Custom ASIC', category: 'acceleration', kind: 'infrastructure', era: 6, teaser: true,
    maxLevel: 1, requires: [{ id: 'npu' }], research: 'r_asic', cost: { table: [4e15] },
    effects: {
      levels: [[
        mul('acc.npuMacs', 8), mul('acc.npumW', 0.3), mul('acc.dspRate', 4), mul('mcu.nJPerCycle', 0.5),
        mul('wl.valuePerOp', 1.5), set('sys.complete', 1),
      ]],
    },
    desc: 'Your whole architecture, frozen into custom silicon. The final generation of this system.',
  },
];

export const UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(CATALOGUE.map((d) => [d.id, d]));
