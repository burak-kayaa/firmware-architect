// Embedded Systems Encyclopedia (spec §25).
// Short, technically correct entries that unlock as the player meets each technology. Every entry ends with
// "In the game", which states how the game models the idea, including the simplifications made for balance.

export type EntryTopic = 'basics' | 'processing' | 'firmware' | 'memory' | 'communication' | 'energy' | 'reliability' | 'acceleration' | 'game';

export interface EncyclopediaEntry {
  id: string;
  title: string;
  topic: EntryTopic;
  short: string;            // 1-3 short lines, shown on cards and toasts
  body: string;             // a few sentences of detail
  inGame: string;           // how the game models it (abstractions stated)
  unlock: {
    always?: boolean;
    upgrades?: string[];    // unlocked when any of these is visible in the store or owned
    research?: string[];    // ...or any of these research projects is visible
    discovered?: string[];  // ...or any of these metrics has been discovered
  };
}

export const ENCYCLOPEDIA: EncyclopediaEntry[] = [
  // ---------------------------------------------------------------- basics
  {
    id: 'bottleneck', title: 'Bottleneck', topic: 'basics',
    short: 'The slowest resource sets the pace of the whole system. Speeding up anything else does not help.',
    body: 'Data passes through several resources: the CPU, memory, buses, the power supply and the cooling. Each has a maximum rate. The system can never run faster than its most limited resource: the bottleneck. Improving anything else only creates idle capacity.',
    inGame: 'Every resource has a capacity in operations per second. Throughput = min(demand, all capacities). The Constraint Ladder lists the capacities in order; the red step is the binding one. Losses are attributed like a waterfall: each step is charged only for what it removes on top of the step below it.',
    unlock: { always: true },
  },
  {
    id: 'demand', title: 'Demand, Throughput and Efficiency', topic: 'basics',
    short: 'Demand is the work your sensors create. Throughput is the work your system completes.',
    body: 'Sensors produce samples at a fixed rate. Every sample has to be acquired, processed and sent before the next ones pile up. When the system cannot keep up, samples are dropped.',
    inGame: 'Demand = nodes × sensors × sampling rate. Income = successful operations × value per operation. Efficiency = income ÷ potential income (what you would earn if nothing limited the system). Idle capacity never creates income.',
    unlock: { always: true },
  },
  {
    id: 'polling', title: 'Super Loop and Polling', topic: 'firmware',
    short: 'The CPU repeatedly checks whether a peripheral needs attention. Simple, but it wastes CPU cycles.',
    body: 'The simplest firmware is one endless loop: start the ADC, wait, compute, send, wait for the UART, repeat. While it busy-waits the CPU does nothing useful. At 9600 baud a 12-byte message takes 12.5 ms to leave; an 8 MHz MCU burns 100,000 cycles waiting for it.',
    inGame: 'Blocking firmware adds the ADC conversion time and the full transmit time to every operation. That is why the first CPU bottleneck is mostly waiting, and why a faster clock barely helps it.',
    unlock: { always: true },
  },
  {
    id: 'interrupts', title: 'Interrupts', topic: 'firmware',
    short: 'A peripheral notifies the CPU when an event requires attention. Reduces unnecessary polling.',
    body: 'Instead of waiting, the CPU starts the peripheral and continues with other work. When the ADC finishes or the UART is ready for the next byte, the peripheral raises an interrupt: the CPU saves its context, runs a short interrupt service routine (ISR) and returns. Waiting becomes a small, fixed cost per event.',
    inGame: 'Interrupt-driven firmware removes the blocking waits but adds ISR cycles per sample and per transmitted byte. Many bytes per operation mean many interrupts, which is the reason DMA exists.',
    unlock: { upgrades: ['interrupt_firmware'] },
  },
  {
    id: 'state_machine', title: 'Finite State Machines', topic: 'firmware',
    short: 'Firmware structured as explicit states and transitions: predictable, testable, easy to extend.',
    body: 'A state machine does one small step per call and remembers where it is (IDLE, SAMPLING, SENDING…). Several of them can share one loop without blocking each other: cooperative multitasking without an operating system.',
    inGame: 'Each extra task in the loop costs less schedulable CPU time.',
    unlock: { upgrades: ['state_machine'] },
  },
  {
    id: 'clock', title: 'Clock Frequency', topic: 'processing',
    short: 'More cycles per second, more instructions per second. Power grows with frequency, and with voltage squared.',
    body: 'Dynamic power of CMOS logic is roughly P = C·V²·f. Higher frequencies often need a higher core voltage, so power grows faster than speed. A faster clock only helps while the CPU computes, not while it waits for slow peripherals.',
    inGame: 'Each clock level raises the frequency, and energy per cycle grows with the level (voltage scaling). When power or temperature limits are reached, a governor lowers the effective clock automatically.',
    unlock: { always: true },
  },
  {
    id: 'compiler', title: 'Compiler Optimization', topic: 'processing',
    short: 'The same source code, translated into fewer and faster instructions.',
    body: 'Optimizing compilers keep values in registers, unroll and vectorize loops and inline small functions. Higher optimization levels make code faster but often larger, and harder to debug.',
    inGame: 'Fewer cycles per operation; higher levels grow the firmware image.',
    unlock: { upgrades: ['compiler_optimization'] },
  },
  // ---------------------------------------------------------------- energy
  {
    id: 'power', title: 'Power Budget', topic: 'energy',
    short: 'A supply can only deliver so much current. Exceed it and the voltage sags.',
    body: 'Every component draws power: the CPU (mostly in proportion to its clock and activity), sensors, transceivers, fans. When the total exceeds what the regulator can deliver, the supply voltage drops out of specification (a brownout) and the system becomes unreliable or resets.',
    inGame: 'Power acts as a capacity: the clock governor lowers the CPU clock until total power fits the supply. Fixed loads may use at most 70 % of the supply, otherwise an upgrade cannot be installed. (Simplification: a real board would brown out instead of slowing down gracefully.)',
    unlock: { discovered: ['power'] },
  },
  {
    id: 'thermal', title: 'Heat and Thermal Throttling', topic: 'energy',
    short: 'Power becomes heat. Too hot, and the chip must slow down to protect itself.',
    body: 'Junction temperature ≈ ambient temperature + thermal resistance × power. Industrial parts are rated to about 85 °C, high-end ones to 105–125 °C. Heat sinks, fans and liquid loops lower the thermal resistance; processors reduce their clock (throttle) as they approach their limit.',
    inGame: 'Each node has a thermal budget: (maximum temperature − ambient) ÷ thermal resistance. The governor reduces the clock until the hottest node fits. Cooling upgrades lower the thermal resistance.',
    unlock: { discovered: ['thermal'] },
  },
  {
    id: 'sleep', title: 'Sleep Modes', topic: 'energy',
    short: 'A CPU with nothing to do should sleep. Idle cycles still cost energy.',
    body: 'MCUs stop the core clock in sleep modes while peripherals keep running. An interrupt wakes the core, it does its work and goes back to sleep, so average power follows how busy the CPU really is.',
    inGame: 'With Power Management, CPU power scales with its load: idle time costs a fraction of active power. Waking up costs a few cycles per sample.',
    unlock: { upgrades: ['power_management'] },
  },
  {
    id: 'dvfs', title: 'Dynamic Voltage and Frequency Scaling', topic: 'energy',
    short: 'Lower the voltage together with the clock whenever full speed is not needed.',
    body: 'Because dynamic power scales with V², lowering the voltage saves far more energy than lowering the frequency alone. MCUs and SoCs switch between operating points depending on the load.',
    inGame: 'Dynamic Clock Scaling slows how fast energy per cycle grows with the clock level, so high clocks cost less power and heat.',
    unlock: { upgrades: ['dynamic_clock_scaling'] },
  },
  {
    id: 'power_gating', title: 'Power Gating', topic: 'energy',
    short: 'Switch idle blocks off completely instead of just stopping their clock.',
    body: 'Even a stopped circuit leaks current. Power gating disconnects idle cores and accelerators from the supply with header or footer transistors, at the cost of a wake-up delay and lost state.',
    inGame: 'Idle accelerators draw only a fraction of their power, and sleeping cores draw less.',
    unlock: { upgrades: ['power_gating'] },
  },
  // ---------------------------------------------------------------- memory
  {
    id: 'ram', title: 'RAM and Buffers', topic: 'memory',
    short: 'Data in flight needs memory. Faster streams need bigger buffers.',
    body: 'Samples wait in buffers between acquisition, processing and transmission. Little\'s law: the average amount of data in a system equals its arrival rate × the time each item spends inside. Double the rate and you need twice the buffer space, unless the data moves through faster.',
    inGame: 'RAM capacity (ops/s) = free RAM ÷ buffer bytes per (op/s). Static allocations such as stacks, queues and DMA descriptors reduce the free RAM. An upgrade may not leave less than 15 % of the SRAM free.',
    unlock: { discovered: ['memory'] },
  },
  {
    id: 'flash', title: 'Flash Memory', topic: 'memory',
    short: 'Program memory: the firmware image must fit.',
    body: 'Code and constant data live in non-volatile flash. Every feature takes space: an RTOS, a protocol stack, a filter library. Running out of flash is a hard limit, because the firmware simply cannot be built.',
    inGame: 'Firmware upgrades need flash. If an upgrade would not fit, it is blocked until you expand the flash.',
    unlock: { discovered: ['flash'], upgrades: ['flash_expansion'] },
  },
  {
    id: 'memory_pool', title: 'Memory Pools and Zero-copy', topic: 'memory',
    short: 'Fixed-size blocks instead of malloc; pointers instead of copies.',
    body: 'General-purpose heaps fragment over time and have unpredictable timing, which is dangerous in a system that must run for years. Memory pools hand out fixed-size blocks in constant time. Zero-copy designs pass a pointer to a buffer from task to task instead of copying its contents.',
    inGame: 'Memory Pool lowers static RAM and buffer needs and prevents Memory Leak events. Zero-copy removes most copy cycles and reduces memory traffic.',
    unlock: { upgrades: ['memory_pool', 'zero_copy'] },
  },
  {
    id: 'cache', title: 'Caches', topic: 'memory',
    short: 'A small, fast memory close to the core keeps the data it needs next.',
    body: 'Main memory is much slower than the core. Instruction and data caches hold recently used lines, so most accesses hit fast SRAM. Misses stall the pipeline; code with good locality runs faster without changing a single instruction.',
    inGame: 'Fewer stall cycles per operation and less traffic on the memory bus.',
    unlock: { upgrades: ['cache', 'cache_hierarchy'] },
  },
  {
    id: 'bandwidth', title: 'Memory Bandwidth and DDR', topic: 'memory',
    short: 'Not just how much memory, but how fast data moves in and out of it.',
    body: 'DDR SDRAM transfers data on both clock edges, yet compute engines can still consume data faster than memory delivers it: performance becomes memory-bound. Caches, compression and wider or stacked memory raise the effective bandwidth.',
    inGame: 'Memory-bandwidth capacity = bandwidth ÷ bytes moved through main memory per operation. Large models and image data make it the binding resource.',
    unlock: { discovered: ['membw'], upgrades: ['ddr_memory'] },
  },
  {
    id: 'hbm', title: 'High-bandwidth Memory', topic: 'memory',
    short: 'DRAM dies stacked next to the processor in one package.',
    body: 'HBM connects stacked memory dies through thousands of short wires on a silicon interposer, delivering hundreds of GB/s at a lower energy per bit than off-package DDR.',
    inGame: 'A large jump in memory bandwidth per node, at a significant power cost.',
    unlock: { upgrades: ['hbm_memory'] },
  },
  // ---------------------------------------------------------------- communication
  {
    id: 'uart', title: 'UART', topic: 'communication',
    short: 'Asynchronous serial: two wires, no clock line. Slow, but everywhere.',
    body: 'A UART frames each byte with a start bit and a stop bit (8N1): 10 bits on the wire per 8-bit byte. At 9600 baud that is only 960 bytes per second. Both sides must agree on the baud rate in advance.',
    inGame: 'Bus capacity = link bytes per second ÷ bytes per operation. With blocking firmware the CPU also waits for every byte to leave.',
    unlock: { discovered: ['comms'], upgrades: ['uart_upgrade'] },
  },
  {
    id: 'protocol', title: 'Binary vs. Text Protocols', topic: 'communication',
    short: '"S1:+023.45\\r\\n" is 12 bytes. The same reading in binary fits in 4.',
    body: 'Human-readable text is easy to debug but wasteful: digits, separators and line endings. A compact binary frame carries the same information in fewer bytes, usually with a small header and a checksum.',
    inGame: 'Protocol Optimization reduces bytes per operation, which raises bus capacity and lowers transmit and copy costs.',
    unlock: { upgrades: ['binary_protocol'] },
  },
  {
    id: 'spi', title: 'SPI', topic: 'communication',
    short: 'A synchronous serial bus with a clock line: megabits per second over short distances.',
    body: 'SPI uses a clock (SCK), two data lines (MOSI and MISO) and one chip-select per device. Because the controller drives the clock, the link can run at many MHz, orders of magnitude faster than a UART.',
    inGame: 'SPI raises the link rate far above the UART. (Simplification: 90 % framing efficiency.)',
    unlock: { upgrades: ['spi_link'] },
  },
  {
    id: 'can', title: 'CAN Bus', topic: 'communication',
    short: 'A robust multi-node bus from the automotive world: priorities are decided bit by bit on the wire.',
    body: 'CAN connects many controllers over one twisted pair. Every message carries an identifier; when two nodes transmit at once, the lower identifier wins the arbitration without destroying the frame. Classic CAN runs at up to 1 Mbit/s, CAN FD speeds up the data phase to several Mbit/s.',
    inGame: 'A fieldbus link with much more capacity than SPI, and the gateway to distributed systems. (Simplification: half of the line rate carries payload.)',
    unlock: { upgrades: ['can_bus'], research: ['r_fieldbus'] },
  },
  {
    id: 'ethernet', title: 'Industrial Ethernet and TSN', topic: 'communication',
    short: 'Switched networking with orders of magnitude more bandwidth than fieldbuses.',
    body: 'Industrial Ethernet variants such as EtherCAT, PROFINET and Time-Sensitive Networking (TSN) bring 100 Mbit/s to 10 Gbit/s links with deterministic timing to embedded systems.',
    inGame: 'Raises the link capacity shared by all nodes.',
    unlock: { upgrades: ['ethernet', 'hs_interconnect'], research: ['r_ethernet'] },
  },
  {
    id: 'ptp', title: 'Clock Synchronization (PTP)', topic: 'communication',
    short: 'Nodes agree on the time to within microseconds.',
    body: 'The Precision Time Protocol (IEEE 1588) exchanges time-stamped messages to measure network delays and align the clocks of all nodes. With a common time base, distributed nodes can sample in sync and combine their data correctly.',
    inGame: 'Nodes coordinate with less waiting: lower synchronisation overhead and fewer deadline misses.',
    unlock: { upgrades: ['time_sync'] },
  },
  {
    id: 'offload', title: 'Offloading', topic: 'communication',
    short: 'Let dedicated hardware handle routine work so the main core does not have to.',
    body: 'Network controllers compute checksums and segment frames in hardware; small I/O co-processors service sensor interrupts. The main core only sees finished blocks of data.',
    inGame: 'Communication Offloading and the Dedicated I/O Controller cut interrupt and copy costs and reduce coordination overhead.',
    unlock: { upgrades: ['comm_offload', 'dedicated_controller'] },
  },
  // ---------------------------------------------------------------- processing
  {
    id: 'mcu32', title: '32-bit Microcontrollers', topic: 'processing',
    short: 'Wider registers, a PLL clock and far more memory: from 8-bit AVR class to ARM Cortex-M class.',
    body: 'A 32-bit core handles a 32-bit value in one instruction instead of four, runs at tens to hundreds of MHz from a phase-locked loop (PLL) and integrates DMA, more timers and more communication peripherals.',
    inGame: 'Fewer cycles per operation, a new clock range, more SRAM, flash and sensor channels. Clock upgrades start over on the new chip.',
    unlock: { upgrades: ['mcu_32bit'] },
  },
  {
    id: 'fpu', title: 'Floating-point Unit', topic: 'processing',
    short: 'Hardware for floating-point math. Without it, the compiler emulates floats with many integer instructions.',
    body: 'Software floating point takes dozens of cycles per operation. Cores such as the Cortex-M4F and M7 include an FPU that performs a single-precision add or multiply in one or a few cycles.',
    inGame: 'Reduces compute cycles per operation.',
    unlock: { upgrades: ['fpu_enable'] },
  },
  {
    id: 'dma', title: 'Direct Memory Access (DMA)', topic: 'processing',
    short: 'Allows supported peripherals to transfer data without continuous CPU involvement. Frees CPU capacity for other work.',
    body: 'A DMA controller copies data between peripherals and memory on its own. The CPU sets up a transfer descriptor once and is notified when the whole block is done, instead of handling an interrupt for every byte.',
    inGame: 'DMA replaces per-byte interrupts with a fixed setup cost and makes copies cheaper. It does not make the bus faster and does not reduce computation, and its descriptors and buffers need RAM.',
    unlock: { upgrades: ['dma_controller'] },
  },
  {
    id: 'smp', title: 'Multi-core Processing', topic: 'processing',
    short: 'Two cores can do twice the work, if the work can be split and the cores do not wait for each other.',
    body: 'Symmetric multiprocessing (SMP) lets one operating system run tasks on several cores. Synchronisation, shared caches and communication cost time, so the speed-up stays below the number of cores (Amdahl\'s law).',
    inGame: 'Parallel efficiency = 1 ÷ (1 + sync cost × (parallel units − 1)), where parallel units = nodes × cores. Queues, synchronisation and load balancing lower the sync cost.',
    unlock: { upgrades: ['dual_core', 'multi_core'] },
  },
  {
    id: 'soc', title: 'Application SoCs', topic: 'processing',
    short: 'A system-on-chip with several application cores, caches, a memory controller and an MMU.',
    body: 'Application processors (Cortex-A class) run at gigahertz clocks, use external DRAM and usually run Linux or a hypervisor, often next to a small real-time core.',
    inGame: 'Era 5: much more compute per node; memory bandwidth becomes a resource and thermal design becomes critical.',
    unlock: { upgrades: ['hp_soc'] },
  },
  {
    id: 'mmu', title: 'Memory Protection', topic: 'reliability',
    short: 'Each task gets its own protected address space.',
    body: 'A memory protection unit (MPU) or memory management unit (MMU) checks every access. A bug in one task triggers a fault instead of silently corrupting another task\'s data.',
    inGame: 'Lowers the fault rate at a small CPU cost for address translation.',
    unlock: { upgrades: ['mmu_protection'] },
  },
  // ---------------------------------------------------------------- firmware / real time
  {
    id: 'rtos', title: 'Real-time Operating System (RTOS)', topic: 'firmware',
    short: 'Provides mechanisms for managing and scheduling multiple tasks. Improves task management but introduces resource overhead.',
    body: 'An RTOS kernel such as FreeRTOS or Zephyr runs tasks with priorities, preempts lower-priority work when a higher-priority task becomes ready, and offers timers, queues and semaphores. "Real-time" means predictable response times, not raw speed.',
    inGame: 'Unlocks Era 3. Tasks are scheduled with much less jitter, but the kernel costs CPU time (ticks and context switches), RAM and flash.',
    unlock: { upgrades: ['rtos'], research: ['r_rtos'] },
  },
  {
    id: 'deadlines', title: 'Scheduling and Deadlines', topic: 'firmware',
    short: 'In a real-time system, a late result is a wrong result.',
    body: 'Every periodic task must finish before its deadline. Rate-monotonic scheduling gives higher priority to tasks with shorter periods; Liu and Layland proved that it meets every deadline as long as CPU utilisation stays below about 69 % (for many tasks). Closer to 100 %, low-priority tasks start to miss.',
    inGame: 'Deadline misses grow with the number of tasks and with CPU pressure (throughput ÷ effective CPU capacity, squared). Missed operations earn nothing. Priority Scheduling reduces misses. (Simplification: a smooth statistical miss rate instead of a per-task schedule.)',
    unlock: { upgrades: ['rt_control', 'priority_scheduling'], discovered: ['reliability'] },
  },
  {
    id: 'ipc', title: 'Queues, Mutexes and Deadlocks', topic: 'firmware',
    short: 'Tasks must share data safely. Done wrong, two tasks can wait for each other forever.',
    body: 'Message queues pass data between tasks without shared variables. Mutexes protect shared resources. If task A holds lock 1 and waits for lock 2 while task B holds lock 2 and waits for lock 1, both stop forever: a deadlock. A fixed lock order prevents it; priority inheritance prevents priority inversion.',
    inGame: 'Message Queues and Task Synchronization reduce synchronisation overhead and deadline misses and prevent Deadlock events.',
    unlock: { upgrades: ['message_queues', 'task_sync'] },
  },
  {
    id: 'watchdog', title: 'Watchdog Timer', topic: 'reliability',
    short: 'A hardware timer that resets the system if the firmware stops responding.',
    body: 'The firmware must periodically "kick" the watchdog. If a bug hangs the CPU, the timer expires and resets the MCU, turning a permanent lock-up into a short outage.',
    inGame: 'Raises offline efficiency (the system copes better unattended) and shortens Watchdog Reset events. Kicking it costs a little CPU time.',
    unlock: { upgrades: ['watchdog_timer'] },
  },
  // ---------------------------------------------------------------- reliability
  {
    id: 'crc_ecc', title: 'CRC and ECC', topic: 'reliability',
    short: 'Detect corrupted data (CRC), or even correct it (ECC).',
    body: 'A cyclic redundancy check appends a few bytes computed from the data; the receiver recomputes them and detects almost any corruption. Error-correcting codes such as SECDED Hamming codes add enough redundancy to correct single-bit errors and detect double-bit errors in memory.',
    inGame: 'Both lower the fault rate. Without CRC, frames between nodes can be corrupted (Data Corruption events).',
    unlock: { upgrades: ['crc', 'ecc_memory'] },
  },
  {
    id: 'distributed', title: 'Distributed Embedded Systems', topic: 'communication',
    short: 'Several controllers cooperating as one system.',
    body: 'Instead of one ever faster chip, the work is split across nodes: each handles its own sensors and shares results over a network. This scales, but adds coordination traffic, synchronisation and more ways to fail.',
    inGame: 'Each node brings its own sensors, CPU, RAM and thermal budget. The network is shared and every additional node adds coordination overhead to each message. Faults grow with the square root of the number of nodes.',
    unlock: { upgrades: ['node_expansion'], research: ['r_distributed'] },
  },
  {
    id: 'fault_tolerance', title: 'Redundancy and Fault Tolerance', topic: 'reliability',
    short: 'Assume that components will fail, and keep working when they do.',
    body: 'Fault-tolerant systems detect failures and mask them: a hot-standby controller takes over, majority voting (triple modular redundancy) hides a wrong result, and graceful degradation keeps the essential functions alive.',
    inGame: 'Redundant Controller and Fault-tolerant Firmware lower the fault rate; Automatic Fault Recovery fixes system events within seconds.',
    unlock: { upgrades: ['redundant_controller', 'fault_tolerance', 'auto_fault_recovery'] },
  },
  // ---------------------------------------------------------------- acceleration
  {
    id: 'dsp', title: 'Digital Signal Processors', topic: 'acceleration',
    short: 'Processors built for multiply-accumulate loops: filters, FFTs, correlations.',
    body: 'DSPs execute several multiply-accumulates per cycle, with zero-overhead loops and special addressing modes for circular buffers and FFTs. SIMD instructions bring part of this power to general-purpose cores.',
    inGame: 'Signal-processing work can move from the CPU to a DSP coprocessor, which has its own capacity and power draw.',
    unlock: { upgrades: ['dsp_extension', 'dsp_coprocessor'] },
  },
  {
    id: 'fpga', title: 'FPGAs', topic: 'acceleration',
    short: 'Reconfigurable hardware: the algorithm becomes a circuit.',
    body: 'An FPGA contains thousands of logic blocks, DSP slices and memory blocks joined by programmable routing. A pipeline synthesised into the fabric accepts a new sample every clock cycle, with deterministic latency.',
    inGame: 'Multiplies the signal-processing capacity of each node, at a high power cost.',
    unlock: { upgrades: ['fpga_fabric'] },
  },
  {
    id: 'npu', title: 'Neural Processing Units', topic: 'acceleration',
    short: 'Accelerators for the multiply-accumulates of neural-network inference.',
    body: 'Inference is dominated by matrix multiplications. NPUs contain large arrays of MAC units with local memory and perform thousands of operations per cycle, at a fraction of a CPU\'s energy per operation, usually on 8-bit integers.',
    inGame: 'Neural-network work moves from the CPU (several cycles per MAC) to the NPU, whose capacity is MAC/s ÷ MACs per operation. Unlocks Era 6.',
    unlock: { upgrades: ['npu'], research: ['r_npu'] },
  },
  {
    id: 'quantization', title: 'Quantization and Pruning', topic: 'acceleration',
    short: 'Smaller numbers and fewer connections: faster models with almost the same accuracy.',
    body: 'Quantization stores weights and activations as 8-bit integers instead of 32-bit floats: four times less memory traffic and much cheaper arithmetic. Pruning removes weights that contribute little. Both trade a little accuracy for large gains in speed and energy.',
    inGame: 'More NPU throughput, fewer MACs and less memory traffic per operation, for a small loss of value per operation.',
    unlock: { upgrades: ['quantization', 'pruning'] },
  },
  {
    id: 'heterogeneous', title: 'Heterogeneous Computing', topic: 'acceleration',
    short: 'The right engine for each job: CPU for control, DSP for signals, NPU for networks.',
    body: 'Modern SoCs combine several kinds of processors. The hard part is scheduling: moving work to the most efficient engine without spending the gains on data movement.',
    inGame: 'The Heterogeneous Scheduler lowers synchronisation overhead, deadline misses and general-purpose CPU work.',
    unlock: { upgrades: ['heterogeneous_computing'] },
  },
  {
    id: 'asic', title: 'Custom ASICs', topic: 'acceleration',
    short: 'Your own chip: maximum efficiency, enormous up-front cost.',
    body: 'An application-specific integrated circuit hard-wires exactly the functions a system needs. Design and mask costs run into millions, but no programmable device matches its performance and energy efficiency.',
    inGame: 'The final upgrade. Installing it completes the system.',
    unlock: { upgrades: ['custom_asic'] },
  },
  // ---------------------------------------------------------------- the game itself
  // ---------------------------------------------------------------- the final mission
  {
    id: 'carrington', title: 'The Carrington Event', topic: 'reliability',
    short: 'In 1859 a solar storm lit up the sky near the equator and made telegraph lines spark.',
    body: 'On 1 September 1859 Richard Carrington watched a white-light flare on the Sun. About 17 hours later a coronal mass ejection hit Earth: auroras were seen in the Caribbean and telegraph operators got shocks. A storm of that size today would threaten satellites and power grids; in 2012 one crossed Earth\'s orbit a week after Earth had passed. Spacecraft are designed for such storms, because nobody can repair a probe in deep space.',
    inGame: 'The final mission storm lasts 12 minutes: a warning, protons, latch-ups, a safe attitude, the shock front and recovery. Flux, light delay and the timeline are compressed so the storm fits in one sitting.',
    unlock: { research: ['r_radiation', 'r_deep_space_comms', 'r_fdir'] },
  },
  {
    id: 'single_event_effects', title: 'Single Event Effects', topic: 'reliability',
    short: 'One particle, one strike: a flipped bit (SEU), a latched circuit (SEL) or a hung processor (SEFI).',
    body: 'A high-energy proton or heavy ion leaves a trail of charge in silicon. If it lands on a memory cell or flip-flop, a bit flips: a single event upset. If it triggers the parasitic thyristor in CMOS, the chip shorts its supply until power is removed: a latch-up, which can destroy the part. If it hits a control register, the processor hangs: a functional interrupt. Shielding stops part of the flux; the rest has to be survived by design.',
    inGame: 'SEU, SEL and SEFI are the storm events. Their rate grows with the flux, the shielding, the hardening, your reliability upgrades and the square root of the node count. An unfixed latch-up burns its node out for the rest of the mission.',
    unlock: { research: ['r_radiation'] },
  },
  {
    id: 'tmr', title: 'Triple Modular Redundancy', topic: 'reliability',
    short: 'Do everything three times and let a voter pick the majority. One upset is always outvoted.',
    body: 'TMR triplicates a circuit or a computation and compares the three results. A single error loses the vote and never reaches the output. It is standard in FPGAs and processors that fly in space. The price is area, power and, in software, time; selective TMR protects only the critical paths.',
    inGame: 'Selective TMR halves radiation faults for 40 % more CPU cycles. Full TMR cuts them to an eighth for 3x the cycles and more logic power. CPU headroom on the probe decides whether you can afford it.',
    unlock: { research: ['r_radiation'] },
  },
  {
    id: 'scrubbing', title: 'Memory Scrubbing', topic: 'memory',
    short: 'Read every memory word in the background and correct it before a second upset makes it uncorrectable.',
    body: 'ECC can correct one flipped bit per word, but not two. In a radiation environment flips accumulate, so a scrubber walks through memory, reads each word and writes the corrected value back. The scrub rate is chosen so that a second hit in the same word between two passes is very unlikely.',
    inGame: 'Memory Scrubbing makes single event upsets 60 % rarer for 10 % more memory traffic. It is firmware, so it can still be sent to the probe after launch.',
    unlock: { research: ['r_fdir'] },
  },
  {
    id: 'rtg', title: 'Radioisotope Thermoelectric Generators', topic: 'energy',
    short: 'Plutonium-238 decay heat turned into electricity: steady power for decades, far from the Sun.',
    body: 'Beyond Mars sunlight is too weak for practical solar panels. An RTG uses thermocouples to turn the heat of decaying plutonium-238 into a few hundred watts. Voyager\'s RTGs have powered it since 1977; their output falls by a few watts a year, so instruments are switched off one by one.',
    inGame: 'The probe starts with a 45 W budget instead of the 500 W ground supply. RTG upgrades raise it to 130 W. Fly fewer nodes or accelerators if the budget is short: an overloaded supply throttles the clock.',
    unlock: { research: ['r_radiation', 'r_deep_space_comms', 'r_fdir'] },
  },
  {
    id: 'deep_space', title: 'Deep Space Communication', topic: 'communication',
    short: 'Big antennas, weak signals and light that takes hours: deep-space links are slow and delayed.',
    body: 'Signal strength falls with the square of the distance, so probes use high-gain antennas and Earth uses 70 m dishes. Ka-band carries more data than X-band, and laser terminals more still. Light needs over 20 hours to reach Voyager 1, so every command is a letter that arrives long after it was sent. Probes record data when Earth is out of view and play it back later.',
    inGame: 'The probe\'s downlink starts at 10 MB/s and falls to 60 % during the storm as the probe moves away. Commands arrive after a 5 to 40 second light delay (compressed from hours). The recorder keeps data through blackouts.',
    unlock: { research: ['r_deep_space_comms'] },
  },
  {
    id: 'fdir', title: 'FDIR', topic: 'reliability',
    short: 'Fault Detection, Isolation and Recovery: the spacecraft diagnoses and repairs itself.',
    body: 'When a round trip to Earth takes hours, the spacecraft has to react on its own. FDIR software watches every subsystem, isolates a failing unit, switches to a redundant one and, if all else fails, enters safe mode: instruments off, antenna to Earth, waiting for instructions.',
    inGame: 'FDIR clears every storm event on board within 2 seconds, regardless of light delay, and halves processor hangs. Safe mode is what happens when Mission Integrity reaches zero.',
    unlock: { research: ['r_fdir'] },
  },
  {
    id: 'rad_hard', title: 'Radiation-hardened Design', topic: 'reliability',
    short: 'Special processes and cell designs make chips immune to latch-up and resistant to upsets.',
    body: 'Rad-hard chips use insulating substrates (silicon on insulator), larger transistors, guard rings and hardened flip-flops. They hardly latch up and flip far fewer bits, but they lag commercial chips by years in speed and use more power. Space hardware is often a decade behind the consumer state of the art for this reason.',
    inGame: 'A rad-hard re-spin of your ASIC cuts radiation faults to 35 % and latch-ups to 30 %, but the clock drops by 25 % and every cycle costs 40 % more energy.',
    unlock: { research: ['r_radiation'] },
  },
  {
    id: 'offline', title: 'Running Unattended', topic: 'game',
    short: 'Your system keeps working while you are away, at reduced efficiency.',
    body: 'Deployed embedded systems run for months without anyone watching. Watchdogs, fault recovery and reliability engineering decide how well they cope on their own.',
    inGame: 'Time away (up to 8 hours of real time, multiplied by your game speed) earns income at your offline efficiency. No system events happen while you are away; research and owned automation keep running.',
    unlock: { always: true },
  },
  {
    id: 'events', title: 'System Events', topic: 'game',
    short: 'Problems appear only when the system state makes them plausible, and every one can be prevented.',
    body: 'Buffer overflows, bus congestion, hotspots, brownouts, leaks, deadlocks, starvation, resets and corrupted frames are classic failure modes of real embedded systems.',
    inGame: 'Each event has a cause in your current design, a temporary effect, a manual fix and an upgrade that prevents it. Events are never rolled while you are offline.',
    unlock: { always: true },
  },
  {
    id: 'abstractions', title: 'How the Game Simplifies', topic: 'game',
    short: 'Firmware Architect models real trade-offs, but simplifies numbers for playability.',
    body: 'The model is steady-state: it computes average rates, not individual instructions or packets. Credits stand for the value of processed data; upgrade prices are balanced for pacing, not real component prices. Clock, power and thermal values are plausible orders of magnitude, scaled to keep progress steady. Deadline misses and faults are smooth statistical rates. Six eras compress decades of industry history into hours.',
    inGame: 'Whenever a number had to be bent for balance, the entry for that technology says so.',
    unlock: { always: true },
  },
];

export const ENTRY_BY_ID: Record<string, EncyclopediaEntry> = Object.fromEntries(ENCYCLOPEDIA.map((e) => [e.id, e]));

/** Encyclopedia entry that explains an upgrade (first entry that lists it). */
export function entryForUpgrade(upgradeId: string): EncyclopediaEntry | undefined {
  return ENCYCLOPEDIA.find((e) => e.unlock.upgrades?.includes(upgradeId));
}
