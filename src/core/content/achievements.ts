// Achievements (spec §23). They are progress markers and unlock cosmetic board colours;
// they give no economic bonus, so they cannot distort the balance.

import type { Snapshot, Stats } from '../sim/model.ts';
import type { GameState } from '../game/state.ts';
import { MAX_STARS, MINIS, starTotal } from './minigames.ts';
import { RESEARCH } from './research.ts';

export interface AchievementDef {
  id: string;
  name: string;
  desc: string;
  check: (s: GameState, snap: Snapshot, stats: Stats) => boolean;
}

const lv = (s: GameState, id: string) => s.levels[id] ?? 0;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'hello_world', name: 'Hello World', desc: 'Complete the first successful operation.', check: (s) => s.allTimeOps >= 1 },
  { id: 'first_upgrade', name: 'First Upgrade', desc: 'Install your first upgrade.', check: (s) => s.stats.purchases >= 1 },
  { id: 'hands_on', name: 'Hands-on Engineer', desc: 'Trigger 500 manual operations.', check: (s) => s.allTime.clicks >= 500 },
  { id: 'interrupt_master', name: 'Interrupt Master', desc: 'Switch to interrupt-driven firmware.', check: (s) => lv(s, 'interrupt_firmware') > 0 },
  { id: 'bare_metal_survivor', name: 'Bare Metal Survivor', desc: 'Earn 500 credits/s on the 8-bit MCU.', check: (_s, snap) => snap.era === 1 && snap.income >= 500 },
  { id: 'full_pipeline', name: 'Full Pipeline', desc: 'Run all seven processing stages.', check: (s) => lv(s, 'processing_task') >= 7 },
  { id: 'thirty_two', name: 'Thirty-two Bits', desc: 'Reach Era 2: Advanced Microcontroller.', check: (_s, snap) => snap.era >= 2 },
  { id: 'direct_memory_access', name: 'Direct Memory Access', desc: 'Install a DMA controller.', check: (s) => lv(s, 'dma_controller') > 0 },
  { id: 'no_more_polling', name: 'No More Polling', desc: 'Interrupts, DMA and sleep modes: the CPU never busy-waits.', check: (s) => lv(s, 'interrupt_firmware') > 0 && lv(s, 'dma_controller') > 0 && lv(s, 'power_management') > 0 },
  { id: 'million_ops', name: 'Million Operations', desc: 'Process one million operations.', check: (s) => s.allTimeOps >= 1e6 },
  { id: 'real_time_ready', name: 'Real-time Ready', desc: 'Boot an RTOS (Era 3).', check: (s) => lv(s, 'rtos') > 0 },
  { id: 'cold_as_silicon', name: 'Cold as Silicon', desc: 'Process 10,000 operations/s at 45 °C or less.', check: (_s, snap) => snap.throughput >= 1e4 && snap.tempC <= 45 },
  { id: 'energy_efficient', name: 'Energy Efficient', desc: 'Process 1,000 operations/s at 20 µJ per operation or less.', check: (_s, snap) => snap.throughput >= 1000 && (snap.powermW * 1000) / snap.throughput <= 20 },
  { id: 'deadline_perfect', name: 'Deadline Perfect', desc: 'Run 12+ tasks at 90 % CPU pressure with under 0.5 % deadline misses.', check: (_s, snap, st) => st['wl.tasks'] >= 12 && snap.cpuPressure >= 0.9 && snap.missRate < 0.005 },
  { id: 'parallel_world', name: 'Parallel World', desc: 'Run on more than one core.', check: (_s, snap) => snap.cores * snap.nodes >= 2 },
  { id: 'bottleneck_hunter', name: 'Bottleneck Hunter', desc: 'Solve 100 bottlenecks.', check: (s) => s.stats.bottlenecksSolved >= 100 },
  { id: 'researcher', name: 'Researcher', desc: 'Complete 10 research projects.', check: (s) => s.research.done.length >= 10 },
  { id: 'distributed', name: 'Many Hands', desc: 'Reach Era 4: a distributed system.', check: (_s, snap) => snap.era >= 4 },
  { id: 'billion_ops', name: 'Billion Operations', desc: 'Process one billion operations.', check: (s) => s.allTimeOps >= 1e9 },
  { id: 'firefighter', name: 'Firefighter', desc: 'Fix 25 system events by hand.', check: (s) => s.stats.eventsFixed >= 25 },
  { id: 'three_nines', name: 'Three Nines', desc: 'Reach 99.9 % reliability with 4+ nodes.', check: (_s, snap) => snap.nodes >= 4 && snap.reliability >= 0.999 },
  { id: 'automation', name: 'Hands Off', desc: 'Install an auto-buyer.', check: (s) => lv(s, 'auto_buyer_prod') > 0 || lv(s, 'auto_buyer_infra') > 0 },
  { id: 'network_effect', name: 'Network Effect', desc: 'Connect eight controller nodes.', check: (_s, snap) => snap.nodes >= 8 },
  { id: 'high_performance', name: 'High Performance', desc: 'Reach Era 5: high-performance computing.', check: (_s, snap) => snap.era >= 5 },
  { id: 'gigahertz', name: 'Gigahertz', desc: 'Run the cores at 1 GHz or more.', check: (_s, snap) => snap.fEffMHz >= 1000 },
  { id: 'heterogeneous', name: 'Right Tool for the Job', desc: 'Run a DSP coprocessor and an NPU together.', check: (_s, _snap, st) => st['acc.dsp'] >= 1 && st['acc.npu'] >= 1 },
  { id: 'silicon_intelligence', name: 'Silicon Intelligence', desc: 'Install the first edge-AI accelerator (Era 6).', check: (s) => lv(s, 'npu') > 0 },
  { id: 'trillion_ops', name: 'Trillion Operations', desc: 'Process one trillion operations.', check: (s) => s.allTimeOps >= 1e12 },
  { id: 'uptime_legend', name: 'Uptime Legend', desc: 'Run 4 game hours in Era 3+ without a watchdog reset.', check: (s, snap) => snap.era >= 3 && s.stats.sinceOutage >= 4 * 3600 },
  { id: 'big_numbers', name: 'Big Numbers', desc: 'Earn one trillion credits per second.', check: (_s, snap) => snap.income >= 1e12 },
  { id: 'custom_silicon', name: 'Custom Silicon', desc: 'Tape out your own ASIC: the system is complete.', check: (s) => lv(s, 'custom_asic') > 0 },
  { id: 'next_generation', name: 'Next Generation', desc: 'Rebuild the system on a new silicon generation.', check: (s) => s.prestige.generation >= 2 },
  { id: 'scholar', name: 'Scholar', desc: 'Complete every research project.', check: (s) => s.research.done.length >= RESEARCH.length },
  // ---- the final mission ----
  { id: 'first_light', name: 'First Light', desc: 'Launch the probe.', check: (s) => (s.mission?.launches ?? 0) >= 1 },
  { id: 'carrington_survivor', name: 'Carrington Survivor', desc: 'Bring the probe through the solar storm.', check: (s) => s.mission?.phase === 'done' },
  { id: 'autonomous_flight', name: 'Autonomous Flight', desc: 'Survive the storm without sending a single command by hand.', check: (s) => s.mission?.phase === 'done' && s.mission.manual === 0 },
  { id: 'zero_downtime', name: 'Zero Downtime', desc: 'Survive the storm without a single processor hang.', check: (s) => s.mission?.phase === 'done' && s.mission.sefi === 0 },
  { id: 'rad_hard', name: 'Rad-hard', desc: 'Finish the final mission with grade S.', check: (s) => s.mission?.phase === 'done' && (s.mission.grade === 'S' || s.mission.grade === 'S+') },
  { id: 'mission_control', name: 'Mission Control', desc: 'Earn a star in every Mission Control task of one flight.', check: (s) => MINIS.every((d) => (s.mission?.stars[d.id] ?? 0) >= 1) },
  { id: 'flight_director', name: 'Flight Director', desc: 'Earn all the Mission Control stars in one flight.', check: (s) => starTotal(s.mission?.stars ?? {}) >= MAX_STARS },
  { id: 'beyond_flawless', name: 'Beyond Flawless', desc: 'Finish the final mission with grade S+.', check: (s) => s.mission?.phase === 'done' && s.mission.grade === 'S+' },
  { id: 'lean_machine', name: 'Lean Machine', desc: 'Survive the storm on the baseline 45 W RTG.', check: (s) => s.mission?.phase === 'done' && (s.mission.levels.rtg ?? 0) === 0 },
  { id: 'solar_maximum', name: 'Solar Maximum', desc: 'Reach Flight Heritage 5.', check: (s) => (s.prestige.perks.flight_heritage ?? 0) >= 5 },
];

export const ACHIEVEMENT_BY_ID: Record<string, AchievementDef> = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

/** Solder-mask colours unlocked by achievement count (cosmetic only). */
export const BOARD_COLORS: { id: string; name: string; need: number }[] = [
  { id: 'green', name: 'Classic Green', need: 0 },
  { id: 'blue', name: 'Blue', need: 5 },
  { id: 'black', name: 'Matte Black', need: 10 },
  { id: 'red', name: 'Red', need: 15 },
  { id: 'purple', name: 'Purple', need: 20 },
  { id: 'white', name: 'White', need: 25 },
  { id: 'gold', name: 'Gold Edition', need: 30 },
];
