// Board layout: which components sit where on the 320×180 board, and the paths data travels along.
// Pure function of the game state (no DOM), so it can be unit-tested. The renderer caches it per
// configuration and draws it in board.ts.
//
// Stages (G.7): breadboard (Era 1) → PCB (Era 2-3) → PCB + node rack (Era 4) → SoC carrier (Era 5)
// → edge-AI board with NPU and, at the end, a custom ASIC (Era 6). Firmware upgrades are never drawn
// as chips (G.6): they change how the data flows (bursts, sparks, DMA lane, telemetry).

import type { Levels, Snapshot, Stats } from '../core/sim/model.ts';

export const W = 320;
export const H = 180;

export type Pt = readonly [number, number];

export type PartKind =
  | 'breadboard' | 'dip' | 'lqfp' | 'soc' | 'asic' | 'sensor' | 'crystal' | 'soic' | 'sot' | 'tsop' | 'bga' | 'hbm'
  | 'usbmod' | 'header' | 'spimod' | 'canmod' | 'rj45' | 'qsfp' | 'ldo' | 'jack' | 'pwrconn' | 'buck' | 'ecap' | 'pmic'
  | 'dvfs' | 'heatsink' | 'fan' | 'coldplate' | 'radiator' | 'leds' | 'telemetry' | 'npu' | 'fpga' | 'dsp' | 'node'
  | 'camera' | 'edge' | 'cap' | 'res' | 'vrm' | 'osc' | 'breakout';

export interface Part {
  id: string;
  kind: PartKind;
  x: number; y: number; w: number; h: number;
  v: number;            // variant (sensor type, level, core count...)
  label?: string;       // chip marking
  pins?: number;        // pins extend this many pixels outside the body (outline offset)
}

/** An orthogonal polyline that packets travel along. */
export class Path {
  readonly len: number;
  private readonly acc: number[];
  readonly pts: Pt[];

  constructor(pts: Pt[]) {
    this.pts = pts;
    this.acc = [0];
    for (let i = 1; i < pts.length; i++) {
      this.acc.push(this.acc[i - 1] + Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1]));
    }
    this.len = this.acc[this.acc.length - 1];
  }

  at(d: number): [number, number] {
    const p = this.pts;
    if (d <= 0) return [p[0][0], p[0][1]];
    if (d >= this.len) return [p[p.length - 1][0], p[p.length - 1][1]];
    let i = 1;
    while (this.acc[i] < d) i++;
    const a = p[i - 1], b = p[i];
    const seg = this.acc[i] - this.acc[i - 1];
    const t = seg > 0 ? (d - this.acc[i - 1]) / seg : 0;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }
}

export type TraceKind = 'signal' | 'bus' | 'power' | 'dma' | 'wire' | 'cable' | 'tube';
export interface Trace { pts: Pt[]; w: number; kind: TraceKind; tint?: number; vias?: boolean }

export interface Rect { x: number; y: number; w: number; h: number }

export interface Layout {
  stage: 'breadboard' | 'pcb';
  rack: boolean;
  era: number;
  board: Rect;
  parts: Part[];
  byId: Map<string, Part>;
  traces: Trace[];
  inPaths: Path[];          // sensor -> processor
  dmaPaths: Path[];         // sensor -> memory, bypassing the CPU
  accelPaths: Path[];       // processor -> accelerators
  outPaths: Path[];         // processor -> communication interface
  nodePaths: Path[];        // remote node -> communication interface
  cable: Path | null;       // communication interface -> host (off the board)
  core: Part;
  hot: Part;                // top of the cooling stack (where heat shimmers)
  link: Part;
  leds: Part | null;        // PWR, HB, TX, ERR
  memory: Part | null;
  membw: Part | null;
  power: Part | null;
  accel: Part | null;
  fan: Part | null;
  dvfs: Part | null;
  telemetry: Part | null;
  nodes: Part[];
}

class Builder {
  parts: Part[] = [];
  traces: Trace[] = [];
  inPaths: Path[] = [];
  dmaPaths: Path[] = [];
  accelPaths: Path[] = [];
  outPaths: Path[] = [];
  nodePaths: Path[] = [];

  add(id: string, kind: PartKind, x: number, y: number, w: number, h: number, v = 0, label?: string, pins?: number): Part {
    const p: Part = { id, kind, x: Math.round(x), y: Math.round(y), w, h, v, label, pins };
    this.parts.push(p);
    return p;
  }

