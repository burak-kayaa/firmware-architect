// System events (spec §21). Events are never purely random punishments:
//   * each one can only happen when the system state makes it plausible (hazard > 0),
//   * each one names the design decision that prevents it,
//   * each one is temporary and can be fixed by hand (or automatically, Era 4+),
//   * no event happens while the player is offline (no irreversible offline losses).
// Hazards are expected occurrences per game minute while the condition holds.

import type { Levels, Mod, Snapshot, Stats } from '../sim/model.ts';

export interface EventCtx { snap: Snapshot; stats: Stats; levels: Levels }

export interface EventDef {
  id: string;
  name: string;
  hazard: (c: EventCtx) => number;
  duration: (c: EventCtx) => number;    // game seconds if nobody fixes it
  mods: Mod[];                           // temporary modifiers while active
  fix: string;                           // label of the manual fix action
  prevention: string;                    // what reduces or prevents it
  desc: string;                          // what happened (short, educational)
}

const lv = (c: EventCtx, id: string) => c.levels[id] ?? 0;

export const EVENTS: EventDef[] = [
  {
    id: 'buffer_overflow', name: 'Buffer Overflow',
    hazard: (c) => (c.snap.binding === 'memory' ? 0.1 * (1 - lv(c, 'buffer_optimization') / 4) : 0),
    duration: () => 45,
    mods: [{ stat: 'rel.extraLoss', op: 'add', v: 0.08 }],
    fix: 'Flush buffers',
    prevention: 'More RAM (SRAM Expansion) or Buffer Optimization.',
    desc: 'Samples arrived faster than RAM could hold them. Some were dropped.',
  },
  {
    id: 'bus_congestion', name: 'Bus Congestion',
    hazard: (c) => (c.snap.binding === 'comms' && c.snap.busUtil > 0.95 ? 0.1 : 0),
    duration: () => 60,
    mods: [{ stat: 'link.mult', op: 'mul', v: 0.8 }],
    fix: 'Throttle telemetry',
    prevention: 'A faster link, Protocol Optimization or Communication Offloading.',
    desc: 'The link is saturated: retries and collisions eat 20 % of its bandwidth.',
  },
  {
    id: 'thermal_hotspot', name: 'Thermal Hotspot',
    hazard: (c) => (c.snap.limitReason === 'thermal' && c.snap.fEffMHz < 0.85 * c.snap.fNomMHz ? 0.12 : 0),
    duration: () => 60,
    mods: [{ stat: 'th.rth', op: 'mul', v: 1.15 }],
    fix: 'Cool down',
    prevention: 'Better cooling, or a lower clock with Dynamic Clock Scaling.',
    desc: 'A hotspot formed on the die. The thermal limiter cut the clock further.',
  },
  {
    id: 'brownout', name: 'Brownout Warning',
    hazard: (c) => (c.snap.powermW > 0.95 * c.snap.supplymW ? 0.08 : 0),
    duration: () => 60,
    mods: [{ stat: 'rel.extraLoss', op: 'add', v: 0.06 }],
    fix: 'Shed load',
    prevention: 'A stronger power supply or Power Management.',
    desc: 'The supply rail sagged under load. Some results were computed with corrupted inputs.',
  },
  {
    id: 'memory_leak', name: 'Memory Leak',
    hazard: (c) => (lv(c, 'rtos') > 0 && lv(c, 'memory_pool') === 0 ? 0.08 : 0),
    duration: () => 240,
    mods: [{ stat: 'mem.bufferMult', op: 'mul', v: 1.35 }],
    fix: 'Restart leaking task',
    prevention: 'Memory Pool Allocator (no malloc, no leaks).',
    desc: 'A task allocates memory and never frees it. Free RAM is shrinking.',
  },
  {
    id: 'deadlock', name: 'Deadlock',
    hazard: (c) => (lv(c, 'rtos') > 0 && lv(c, 'task_sync') === 0 && c.stats['wl.tasks'] >= 6 ? 0.06 : 0),
    duration: () => 120,
    mods: [{ stat: 'rel.extraLoss', op: 'add', v: 0.25 }],
    fix: 'Break deadlock',
    prevention: 'Task Synchronization (mutexes with a fixed lock order).',
    desc: 'Two tasks wait for each other forever. Their part of the pipeline has stopped.',
  },
  {
    id: 'task_starvation', name: 'Task Starvation',
    hazard: (c) => (lv(c, 'rtos') > 0 && lv(c, 'priority_scheduling') === 0 && c.stats['wl.tasks'] >= 8 && c.snap.cpuPressure > 0.9 ? 0.1 : 0),
    duration: () => 90,
    mods: [{ stat: 'rel.extraLoss', op: 'add', v: 0.1 }],
    fix: 'Rebalance priorities',
    prevention: 'Priority Scheduling.',
    desc: 'Busy tasks hog the CPU; a low-priority task never gets to run.',
  },
  {
    id: 'watchdog_reset', name: 'Watchdog Reset',
    hazard: (c) => (c.snap.faultRate > 0.01 ? Math.min(0.3, c.snap.faultRate * 3) : 0),
    duration: (c) => (lv(c, 'fault_recovery') > 0 ? 3 : lv(c, 'watchdog_timer') > 0 ? 8 : 30),
    mods: [{ stat: 'econ.outage', op: 'set', v: 1 }],
    fix: 'Restart now',
    prevention: 'Reliability upgrades lower the fault rate; Watchdog and Fault Recovery shorten the outage.',
    desc: 'A fault hung the system and the watchdog reset it. Nothing is processed until it reboots.',
  },
  {
    id: 'data_corruption', name: 'Data Corruption',
    hazard: (c) => (c.snap.nodes >= 2 && lv(c, 'crc') === 0 ? 0.08 : c.snap.faultRate > 0.02 ? 0.05 : 0),
    duration: () => 60,
    mods: [{ stat: 'rel.extraLoss', op: 'add', v: 0.1 }],
    fix: 'Re-sync data',
    prevention: 'CRC Error Detection and ECC Memory.',
    desc: 'Frames between nodes were corrupted and accepted as valid.',
  },
];

export const EVENT_BY_ID: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
export const EVENT_CHECK_INTERVAL = 30;      // game seconds between event rolls
export const MAX_ACTIVE_EVENTS = 2;
export const AUTO_FIX_AFTER = 5;             // game seconds with Automatic Fault Recovery
