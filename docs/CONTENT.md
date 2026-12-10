# Firmware Architect: İçerik Referansı (v1.0)

> **Üretilmiş dosya.** `npm run docs:content` bu dosyayı `src/core/content/` içinden yeniden yazar. Elle düzenleme:
> içerik değişince komutu çalıştır. Oyun metinleri İngilizcedir, açıklamalar Türkçe.
> Era 1–2 yükseltmelerinin tasarım gerekçeleri: [UPGRADE_CATALOG.md](UPGRADE_CATALOG.md).

## Özet

| Era | Ad | Yükseltme | Toplam seviye | Araştırma |
|:-:|---|:-:|:-:|:-:|
| 1 | Bare Metal | 16 | 96 | 0 |
| 2 | Advanced Microcontroller | 10 | 24 | 1 |
| 3 | Real-time Systems | 20 | 28 | 12 |
| 4 | Distributed Embedded Systems | 14 | 27 | 10 |
| 5 | High-performance Embedded Computing | 16 | 32 | 10 |
| 6 | Intelligent Embedded Systems | 11 | 18 | 7 |
| | **Toplam** | **87** | **225** | **43** |

Son görev (Era 7, Final Mission: Carrington): 10 görev yükseltmesi, 3 araştırma, 3 fırtına olayı.

Ayrıca 9 sistem olayı, 43 başarım, 10 kalıcı perk ve 55 ansiklopedi girdisi.

Okuma notları:

- **Maliyet:** ilk seviye → son seviye ve büyüme çarpanı (`ceil(taban × büyüme^L)`). Prestij perk'i "Design Reuse" bunu düşürür.
- **Etki:** stat pipeline'ına giren modifier'lar (`=` set, `+` add, `×` mul). Stat anlamları: [SIMULATION_MODEL.md](SIMULATION_MODEL.md).
- **Dinamik üst sınır:** seviye sınırı bir platform stat'ından gelir (örnek: 8-bit MCU'da 8 ADC kanalı).
- **Emekli:** belirtilen yükseltme alınınca mağazadan kalkar, etkisi sürer.

## Era 1: Bare Metal

### Sensor Expansion (`sensor_expansion`)

- workload, Production; 30 seviye (dinamik üst sınır: `mcu.sensorExpMax`); maliyet 10 → 85.2B, ×2.2
- Etki: seviye başına `wl.sensors` +1
- Kart: "Adds another sensor channel. More samples per second means more work, and more income."
- Trade-off: "More CPU, memory, bus and power load."

### Sampling Rate Upgrade (`sampling_rate`)

- workload, Production; 20 seviye (dinamik üst sınır: `mcu.samplingMaxLevel`); maliyet 25 → 5.00T, tablo
- Seviyeler: 15 Hz, 20 Hz, 30 Hz, 50 Hz, 75 Hz, 100 Hz, 150 Hz, 200 Hz, 300 Hz, 500 Hz, 750 Hz, 1 kHz, 1.5 kHz, 2 kHz, 3 kHz, 5 kHz, 7.5 kHz, 10 kHz, 15 kHz, 20 kHz
- Etki: L1: `wl.sampleHz` =15; L2: `wl.sampleHz` =20; L3: `wl.sampleHz` =30; L4: `wl.sampleHz` =50; L5: `wl.sampleHz` =75; L6: `wl.sampleHz` =100; L7: `wl.sampleHz` =150; L8: `wl.sampleHz` =200; L9: `wl.sampleHz` =300; L10: `wl.sampleHz` =500; L11: `wl.sampleHz` =750; L12: `wl.sampleHz` =1,000; L13: `wl.sampleHz` =1,500; L14: `wl.sampleHz` =2,000; L15: `wl.sampleHz` =3,000; L16: `wl.sampleHz` =5,000; L17: `wl.sampleHz` =7,500; L18: `wl.sampleHz` =10,000; L19: `wl.sampleHz` =15,000; L20: `wl.sampleHz` =20,000
- Kart: "Samples every sensor more often. Directly multiplies the workload."
- Trade-off: "Every resource has to keep up with the higher rate."

### Additional Processing Task (`processing_task`)

- workload, Production; 7 seviye (dinamik üst sınır: `mcu.stageMaxLevel`); maliyet 120 → 8.00M, tablo
- Seviyeler: Moving Average Filter, Calibration & Linearization, Event Detection, Signal Statistics, Data Aggregation, Sensor Fusion, Spectral Analysis (FFT)
- Etki: L1: `wl.dspCycles` +1,500, `wl.valuePerOp` ×1.5, `wl.ramPerOps` +0.5, `wl.tasks` +1, `fw.flashKB` +1; L2: `wl.computeCycles` +2,500, `wl.valuePerOp` ×1.6, `wl.tasks` +1, `fw.flashKB` +2; L3: `wl.computeCycles` +2,000, `wl.valuePerOp` ×1.4, `wl.bytesPerOp` ×0.6, `wl.tasks` +1, `fw.flashKB` +1.5; L4: `wl.dspCycles` +3,500, `wl.valuePerOp` ×1.5, `wl.ramPerOps` +1, `wl.tasks` +1, `fw.flashKB` +2; L5: `wl.computeCycles` +3,000, `wl.valuePerOp` ×1.4, `wl.bytesPerOp` ×0.5, `wl.ramPerOps` +2, `wl.tasks` +1, `fw.flashKB` +3; L6: `wl.dspCycles` +15,000, `wl.valuePerOp` ×2.1, `wl.ramPerOps` +2, `wl.tasks` +1, `fw.flashKB` +12; L7: `wl.dspCycles` +60,000, `wl.valuePerOp` ×3.2, `wl.bytesPerOp` ×2, `wl.ramPerOps` +8, `wl.tasks` +1, `fw.flashKB` +24
- Kart: "Turns raw samples into more valuable information. Each stage raises the value of every operation."
- Trade-off: "More CPU cycles, firmware size and memory per operation."

### Clock Speed Upgrade (`clock_speed`)

- processing, Infrastructure; 6 seviye; maliyet 50 → 2.04K, ×2.1
- Emekli: 32-bit MCU Upgrade alınınca
- Seviyeler: 10 MHz, 12 MHz, 14 MHz, 16 MHz, 18 MHz, 20 MHz
- Etki: seviye başına `clock.level8` +1
- Kart: "Runs the MCU from a faster crystal. More cycles per second for computation."
- Trade-off: "More power and heat. Does not shorten blocking waits."

### Compiler Optimization (`compiler_optimization`)

- processing, Infrastructure, firmware; 3 seviye; maliyet 6.00K → 2.00M, tablo
- Seviyeler: -O1, -O2, -O3 + LTO
- Etki: L1: `cpu.compilerMult` ×0.8, `fw.flashMult` ×0.95; L2: `cpu.compilerMult` ×0.85, `fw.flashMult` ×1.12; L3: `cpu.compilerMult` ×0.9, `fw.flashMult` ×1.12
- Kart: "Lets the compiler generate faster code. Fewer cycles for the same work."
- Trade-off: "Higher levels inline more code and grow the firmware."

### Polling Optimization (`polling_optimization`)

- firmware, Infrastructure, firmware; 2 seviye; maliyet 150 → 2.50K, tablo
- Emekli: Interrupt-driven Firmware alınınca
- Seviyeler: Non-blocking Polling, Adaptive Polling
- Etki: L1: `fw.waitScale` ×0.7; L2: `fw.waitScale` ×0.8
- Kart: "Wastes less time busy-waiting on the ADC and the UART."

### Interrupt-driven Firmware (`interrupt_firmware`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 8.00K
- Etki: `fw.blocking` =0, `fw.flashKB` +2, `mem.staticB` +128
- Kart: "Peripherals notify the CPU instead of being polled. Blocking waits disappear."
- Trade-off: "Every sample and byte now costs interrupt cycles."

### State Machine Firmware (`state_machine`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 30.0K
- Koşul: Interrupt-driven Firmware
- Etki: `sched.k` =0.04, `fw.flashKB` +3, `mem.staticB` +192
- Kart: "Structures tasks as explicit states. Less jitter when many tasks share the loop."

### SRAM Expansion (`sram_expansion`)

- memory, Infrastructure; 6 seviye (dinamik üst sınır: `mcu.sramMaxLevel`); maliyet 800 → 12.0M, tablo
- Seviyeler: +2 KB, +4 KB, +8 KB, +16 KB, +32 KB, +64 KB
- Etki: L1: `mem.extSramKB` +2; L2: `mem.extSramKB` +4; L3: `mem.extSramKB` +8; L4: `mem.extSramKB` +16, `pwr.extramW` +10; L5: `mem.extSramKB` +32, `pwr.extramW` +10; L6: `mem.extSramKB` +64, `pwr.extramW` +10
- Kart: "More working memory for sample buffers in flight."
- Trade-off: "Large banks draw extra power."

### Flash Expansion (`flash_expansion`)