  trace(pts: Pt[], kind: TraceKind = 'signal', w = 1, extra: Partial<Trace> = {}): void {
    this.traces.push({ pts, w, kind, ...extra });
  }
}

const mid = (p: Part): [number, number] => [p.x + Math.floor(p.w / 2), p.y + Math.floor(p.h / 2)];

export interface LayoutInput { levels: Levels; stats: Stats; snap: Snapshot }

export function buildLayout({ levels, stats, snap }: LayoutInput): Layout {
  const lv = (id: string) => levels[id] ?? 0;
  return lv('mcu_32bit') > 0 || lv('hp_soc') > 0 ? pcb(lv, stats, snap) : breadboard(lv, stats, snap);
}

// ---------------------------------------------------------------------------
// Era 1: breadboard with a DIP-28 microcontroller
// ---------------------------------------------------------------------------
function breadboard(lv: (id: string) => number, stats: Stats, snap: Snapshot): Layout {
  const b = new Builder();
  const board = { x: 36, y: 44, w: 248, h: 92 };
  b.add('breadboard', 'breadboard', board.x, board.y, board.w, board.h);

  // DIP-28 straddles the centre channel; 14 pins per side at a 3 px pitch.
  const core = b.add('mcu-8bit', 'dip', 128, 78, 44, 10, 0, 'MCU', 2);
  const pinX = (j: number) => core.x + 2 + 3 * j;

  b.add('crystal', 'crystal', 178, 70, 8, 4, 0);
  b.trace([[pinX(13), 76], [pinX(13), 72], [178, 72]], 'wire', 1, { tint: 5 });
  b.add('cap-a', 'cap', 124, 74, 2, 2);
  b.add('cap-b', 'cap', 174, 89, 2, 2);

  // Sensors: four on top, four below, each wired to its own ADC pin.
  const n = Math.max(1, Math.min(8, Math.round(stats['wl.sensors'])));
  for (let i = 0; i < n; i++) {
    const top = i < 4, k = i % 4;
    const sx = 44 + k * 16, sy = top ? 58 : 96;
    b.add(`sensor-${i}`, 'sensor', sx, sy, 10, 10, i % 8);
    const wy = top ? 73 - k : 92 + k;
    const px = pinX(k);
    const pts: Pt[] = top
      ? [[sx + 5, sy + 10], [sx + 5, wy], [px, wy], [px, 76]]
      : [[sx + 5, sy], [sx + 5, wy], [px, wy], [px, 90]];
    b.trace(pts, 'wire', 1, { tint: i });
    b.inPaths.push(new Path(pts));
  }

  // USB-serial module and the cable to the host PC (also powers the board).
  const link = b.add('usb-serial', 'usbmod', 246, 72, 22, 20, lv('uart_upgrade'));
  const out: Pt[] = [[pinX(12), 76], [pinX(12), 66], [240, 66], [240, 82], [link.x, 82]];
  b.trace(out, 'wire', 1, { tint: 2 });
  b.outPaths.push(new Path(out));
  b.trace([[link.x + link.w + 6, 82], [W, 82]], 'cable', 2);
  const cable = new Path([[link.x + link.w, 82], [W, 82]]);

  const leds = b.add('leds', 'leds', 192, 56, 17, 3, 3);

  if (lv('watchdog_timer')) {
    b.add('watchdog', 'sot', 149, 68, 5, 3);
    b.trace([[pinX(7), 76], [pinX(7), 71]], 'wire', 1, { tint: 3 });
  }
  let memory: Part | null = null;
  if (lv('sram_expansion')) {
    memory = b.add('sram', 'breakout', 214, 96, 14, 10, lv('sram_expansion'));
    b.trace([[pinX(13), 90], [pinX(13), 100], [214, 100]], 'wire', 1, { tint: 6 });
  }
  if (lv('flash_expansion')) {
    b.add('flash', 'breakout', 214, 110, 14, 10, 10 + lv('flash_expansion'));
    b.trace([[pinX(11), 90], [pinX(11), 114], [214, 114]], 'wire', 1, { tint: 7 });
  }

  // Power: USB at first, then a regulator, a barrel jack, a buck module and bulk capacitance.
  const ps = lv('power_supply');
  let power: Part | null = null;
  if (ps >= 1) power = b.add('ldo', 'ldo', 44, 110, 7, 10);
  if (ps >= 2) {
    b.add('jack', 'jack', 26, 110, 12, 9);
    b.trace([[0, 114], [26, 114]], 'cable', 2);
  }
  if (ps >= 3) power = b.add('buck', 'buck', 54, 110, 16, 12);
  if (ps >= 4) b.add('bulk-cap', 'ecap', 72, 112, 6, 8);

  return finish(b, {
    stage: 'breadboard', rack: false, era: snap.era, board, core, hot: core, link, leds, memory, membw: memory,
    power: power ?? link, accel: null, fan: null, dvfs: null, telemetry: null, nodes: [], cable,
  });
}

