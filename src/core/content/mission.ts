// Final Mission "Carrington" (docs/MISSION_CARRINGTON.md): the finished system flies on a deep-space probe and
// has to survive a Carrington-class solar storm. This file is data only; src/core/game/mission.ts runs it.
//
// The probe is evaluated by the same stat pipeline as the ground system, with a second set of levels:
// the ground levels (scaled down by the flight configuration), the space environment and the mission upgrades.
// Mission upgrades therefore never touch the ground economy.

import type { Mod, UpgradeDef } from '../sim/model.ts';
import { EVENT_BY_ID, type EventCtx, type EventDef } from './events.ts';

const set = (stat: string, v: number): Mod => ({ stat, op: 'set', v });
const add = (stat: string, v: number): Mod => ({ stat, op: 'add', v });
const mul = (stat: string, v: number): Mod => ({ stat, op: 'mul', v });
const Qa = 1e15;

// ---------------------------------------------------------------------------
// Timing and rules (game seconds; the storm always plays at x1)
// ---------------------------------------------------------------------------
export const MISSION_ERA = 7;
export const CRUISE_S = 180;               // launch -> storm
export const STORM_S = 720;                // the boss: 12 minutes
export const SAFE_S = 30;                  // safe-mode recovery window
export const EVENT_ROLL_S = 10;            // storm events are rolled every 10 s (ground: 30 s)
export const MAX_FLIGHT_EVENTS = 3;        // ground: 2
export const INTEGRITY_MAX = 100;
export const INTEGRITY_REGEN = 0.3;        // per second while no storm event is active
/** Peak exposure at which the preparation panel calls the radiation low, moderate, high, very high. */
export const EXPOSURE_LEVELS = [0.02, 0.04, 0.07, 0.11];
export const GOAL_SHARE = 0.2;             // mission goal: 20 % of the ground system's successful ops/s
export const OTA_REBOOT_S = 3;             // a firmware patch reboots the probe
export const SPARE_COST_SHARE = 0.1;       // a spare probe costs 10 % of what the mission upgrades cost
export const BURN_DAMAGE = 15;             // a latch-up nobody cleared destroys its node (for this mission)
export const FAILOVER_DAMAGE = 5;          // ...unless a redundant controller takes over
export const SSR_DRAIN = 0.5;              // stored data is sent at up to +50 % of the live rate
export const RETRY_EASING = 0.15;          // every safe mode weakens the storm by 15 %...
export const RETRY_EASING_MAX = 0.45;      // ...down to 55 %
export const HERITAGE_STORM_STEP = 0.25;   // solar cycle: every Flight Heritage level strengthens the storm
export const AUTO_FIX_FDIR = 2;            // seconds until FDIR clears a storm event onboard
export const AUTO_FIX_LATCHUP = 2;         // latch-up protection power-cycles a latched node
export const AUTO_FIX_RECOVERY = 5;        // Automatic Fault Recovery (same as on the ground)
/** Particle hits on the probe per storm second at flux 1, per square root of the flown nodes (a bigger target).
 *  Hits are counted, not rolled: the protection layers stop shares of them (see layerShares in game/mission.ts). */
export const HIT_RATE = 2;
/** Below this share of its nominal clock the probe reports that it is overheating. */
export const HOT_CLOCK_SHARE = 0.9;

/** Science returned as a share of the same probe in calm space. Every safe mode also costs one grade step. */
export type Grade = 'S+' | 'S' | 'A' | 'B' | 'C';     // S+: an S with the stars of Mission Control (content/minigames.ts)
export const GRADES: { grade: Grade; min: number }[] = [
  { grade: 'S', min: 0.9 },
  { grade: 'A', min: 0.75 },
  { grade: 'B', min: 0.55 },
  { grade: 'C', min: 0 },
];
export const AP_BONUS: Record<Grade, number> = { 'S+': 10, S: 8, A: 5, B: 3, C: 2 };