- memory, Infrastructure; 4 seviye (dinamik üst sınır: `mcu.flashMaxLevel`); maliyet 15.0K → 5.00B, tablo
- Seviye koşulları: L3 için RTOS; L4 için Additional Controller Node
- Seviyeler: +32 KB, +64 KB, +1 MB QSPI Flash, +16 MB eMMC
- Etki: L1: `mem.flashExtKB` +32; L2: `mem.flashExtKB` +64; L3: `mem.flashExtKB` +1,024; L4: `mem.flashExtKB` +16,384
- Kart: "Room for a bigger firmware image. Unblocks upgrades that do not fit."

### Buffer Optimization (`buffer_optimization`)

- memory, Infrastructure, firmware; 3 seviye; maliyet 2.50K → 800K, tablo
- Seviyeler: Ring Buffers, Packed Samples, In-place Processing
- Etki: L1: `mem.bufferMult` ×0.7, `fw.flashKB` +0.5; L2: `mem.bufferMult` ×0.75, `fw.flashKB` +0.5; L3: `mem.bufferMult` ×0.8, `wl.computeCycles` +300, `fw.flashKB` +1
- Kart: "Each operation in flight needs less RAM."
- Trade-off: "In-place processing costs a few extra cycles."

### UART Upgrade (`uart_upgrade`)

- communication, Infrastructure; 5 seviye (dinamik üst sınır: `mcu.uartMaxLevel`); maliyet 50 → 120K, tablo
- Seviyeler: 19200 baud, 38400 baud, 57600 baud, 115200 baud, 230400 baud
- Etki: L1: `link.uartBaud` =19,200, `pwr.linkmW` +1; L2: `link.uartBaud` =38,400, `pwr.linkmW` +1; L3: `link.uartBaud` =57,600, `pwr.linkmW` +1; L4: `link.uartBaud` =115,200, `pwr.linkmW` +1; L5: `link.uartBaud` =230,400, `pwr.linkmW` +1
- Kart: "Faster serial link to the host. More telemetry bytes per second."

### Protocol Optimization (`binary_protocol`)

- communication, Infrastructure, firmware; 2 seviye; maliyet 20.0K → 2.00M, tablo
- Seviyeler: Binary Framing, Delta Encoding
- Etki: L1: `wl.bytesPerOp` ×0.5, `wl.computeCycles` +100, `fw.flashKB` +1; L2: `wl.bytesPerOp` ×0.7, `wl.computeCycles` +400, `fw.flashKB` +1.5
- Kart: "Sends fewer bytes per operation."
- Trade-off: "Encoding costs CPU cycles."

### Improved Power Supply (`power_supply`)

- energy, Infrastructure; 4 seviye; maliyet 150K → 100M, tablo
- Seviye koşulları: L4 için RTOS
- Seviyeler: 500 mW, 1 W, 2 W, 5 W
- Etki: L1: `pwr.supplymW` =500; L2: `pwr.supplymW` =1,000; L3: `pwr.supplymW` =2,000; L4: `pwr.supplymW` =5,000
- Kart: "A stronger regulator. Raises the power budget."

### Watchdog Timer (`watchdog_timer`)

- reliability, Infrastructure; 1 seviye; maliyet 15.0K
- Etki: `rel.offlineEff` +0.25, `cpu.overheadFrac` +0.005, `fw.flashKB` +0.5
- Kart: "Resets a hung system automatically. The system keeps running better while you are away."
- Trade-off: "Feeding the watchdog costs a little CPU time."

### 32-bit MCU Upgrade (`mcu_32bit`)

- processing, Infrastructure; 1 seviye; maliyet 250K
- Çağ anahtarı: koşullar sağlanmadan kilitli olarak görünür
- Etki: `sys.era` =2, `mcu.baseClockMHz` =16, `mcu.clockTrack` =32, `mcu.clockStep` =0.95, `mcu.archFactor` =0.4, `mcu.isrFactor` =0.7, `mcu.nJPerCycle` =2, `pwr.voltPerClockLevel` =0.1, `mcu.sramKB` =32, `mcu.flashKB` =64, `mcu.sensorExpMax` =15, `mcu.samplingMaxLevel` =12, `mcu.stageMaxLevel` =7, `mcu.uartMaxLevel` =5, `mcu.sramMaxLevel` =6, `mcu.flashMaxLevel` =4, `pwr.boardmW` =40, `mem.bwMBps` =100
- Kart: "Moves the system to a 32-bit ARM Cortex-M class MCU: wider data path, PLL clock, more memory and peripherals."
- Trade-off: "Starts at 16 MHz: clock upgrades start over on the new chip."

## Era 2: Advanced Microcontroller

### Clock Speed Upgrade (PLL) (`clock_speed_32`)

- processing, Infrastructure; 14 seviye (dinamik üst sınır: `mcu.clock32Max`); maliyet 20.0K → 9.01M, ×1.6
- Koşul: 32-bit MCU Upgrade
- Emekli: High-performance SoC alınınca
- Etki: seviye başına `clock.level32` +1
- Kart: "Raises the PLL multiplier of the 32-bit core."
- Trade-off: "Higher clocks need higher core voltage: power grows faster than speed."

### Hardware FPU (`fpu_enable`)

- processing, Infrastructure; 1 seviye; maliyet 4.00M
- Koşul: 32-bit MCU Upgrade
- Etki: `cpu.fpuMult` ×0.55, `fw.flashKB` −1
- Kart: "Floating-point math in hardware instead of software emulation."

### DMA Controller (`dma_controller`)

- firmware, Infrastructure; 1 seviye; maliyet 1.50M
- Koşul: 32-bit MCU Upgrade, Interrupt-driven Firmware
- Etki: `cpu.dma` =1, `cpu.copyMult` ×0.2, `cpu.sampleIsrMult` ×0.2, `mem.staticB` +1,024, `wl.ramPerOps` ×1.1, `fw.flashKB` +3
- Kart: "Moves peripheral data into memory without continuous CPU involvement."
- Trade-off: "DMA descriptors and buffers need RAM."

### RTOS (`rtos`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 10.0M
- Koşul: 32-bit MCU Upgrade, State Machine Firmware, araştırma: Real-time Kernel Design
- Çağ anahtarı: koşullar sağlanmadan kilitli olarak görünür
- Etki: `sys.era` =3, `sched.k` =0.008, `cpu.overheadFrac` +0.03, `mem.staticB` +6,144, `fw.flashKB` +16
- Kart: "A real-time kernel schedules many tasks with almost no jitter."
- Trade-off: "Kernel RAM, flash and a constant scheduling overhead."

### SPI Communication (`spi_link`)

- communication, Infrastructure; 2 seviye; maliyet 2.00M → 8.00M, tablo
- Koşul: 32-bit MCU Upgrade
- Seviye koşulları: L2 için DMA Controller
- Seviyeler: SPI @ 2 MHz, SPI @ 8 MHz (DMA)
- Etki: L1: `link.spiMbps` =2, `pwr.linkmW` +120, `fw.flashKB` +20; L2: `link.spiMbps` =8, `pwr.linkmW` +20
- Kart: "A synchronous high-speed link to the host."
- Trade-off: "The transceiver and its driver cost power and flash."

### Power Management (`power_management`)

- energy, Infrastructure, firmware; 1 seviye; maliyet 2.00M
- Koşul: Interrupt-driven Firmware
- Etki: `pwr.sleep` =1, `cpu.isrPerSample` +40, `fw.flashKB` +3
- Kart: "The CPU sleeps whenever it has nothing to do."
- Trade-off: "Waking up costs a few cycles per sample."

### Dynamic Clock Scaling (`dynamic_clock_scaling`)

- energy, Infrastructure, firmware; 1 seviye; maliyet 8.00M
- Koşul: Power Management, 32-bit MCU Upgrade
- Etki: `pwr.voltPerClockLevel` ×0.4, `fw.flashKB` +2
- Kart: "Scales voltage with the clock (DVFS). High clocks cost less energy."

### Heat Sink (`heat_sink`)

- cooling, Infrastructure; 1 seviye; maliyet 600K
- Etki: `th.rth` ×0.55
- Kart: "Aluminium fins spread the heat. The chip stays cooler at the same power."

### Active Cooling (`active_cooling`)

- cooling, Infrastructure; 1 seviye; maliyet 4.00M
- Koşul: Heat Sink
- Seviyeler: Cooling Fan
- Etki: `th.rth` ×0.45, `pwr.extramW` +150
- Kart: "A fan pushes air through the heat sink."
- Trade-off: "The fan itself needs power."

### Bottleneck Analyzer (`bottleneck_analyzer`)

- automation, Automation, firmware; 1 seviye; maliyet 50.0K
- Koşul: 32-bit MCU Upgrade
- Etki: `auto.advisor` =1
- Kart: "Profiles the system and marks the upgrade with the fastest payback as Recommended."

## Era 3: Real-time Systems

### I2C Sensor Bus Expansion (`sensor_hub`)

- workload, Infrastructure; 1 seviye; maliyet 10.0M
- Koşul: RTOS
- Etki: `mcu.sensorExpMax` +16, `pwr.boardmW` +10, `fw.flashKB` +2
- Kart: "Port expanders and an I2C sensor bus: room for 16 more sensors."

### High-speed ADC (`high_speed_adc`)

- workload, Infrastructure; 1 seviye; maliyet 30.0M
- Koşul: RTOS, araştırma: High-speed Data Acquisition
- Etki: `mcu.samplingMaxLevel` +4, `pwr.sensormW` +1, `fw.flashKB` +2
- Kart: "A faster converter allows sampling rates up to 5 kHz."
- Trade-off: "Each sensor channel draws a little more power."

