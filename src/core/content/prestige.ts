// Prestige: "Next-Generation Architecture" (spec §24).
// The player rebuilds the same system on a new silicon generation and keeps engineering know-how
// as permanent perks bought with Architecture Points (AP).

import type { Mod } from '../sim/model.ts';

export const PRESTIGE_MIN_ERA = 4;               // available once the system is distributed
export const PRESTIGE_CREDIT_UNIT = 1e11;        // AP = floor((credits earned this generation / unit) ^ exponent)
export const PRESTIGE_EXPONENT = 0.25;

export function prestigePointsFor(totalCredits: number): number {
  if (!(totalCredits > 0)) return 0;
  return Math.floor((totalCredits / PRESTIGE_CREDIT_UNIT) ** PRESTIGE_EXPONENT);
}

export interface PerkDef {
  id: string;
  name: string;
  desc: string;
  maxLevel: number;
  cost: (level: number) => number;     // AP for level+1
  mods: (level: number) => Mod[];      // permanent stat modifiers at this level
  startLevels?: (level: number) => Record<string, number>;  // free upgrades at the start of a generation
  startCredits?: (level: number) => number;
  granted?: boolean;                   // earned in play (final mission), never bought with AP
}

const mul = (stat: string, v: number): Mod => ({ stat, op: 'mul', v });
const add = (stat: string, v: number): Mod => ({ stat, op: 'add', v });

export const PERKS: PerkDef[] = [
  {
    id: 'node_shrink', name: 'Process Node Shrink', maxLevel: 25,
    desc: 'Smaller transistors on every chip: +25 % income per level (multiplicative).',
    cost: (l) => l + 1, mods: (l) => (l > 0 ? [mul('econ.incomeMult', 1.25 ** l)] : []),
  },
  {
    id: 'design_reuse', name: 'Design Reuse', maxLevel: 10,
    desc: 'Proven building blocks: all upgrades cost 8 % less per level.',
    cost: (l) => 2 * (l + 1), mods: (l) => (l > 0 ? [mul('econ.costMult', 0.92 ** l)] : []),
  },
  {
    id: 'firmware_library', name: 'Firmware Library', maxLevel: 10,
    desc: 'Optimised routines from the last generation: 6 % fewer CPU cycles per operation per level.',
    cost: (l) => 2 * (l + 1), mods: (l) => (l > 0 ? [mul('wl.computeCycles', 0.94 ** l), mul('wl.dspCycles', 0.94 ** l)] : []),
  },
  {
    id: 'low_power', name: 'Low-power Design', maxLevel: 10,
    desc: 'Better standard cells: 8 % less energy per cycle per level.',
    cost: (l) => 2 * (l + 1), mods: (l) => (l > 0 ? [mul('mcu.nJPerCycle', 0.92 ** l)] : []),
  },
  {
    id: 'rnd_method', name: 'R&D Methodology', maxLevel: 8,
    desc: 'Research finishes 25 % faster per level.',
    cost: (l) => 2 * (l + 1), mods: (l) => (l > 0 ? [mul('rnd.speed', 1.25 ** l)] : []),
  },
  {
    id: 'reliability_eng', name: 'Reliability Engineering', maxLevel: 5,
    desc: '+10 % offline efficiency per level.',
    cost: (l) => 3 * (l + 1), mods: (l) => (l > 0 ? [add('rel.offlineEff', 0.1 * l)] : []),
  },
  {
    id: 'hands_on', name: 'Hands-on Debugging', maxLevel: 5,
    desc: 'Manual operations are worth 2x more per level.',
    cost: (l) => l + 1, mods: (l) => (l > 0 ? [mul('econ.clickMult', 2 ** l)] : []),
  },
  {
    id: 'seed_funding', name: 'Seed Funding', maxLevel: 4,
    desc: 'Start each generation with credits: 1K, 100K, 10M, 1B.',
    cost: (l) => 3 * (l + 1), mods: () => [],
    startCredits: (l) => (l > 0 ? 10 ** (1 + 2 * l) : 0),
  },
  {
    id: 'reference_design', name: 'Reference Design', maxLevel: 3,
    desc: 'Start with proven firmware: L1 interrupts + state machine, L2 + watchdog and DMA-ready 32-bit MCU, L3 + RTOS.',
    cost: (l) => 5 * (l + 1), mods: () => [],
    startLevels: (l) => ({
      ...(l >= 1 ? { interrupt_firmware: 1, state_machine: 1 } : {}),
      ...(l >= 2 ? { watchdog_timer: 1, mcu_32bit: 1, dma_controller: 1 } : {}),
      ...(l >= 3 ? { rtos: 1 } : {}),
    }),
  },
  {
    id: 'flight_heritage', name: 'Flight Heritage', maxLevel: 5, granted: true,
    desc: 'Earned by surviving the final mission: +10 % income and 10 % fewer faults per level. Each level also makes the next storm stronger.',
    cost: () => Infinity, mods: (l) => (l > 0 ? [mul('econ.incomeMult', 1.1 ** l), mul('rel.faultMult', 0.9 ** l)] : []),
  },
];

export const PERK_BY_ID: Record<string, PerkDef> = Object.fromEntries(PERKS.map((p) => [p.id, p]));

export function perkMods(perks: Record<string, number>): Mod[] {
  const out: Mod[] = [];
  for (const p of PERKS) {
    const l = perks[p.id] ?? 0;
    if (l > 0) out.push(...p.mods(l));
  }
  return out;
}