/** Ground upgrades whose flight level the player may lower (never raise) before launch. */
export const CONFIGURABLE = ['node_expansion', 'multi_core', 'dsp_coprocessor', 'fpga_fabric', 'npu_scaling', 'sensor_expansion'] as const;

// ---------------------------------------------------------------------------
// Space environment: applied to every flight evaluation, after the ground catalogue (its 'set's win)
// and before the mission upgrades (theirs win over it).
// ---------------------------------------------------------------------------
export const SPACE_ENV: UpgradeDef = {
  id: 'space_env', name: 'Deep space', category: 'energy', kind: 'infrastructure', era: MISSION_ERA,
  maxLevel: 1, cost: { table: [0] },
  effects: {
    levels: [[
      set('pwr.supplymW', 45000),          // baseline RTG: the 500 W ground supply does not fly
      set('th.ambientC', -20),             // radiators see cold space
      mul('th.rth', 2.5),                  // no air: radiation only
      set('link.uartBaud', 0), set('link.spiMbps', 0), set('net.mbps', 0),
      set('link.dsMBps', 10),              // X-band downlink
    ]],
  },
  desc: 'Vacuum, radiation, a small RTG and a long way home.',
};

// ---------------------------------------------------------------------------
// Mission upgrades (Era 7). Only the probe has them. Firmware ones can still be sent after launch (OTA).
// ---------------------------------------------------------------------------
export const MISSION_UPGRADES: UpgradeDef[] = [
  {
    id: 'rtg', name: 'RTG Power Source', category: 'energy', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 3, cost: { table: [2 * Qa, 5 * Qa, 12 * Qa] },
    effects: { levels: [[set('pwr.supplymW', 70000)], [set('pwr.supplymW', 100000)], [set('pwr.supplymW', 130000)]] },
    levelNames: ['70 W MMRTG', '100 W Dual MMRTG', '130 W Next-gen RTG'],
    desc: 'Plutonium decay heat turned into electricity. The probe\'s whole power budget.',
  },
  {
    id: 'rad_hard_process', name: 'Radiation-hardened Process', category: 'reliability', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 1, research: 'r_radiation', cost: { table: [8 * Qa] },
    effects: { levels: [[mul('rel.stormMult', 0.35), mul('rel.latchMult', 0.3), mul('mcu.nJPerCycle', 1.4), mul('mcu.baseClockMHz', 0.75)]] },
    desc: 'Re-spins the ASIC on a radiation-hardened process: far fewer upsets, almost no latch-ups.',
    tradeoff: 'Rad-hard silicon is slower (-25 % clock) and needs 40 % more energy per cycle.',
  },
  {
    id: 'tmr', name: 'Triple Modular Redundancy', category: 'reliability', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 2, research: 'r_radiation', cost: { table: [4 * Qa, 10 * Qa] },
    effects: {
      levels: [
        [mul('rel.stormMult', 0.5), mul('wl.computeCycles', 1.4)],
        [mul('rel.stormMult', 0.25), mul('wl.computeCycles', 2.2), mul('pwr.boardmW', 1.3)],
      ],
    },
    levelNames: ['Selective TMR', 'Full TMR'],
    desc: 'Computes critical results three times and votes. A single upset is outvoted.',
    tradeoff: 'Every voted path costs CPU cycles; full TMR also triples logic power.',
  },
  {
    id: 'radiation_shielding', name: 'Radiation Shielding', category: 'reliability', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 3, research: 'r_radiation', cost: { table: [1.5 * Qa, 3 * Qa, 6 * Qa] },
    effects: { perLevel: [mul('env.shield', 0.8), mul('th.rth', 1.08)] },
    levelNames: ['Aluminium vault', 'Tantalum spot shields', 'Graded-Z shielding'],
    desc: 'Metal between the particles and the silicon: 20 % less flux per level.',
    tradeoff: 'Shielding also traps heat: +8 % thermal resistance per level.',
  },
  {
    id: 'latchup_protection', name: 'Latch-up Protection', category: 'reliability', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 1, research: 'r_radiation', cost: { table: [2.5 * Qa] },
    effects: { levels: [[set('auto.latchup', 1), mul('pwr.boardmW', 1.03)]] },
    desc: 'Current limiters watch every rail and power-cycle a latched node within 2 seconds, without waiting for Earth.',
    tradeoff: 'Sense resistors and switches cost 3 % board power.',
  },
  {
    id: 'memory_scrubbing', name: 'Memory Scrubbing', category: 'memory', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 1, firmware: true, research: 'r_fdir', cost: { table: [2 * Qa] },
    effects: { levels: [[mul('rel.scrub', 0.4), mul('mem.trafficMult', 1.1)]] },
    desc: 'Reads every memory word in the background and lets ECC repair it before a second flip makes it fatal.',
    tradeoff: '10 % more memory traffic.',
  },
  {
    id: 'deep_space_link', name: 'Deep Space Link', category: 'communication', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 3, research: 'r_deep_space_comms', cost: { table: [2.5 * Qa, 6 * Qa, 15 * Qa] },
    effects: { levels: [[set('link.dsMBps', 40)], [set('link.dsMBps', 100)], [set('link.dsMBps', 250)]] },
    levelNames: ['Ka-band high-gain antenna', 'High-power Ka-band', 'Optical (laser) terminal'],
    desc: 'A faster way home for the science data. The baseline X-band link is narrow.',
  },
  {
    id: 'onboard_compression', name: 'Onboard Compression', category: 'communication', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 1, firmware: true, research: 'r_deep_space_comms', cost: { table: [3 * Qa] },
    effects: { levels: [[mul('wl.bytesPerOp', 0.3), mul('wl.computeCycles', 1.08)]] },
    desc: 'Compresses results before they are sent: 70 % fewer bytes per operation.',
    tradeoff: '8 % more CPU cycles per operation.',
  },
  {
    id: 'ssr', name: 'Solid-state Recorder', category: 'memory', kind: 'infrastructure', era: MISSION_ERA,
    maxLevel: 1, research: 'r_deep_space_comms', cost: { table: [2.5 * Qa] },
    effects: { levels: [[set('mission.ssr', 1), add('pwr.sharedmW', 1000)]] },
    desc: 'Stores science data while the antenna cannot reach Earth and sends it later. Nothing is lost.',
    tradeoff: 'Draws 1 W.',
  },
  {
    id: 'fdir', name: 'FDIR', category: 'automation', kind: 'automation', era: MISSION_ERA,
    maxLevel: 1, firmware: true, research: 'r_fdir', cost: { table: [12 * Qa] },
    effects: { levels: [[set('auto.fdir', 1)]] },
    desc: 'Fault Detection, Isolation and Recovery: the probe clears every storm fault itself within 2 seconds. Light delay no longer matters.',
  },
];