### Real-time Control Loop (`rt_control`)

- workload, Production; 4 seviye; maliyet 15.0M → 1.50B, tablo
- Koşul: RTOS, araştırma: Real-time Control Theory
- Seviyeler: PID Control Loop, Field-oriented Motor Control, Model Predictive Control, Safety Monitor (SIL 2)
- Etki: L1: `wl.computeCycles` +6,000, `wl.valuePerOp` ×1.8, `wl.tasks` +1, `rel.deadlineBase` +0.012, `fw.flashKB` +4, `wl.memTraffic` +128; L2: `wl.dspCycles` +12,000, `wl.valuePerOp` ×1.8, `wl.tasks` +1, `fw.flashKB` +6, `wl.memTraffic` +256; L3: `wl.computeCycles` +40,000, `wl.valuePerOp` ×2.4, `wl.ramPerOps` +4, `wl.tasks` +1, `fw.flashKB` +10, `wl.memTraffic` +1,024; L4: `wl.computeCycles` +8,000, `wl.valuePerOp` ×1.6, `wl.tasks` +1, `fw.flashKB` +8
- Kart: "Closes the loop: the system now drives actuators, with hard deadlines."
- Trade-off: "Real-time tasks miss deadlines when the CPU runs near 100 %."

### Priority Scheduling (`priority_scheduling`)

- firmware, Infrastructure, firmware; 2 seviye; maliyet 6.00M → 60.0M, tablo
- Koşul: RTOS, araştırma: Priority-based Scheduling
- Seviyeler: Fixed-priority Preemptive, Earliest Deadline First
- Etki: L1: `sched.k` ×0.75, `rel.deadlineMult` ×0.45, `fw.flashKB` +2; L2: `sched.k` ×0.8, `rel.deadlineMult` ×0.5, `cpu.overheadFrac` +0.004, `fw.flashKB` +3
- Kart: "Urgent tasks preempt less urgent ones, so deadlines are met under load."
- Trade-off: "EDF needs a little more kernel bookkeeping."

### Message Queues (`message_queues`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 12.0M
- Koşul: RTOS, araştırma: Inter-task Communication
- Etki: `par.sync` ×0.7, `rel.deadlineMult` ×0.8, `mem.staticB` +2,048, `fw.flashKB` +3
- Kart: "Tasks hand data over through queues instead of shared variables."
- Trade-off: "Queue storage needs static RAM."

### Task Synchronization (`task_sync`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 20.0M
- Koşul: RTOS, araştırma: Inter-task Communication
- Etki: `par.sync` ×0.7, `sched.k` ×0.9, `mem.staticB` +512, `fw.flashKB` +2
- Kart: "Mutexes with priority inheritance and semaphores. Prevents deadlocks and priority inversion."

### Memory Pool Allocator (`memory_pool`)

- memory, Infrastructure, firmware; 1 seviye; maliyet 8.00M
- Koşul: RTOS, araştırma: Memory Management
- Etki: `mem.staticB` ×0.85, `wl.ramPerOps` ×0.9, `fw.flashKB` +2
- Kart: "Fixed-size blocks instead of malloc: no fragmentation, no leaks."

### Zero-copy Processing (`zero_copy`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 30.0M
- Koşul: RTOS, araştırma: Memory Management
- Etki: `cpu.copyMult` ×0.2, `wl.ramPerOps` ×0.75, `mem.trafficMult` ×0.7, `fw.flashKB` +2
- Kart: "Tasks pass pointers to buffers instead of copying the data."

### External SDRAM (`external_memory`)

- memory, Infrastructure; 2 seviye; maliyet 50.0M → 600M, tablo
- Koşul: RTOS, araştırma: Memory Management
- Seviyeler: +256 KB SDRAM, +1 MB SDRAM
- Etki: L1: `mem.extSramKB` +256, `pwr.extramW` +40, `rel.faultBase` +0.004; L2: `mem.extSramKB` +1,024, `pwr.extramW` +60
- Kart: "A large external memory chip on the memory bus."
- Trade-off: "Power, and occasional bit flips (faults)."

### Instruction & Data Cache (`cache`)

- memory, Infrastructure; 1 seviye; maliyet 40.0M
- Koşul: RTOS
- Etki: `mcu.archFactor` ×0.85, `mem.trafficMult` ×0.6
- Kart: "Keeps hot code and data close to the core: fewer stall cycles and less memory traffic."

### Superscalar MCU Upgrade (`mcu_m7`)

- processing, Infrastructure; 1 seviye; maliyet 40.0M
- Koşul: RTOS, araştırma: Superscalar Microarchitecture
- Etki: `mcu.archFactor` =0.28, `mcu.clockStep` =1.4, `mcu.nJPerCycle` =1.6, `pwr.voltPerClockLevel` =0.06, `mcu.clock32Max` =14, `mcu.sramKB` =512, `mem.bwMBps` =400, `pwr.boardmW` +20
- Kart: "A dual-issue Cortex-M7 class core with a faster PLL: up to 330 MHz and 512 KB SRAM."
- Trade-off: "More power per MHz at the top of the clock range."

### Thermal Interface Pads (`thermal_pad`)

- cooling, Infrastructure; 1 seviye; maliyet 30.0M
- Koşul: RTOS
- Etki: `th.rth` ×0.85
- Kart: "Better thermal contact between chips and the heat sink."

### Hot-path Optimization (`instruction_optimization`)

- processing, Infrastructure, firmware; 1 seviye; maliyet 25.0M
- Koşul: RTOS
- Etki: `wl.computeCycles` ×0.85, `wl.dspCycles` ×0.85, `fw.flashKB` +2
- Kart: "Profiles the firmware and rewrites the hottest loops by hand."

### DSP Instruction Extension (`dsp_extension`)

- processing, Infrastructure, firmware; 1 seviye; maliyet 60.0M
- Koşul: RTOS, araştırma: DSP Instruction Sets
- Etki: `cpu.dspMult` ×0.5, `cpu.cyclesPerMac` ×0.5, `fw.flashKB` +4
- Kart: "SIMD multiply-accumulate instructions halve the cost of signal-processing code."

### Dual-core MCU (`dual_core`)

- processing, Infrastructure; 1 seviye; maliyet 150M
- Koşul: RTOS, araştırma: Symmetric Multiprocessing
- Etki: `cpu.cores` =2, `pwr.boardmW` +25, `mcu.sramKB` +64
- Kart: "A second core; the RTOS runs tasks on both (SMP)."
- Trade-off: "Cores must synchronise: parallel efficiency below 100 %. Double dynamic power."

### CRC Error Detection (`crc`)

- reliability, Infrastructure, firmware; 1 seviye; maliyet 25.0M
- Koşul: RTOS, araştırma: Error Detection & Recovery
- Etki: `rel.faultMult` ×0.5, `wl.computeCycles` +150, `fw.flashKB` +1
- Kart: "Checksums detect corrupted frames so they can be resent instead of trusted."

### Fault Recovery (`fault_recovery`)

- reliability, Infrastructure, firmware; 1 seviye; maliyet 100M
- Koşul: Watchdog Timer, RTOS, araştırma: Error Detection & Recovery
- Etki: `rel.faultMult` ×0.8, `rel.offlineEff` +0.05, `fw.flashKB` +4
- Kart: "Restarts only the failed task instead of the whole system. Resets cost much less time."

### CAN Bus (`can_bus`)

- communication, Infrastructure; 2 seviye; maliyet 40.0M → 500M, tablo
- Koşul: RTOS, araştırma: Fieldbus Networking
- Seviyeler: CAN 2.0 (1 Mbit/s), CAN FD (5 Mbit/s)
- Etki: L1: `net.mbps` =1, `net.eff` =0.5, `pwr.linkmW` +30, `fw.flashKB` +6, `par.sync` ×0.9; L2: `net.mbps` =5, `net.eff` =0.6, `pwr.linkmW` +10, `rel.faultMult` ×0.9
- Kart: "A robust multi-node fieldbus. Required before more controllers can join the system."
- Trade-off: "Slow compared to SPI; its value is reliability and arbitration."

### R&D Lab (`rnd_lab`)

- automation, Automation; 3 seviye; maliyet 50.0M → 300B, tablo
- Koşul: RTOS
- Seviyeler: Second Research Slot, Lab Equipment, Simulation Cluster
- Etki: L1: `rnd.slots` +1; L2: `rnd.speed` ×1.5; L3: `rnd.speed` ×1.5
- Kart: "More engineers: research runs in parallel and finishes sooner."

### Auto-buyer: Workload (`auto_buyer_prod`)

- automation, Automation, firmware; 1 seviye; maliyet 200M
- Koşul: RTOS, araştırma: Automated Procurement
- Etki: `auto.buyProd` =1
- Kart: "Buys workload upgrades automatically when they raise income and fit your spending limit."

## Era 4: Distributed Embedded Systems

### Additional Controller Node (`node_expansion`)