// ---------------------------------------------------------------------------
// Era 2+: printed circuit board, later with a rack of controller nodes
// ---------------------------------------------------------------------------
function pcb(lv: (id: string) => number, stats: Stats, snap: Snapshot): Layout {
  const b = new Builder();
  const nodeCount = Math.max(1, Math.min(8, Math.round(snap.nodes)));
  const rack = nodeCount > 1;
  const B = { x: 20, y: rack ? 6 : 24, w: 280, h: 132 };
  const E = B.x + B.w;
  const cx = B.x + 136, cy = B.y + 46;
  const xm = cx + 26;                 // memory column
  const xr = E - 26;                  // communication column
  const asic = lv('custom_asic') > 0, soc = lv('hp_soc') > 0;

  // ---- processor ----
  let core: Part;
  if (asic) core = b.add('asic', 'asic', cx - 18, cy - 18, 36, 36, 0, 'FA');
  else if (soc) {
    const cores = Math.round(stats['cpu.cores']);
    core = b.add('soc', 'soc', cx - 16, cy - 16, 32, 32, cores, `${cores}C`);
  } else {
    const dual = lv('dual_core') > 0, m7 = lv('mcu_m7') > 0;
    const s = dual || m7 ? 26 : 22;
    core = b.add(dual ? 'mcu-dual' : m7 ? 'mcu-m7' : 'mcu-m4', 'lqfp', cx - s / 2, cy - s / 2, s, s, dual ? 2 : m7 ? 1 : 0, dual ? 'M7' : m7 ? 'M7' : 'M4', 2);
  }
  b.add('cap-1', 'cap', core.x - 6, core.y + 2, 3, 2);
  b.add('cap-2', 'cap', core.x + core.w + 3, core.y + core.h + 4, 3, 2);
  b.add('cap-3', 'cap', core.x - 6, core.y + core.h + 4, 3, 2);

  // ---- cooling stack ----
  let hot = core;
  let fan: Part | null = null;
  if (!asic) {
    if (lv('advanced_heat_sink')) hot = b.add('heat-sink-2', 'heatsink', core.x - 3, core.y - 3, core.w + 6, core.h + 6, 1);
    else if (lv('heat_sink')) hot = b.add('heat-sink', 'heatsink', core.x + 1, core.y + 1, core.w - 2, core.h - 2, 0);
    if (lv('liquid_cooling')) {
      hot = b.add('cold-plate', 'coldplate', core.x - 1, core.y - 1, core.w + 2, core.h + 2);
    } else if (lv('active_cooling')) {
      fan = b.add('fan', 'fan', hot.x, hot.y, hot.w, hot.h);
      hot = fan;
    }
  }
  if (lv('liquid_cooling')) {
    const rad = b.add('radiator', 'radiator', cx + 14, B.y + 2, 28, 10);
    b.trace([[cx + 4, core.y], [cx + 4, B.y + 5], [rad.x, B.y + 5]], 'tube', 2);
    b.trace([[cx + 9, core.y], [cx + 9, B.y + 9], [rad.x, B.y + 9]], 'tube', 2, { tint: 1 });
  }

  // ---- clock, debug header ----
  b.add('crystal', 'crystal', cx - 24, cy - 22, 6, 4, 1);
  b.trace([[cx - 18, cy - 20], [core.x + 2, cy - 20], [core.x + 2, core.y - 2]], 'signal', 1, { vias: true });
  b.add('swd', 'header', cx - 6, B.y + 3, 10, 4, 25);

  // ---- memory ----
  let memory: Part | null = null;
  let membw: Part | null = null;
  const right = core.x + core.w + (core.pins ?? 0);
  if (lv('sram_expansion')) {
    memory = b.add('sram', 'soic', xm, cy - 22, 12, 8, lv('sram_expansion'));
    b.trace([[core.x + core.w - 3, core.y - (core.pins ?? 0)], [core.x + core.w - 3, cy - 18], [xm, cy - 18]], 'signal', 1, { vias: true });
  }
  if (lv('flash_expansion') >= 4) b.add('emmc', 'bga', xm + 1, cy - 12, 10, 10, 1);
  else if (lv('flash_expansion')) b.add('flash', 'soic', xm, cy - 11, 12, 8, lv('flash_expansion'));
  if (lv('flash_expansion')) b.trace([[right, cy - 7], [xm, cy - 7]]);
  if (lv('ddr_memory')) {
    membw = memory = b.add('ddr-a', 'bga', xm, cy + 4, 11, 11, 2);
    b.add('ddr-b', 'bga', xm + 13, cy + 4, 11, 11, 2);
    b.trace([[right, cy + 9], [xm, cy + 9]], 'bus', 2);
  } else if (lv('external_memory')) {
    membw = memory = b.add('sdram', 'tsop', xm, cy + 4, 20, 10, lv('external_memory'));
    b.trace([[right, cy + 9], [xm, cy + 9]], 'bus', 2);
  }
  if (lv('ecc_memory')) b.add('ecc', 'soic', xm + 26, cy + 5, 8, 9, 0);
  memory ??= core;
  membw ??= memory;

  // ---- sensors on an I2C/SPI sensor bus ----
  const sensors = Math.max(1, Math.min(32, Math.round(stats['wl.sensors'])));
  const busX = B.x + 54;
  const dmaY = cy - 28;
  const dma = lv('dma_controller') > 0;
  let top = Infinity, bottom = cy;
  const coreIn = core.x - (core.pins ?? 0) - 1;
  for (let i = 0; i < sensors; i++) {
    const col = Math.floor(i / 9), row = i % 9;
    const sx = B.x + 10 + col * 10, sy = B.y + 9 + row * 10;
    b.add(`sensor-${i}`, 'sensor', sx, sy, 8, 8, i % 8);
    const y = sy + 4;
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    b.trace([[sx + 8, y], [busX, y]]);
    b.inPaths.push(new Path([[sx + 8, y], [busX, y], [busX, cy], [coreIn, cy]]));
    if (dma) {
      const memTop = memory !== core ? memory : null;
      const end: Pt[] = memTop ? [[memTop.x + 6, dmaY], [memTop.x + 6, memTop.y]] : [[cx, dmaY], [cx, core.y - 3]];
      b.dmaPaths.push(new Path([[sx + 8, y], [busX, y], [busX, dmaY], ...end]));
    }
  }
  if (dma) top = Math.min(top, dmaY);
  b.trace([[busX, top], [busX, bottom]], 'bus', 2);
  b.trace([[busX, cy], [coreIn, cy]], 'bus', 2);
  if (dma) {
    const memTop = memory !== core ? memory : null;
    b.trace(memTop ? [[busX, dmaY], [memTop.x + 6, dmaY], [memTop.x + 6, memTop.y]] : [[busX, dmaY], [cx, dmaY], [cx, core.y - 3]], 'dma', 1, { vias: true });
  }
  if (lv('sensor_hub')) b.add('sensor-hub', 'soic', busX + 4, B.y + 4, 10, 8, 0);
  if (lv('high_speed_adc') || lv('sampling_hs')) b.add('adc', 'soic', coreIn - 20, cy - 4, 12, 8, lv('sampling_hs') ? 2 : 1);

  // ---- communication ----
  const uart = b.add('uart', 'header', E - 7, cy - 36, 4, 10, 14);
  let link: Part = uart;
  if (lv('spi_link')) link = b.add('spi-gateway', 'spimod', xr - 4, cy - 18, 24, 14, lv('spi_link'));
  let can: Part | null = null;
  let eth: Part | null = null;
  if (lv('can_bus')) link = can = b.add('can', 'canmod', xr + 2, cy + 4, 18, 12, lv('can_bus'));
  if (lv('ethernet')) {
    link = eth = b.add('ethernet', 'rj45', E - 16, cy + 22, 18, 14, lv('ethernet'));
    b.add('phy', 'bga', xr - 30, cy + 24, 8, 8, 0);
  }
  if (lv('hs_interconnect')) link = b.add('interconnect', 'qsfp', E - 20, cy + 42, 22, 10, 0);
  if (lv('comm_offload')) b.add('offload', 'bga', xr - 30, cy + 38, 8, 8, 0);
  if (lv('time_sync')) b.add('tcxo', 'osc', xr - 40, cy + 26, 5, 4);
  if (lv('dedicated_controller')) b.add('io-controller', 'bga', xr - 22, cy + 6, 10, 10, 0);

  const [, linkY] = mid(link);
  const out: Pt[] = [[right, cy + 1], [xr - 10, cy + 1], [xr - 10, linkY], [link.x, linkY]];
  b.trace(out, 'signal', link === uart ? 1 : 2, { vias: true });
  b.outPaths.push(new Path(out));
  b.trace([[link.x + link.w, linkY], [W, linkY]], 'cable', 2);
  const cable = new Path([[link.x + link.w, linkY], [W, linkY]]);

  // ---- power ----
  const py = B.y + B.h - 24;
  const ps = lv('power_supply');
  if (lv('power_distribution')) b.add('power-in', 'pwrconn', B.x - 3, py + 2, 12, 10, lv('power_distribution'));
  else b.add('jack', 'jack', B.x - 3, py + 2, 12, 10);
  b.trace([[0, py + 7], [B.x - 3, py + 7]], 'cable', 2);
  const power = ps >= 2 || lv('power_distribution')
    ? b.add('buck', 'buck', B.x + 12, py + 1, 16, 14, ps)
    : b.add('ldo', 'ldo', B.x + 12, py + 3, 7, 9);
  if (ps >= 3) b.add('bulk-cap', 'ecap', B.x + 30, py + 4, 6, 8);
  if (lv('power_management')) b.add('pmic', 'pmic', B.x + 39, py + 6, 7, 7);
  const dvfs = lv('dynamic_clock_scaling') ? b.add('dvfs', 'dvfs', B.x + 49, py + 4, 10, 10) : null;
  if (lv('voltage_regulator')) b.add('vrm', 'vrm', coreIn - 22, cy + 7, 14, 8);
  const pw = lv('power_distribution') ? 3 : 2;
  b.trace([[power.x + power.w, py + 1], [cx - 50, py + 1], [cx - 50, cy + 20], [core.x + 4, cy + 20], [core.x + 4, core.y + core.h + (core.pins ?? 0)]], 'power', pw);

  // ---- accelerators (row below the processor) ----
  let accel: Part | null = null;
  const below = core.y + core.h + (core.pins ?? 0);
  const accelTo = (p: Part) => {
    const [px] = mid(p);
    b.trace([[px, below], [px, p.y]], 'signal', 1);
    b.accelPaths.push(new Path([[px, below], [px, p.y]]));
  };
  if (lv('redundant_controller')) b.add('backup-mcu', 'lqfp', cx - 40, cy + 26, 14, 14, 3, undefined, 2);
  if (lv('dsp_coprocessor')) { accel = b.add('dsp', 'dsp', cx - 20, cy + 26, 14, 14, lv('dsp_coprocessor')); accelTo(accel); }
  if (lv('fpga_fabric')) { accel = b.add('fpga', 'fpga', cx - 2, cy + 24, 18, 18, 0); accelTo(accel); }
  if (lv('npu') && !asic) { accel = b.add('npu', 'npu', cx + 20, cy + 24, 20, 20, lv('npu_scaling')); accelTo(accel); }
  if (lv('hbm_memory') && !asic) {
    membw = b.add('hbm-a', 'hbm', cx + 42, cy + 24, 6, 20);
    b.add('hbm-b', 'hbm', cx + 50, cy + 24, 6, 20);
  }
  if (asic) { accel = core; if (lv('hbm_memory')) membw = core; }
  if (lv('vision_pipeline')) b.add('camera', 'camera', E - 56, B.y + 2, 12, 12, lv('vision_pipeline'));

  // ---- status LEDs, RTOS trace display ----
  const leds = b.add('leds', 'leds', E - 36, B.y + 4, 21, 3, 4);
  for (let i = 0; i < 4; i++) b.add(`led-r${i}`, 'res', E - 36 + i * 6, B.y + 9, 3, 2);
  const telemetry = lv('rtos') ? b.add('trace-display', 'telemetry', cx - 44, B.y + B.h - 28, 88, 22) : null;

  // ---- node rack (Era 4+) ----
  const nodes: Part[] = [];
  if (rack) {
    const edgeX = xr - 4;
    const conn = b.add('backplane', 'edge', edgeX - 8, B.y + B.h - 3, 16, 3);
    const target = eth ?? can ?? link;
    const [, ty] = mid(target);
    const railY = B.y + B.h + 6;
    let minX = edgeX, maxX = edgeX;
    for (let i = 0; i < nodeCount - 1; i++) {
      const nx = 22 + i * 40;
      const node = b.add(`node-${i + 2}`, 'node', nx, railY + 4, 36, 28, soc || asic ? 1 : 0);
      nodes.push(node);
      const cxn = nx + 18;
      minX = Math.min(minX, cxn); maxX = Math.max(maxX, cxn);
      b.trace([[cxn, node.y], [cxn, railY]], 'cable', 1);
      b.nodePaths.push(new Path([[cxn, node.y], [cxn, railY], [edgeX, railY], [edgeX, conn.y], [edgeX, ty], [target.x, ty]]));
    }
    b.trace([[minX, railY], [maxX, railY]], 'cable', 2);
    b.trace([[edgeX, conn.y + conn.h], [edgeX, railY]], 'cable', 2);
    b.trace([[edgeX, conn.y], [edgeX, ty], [target.x, ty]], 'signal', 2, { vias: true });
  }

  return finish(b, {
    stage: 'pcb', rack, era: snap.era, board: B, core, hot, link, leds, memory, membw, power, accel, fan, dvfs, telemetry, nodes, cable,
  });
}