export const MISSION_UPGRADE_BY_ID: Record<string, UpgradeDef> = Object.fromEntries(MISSION_UPGRADES.map((d) => [d.id, d]));

/** Encyclopedia entry explaining a mission upgrade (mission upgrades are not in the ground catalogue). */
export const MISSION_ENTRY: Record<string, string> = {
  rtg: 'rtg', rad_hard_process: 'rad_hard', tmr: 'tmr', radiation_shielding: 'single_event_effects',
  latchup_protection: 'single_event_effects', memory_scrubbing: 'scrubbing', deep_space_link: 'deep_space',
  onboard_compression: 'deep_space', ssr: 'deep_space', fdir: 'fdir',
};

// ---------------------------------------------------------------------------
// The storm: six phases on a fixed 12-minute timeline
// ---------------------------------------------------------------------------
export type WaveId = 'alert' | 'proton' | 'latchup' | 'attitude' | 'cme' | 'recovery';
export interface WaveDef {
  id: WaveId;
  start: number; end: number;          // storm seconds
  delay: number;                       // light delay of a command sent now (game seconds)
  flux: [number, number];              // flux at start and end (linear)
  ambient?: number;                    // added to the ambient temperature (safe attitude: radiators face the Sun)
  downlink?: number;                   // share of the downlink that reaches Earth (antenna pointed away)
  blackout?: boolean;                  // radio blackouts: 20 s of every 60 s
}