- workload, Production; 7 seviye; maliyet 1.00B → 309B, ×2.6
- Koşul: CAN Bus, araştırma: Distributed Embedded Systems
- Çağ anahtarı: koşullar sağlanmadan kilitli olarak görünür
- Seviyeler: 2 nodes, 3 nodes, 4 nodes, 5 nodes, 6 nodes, 7 nodes, 8 nodes
- Etki: L1: `sys.era` =4, `sys.nodes` +1, `rel.faultBase` +0.004; L2: `sys.nodes` +1, `rel.faultBase` +0.004; L3: `sys.nodes` +1, `rel.faultBase` +0.004; L4: `sys.nodes` +1, `rel.faultBase` +0.004; L5: `sys.nodes` +1, `rel.faultBase` +0.004; L6: `sys.nodes` +1, `rel.faultBase` +0.004; L7: `sys.nodes` +1, `rel.faultBase` +0.004
- Kart: "Another controller board with its own sensors joins the system over the fieldbus."
- Trade-off: "Nodes must coordinate (parallel efficiency), share the network and the power supply, and add failure points."

### Distributed Applications (`distributed_apps`)

- workload, Production; 3 seviye; maliyet 4.00B → 35.0B, tablo
- Koşul: Additional Controller Node, araştırma: Distributed Applications
- Seviyeler: Cross-node Sensor Fusion, Predictive Maintenance, Fleet Coordination
- Etki: L1: `wl.computeCycles` +20,000, `wl.valuePerOp` ×2, `wl.bytesPerOp` ×1.5, `wl.tasks` +1, `fw.flashKB` +16, `wl.memTraffic` +2,048; L2: `wl.dspCycles` +30,000, `wl.valuePerOp` ×2.2, `wl.tasks` +1, `fw.flashKB` +24, `wl.memTraffic` +4,096; L3: `wl.computeCycles` +25,000, `wl.valuePerOp` ×2.5, `net.overhead` ×1.3, `wl.tasks` +1, `fw.flashKB` +32
- Kart: "Applications that combine data from every node into higher-value results."
- Trade-off: "More cycles, network traffic and tasks per operation."

### Industrial Ethernet (`ethernet`)

- communication, Infrastructure; 2 seviye; maliyet 2.00B → 30.0B, tablo
- Koşul: Additional Controller Node, araştırma: Industrial Ethernet
- Seviyeler: 100 Mbit/s, Gigabit
- Etki: L1: `net.mbps` =100, `net.eff` =0.8, `pwr.linkmW` +150, `fw.flashKB` +48, `mem.staticB` +16,384; L2: `net.mbps` =1,000, `pwr.linkmW` +300
- Kart: "A switched Ethernet backbone between the nodes and the host."
- Trade-off: "The TCP/IP stack needs RAM and flash; PHYs need power."

### Clock Synchronization (PTP) (`time_sync`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 8.00B
- Koşul: Additional Controller Node, araştırma: Clock Synchronization
- Etki: `par.sync` ×0.6, `rel.deadlineMult` ×0.7, `fw.flashKB` +8
- Kart: "All nodes share one microsecond-accurate time base, so they coordinate with less waiting."

### Dedicated I/O Controller (`dedicated_controller`)

- processing, Infrastructure; 1 seviye; maliyet 6.00B
- Koşul: Additional Controller Node, araştırma: Dedicated Controllers
- Etki: `mcu.isrFactor` ×0.3, `rel.deadlineMult` ×0.6, `pwr.boardmW` +30
- Kart: "A small co-processor on each node handles sensor interrupts so the main core does not have to."
- Trade-off: "One more chip per node to power."

### Communication Offloading (`comm_offload`)

- communication, Infrastructure; 1 seviye; maliyet 20.0B
- Koşul: Additional Controller Node, araştırma: Dedicated Controllers
- Etki: `cpu.isrPerByte` ×0.2, `cpu.copyMult` ×0.5, `net.eff` ×1.15, `net.overhead` ×0.6
- Kart: "The network controller handles framing and checksums in hardware."

### Distributed Load Balancing (`load_balancer`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 30.0B
- Koşul: Additional Controller Node, araştırma: Distributed Applications
- Etki: `par.sync` ×0.7, `fw.flashKB` +12
- Kart: "Moves work to whichever node has spare capacity."

### Redundant Controller (`redundant_controller`)

- reliability, Infrastructure; 1 seviye; maliyet 15.0B
- Koşul: Additional Controller Node, araştırma: Fault-tolerant Design
- Etki: `rel.faultMult` ×0.5, `pwr.boardmW` +60
- Kart: "A hot-standby controller takes over when a node fails."
- Trade-off: "Standby hardware draws power on every node."

### Fault-tolerant Firmware (`fault_tolerance`)

- reliability, Infrastructure, firmware; 1 seviye; maliyet 40.0B
- Koşul: Additional Controller Node, araştırma: Fault-tolerant Design
- Etki: `rel.faultMult` ×0.5, `rel.deadlineMult` ×0.9, `cpu.overheadFrac` +0.01, `fw.flashKB` +20
- Kart: "Checkpoints, voting and graceful degradation keep results correct when parts fail."
- Trade-off: "Checks cost about 1 % CPU time."

### ECC Memory (`ecc_memory`)

- memory, Infrastructure; 1 seviye; maliyet 10.0B
- Koşul: Additional Controller Node, araştırma: Error-correcting Codes
- Etki: `rel.faultMult` ×0.6, `wl.ramPerOps` ×1.05
- Kart: "Error-correcting codes repair single-bit flips in memory."
- Trade-off: "Check bits use some memory."

### Power Distribution Network (`power_distribution`)

- energy, Infrastructure; 5 seviye; maliyet 800M → 50.0T, tablo
- Koşul: CAN Bus, araştırma: Power Distribution
- Seviye koşulları: L4 için High-performance SoC; L5 için Neural Processing Unit
- Seviyeler: 8 W bus, 30 W bus, 120 W bus, 500 W rack supply, 2 kW rack supply
- Etki: L1: `pwr.supplymW` =8,000; L2: `pwr.supplymW` =30,000; L3: `pwr.supplymW` =120,000; L4: `pwr.supplymW` =500,000; L5: `pwr.supplymW` =2.00M
- Kart: "A 24 V backbone with point-of-load converters feeds every node."

### Efficient Voltage Regulators (`voltage_regulator`)

- energy, Infrastructure; 1 seviye; maliyet 3.00B
- Koşul: Additional Controller Node
- Etki: `mcu.nJPerCycle` ×0.8, `pwr.boardmW` ×0.85
- Kart: "Switching regulators with tighter voltage margins waste less energy."

### Auto-buyer: Infrastructure (`auto_buyer_infra`)

- automation, Automation, firmware; 1 seviye; maliyet 10.0B
- Koşul: Additional Controller Node, araştırma: Rule-based Automation
- Etki: `auto.buyInfra` =1
- Kart: "IF a resource is the bottleneck AND an upgrade relieves it within your spending limit THEN buy it."

### Automatic Fault Recovery (`auto_fault_recovery`)

- automation, Automation, firmware; 1 seviye; maliyet 15.0B
- Koşul: Additional Controller Node, araştırma: Automatic Fault Recovery
- Etki: `auto.faultRecovery` =1
- Kart: "System events are diagnosed and fixed automatically within seconds."

## Era 5: High-performance Embedded Computing

### High-performance SoC (`hp_soc`)

- processing, Infrastructure; 1 seviye; maliyet 120B
- Koşul: Additional Controller Node L3, araştırma: Multi-core SoC Architecture
- Çağ anahtarı: koşullar sağlanmadan kilitli olarak görünür
- Etki: `sys.era` =5, `mcu.baseClockMHz` =400, `mcu.clockTrack` =64, `mcu.clockStep` =0.25, `cpu.cores` =4, `mcu.archFactor` =0.2, `mcu.isrFactor` =0.5, `mcu.nJPerCycle` =0.6, `pwr.voltPerClockLevel` =0.06, `mcu.sramKB` =2,048, `mcu.flashKB` =65,536, `mem.bwMBps` =3,200, `pwr.boardmW` =600, `mcu.samplingMaxLevel` =12, `th.maxC` =105, `th.rth` ×0.5
- Kart: "Each node gets a quad-core application processor with caches, an on-chip interconnect and industrial-grade silicon."
- Trade-off: "Restarts at 400 MHz; a much bigger power and heat budget per node."

### SoC Clock Scaling (`clock_speed_soc`)

- processing, Infrastructure; 12 seviye; maliyet 50.0B → 2.98T, ×1.45
- Koşul: High-performance SoC
- Seviyeler: 500 MHz, 600 MHz, 700 MHz, 800 MHz, 900 MHz, 1000 MHz, 1100 MHz, 1200 MHz, 1300 MHz, 1400 MHz, 1500 MHz, 1600 MHz
- Etki: seviye başına `clock.level64` +1
- Kart: "Higher operating points for the SoC cores."
- Trade-off: "Power grows with clock and voltage; heat follows."

### Many-core Processing (`multi_core`)

- processing, Infrastructure; 2 seviye; maliyet 300B → 3.00T, tablo
- Koşul: High-performance SoC, araştırma: Many-core Processing
- Seviyeler: 8 cores, 16 cores
- Etki: L1: `cpu.cores` =8, `pwr.boardmW` +400; L2: `cpu.cores` =16, `pwr.boardmW` +800
- Kart: "More cores per node for parallel tasks."
- Trade-off: "Synchronisation overhead grows with every core."