function finish(b: Builder, rest: Omit<Layout, 'parts' | 'byId' | 'traces' | 'inPaths' | 'dmaPaths' | 'accelPaths' | 'outPaths' | 'nodePaths'>): Layout {
  return {
    ...rest,
    parts: b.parts,
    byId: new Map(b.parts.map((p) => [p.id, p])),
    traces: b.traces,
    inPaths: b.inPaths,
    dmaPaths: b.dmaPaths,
    accelPaths: b.accelPaths,
    outPaths: b.outPaths,
    nodePaths: b.nodePaths,
  };
}

/** The component that represents a resource on the board (for the bottleneck outline). */
export function partFor(l: Layout, r: string | null): Part | null {
  switch (r) {
    case 'cpu': return l.core;
    case 'thermal': return l.hot;
    case 'memory': return l.memory;
    case 'membw': return l.membw;
    case 'comms': return l.link;
    case 'power': return l.power;
    case 'accel': return l.accel ?? l.core;
    default: return null;
  }
}

/** Parts too small or too generic to describe on hover (decoupling capacitors, resistors, the breadboard). */
const SILENT = new Set<PartKind>(['cap', 'res', 'breadboard']);
/** Cooling mounted on the processor: it covers the chip, so pointing at it means the processor. */
const STACKED = new Set<PartKind>(['heatsink', 'fan', 'coldplate']);