export const WAVES: WaveDef[] = [
  { id: 'alert', start: 0, end: 60, delay: 5, flux: [0, 0.2] },
  { id: 'proton', start: 60, end: 240, delay: 5, flux: [0.3, 0.7] },
  { id: 'latchup', start: 240, end: 390, delay: 15, flux: [0.6, 0.6] },
  { id: 'attitude', start: 390, end: 510, delay: 25, flux: [0.5, 0.5], ambient: 90, downlink: 0.3 },
  { id: 'cme', start: 510, end: 660, delay: 40, flux: [1, 1], blackout: true },
  { id: 'recovery', start: 660, end: 720, delay: 40, flux: [1, 0] },
];

/** The storm's set pieces: strikes that come at fixed storm seconds whatever the probe is made of. Hardening cannot
 *  prevent them; latch-up protection, Automatic Fault Recovery and FDIR decide whether Earth has to step in.
 *  The CME strike lands when the shock front drawn in the probe scene reaches the probe. A processor hang (SEFI) is
 *  never scripted, so the "Zero Downtime" achievement stays reachable. */
export interface StrikeDef { at: number; wave: WaveId; events: string[] }
export const STRIKES: StrikeDef[] = [
  { at: 100, wave: 'proton', events: ['seu'] },
  { at: 270, wave: 'latchup', events: ['sel'] },
  { at: 580, wave: 'cme', events: ['seu'] },
];

export function waveAt(stormT: number): number {
  const t = Math.floor(stormT + 1e-9);
  for (let i = WAVES.length - 1; i >= 0; i--) if (t >= WAVES[i].start) return i;
  return 0;
}

export interface Conditions {
  wave: number;           // -1 outside the storm
  flux: number;           // after the storm scale
  delay: number;          // light delay (s)
  ambientAdd: number;
  downlink: number;       // 0..1
  blackout: boolean;
  distance: number;       // link budget factor (1 at the start of the storm, 0.6 at its end)
}

export const CALM: Conditions = { wave: -1, flux: 0, delay: 0, ambientAdd: 0, downlink: 1, blackout: false, distance: 1 };
export const STORM_END_DISTANCE = 0.6;
export const CRUISE_DELAY: [number, number] = [1, 5];

/** Storm conditions are constant within each whole storm second, so time integration stays exact. */
export function stormConditions(stormT: number, scale: number): Conditions {
  const t = Math.min(STORM_S - 1, Math.max(0, Math.floor(stormT + 1e-9)));
  const i = waveAt(t);
  const w = WAVES[i];
  const k = (t - w.start) / Math.max(1, w.end - w.start);
  const flux = (w.flux[0] + (w.flux[1] - w.flux[0]) * k) * scale;
  const blackout = w.blackout === true && (t - w.start) % 60 >= 20 && (t - w.start) % 60 < 40;
  return {
    wave: i,
    flux,
    delay: w.delay,
    ambientAdd: w.ambient ?? 0,
    downlink: blackout ? 0 : w.downlink ?? 1,
    blackout,
    distance: 1 - (1 - STORM_END_DISTANCE) * (t / STORM_S),
  };
}

export function cruiseConditions(t: number): Conditions {
  const k = Math.min(1, Math.max(0, Math.floor(t + 1e-9) / CRUISE_S));
  return { ...CALM, delay: CRUISE_DELAY[0] + (CRUISE_DELAY[1] - CRUISE_DELAY[0]) * k };
}

// ---------------------------------------------------------------------------
// Flight events: the three single-event effects plus the ground events that the probe can also suffer.
// Hazards are expected occurrences per game minute. `damage` is Mission Integrity lost per second.
// ---------------------------------------------------------------------------
export interface FlightEventDef extends EventDef {
  damage: number;
  waves: number[];             // storm phases in which it can be rolled
  burns?: boolean;             // expiring unfixed destroys a node (latch-up)
}