### Ultra-high-speed Acquisition (`sampling_hs`)

- workload, Infrastructure; 1 seviye; maliyet 100B
- Koşul: High-performance SoC, araştırma: High-performance Signal Chains
- Etki: `mcu.samplingMaxLevel` +4, `pwr.sensormW` +2
- Kart: "Sigma-delta front ends allow sampling rates up to 20 kHz."

### Advanced Signal Chains (`hp_dsp_pipeline`)

- workload, Production; 3 seviye; maliyet 200B → 8.00T, tablo
- Koşul: High-performance SoC, araştırma: High-performance Signal Chains
- Seviyeler: Vibration Spectrum Analysis, Adaptive Beamforming, Radar Imaging
- Etki: L1: `wl.dspCycles` +200,000, `wl.valuePerOp` ×2.2, `wl.memTraffic` +65,536, `wl.tasks` +1, `fw.flashKB` +256; L2: `wl.dspCycles` +600,000, `wl.valuePerOp` ×2.4, `wl.memTraffic` +262,144, `wl.tasks` +1, `fw.flashKB` +512; L3: `wl.dspCycles` +2.00M, `wl.valuePerOp` ×3, `wl.bytesPerOp` ×3, `wl.memTraffic` +1.05M, `wl.tasks` +1, `fw.flashKB` +1,024
- Kart: "Heavy signal processing that turns raw waveforms into high-value insight."
- Trade-off: "Huge DSP load and memory traffic per operation."

### DSP Coprocessor (`dsp_coprocessor`)

- acceleration, Infrastructure; 2 seviye; maliyet 150B → 1.50T, tablo
- Koşul: High-performance SoC, araştırma: Digital Signal Processors
- Seviyeler: DSP Core, Dual DSP Cores
- Etki: L1: `acc.dsp` =1, `acc.dspRate` =2.00T, `acc.dspmW` =800; L2: `acc.dspRate` ×2, `acc.dspmW` ×1.8
- Kart: "A dedicated signal processor takes all DSP-class work off the CPU."
- Trade-off: "Becomes its own bottleneck (Accelerator) and draws power."

### FPGA Accelerator (`fpga_fabric`)

- acceleration, Infrastructure; 1 seviye; maliyet 4.00T
- Koşul: DSP Coprocessor, araştırma: Reconfigurable Logic
- Etki: `acc.dspRate` ×6, `acc.dspmW` +2,500
- Kart: "Signal chains are synthesised into reconfigurable logic: massively parallel pipelines."
- Trade-off: "Expensive and power hungry."

### DDR Memory (`ddr_memory`)

- memory, Infrastructure; 2 seviye; maliyet 200B → 2.00T, tablo
- Koşul: High-performance SoC, araştırma: High-bandwidth Memory Systems
- Seviyeler: DDR4 (12.8 GB/s), LPDDR5 (51.2 GB/s)
- Etki: L1: `mem.bwMBps` =12,800, `mem.extSramKB` +1.05M, `pwr.extramW` +1,500; L2: `mem.bwMBps` =51,200, `pwr.extramW` +500
- Kart: "Gigabytes of external memory with a wide, fast interface."
- Trade-off: "Memory chips and their PHY draw significant power."

### Multi-level Cache (`cache_hierarchy`)

- memory, Infrastructure; 1 seviye; maliyet 300B
- Koşul: High-performance SoC, araştırma: High-bandwidth Memory Systems
- Etki: `mem.trafficMult` ×0.5, `mcu.archFactor` ×0.9
- Kart: "Shared L2/L3 caches keep working sets on chip."

### Memory Compression (`memory_compression`)

- memory, Infrastructure, firmware; 1 seviye; maliyet 800B
- Koşul: High-performance SoC, araştırma: High-bandwidth Memory Systems
- Etki: `mem.trafficMult` ×0.7, `wl.computeCycles` +5,000
- Kart: "Compresses data structures in memory: fewer bytes cross the memory bus."
- Trade-off: "Compression costs CPU cycles."

### Memory Management Unit (`mmu_protection`)

- reliability, Infrastructure, firmware; 1 seviye; maliyet 400B
- Koşul: High-performance SoC
- Etki: `rel.faultMult` ×0.8, `cpu.overheadFrac` +0.005
- Kart: "Isolates tasks in protected address spaces: a bug in one cannot corrupt another."
- Trade-off: "Address translation costs a little CPU time."

### High-speed Interconnect (`hs_interconnect`)

- communication, Infrastructure; 1 seviye; maliyet 1.00T
- Koşul: High-performance SoC, Industrial Ethernet, araştırma: High-speed Interconnects
- Etki: `net.mbps` =10,000, `net.eff` =0.9, `pwr.linkmW` +500
- Kart: "A 10 Gbit/s time-sensitive network backbone."

### Advanced Heat Sink (`advanced_heat_sink`)

- cooling, Infrastructure; 1 seviye; maliyet 300B
- Koşul: High-performance SoC, araştırma: Advanced Thermal Engineering
- Etki: `th.rth` ×0.3
- Kart: "Heat pipes and a vapour chamber spread heat across a large fin stack."

### Liquid Cooling (`liquid_cooling`)

- cooling, Infrastructure; 1 seviye; maliyet 1.50T
- Koşul: Advanced Heat Sink, araştırma: Advanced Thermal Engineering
- Etki: `th.rth` ×0.25, `pwr.sharedmW` +2,000
- Kart: "Cold plates and a pump carry heat away from every node."
- Trade-off: "The pump needs power."

### Power Gating (`power_gating`)

- energy, Infrastructure; 1 seviye; maliyet 500B
- Koşul: High-performance SoC, araştırma: Power Gating
- Etki: `pwr.accelGating` =0.3, `pwr.sleepRatio` ×0.5
- Kart: "Switches off idle accelerators and cores completely."

### Research Automation (`research_queue`)

- automation, Automation, firmware; 1 seviye; maliyet 1.00T
- Koşul: High-performance SoC, araştırma: Research Automation
- Etki: `auto.research` =1
- Kart: "Starts the next affordable research automatically whenever a slot is free."

## Era 6: Intelligent Embedded Systems

### Neural Processing Unit (`npu`)

- acceleration, Infrastructure; 1 seviye; maliyet 10.0T
- Koşul: High-performance SoC, araştırma: Neural Network Inference
- Çağ anahtarı: koşullar sağlanmadan kilitli olarak görünür
- Etki: `sys.era` =6, `acc.npu` =1, `acc.npuMacs` =2.00T, `acc.npumW` =3,000, `wl.nnMacs` +500,000, `wl.valuePerOp` ×2.5, `wl.tasks` +1, `wl.memTraffic` +65,536, `fw.flashKB` +4,096
- Kart: "A neural accelerator on every node runs its first model: anomaly detection on the sensor stream."
- Trade-off: "Model weights flood the memory bus; the NPU needs watts."

### Edge AI Models (`ai_models`)

- workload, Production; 3 seviye; maliyet 20.0T → 1.00Qa, tablo
- Koşul: Neural Processing Unit, araştırma: Edge AI Applications
- Seviyeler: Pattern Recognition, Predictive Digital Twin, Sensor Foundation Model
- Etki: L1: `wl.nnMacs` +2.00M, `wl.valuePerOp` ×2.2, `wl.memTraffic` +131,072, `wl.tasks` +1; L2: `wl.nnMacs` +10.0M, `wl.valuePerOp` ×2.5, `wl.memTraffic` +524,288, `wl.tasks` +1; L3: `wl.nnMacs` +100M, `wl.valuePerOp` ×3.5, `wl.memTraffic` +2.10M, `wl.tasks` +1
- Kart: "Larger neural networks extract far more value from every sample."
- Trade-off: "Orders of magnitude more MACs and memory traffic."

### Computer Vision (`vision_pipeline`)

- workload, Production; 2 seviye; maliyet 200T → 800T, tablo
- Koşul: Neural Processing Unit, araştırma: Computer Vision
- Seviyeler: Camera Sensor Fusion, Object Detection & Tracking
- Etki: L1: `wl.bytesPerOp` ×4, `wl.valuePerOp` ×3, `wl.nnMacs` +20.0M, `wl.memTraffic` +262,144, `wl.tasks` +1; L2: `wl.nnMacs` +100M, `wl.valuePerOp` ×2.5, `wl.memTraffic` +1.05M, `wl.tasks` +1
- Kart: "Cameras join the sensor stream; networks understand the scene."
- Trade-off: "Image data is heavy on the network and the memory bus."

### NPU Scaling (`npu_scaling`)

- acceleration, Infrastructure; 5 seviye; maliyet 40.0T → 3.24Qa, ×3
- Koşul: Neural Processing Unit
- Seviyeler: 4 TOPS, 8 TOPS, 16 TOPS, 32 TOPS, 64 TOPS
- Etki: seviye başına `acc.npuMacs` ×2, `acc.npumW` ×1.5
- Kart: "More neural compute tiles per node."
- Trade-off: "Each doubling costs 50 % more NPU power."