/**
 * The component under board pixel (x, y), for the hover card. Parts are drawn in order, so the last one
 * that contains the point is the one on top. The cooling stack on the processor answers as the processor
 * (whose card names the cooler). Tiny parts get a hit box of at least 6×6 so they can be found with a mouse.
 */
export function hitPart(l: Layout, x: number, y: number): Part | null {
  for (let i = l.parts.length - 1; i >= 0; i--) {
    const p = l.parts[i];
    if (SILENT.has(p.kind)) continue;
    const pad = p.pins ?? 0;
    const gx = Math.max(0, (6 - p.w) / 2) + pad, gy = Math.max(0, (6 - p.h) / 2) + pad;
    if (x >= p.x - gx && x < p.x + p.w + gx && y >= p.y - gy && y < p.y + p.h + gy) return STACKED.has(p.kind) ? l.core : p;
  }
  return null;
}

/** The outline of a hovered part, pins included; the processor's covers its cooling stack too. */
export function hoverBox(l: Layout, p: Part): Rect {
  const pad = p.pins ?? 0;
  let x0 = p.x - pad, y0 = p.y - pad, x1 = p.x + p.w + pad, y1 = p.y + p.h + pad;
  if (p === l.core) {
    for (const q of l.parts) {
      if (!STACKED.has(q.kind)) continue;
      x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x + q.w); y1 = Math.max(y1, q.y + q.h);
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The cooler on top of the processor's stack, if any. */
export function coolerOf(l: Layout): Part | null {
  return l.hot !== l.core && STACKED.has(l.hot.kind) ? l.hot : null;
}