const st = (c: EventCtx, k: string, d = 1) => c.stats[k] ?? d;
/** Radiation that reaches unhardened logic: flux x shielding x hardening x reliability x sqrt(nodes). */
export function exposure(c: EventCtx): number {
  return st(c, 'env.flux', 0) * st(c, 'env.shield') * st(c, 'rel.stormMult') * st(c, 'rel.faultMult') * Math.sqrt(c.snap.nodes);
}
const lv = (c: EventCtx, id: string) => c.levels[id] ?? 0;
const ALL = [1, 2, 3, 4, 5];

export const STORM_EVENTS: FlightEventDef[] = [
  {
    id: 'seu', name: 'Single Event Upset',
    hazard: (c) => 36 * exposure(c) * st(c, 'rel.scrub'),
    duration: () => 40,
    mods: [{ stat: 'rel.extraLoss', op: 'add', v: 0.08 }],
    damage: 0.4, waves: ALL,
    fix: 'Re-sync state',
    prevention: 'ECC, CRC, Memory Scrubbing, TMR, a rad-hard process or shielding.',
    desc: 'A proton flipped bits in memory and logic. Corrupted results are being sent home.',
  },
  {
    id: 'sel', name: 'Single Event Latch-up',
    hazard: (c) => 0.4 * st(c, 'env.flux', 0) * st(c, 'env.shield') * st(c, 'rel.latchMult') * Math.sqrt(c.snap.nodes),
    duration: () => 30,
    mods: [{ stat: 'pwr.sharedmW', op: 'add', v: 6000 }, { stat: 'rel.extraLoss', op: 'add', v: 0.05 }],
    damage: 1.0, waves: [2, 3, 4, 5], burns: true,
    fix: 'Power-cycle node',
    prevention: 'Latch-up Protection clears it in 2 s. A rad-hard process almost prevents it. Power margin absorbs the current.',
    desc: 'A heavy ion opened a parasitic path: a node draws 6 W and heats up. Unless it is power-cycled within 30 s, it burns out.',
  },
  {
    id: 'sefi', name: 'Single Event Functional Interrupt',
    hazard: (c) => 24 * exposure(c),
    duration: (c) => (lv(c, 'fault_recovery') > 0 ? 3 : lv(c, 'watchdog_timer') > 0 ? 8 : 30) * (st(c, 'auto.fdir', 0) >= 1 ? 0.5 : 1),
    mods: [{ stat: 'econ.outage', op: 'set', v: 1 }],
    damage: 1.5, waves: [4],
    fix: 'Hard reset',
    prevention: 'Watchdog Timer and Fault Recovery shorten the hang, FDIR halves it. Hardening makes it rarer.',
    desc: 'A control register was hit: the processor hangs. Nothing is processed until it is reset.',
  },
];

/** Ground events the probe can suffer too, with their Mission Integrity damage. Watchdog resets are covered by SEFI. */
const GROUND_DAMAGE: Record<string, number> = {
  buffer_overflow: 0.5, bus_congestion: 0.3, thermal_hotspot: 0.5, brownout: 0.8,
  memory_leak: 0.3, deadlock: 1.0, task_starvation: 0.4, data_corruption: 0.4,
};

// The ground events inherit from the original objects, so translated names and texts follow the language.
export const FLIGHT_EVENTS: FlightEventDef[] = [
  ...STORM_EVENTS,
  ...Object.entries(GROUND_DAMAGE).map(([id, damage]) => Object.assign(Object.create(EVENT_BY_ID[id]) as FlightEventDef, { damage, waves: ALL })),
];
export const FLIGHT_EVENT_BY_ID: Record<string, FlightEventDef> = Object.fromEntries(FLIGHT_EVENTS.map((e) => [e.id, e]));