### INT8 Quantization (`quantization`)

- acceleration, Infrastructure, firmware; 1 seviye; maliyet 50.0T
- Koşul: Neural Processing Unit, araştırma: Model Compression
- Etki: `acc.npuMacs` ×2, `mem.trafficMult` ×0.5, `wl.valuePerOp` ×0.97
- Kart: "8-bit integer weights: twice the NPU throughput and half the memory traffic."
- Trade-off: "Slightly lower model accuracy (-3 % value per operation)."

### Model Pruning (`pruning`)

- acceleration, Infrastructure, firmware; 1 seviye; maliyet 400T
- Koşul: Neural Processing Unit, araştırma: Model Compression
- Etki: `wl.nnMacs` ×0.6, `wl.valuePerOp` ×0.98
- Kart: "Removes weights that barely matter: 40 % fewer MACs."
- Trade-off: "Slightly lower model accuracy (-2 % value per operation)."

### HBM Stacked Memory (`hbm_memory`)

- memory, Infrastructure; 1 seviye; maliyet 300T
- Koşul: Neural Processing Unit, araştırma: Stacked Memory
- Etki: `mem.bwMBps` =400,000, `pwr.extramW` +3,000
- Kart: "Memory dies stacked next to the processor: hundreds of GB/s."
- Trade-off: "Power hungry."

### Heterogeneous Scheduler (`heterogeneous_computing`)

- firmware, Infrastructure, firmware; 1 seviye; maliyet 800T
- Koşul: Neural Processing Unit, araştırma: Heterogeneous Computing
- Etki: `par.sync` ×0.5, `rel.deadlineMult` ×0.5, `wl.computeCycles` ×0.8
- Kart: "Every task runs on the engine that suits it best: CPU, DSP, FPGA or NPU."

### Self-healing Firmware (`self_healing`)

- reliability, Infrastructure, firmware; 1 seviye; maliyet 500T
- Koşul: Neural Processing Unit
- Etki: `rel.faultMult` ×0.3, `rel.offlineEff` +0.1
- Kart: "Learns failure signatures and repairs state before faults spread."

### Autonomous Optimization (`autonomous_optimization`)

- automation, Automation, firmware; 1 seviye; maliyet 2.00Qa
- Koşul: Neural Processing Unit, araştırma: Autonomous Optimization
- Etki: `pwr.voltPerClockLevel` ×0.5, `th.maxC` +5, `rel.offlineEff` =1
- Kart: "The system tunes its own voltages, clocks and thermal limits. Runs at full efficiency while you are away."

### Custom ASIC (`custom_asic`)

- acceleration, Infrastructure; 1 seviye; maliyet 4.00Qa
- Koşul: Neural Processing Unit, araştırma: Custom Silicon
- Çağ anahtarı: koşullar sağlanmadan kilitli olarak görünür
- Etki: `acc.npuMacs` ×8, `acc.npumW` ×0.3, `acc.dspRate` ×4, `mcu.nJPerCycle` ×0.5, `wl.valuePerOp` ×1.5, `sys.complete` =1
- Kart: "Your whole architecture, frozen into custom silicon. The final generation of this system."

## Araştırma ağacı

Araştırma krediyi başta öder, sonra oyun zamanı ister (süreler araştırma hızı 1 içindir). Bitince adındaki yükseltmeleri açar.

| Era | Araştırma | Dal | Maliyet | Süre | Koşul | Açar |
|:-:|---|---|--:|--:|---|---|
| 2 | Real-time Kernel Design (`r_rtos`) | firmware | 1.50M | 1m 30s | 32-bit MCU Upgrade, State Machine Firmware | RTOS |
| 3 | Priority-based Scheduling (`r_scheduling`) | firmware | 3.00M | 2m 30s | RTOS | Priority Scheduling |
| 3 | Inter-task Communication (`r_ipc`) | firmware | 4.00M | 3m 00s | RTOS | Message Queues, Task Synchronization |
| 3 | Memory Management (`r_memory_mgmt`) | memory | 3.00M | 2m 30s | RTOS | Memory Pool Allocator, Zero-copy Processing, External SDRAM |
| 3 | Real-time Control Theory (`r_rt_control`) | computing | 5.00M | 3m 00s | Priority-based Scheduling | Real-time Control Loop |
| 3 | DSP Instruction Sets (`r_simd`) | computing | 4.00M | 4m 00s | RTOS | DSP Instruction Extension |
| 3 | Superscalar Microarchitecture (`r_mcu_arch`) | computing | 6.00M | 4m 00s | RTOS | Superscalar MCU Upgrade |
| 3 | Symmetric Multiprocessing (`r_smp`) | computing | 8.00M | 5m 00s | Inter-task Communication | Dual-core MCU |
| 3 | High-speed Data Acquisition (`r_hs_adc`) | computing | 6.00M | 4m 00s | RTOS | High-speed ADC |
| 3 | Error Detection & Recovery (`r_error_detection`) | reliability | 6.00M | 3m 00s | RTOS | CRC Error Detection, Fault Recovery |
| 3 | Fieldbus Networking (`r_fieldbus`) | communication | 6.00M | 5m 00s | RTOS | CAN Bus |
| 3 | Automated Procurement (`r_auto_buy`) | automation | 10.0M | 5m 00s | RTOS | Auto-buyer: Workload |
| 3 | Distributed Embedded Systems (`r_distributed`) | communication | 200M | 10m 00s | Fieldbus Networking, CAN Bus | Additional Controller Node |
| 4 | Power Distribution (`r_power_dist`) | energy | 100M | 5m 00s | Distributed Embedded Systems, CAN Bus | Power Distribution Network |
| 4 | Industrial Ethernet (`r_ethernet`) | communication | 400M | 8m 00s | Additional Controller Node | Industrial Ethernet |
| 4 | Distributed Applications (`r_dist_apps`) | computing | 600M | 10m 00s | Additional Controller Node | Distributed Applications, Distributed Load Balancing |
| 4 | Clock Synchronization (`r_time_sync`) | communication | 600M | 10m 00s | Industrial Ethernet | Clock Synchronization (PTP) |
| 4 | Dedicated Controllers (`r_offload`) | computing | 800M | 10m 00s | Additional Controller Node | Dedicated I/O Controller, Communication Offloading |
| 4 | Error-correcting Codes (`r_ecc`) | reliability | 800M | 10m 00s | Additional Controller Node | ECC Memory |
| 4 | Fault-tolerant Design (`r_fault_tolerance`) | reliability | 1.00B | 12m 00s | Error-correcting Codes | Redundant Controller, Fault-tolerant Firmware |
| 4 | Rule-based Automation (`r_auto_infra`) | automation | 800M | 12m 00s | Automated Procurement, Additional Controller Node | Auto-buyer: Infrastructure |
| 4 | Automatic Fault Recovery (`r_auto_recovery`) | automation | 1.00B | 12m 00s | Error Detection & Recovery, Additional Controller Node | Automatic Fault Recovery |
| 4 | Multi-core SoC Architecture (`r_soc`) | computing | 10.0B | 20m 00s | Distributed Applications, Additional Controller Node L3 | High-performance SoC |
| 5 | Many-core Processing (`r_multicore`) | computing | 200B | 20m 00s | High-performance SoC | Many-core Processing |
| 5 | Digital Signal Processors (`r_dsp`) | computing | 100B | 15m 00s | High-performance SoC | DSP Coprocessor |
| 5 | Reconfigurable Logic (`r_fpga`) | computing | 1.00T | 25m 00s | Digital Signal Processors | FPGA Accelerator |
| 5 | High-bandwidth Memory Systems (`r_ddr`) | memory | 150B | 15m 00s | High-performance SoC | DDR Memory, Multi-level Cache, Memory Compression |
| 5 | Advanced Thermal Engineering (`r_cooling`) | energy | 80.0B | 15m 00s | High-performance SoC | Advanced Heat Sink, Liquid Cooling |
| 5 | Power Gating (`r_power_gating`) | energy | 300B | 20m 00s | High-performance SoC | Power Gating |
| 5 | High-performance Signal Chains (`r_hp_apps`) | computing | 120B | 20m 00s | High-performance SoC | Ultra-high-speed Acquisition, Advanced Signal Chains |
| 5 | High-speed Interconnects (`r_interconnect`) | communication | 400B | 20m 00s | Industrial Ethernet, High-performance SoC | High-speed Interconnect |
| 5 | Research Automation (`r_auto_research`) | automation | 300B | 20m 00s | Rule-based Automation, High-performance SoC | Research Automation |
| 5 | Neural Network Inference (`r_npu`) | intelligence | 2.00T | 30m 00s | Digital Signal Processors, High-performance SoC | Neural Processing Unit |
| 6 | Edge AI Applications (`r_ai_apps`) | intelligence | 1.00T | 20m 00s | Neural Processing Unit | Edge AI Models |
| 6 | Computer Vision (`r_vision`) | intelligence | 4.00T | 25m 00s | Neural Processing Unit | Computer Vision |
| 6 | Model Compression (`r_quantization`) | intelligence | 2.00T | 20m 00s | Neural Processing Unit | INT8 Quantization, Model Pruning |
| 6 | Stacked Memory (`r_hbm`) | memory | 5.00T | 25m 00s | High-bandwidth Memory Systems, Neural Processing Unit | HBM Stacked Memory |
| 6 | Heterogeneous Computing (`r_heterogeneous`) | computing | 5.00T | 30m 00s | Neural Processing Unit | Heterogeneous Scheduler |
| 6 | Autonomous Optimization (`r_autonomy`) | automation | 20.0T | 30m 00s | Heterogeneous Computing | Autonomous Optimization |
| 6 | Custom Silicon (`r_asic`) | intelligence | 30.0T | 40m 00s | Heterogeneous Computing, Edge AI Applications | Custom ASIC |
| 7 | Radiation Effects Engineering (`r_radiation`) | reliability | 4.00Qa | 8m 00s | Custom ASIC | Radiation-hardened Process, Triple Modular Redundancy, Radiation Shielding, Latch-up Protection |
| 7 | Deep Space Communications (`r_deep_space_comms`) | communication | 3.00Qa | 6m 00s | Custom ASIC | Deep Space Link, Onboard Compression, Solid-state Recorder |
| 7 | Spacecraft Autonomy (`r_fdir`) | automation | 6.00Qa | 10m 00s | Custom ASIC, Automatic Fault Recovery, Self-healing Firmware | Memory Scrubbing, FDIR |

