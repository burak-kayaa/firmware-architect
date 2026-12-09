// Starting system and the dictionary of every simulation stat.
// Every stat an upgrade, perk or event touches MUST exist here (tests/content.test.ts enforces it).
//
// Starting point: 8-bit MCU on its internal 8 MHz RC oscillator, one analog sensor sampled at 10 Hz,
// blocking super-loop firmware, ASCII telemetry over UART @ 9600 baud, USB power, sealed enclosure.

import type { Stats } from '../sim/model.ts';

export const BASE: Stats = {
  'sys.era': 1,
  'sys.nodes': 1,               // controller nodes (Era 4: distributed system)
  'sys.complete': 0,            // set by the final upgrade
  // ---- platform: 8-bit MCU (AVR-class) ----
  'mcu.baseClockMHz': 8,
  'mcu.clockTrack': 8,          // which clock upgrade drives the clock (8 = 8-bit, 32 = MCU PLL, 64 = SoC)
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
  'mcu.clock32Max': 10,          // PLL steps the 32-bit core supports
  'clock.level8': 0,
  'clock.level32': 0,
  'clock.level64': 0,
  // ---- workload: "sensor telemetry" stream ----
  'wl.sensors': 1,              // per node
  'wl.sampleHz': 10,
  'wl.valuePerOp': 0.1,
  'wl.computeCycles': 4000,     // general-purpose work per op (8-bit reference cycles)
  'wl.dspCycles': 0,            // signal-processing work per op (can move to a DSP)
  'wl.nnMacs': 0,               // neural-network multiply-accumulates per op (can move to an NPU)
  'wl.bytesPerOp': 12,          // e.g. "S1:+023.45\r\n"
  'wl.ramPerOps': 3,            // buffer bytes per (op/s): Little's law, rate x residence time
  'wl.memTraffic': 64,          // bytes moved through main memory per op
  'wl.tasks': 2,                // sampling + telemetry
  // ---- firmware & CPU ----
  'fw.blocking': 1,             // super loop busy-waits on ADC and UART
  'fw.waitScale': 1,
  'cpu.cores': 1,               // per node
  'cpu.sensorWaitMs': 0.25,
  'cpu.isrPerSample': 800,
  'cpu.sampleIsrMult': 1,
  'cpu.isrPerByte': 60,
  'cpu.dma': 0,
  'cpu.dmaSetupPerOp': 80,
  'cpu.copyPerByte': 8,
  'cpu.copyMult': 1,
  'cpu.compilerMult': 1,
  'cpu.fpuMult': 1,
  'cpu.dspMult': 1,             // SIMD/DSP instructions shrink DSP-class work on the CPU
  'cpu.cyclesPerMac': 4,        // CPU cycles per NN multiply-accumulate (no NPU)
  'cpu.overheadFrac': 0,
  'sched.k': 0.06,              // super-loop jitter per extra task
  'par.sync': 0.05,             // coordination cost per extra parallel unit (cores x nodes)
  // ---- memory ----
  'mem.extSramKB': 0,
  'mem.staticB': 700,
  'mem.bufferMult': 1,
  'mem.flashExtKB': 0,
  'mem.bwMBps': 8,              // main-memory bandwidth per node
  'mem.trafficMult': 1,
  'fw.flashKB': 18,             // runtime + float printf support
  'fw.flashMult': 1,
  // ---- communication ----
  'link.uartBaud': 9600,
  'link.spiMbps': 0,
  'link.mult': 1,               // temporary event modifier
  'link.dsMBps': 0,             // deep-space downlink, MB/s (final mission only)
  'net.mbps': 0,                // fieldbus / network line rate
  'net.eff': 0.5,               // payload share of the line rate
  'net.overhead': 0.1,          // extra coordination bytes per op per additional node
  // ---- accelerators ----
  'acc.dsp': 0,
  'acc.dspRate': 0,             // CPU-equivalent DSP cycles/s per node
  'acc.dspmW': 0,
  'acc.npu': 0,
  'acc.npuMacs': 0,             // MAC/s per node
  'acc.npumW': 0,
  // ---- power ----
  'pwr.supplymW': 250,
  'pwr.boardmW': 25,
  'pwr.sensormW': 4,
  'pwr.linkmW': 10,
  'pwr.extramW': 0,
  'pwr.sharedmW': 0,
  'pwr.voltPerClockLevel': 0.06,
  'pwr.sleep': 0,
  'pwr.sleepRatio': 0.15,
  'pwr.accelGating': 1,         // idle share of accelerator power (1 = no power gating)
  // ---- thermal (sealed enclosure: high thermal resistance) ----
  'th.ambientC': 25,
  'th.maxC': 85,
  'th.rth': 150,                // degC per W, per node
  // ---- reliability ----
  'rel.offlineEff': 0.5,
  'rel.deadlineBase': 0,        // deadline-miss rate per extra task at full CPU pressure (Era 3+)
  'rel.deadlineMult': 1,
  'rel.faultBase': 0,           // fault rate (bit flips, corrupted frames, resets)
  'rel.faultMult': 1,
  'rel.extraLoss': 0,           // temporary event modifier
  // ---- space environment (final mission; neutral on the ground) ----
  'env.flux': 0,                // solar particle flux, 0 = none (ground), 1 = storm peak
  'env.shield': 1,              // share of the flux that reaches the silicon
  'rel.stormFault': 0.3,        // fault rate per unit of flux reaching unhardened silicon
  'rel.stormMult': 1,           // radiation hardening (rad-hard process, TMR)
  'rel.latchMult': 1,           // latch-up susceptibility
  'rel.scrub': 1,               // single-event-upset rate in memory (scrubbing lowers it)
  'mission.ssr': 0,             // solid-state recorder: data survives downlink outages
  // ---- economy / meta ----
  'econ.incomeMult': 1,
  'econ.outage': 0,             // 1 = system down (watchdog reset event)
  'econ.clickMult': 1,
  'econ.costMult': 1,            // prestige perk: cheaper upgrades
  // ---- automation & research ----
  'auto.advisor': 0,
  'auto.buyProd': 0,
  'auto.buyInfra': 0,
  'auto.faultRecovery': 0,
  'auto.fdir': 0,               // onboard fault detection, isolation and recovery (final mission)
  'auto.latchup': 0,            // latch-up protection power-cycles a latched node by itself
  'auto.research': 0,
  'rnd.slots': 1,
  'rnd.speed': 1,
};
