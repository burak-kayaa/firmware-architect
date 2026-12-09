// Research tree (spec §19). A research node costs credits up front, then takes game time.
// Completing it unlocks the upgrades whose `research` field names it.
// Research starts in Era 2 (the RTOS needs kernel theory); Era 1 has no research on purpose.

import type { Req } from '../sim/model.ts';

export type Branch = 'computing' | 'firmware' | 'memory' | 'communication' | 'energy' | 'reliability' | 'intelligence' | 'automation';

export interface ResearchDef {
  id: string;
  name: string;
  branch: Branch;
  era: number;              // era in which the node becomes visible
  cost: number;             // credits, paid when the research starts
  duration: number;         // game seconds at research speed 1
  requires?: string[];      // research prerequisites
  requiresUpgrades?: Req[];  // upgrade prerequisites
  desc: string;
}

export const RESEARCH: ResearchDef[] = [
  // ---- Era 2 ----
  { id: 'r_rtos', name: 'Real-time Kernel Design', branch: 'firmware', era: 2, cost: 1.5e6, duration: 90,
    requiresUpgrades: [{ id: 'mcu_32bit' }, { id: 'state_machine' }],
    desc: 'Preemptive scheduling, tick handling and context switching. Unlocks the RTOS.' },

  // ---- Era 3 ----
  { id: 'r_scheduling', name: 'Priority-based Scheduling', branch: 'firmware', era: 3, cost: 3e6, duration: 150,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Rate-monotonic and deadline-driven scheduling theory.' },
  { id: 'r_ipc', name: 'Inter-task Communication', branch: 'firmware', era: 3, cost: 4e6, duration: 180,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Queues, mutexes and semaphores between tasks.' },
  { id: 'r_memory_mgmt', name: 'Memory Management', branch: 'memory', era: 3, cost: 3e6, duration: 150,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Pools, zero-copy buffers and external memory controllers.' },
  { id: 'r_rt_control', name: 'Real-time Control Theory', branch: 'computing', era: 3, cost: 5e6, duration: 180,
    requires: ['r_scheduling'], desc: 'Closed-loop control with hard deadlines.' },
  { id: 'r_simd', name: 'DSP Instruction Sets', branch: 'computing', era: 3, cost: 4e6, duration: 240,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Single-instruction multiple-data arithmetic for signal processing.' },
  { id: 'r_mcu_arch', name: 'Superscalar Microarchitecture', branch: 'computing', era: 3, cost: 6e6, duration: 240,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Dual-issue pipelines, branch prediction and tightly coupled memory.' },
  { id: 'r_smp', name: 'Symmetric Multiprocessing', branch: 'computing', era: 3, cost: 8e6, duration: 300,
    requires: ['r_ipc'], desc: 'One RTOS scheduling tasks across several cores.' },
  { id: 'r_hs_adc', name: 'High-speed Data Acquisition', branch: 'computing', era: 3, cost: 6e6, duration: 240,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Faster converters and anti-aliasing front ends.' },
  { id: 'r_error_detection', name: 'Error Detection & Recovery', branch: 'reliability', era: 3, cost: 6e6, duration: 180,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Checksums, CRCs and task-level restarts.' },
  { id: 'r_fieldbus', name: 'Fieldbus Networking', branch: 'communication', era: 3, cost: 6e6, duration: 300,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Multi-node buses with arbitration: CAN.' },
  { id: 'r_auto_buy', name: 'Automated Procurement', branch: 'automation', era: 3, cost: 1e7, duration: 300,
    requiresUpgrades: [{ id: 'rtos' }], desc: 'Rules that buy workload upgrades for you.' },
  { id: 'r_distributed', name: 'Distributed Embedded Systems', branch: 'communication', era: 3, cost: 2e8, duration: 600,
    requires: ['r_fieldbus'], requiresUpgrades: [{ id: 'can_bus' }],
    desc: 'Several controllers cooperating as one system. Unlocks additional controller nodes (Era 4).' },

  // ---- Era 4 ----
  { id: 'r_power_dist', name: 'Power Distribution', branch: 'energy', era: 4, cost: 1e8, duration: 300,
    requiresUpgrades: [{ id: 'can_bus' }], requires: ['r_distributed'], desc: 'A power backbone for many boards.' },
  { id: 'r_ethernet', name: 'Industrial Ethernet', branch: 'communication', era: 4, cost: 4e8, duration: 480,
    requiresUpgrades: [{ id: 'node_expansion' }], desc: 'Switched, high-bandwidth networking for embedded nodes.' },
  { id: 'r_dist_apps', name: 'Distributed Applications', branch: 'computing', era: 4, cost: 6e8, duration: 600,
    requiresUpgrades: [{ id: 'node_expansion' }], desc: 'Algorithms that combine data across nodes, and load balancing.' },
  { id: 'r_time_sync', name: 'Clock Synchronization', branch: 'communication', era: 4, cost: 6e8, duration: 600,
    requires: ['r_ethernet'], desc: 'Precision Time Protocol (IEEE 1588).' },
  { id: 'r_offload', name: 'Dedicated Controllers', branch: 'computing', era: 4, cost: 8e8, duration: 600,
    requiresUpgrades: [{ id: 'node_expansion' }], desc: 'Helper processors for I/O and networking.' },
  { id: 'r_ecc', name: 'Error-correcting Codes', branch: 'reliability', era: 4, cost: 8e8, duration: 600,
    requiresUpgrades: [{ id: 'node_expansion' }], desc: 'Hamming and SECDED codes for memory.' },
  { id: 'r_fault_tolerance', name: 'Fault-tolerant Design', branch: 'reliability', era: 4, cost: 1e9, duration: 720,
    requires: ['r_ecc'], desc: 'Redundancy, voting and graceful degradation.' },
  { id: 'r_auto_infra', name: 'Rule-based Automation', branch: 'automation', era: 4, cost: 8e8, duration: 720,
    requires: ['r_auto_buy'], requiresUpgrades: [{ id: 'node_expansion' }], desc: 'IF-THEN rules that buy infrastructure.' },
  { id: 'r_auto_recovery', name: 'Automatic Fault Recovery', branch: 'automation', era: 4, cost: 1e9, duration: 720,
    requires: ['r_error_detection'], requiresUpgrades: [{ id: 'node_expansion' }], desc: 'Self-diagnosis of system events.' },
  { id: 'r_soc', name: 'Multi-core SoC Architecture', branch: 'computing', era: 4, cost: 1e10, duration: 1200,
    requires: ['r_dist_apps'], requiresUpgrades: [{ id: 'node_expansion', level: 3 }],
    desc: 'Application processors with caches and on-chip interconnects. Unlocks the High-performance SoC (Era 5).' },

  // ---- Era 5 ----
  { id: 'r_multicore', name: 'Many-core Processing', branch: 'computing', era: 5, cost: 2e11, duration: 1200,
    requiresUpgrades: [{ id: 'hp_soc' }], desc: 'Scaling to 8 and 16 cores per node.' },
  { id: 'r_dsp', name: 'Digital Signal Processors', branch: 'computing', era: 5, cost: 1e11, duration: 900,
    requiresUpgrades: [{ id: 'hp_soc' }], desc: 'Dedicated processors for filters, transforms and correlations.' },
  { id: 'r_fpga', name: 'Reconfigurable Logic', branch: 'computing', era: 5, cost: 1e12, duration: 1500,
    requires: ['r_dsp'], desc: 'Hardware pipelines synthesised into FPGA fabric.' },
  { id: 'r_ddr', name: 'High-bandwidth Memory Systems', branch: 'memory', era: 5, cost: 1.5e11, duration: 900,
    requiresUpgrades: [{ id: 'hp_soc' }], desc: 'DDR interfaces, cache hierarchies and compression.' },
  { id: 'r_cooling', name: 'Advanced Thermal Engineering', branch: 'energy', era: 5, cost: 8e10, duration: 900,
    requiresUpgrades: [{ id: 'hp_soc' }], desc: 'Heat pipes, vapour chambers and liquid loops.' },
  { id: 'r_power_gating', name: 'Power Gating', branch: 'energy', era: 5, cost: 3e11, duration: 1200,
    requiresUpgrades: [{ id: 'hp_soc' }], desc: 'Cutting power to idle silicon.' },
  { id: 'r_hp_apps', name: 'High-performance Signal Chains', branch: 'computing', era: 5, cost: 1.2e11, duration: 1200,
    requiresUpgrades: [{ id: 'hp_soc' }], desc: 'Spectral analysis, beamforming and imaging.' },
  { id: 'r_interconnect', name: 'High-speed Interconnects', branch: 'communication', era: 5, cost: 4e11, duration: 1200,
    requires: ['r_ethernet'], requiresUpgrades: [{ id: 'hp_soc' }], desc: 'Time-sensitive 10 Gbit/s networking.' },
  { id: 'r_auto_research', name: 'Research Automation', branch: 'automation', era: 5, cost: 3e11, duration: 1200,
    requires: ['r_auto_infra'], requiresUpgrades: [{ id: 'hp_soc' }], desc: 'A research queue that never sleeps.' },
  { id: 'r_npu', name: 'Neural Network Inference', branch: 'intelligence', era: 5, cost: 2e12, duration: 1800,
    requires: ['r_dsp'], requiresUpgrades: [{ id: 'hp_soc' }],
    desc: 'Running trained neural networks on embedded accelerators. Unlocks the NPU (Era 6).' },

  // ---- Era 6 ----
  { id: 'r_ai_apps', name: 'Edge AI Applications', branch: 'intelligence', era: 6, cost: 1e12, duration: 1200,
    requiresUpgrades: [{ id: 'npu' }], desc: 'Pattern recognition, digital twins and foundation models at the edge.' },
  { id: 'r_vision', name: 'Computer Vision', branch: 'intelligence', era: 6, cost: 4e12, duration: 1500,
    requiresUpgrades: [{ id: 'npu' }], desc: 'Cameras, detection and tracking.' },
  { id: 'r_quantization', name: 'Model Compression', branch: 'intelligence', era: 6, cost: 2e12, duration: 1200,
    requiresUpgrades: [{ id: 'npu' }], desc: 'Quantization and pruning of neural networks.' },
  { id: 'r_hbm', name: 'Stacked Memory', branch: 'memory', era: 6, cost: 5e12, duration: 1500,
    requires: ['r_ddr'], requiresUpgrades: [{ id: 'npu' }], desc: 'High-bandwidth memory next to the processor.' },
  { id: 'r_heterogeneous', name: 'Heterogeneous Computing', branch: 'computing', era: 6, cost: 5e12, duration: 1800,
    requiresUpgrades: [{ id: 'npu' }], desc: 'One scheduler for CPUs, DSPs, FPGAs and NPUs.' },
  { id: 'r_autonomy', name: 'Autonomous Optimization', branch: 'automation', era: 6, cost: 2e13, duration: 1800,
    requires: ['r_heterogeneous'], desc: 'A system that tunes itself.' },
  { id: 'r_asic', name: 'Custom Silicon', branch: 'intelligence', era: 6, cost: 3e13, duration: 2400,
    requires: ['r_heterogeneous', 'r_ai_apps'], desc: 'Designing your own chip. Unlocks the Custom ASIC.' },

  // ---- Era 7: the final mission (src/core/content/mission.ts) ----
  { id: 'r_radiation', name: 'Radiation Effects Engineering', branch: 'reliability', era: 7, cost: 4e15, duration: 480,
    requiresUpgrades: [{ id: 'custom_asic' }], desc: 'How particles upset, latch and destroy silicon, and how to stop them.' },
  { id: 'r_deep_space_comms', name: 'Deep Space Communications', branch: 'communication', era: 7, cost: 3e15, duration: 360,
    requiresUpgrades: [{ id: 'custom_asic' }], desc: 'Antennas, link budgets and storing data until Earth is in view.' },
  { id: 'r_fdir', name: 'Spacecraft Autonomy', branch: 'automation', era: 7, cost: 6e15, duration: 600,
    requiresUpgrades: [{ id: 'custom_asic' }, { id: 'auto_fault_recovery' }, { id: 'self_healing' }],
    desc: 'A spacecraft that diagnoses and repairs itself, because Earth is too far away to help in time.' },
];

export const RESEARCH_BY_ID: Record<string, ResearchDef> = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));