## Era 7: Final Mission: Carrington

Sistem tamamlanınca (Custom ASIC) açılan isteğe bağlı oyun sonu görevi. Tasarım: [MISSION_CARRINGTON.md](MISSION_CARRINGTON.md).
Görev yükseltmeleri yalnızca sondaya kurulur; yer sistemine dokunmaz. Fırlatma kapısı: sakin uzayda sonda, yer sisteminin başarılı işlemlerinin %20'sini döndürmeli.
Yolculuk 3m 00s, fırtına 12m 00s (her zaman ×1). Not: sakin uzaydaki aynı sondaya göre bilim oranı, S ≥ %90, A ≥ %75, B ≥ %55; her safe mode notu bir kademe düşürür.
AP ödülü: S+ 10, S 8, A 5, B 3, C 2. Her başarılı görev Flight Heritage'ı bir artırır (en çok 5).

Uzay ortamı (`space_env`, sondada her zaman açık): `pwr.supplymW` =45,000, `th.ambientC` =-20, `th.rth` ×2.5, `link.uartBaud` =0, `link.spiMbps` =0, `net.mbps` =0, `link.dsMBps` =10

### RTG Power Source (`rtg`)

- energy, Infrastructure, donanım (fırlatmada donar); 3 seviye; maliyet 2.00Qa → 12.0Qa, tablo
- Seviyeler: 70 W MMRTG, 100 W Dual MMRTG, 130 W Next-gen RTG
- Etki: L1: `pwr.supplymW` =70,000; L2: `pwr.supplymW` =100,000; L3: `pwr.supplymW` =130,000
- Kart: "Plutonium decay heat turned into electricity. The probe's whole power budget."

### Radiation-hardened Process (`rad_hard_process`)

- reliability, Infrastructure, donanım (fırlatmada donar); 1 seviye; maliyet 8.00Qa
- Koşul: araştırma: Radiation Effects Engineering
- Etki: `rel.stormMult` ×0.35, `rel.latchMult` ×0.3, `mcu.nJPerCycle` ×1.4, `mcu.baseClockMHz` ×0.75
- Kart: "Re-spins the ASIC on a radiation-hardened process: far fewer upsets, almost no latch-ups."
- Trade-off: "Rad-hard silicon is slower (-25 % clock) and needs 40 % more energy per cycle."

### Triple Modular Redundancy (`tmr`)

- reliability, Infrastructure, donanım (fırlatmada donar); 2 seviye; maliyet 4.00Qa → 10.0Qa, tablo
- Koşul: araştırma: Radiation Effects Engineering
- Seviyeler: Selective TMR, Full TMR
- Etki: L1: `rel.stormMult` ×0.5, `wl.computeCycles` ×1.4; L2: `rel.stormMult` ×0.25, `wl.computeCycles` ×2.2, `pwr.boardmW` ×1.3
- Kart: "Computes critical results three times and votes. A single upset is outvoted."
- Trade-off: "Every voted path costs CPU cycles; full TMR also triples logic power."

### Radiation Shielding (`radiation_shielding`)

- reliability, Infrastructure, donanım (fırlatmada donar); 3 seviye; maliyet 1.50Qa → 6.00Qa, tablo
- Koşul: araştırma: Radiation Effects Engineering
- Seviyeler: Aluminium vault, Tantalum spot shields, Graded-Z shielding
- Etki: seviye başına `env.shield` ×0.8, `th.rth` ×1.08
- Kart: "Metal between the particles and the silicon: 20 % less flux per level."
- Trade-off: "Shielding also traps heat: +8 % thermal resistance per level."

### Latch-up Protection (`latchup_protection`)

- reliability, Infrastructure, donanım (fırlatmada donar); 1 seviye; maliyet 2.50Qa
- Koşul: araştırma: Radiation Effects Engineering
- Etki: `auto.latchup` =1, `pwr.boardmW` ×1.03
- Kart: "Current limiters watch every rail and power-cycle a latched node within 2 seconds, without waiting for Earth."
- Trade-off: "Sense resistors and switches cost 3 % board power."

### Memory Scrubbing (`memory_scrubbing`)

- memory, Infrastructure, firmware (fırlatmadan sonra OTA ile gönderilebilir); 1 seviye; maliyet 2.00Qa
- Koşul: araştırma: Spacecraft Autonomy
- Etki: `rel.scrub` ×0.4, `mem.trafficMult` ×1.1
- Kart: "Reads every memory word in the background and lets ECC repair it before a second flip makes it fatal."
- Trade-off: "10 % more memory traffic."

### Deep Space Link (`deep_space_link`)

- communication, Infrastructure, donanım (fırlatmada donar); 3 seviye; maliyet 2.50Qa → 15.0Qa, tablo
- Koşul: araştırma: Deep Space Communications
- Seviyeler: Ka-band high-gain antenna, High-power Ka-band, Optical (laser) terminal
- Etki: L1: `link.dsMBps` =40; L2: `link.dsMBps` =100; L3: `link.dsMBps` =250
- Kart: "A faster way home for the science data. The baseline X-band link is narrow."

### Onboard Compression (`onboard_compression`)

- communication, Infrastructure, firmware (fırlatmadan sonra OTA ile gönderilebilir); 1 seviye; maliyet 3.00Qa
- Koşul: araştırma: Deep Space Communications
- Etki: `wl.bytesPerOp` ×0.3, `wl.computeCycles` ×1.08
- Kart: "Compresses results before they are sent: 70 % fewer bytes per operation."
- Trade-off: "8 % more CPU cycles per operation."

### Solid-state Recorder (`ssr`)

- memory, Infrastructure, donanım (fırlatmada donar); 1 seviye; maliyet 2.50Qa
- Koşul: araştırma: Deep Space Communications
- Etki: `mission.ssr` =1, `pwr.sharedmW` +1,000
- Kart: "Stores science data while the antenna cannot reach Earth and sends it later. Nothing is lost."
- Trade-off: "Draws 1 W."

### FDIR (`fdir`)

- automation, Automation, firmware (fırlatmadan sonra OTA ile gönderilebilir); 1 seviye; maliyet 12.0Qa
- Koşul: araştırma: Spacecraft Autonomy
- Etki: `auto.fdir` =1
- Kart: "Fault Detection, Isolation and Recovery: the probe clears every storm fault itself within 2 seconds. Light delay no longer matters."

### Fırtına evreleri

| Evre | Süre | Akı | Işık gecikmesi | Özel |
|---|---|---|--:|---|
| alert | 0–60 sn | 0 → 0.2 | 5 sn | — |
| proton | 60–240 sn | 0.3 → 0.7 | 5 sn | — |
| latchup | 240–390 sn | 0.6 → 0.6 | 15 sn | — |
| attitude | 390–510 sn | 0.5 → 0.5 | 25 sn | ortam +90 °C, downlink ×0.3 |
| cme | 510–660 sn | 1 → 1 | 40 sn | radyo karartması (dakikada 20 sn) |
| recovery | 660–720 sn | 1 → 0 | 40 sn | — |

### Uçuş olayları

| Olay | Hasar/sn | Evreler | Elle çözüm | Etki |
|---|--:|---|---|---|
| Single Event Upset | 0.4 | proton, latchup, attitude, cme, recovery | Re-sync state | `rel.extraLoss` +0.08 |
| Single Event Latch-up (düzeltilmezse düğüm yanar) | 1 | latchup, attitude, cme, recovery | Power-cycle node | `pwr.sharedmW` +6,000, `rel.extraLoss` +0.05 |
| Single Event Functional Interrupt | 1.5 | cme | Hard reset | `econ.outage` =1 |
| Buffer Overflow | 0.5 | proton, latchup, attitude, cme, recovery | Flush buffers | `rel.extraLoss` +0.08 |
| Bus Congestion | 0.3 | proton, latchup, attitude, cme, recovery | Throttle telemetry | `link.mult` ×0.8 |
| Thermal Hotspot | 0.5 | proton, latchup, attitude, cme, recovery | Cool down | `th.rth` ×1.15 |
| Brownout Warning | 0.8 | proton, latchup, attitude, cme, recovery | Shed load | `rel.extraLoss` +0.06 |
| Memory Leak | 0.3 | proton, latchup, attitude, cme, recovery | Restart leaking task | `mem.bufferMult` ×1.35 |
| Deadlock | 1 | proton, latchup, attitude, cme, recovery | Break deadlock | `rel.extraLoss` +0.25 |
| Task Starvation | 0.4 | proton, latchup, attitude, cme, recovery | Rebalance priorities | `rel.extraLoss` +0.1 |
| Data Corruption | 0.4 | proton, latchup, attitude, cme, recovery | Re-sync data | `rel.extraLoss` +0.1 |

## Sistem olayları

Olaylar yalnızca tasarım onları mümkün kıldığında çıkar (örnek: Buffer Overflow yalnızca RAM darboğazında).
Çevrimdışıyken olay olmaz. "Automatic Fault Recovery" etkin olayları birkaç saniyede kendisi giderir.

| Olay | Ne oldu | Elle çözüm | Önleme | Etki |
|---|---|---|---|---|
| Buffer Overflow | Samples arrived faster than RAM could hold them. Some were dropped. | Flush buffers | More RAM (SRAM Expansion) or Buffer Optimization. | `rel.extraLoss` +0.08 |
| Bus Congestion | The link is saturated: retries and collisions eat 20 % of its bandwidth. | Throttle telemetry | A faster link, Protocol Optimization or Communication Offloading. | `link.mult` ×0.8 |
| Thermal Hotspot | A hotspot formed on the die. The thermal limiter cut the clock further. | Cool down | Better cooling, or a lower clock with Dynamic Clock Scaling. | `th.rth` ×1.15 |
| Brownout Warning | The supply rail sagged under load. Some results were computed with corrupted inputs. | Shed load | A stronger power supply or Power Management. | `rel.extraLoss` +0.06 |
| Memory Leak | A task allocates memory and never frees it. Free RAM is shrinking. | Restart leaking task | Memory Pool Allocator (no malloc, no leaks). | `mem.bufferMult` ×1.35 |
| Deadlock | Two tasks wait for each other forever. Their part of the pipeline has stopped. | Break deadlock | Task Synchronization (mutexes with a fixed lock order). | `rel.extraLoss` +0.25 |
| Task Starvation | Busy tasks hog the CPU; a low-priority task never gets to run. | Rebalance priorities | Priority Scheduling. | `rel.extraLoss` +0.1 |
| Watchdog Reset | A fault hung the system and the watchdog reset it. Nothing is processed until it reboots. | Restart now | Reliability upgrades lower the fault rate; Watchdog and Fault Recovery shorten the outage. | `econ.outage` =1 |
| Data Corruption | Frames between nodes were corrupted and accepted as valid. | Re-sync data | CRC Error Detection and ECC Memory. | `rel.extraLoss` +0.1 |

## Başarımlar

Başarımlar ekonomiye dokunmaz. Sayıları arttıkça kartın lehim maskesi renkleri açılır.

| Başarım | Koşul |
|---|---|
| Hello World | Complete the first successful operation. |
| First Upgrade | Install your first upgrade. |
| Hands-on Engineer | Trigger 500 manual operations. |
| Interrupt Master | Switch to interrupt-driven firmware. |
| Bare Metal Survivor | Earn 500 credits/s on the 8-bit MCU. |
| Full Pipeline | Run all seven processing stages. |
| Thirty-two Bits | Reach Era 2: Advanced Microcontroller. |
| Direct Memory Access | Install a DMA controller. |
| No More Polling | Interrupts, DMA and sleep modes: the CPU never busy-waits. |
| Million Operations | Process one million operations. |
| Real-time Ready | Boot an RTOS (Era 3). |
| Cold as Silicon | Process 10,000 operations/s at 45 °C or less. |
| Energy Efficient | Process 1,000 operations/s at 20 µJ per operation or less. |
| Deadline Perfect | Run 12+ tasks at 90 % CPU pressure with under 0.5 % deadline misses. |
| Parallel World | Run on more than one core. |
| Bottleneck Hunter | Solve 100 bottlenecks. |
| Researcher | Complete 10 research projects. |
| Many Hands | Reach Era 4: a distributed system. |
| Billion Operations | Process one billion operations. |
| Firefighter | Fix 25 system events by hand. |
| Three Nines | Reach 99.9 % reliability with 4+ nodes. |
| Hands Off | Install an auto-buyer. |
| Network Effect | Connect eight controller nodes. |
| High Performance | Reach Era 5: high-performance computing. |
| Gigahertz | Run the cores at 1 GHz or more. |
| Right Tool for the Job | Run a DSP coprocessor and an NPU together. |
| Silicon Intelligence | Install the first edge-AI accelerator (Era 6). |
| Trillion Operations | Process one trillion operations. |
| Uptime Legend | Run 4 game hours in Era 3+ without a watchdog reset. |
| Big Numbers | Earn one trillion credits per second. |
| Custom Silicon | Tape out your own ASIC: the system is complete. |
| Next Generation | Rebuild the system on a new silicon generation. |
| Scholar | Complete every research project. |
| First Light | Launch the probe. |
| Carrington Survivor | Bring the probe through the solar storm. |
| Autonomous Flight | Survive the storm without sending a single command by hand. |
| Zero Downtime | Survive the storm without a single processor hang. |
| Rad-hard | Finish the final mission with grade S. |
| Mission Control | Earn a star in every Mission Control task of one flight. |
| Flight Director | Earn all the Mission Control stars in one flight. |
| Beyond Flawless | Finish the final mission with grade S+. |
| Lean Machine | Survive the storm on the baseline 45 W RTG. |
| Solar Maximum | Reach Flight Heritage 5. |

## Prestij: Next Silicon Generation

Era 4'ten itibaren açılır. Architecture Points: `AP = floor((bu nesilde kazanılan kredi / 100B)^0.25)`.
Yeni nesilde kart sıfırdan başlar. Başarımlar, ayarlar ve perk'ler kalır.

| Perk | Maks. seviye | AP (ilk üç seviye) | Etki |
|---|:-:|---|---|
| Process Node Shrink (`node_shrink`) | 25 | 1, 2, 3 | Smaller transistors on every chip: +25 % income per level (multiplicative). |
| Design Reuse (`design_reuse`) | 10 | 2, 4, 6 | Proven building blocks: all upgrades cost 8 % less per level. |
| Firmware Library (`firmware_library`) | 10 | 2, 4, 6 | Optimised routines from the last generation: 6 % fewer CPU cycles per operation per level. |
| Low-power Design (`low_power`) | 10 | 2, 4, 6 | Better standard cells: 8 % less energy per cycle per level. |
| R&D Methodology (`rnd_method`) | 8 | 2, 4, 6 | Research finishes 25 % faster per level. |
| Reliability Engineering (`reliability_eng`) | 5 | 3, 6, 9 | +10 % offline efficiency per level. |
| Hands-on Debugging (`hands_on`) | 5 | 1, 2, 3 | Manual operations are worth 2x more per level. |
| Seed Funding (`seed_funding`) | 4 | 3, 6, 9 | Start each generation with credits: 1K, 100K, 10M, 1B. |
| Reference Design (`reference_design`) | 3 | 5, 10, 15 | Start with proven firmware: L1 interrupts + state machine, L2 + watchdog and DMA-ready 32-bit MCU, L3 + RTOS. |
| Flight Heritage (`flight_heritage`) | 5 | son görevde kazanılır | Earned by surviving the final mission: +10 % income and 10 % fewer faults per level. Each level also makes the next storm stronger. |

## Ansiklopedi

55 girdi. Her girdi ilgili teknoloji oyunda ilk kez göründüğünde açılır.

Bottleneck, Demand, Throughput and Efficiency, Super Loop and Polling, Interrupts, Finite State Machines, Clock Frequency, Compiler Optimization, Power Budget, Heat and Thermal Throttling, Sleep Modes, Dynamic Voltage and Frequency Scaling, Power Gating, RAM and Buffers, Flash Memory, Memory Pools and Zero-copy, Caches, Memory Bandwidth and DDR, High-bandwidth Memory, UART, Binary vs. Text Protocols, SPI, CAN Bus, Industrial Ethernet and TSN, Clock Synchronization (PTP), Offloading, 32-bit Microcontrollers, Floating-point Unit, Direct Memory Access (DMA), Multi-core Processing, Application SoCs, Memory Protection, Real-time Operating System (RTOS), Scheduling and Deadlines, Queues, Mutexes and Deadlocks, Watchdog Timer, CRC and ECC, Distributed Embedded Systems, Redundancy and Fault Tolerance, Digital Signal Processors, FPGAs, Neural Processing Units, Quantization and Pruning, Heterogeneous Computing, Custom ASICs, The Carrington Event, Single Event Effects, Triple Modular Redundancy, Memory Scrubbing, Radioisotope Thermoelectric Generators, Deep Space Communication, FDIR, Radiation-hardened Design, Running Unattended, System Events, How the Game Simplifies.
