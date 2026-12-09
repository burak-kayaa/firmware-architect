// Procedural pixel-art board (G.6, G.7). Everything is drawn with integer rectangles into a 320×180
// canvas that CSS scales by an integer factor (image-rendering: pixelated). A static layer holds the
// board and components and is rebuilt only when the configuration changes; packets, LEDs, the fan,
// heat shimmer, the RTOS trace and the bottleneck outline are drawn every frame on top of it.

import { snapshotOf, statsOf } from '../core/game/engine.ts';
import type { GameState } from '../core/game/state.ts';
import type { Levels, Snapshot, Stats } from '../core/sim/model.ts';
import { C, MASK_COLORS, PACKET_TIERS, TASK_COLORS, type Mask } from './palette.ts';
import { drawText, textWidth } from './font.ts';
import { buildLayout, hitPart, hoverBox, partFor, H, W, type Layout, type Part, type Path, type Pt, type Trace } from './layout.ts';

type Ctx = CanvasRenderingContext2D;

export interface BoardRenderer {
  draw(state: GameState, dtReal: number): void;
  /** The layout currently on screen (null before the first frame). */
  layout(): Layout | null;
  /** The component under board pixel (x, y). */
  hit(x: number, y: number): Part | null;
  /** Outline this component (the one the hover card describes), or nothing. */
  setHover(id: string | null): void;
  destroy(): void;
}

const R = (c: Ctx, x: number, y: number, w: number, h: number, col: string): void => {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

// ---------------------------------------------------------------------------
// Static layer
// ---------------------------------------------------------------------------
function chip(c: Ctx, x: number, y: number, w: number, h: number, body: string = C.chip): void {
  R(c, x, y, w, h, C.chipDark);
  R(c, x + 1, y + 1, w - 2, h - 2, body);
  R(c, x + 1, y + 1, w - 2, 1, C.chipHi);
}

function disk(c: Ctx, cx: number, cy: number, r: number, col: string): void {
  c.fillStyle = col;
  for (let y = -r; y <= r; y++) {
    const half = Math.floor(Math.sqrt(r * r - y * y + r * 0.8));
    c.fillRect(cx - half, cy + y, half * 2 + 1, 1);
  }
}

function drawBreadboard(c: Ctx, b: Part): void {
  const { x, y, w, h } = b;
  R(c, x + 1, y + 2, w, h, '#101215');           // drop shadow on the mat
  R(c, x, y, w, h, C.bbEdge);
  R(c, x, y, w, h - 2, C.bb);
  R(c, x, y, w, 1, '#f4f0e4');
  R(c, x + 3, y + 3, w - 6, 1, C.railRed);
  R(c, x + 3, y + 11, w - 6, 1, C.railBlue);
  R(c, x + 3, y + 77, w - 6, 1, C.railRed);
  R(c, x + 3, y + 85, w - 6, 1, C.railBlue);
  R(c, x + 2, y + 38, w - 4, 2, C.bbGroove);
  R(c, x + 2, y + 39, w - 4, 1, C.bbShade);
  for (const r of [5, 9, 79, 83]) for (let k = 0; k < 60; k++) if (k % 6 !== 5) R(c, x + 4 + k * 4, y + r, 1, 1, C.bbHole);
  for (const r of [18, 22, 26, 30, 34, 44, 48, 52, 56, 60]) for (let k = 0; k < 60; k++) R(c, x + 4 + k * 4, y + r, 1, 1, C.bbHole);
}

function mountHole(c: Ctx, x: number, y: number): void {
  R(c, x + 1, y, 3, 5, C.copper);
  R(c, x, y + 1, 5, 3, C.copper);
  R(c, x + 1, y + 1, 3, 3, C.mat);
  R(c, x + 1, y, 3, 1, C.copperHi);
}

function drawPcb(c: Ctx, B: { x: number; y: number; w: number; h: number }, m: Mask): void {
  R(c, B.x + 2, B.y + 3, B.w, B.h, '#0e1013');
  R(c, B.x, B.y, B.w, B.h, m.edge);
  R(c, B.x + 1, B.y + 1, B.w - 2, B.h - 2, m.mask);
  for (let y = B.y + 3; y < B.y + B.h - 3; y += 4) {
    for (let x = B.x + 3 + ((y >> 2) & 1) * 2; x < B.x + B.w - 3; x += 4) R(c, x, y, 1, 1, m.hi);
  }
  R(c, B.x + 1, B.y + 1, B.w - 2, 1, m.hi);
  R(c, B.x + 1, B.y + 1, 1, B.h - 2, m.hi);
  R(c, B.x + 1, B.y + B.h - 2, B.w - 2, 1, m.dark);
  R(c, B.x + B.w - 2, B.y + 1, 1, B.h - 2, m.dark);
  for (const [x, y] of [[B.x, B.y], [B.x + B.w - 1, B.y], [B.x, B.y + B.h - 1], [B.x + B.w - 1, B.y + B.h - 1]]) R(c, x, y, 1, 1, C.mat);
  for (const [x, y] of [[B.x + 3, B.y + 3], [B.x + B.w - 8, B.y + 3], [B.x + 3, B.y + B.h - 8], [B.x + B.w - 8, B.y + B.h - 8]]) mountHole(c, x, y);
}

function drawRack(c: Ctx, L: Layout): void {
  const y0 = L.board.y + L.board.h + 4;
  R(c, 2, y0, W - 4, H - y0, '#15171b');
  R(c, 2, y0, W - 4, 1, C.aluDark);
  R(c, 2, y0 + 1, W - 4, 1, '#4b5160');
  R(c, 2, H - 2, W - 4, 1, C.aluDark);
  for (let x = 10; x < W - 10; x += 40) R(c, x, y0 + 2, 1, H - y0 - 4, '#1d2024');
}

function traceColor(t: Trace, m: Mask): string {
  switch (t.kind) {
    case 'wire': return C.wires[(t.tint ?? 0) % C.wires.length];
    case 'cable': return '#34383f';
    case 'tube': return t.tint ? C.water : '#3d8fbf';
    case 'dma': return '#2f8f86';
    default: return m.trace;
  }
}

function segment(c: Ctx, a: Pt, b: Pt, w: number): void {
  const off = Math.floor((w - 1) / 2);
  if (a[1] === b[1]) c.fillRect(Math.min(a[0], b[0]), a[1] - off, Math.abs(b[0] - a[0]) + 1, w);
  else c.fillRect(a[0] - off, Math.min(a[1], b[1]), w, Math.abs(b[1] - a[1]) + 1);
}

function drawTrace(c: Ctx, t: Trace, m: Mask): void {
  c.fillStyle = traceColor(t, m);
  for (let i = 1; i < t.pts.length; i++) segment(c, t.pts[i - 1], t.pts[i], t.w);
  if (t.kind === 'cable' || t.kind === 'tube') {
    c.fillStyle = t.kind === 'tube' ? '#7cc4ea' : '#4b5160';
    for (let i = 1; i < t.pts.length; i++) {
      const a = t.pts[i - 1], b = t.pts[i];
      if (a[1] === b[1]) c.fillRect(Math.min(a[0], b[0]), a[1] - Math.floor((t.w - 1) / 2), Math.abs(b[0] - a[0]) + 1, 1);
    }
  }
  if (t.vias) {
    for (let i = 1; i < t.pts.length - 1; i++) {
      const [x, y] = t.pts[i];
      R(c, x - 1, y - 1, 3, 3, m.trace);
      R(c, x, y, 1, 1, '#0b0c0e');
    }
  }
}

function sensor(c: Ctx, p: Part): void {
  const { x, y, w, h } = p;
  const cx = x + (w >> 1), cy = y + (h >> 1);
  switch (p.v % 8) {
    case 0: // NTC thermistor: a black epoxy bead on two legs
      R(c, cx - 1, cy + 1, 1, h - (cy - y) - 1, C.pin);
      R(c, cx + 1, cy + 1, 1, h - (cy - y) - 1, C.pin);
      disk(c, cx, cy - 1, 2, '#1b1b1f');
      R(c, cx - 1, cy - 2, 1, 1, '#4b5160');
      break;
    case 1: // light-dependent resistor
      disk(c, cx, cy, Math.min(w, h) / 2 - 1, '#c96f2d');
      R(c, cx - 2, cy - 1, 2, 1, '#7a2e14'); R(c, cx, cy, 2, 1, '#7a2e14'); R(c, cx - 2, cy + 1, 2, 1, '#7a2e14');
      break;
    case 2: // trimmer potentiometer
      R(c, x + 1, y + 1, w - 2, h - 2, '#2c6cb0');
      R(c, x + 1, y + 1, w - 2, 1, '#5a8fd0');
      R(c, cx - 1, cy - 1, 3, 3, C.white);
      R(c, cx, cy - 1, 1, 3, '#2c6cb0');
      break;
    case 3: // IMU on a breakout
      R(c, x, y, w, h, '#331c54');
      R(c, x + 1, y + 1, w - 2, h - 2, '#4b2a7a');
      chip(c, cx - 2, cy - 2, 5, 5);
      R(c, x + 1, y + h - 2, 1, 1, C.gold); R(c, x + w - 2, y + h - 2, 1, 1, C.gold);
      break;
    case 4: // MEMS microphone
      disk(c, cx, cy, Math.min(w, h) / 2 - 1, C.alu);
      R(c, cx - 1, cy - 2, 2, 1, C.aluHi);
      R(c, cx, cy, 1, 1, C.chipDark);
      break;
    case 5: // humidity sensor
      R(c, x + 1, y + 1, w - 2, h - 2, '#d8dce0');
      for (let k = y + 2; k < y + h - 2; k += 2) R(c, x + 2, k, w - 4, 1, '#9aa0a8');
      break;
    case 6: // barometric pressure sensor (metal lid)
      R(c, x, y, w, h, '#12365e');
      R(c, x + 1, y + 1, w - 2, h - 2, C.modBlue);
      R(c, cx - 2, cy - 2, 4, 4, C.alu);
      R(c, cx - 1, cy - 1, 1, 1, C.aluDark);
      break;
    default: // hall-effect sensor, TO-92
      R(c, cx - 2, y + 1, 5, 3, C.chipDark);
      R(c, cx - 1, y, 3, 1, C.chipDark);
      R(c, cx - 1, y + 1, 3, 1, '#3a3f4a');
      for (const dx of [-2, 0, 2]) R(c, cx + dx, y + 4, 1, h - 4, C.pin);
  }
}

function drawPart(c: Ctx, p: Part, m: Mask, L: Layout): void {
  const { x, y, w, h } = p;
  switch (p.kind) {
    case 'dip': {
      for (let j = 0; j < 14; j++) {
        R(c, x + 2 + 3 * j, y - 2, 1, 2, C.pin);
        R(c, x + 2 + 3 * j, y + h, 1, 2, C.pinDark);
      }
      chip(c, x, y, w, h);
      R(c, x, y + 4, 2, 2, C.chipDark);
      R(c, x + 3, y + h - 3, 1, 1, C.etch);
      if (p.label) drawText(c, p.label, x + Math.round((w - textWidth(p.label)) / 2), y + 2, C.etch);
      break;
    }
    case 'lqfp': {
      const n = Math.floor((w - 4) / 2);
      for (let k = 0; k < n; k++) {
        const o = 2 + 2 * k + ((w - 4 - 2 * (n - 1)) >> 1) - 1;
        R(c, x + o, y - 2, 1, 2, C.pin);
        R(c, x + o, y + h, 1, 2, C.pinDark);
        R(c, x - 2, y + o, 2, 1, C.pin);
        R(c, x + w, y + o, 2, 1, C.pinDark);
      }
      chip(c, x, y, w, h);
      R(c, x + 3, y + 3, 1, 1, C.etch);
      if (p.label && p.v === 2) {
        drawText(c, p.label, x + Math.round((w - textWidth(p.label)) / 2), y + 4, C.etch);
        drawText(c, 'x2', x + Math.round((w - textWidth('x2')) / 2), y + 14, C.etch);
      } else if (p.label) {
        drawText(c, p.label, x + Math.round((w - textWidth(p.label)) / 2), y + Math.round((h - 7) / 2), C.etch);
      }
      break;
    }
    case 'soc': {
      R(c, x, y, w, h, '#1f281e');
      R(c, x + 1, y + 1, w - 2, h - 2, C.substrate);
      for (let k = 0; k < 4; k++) R(c, x + 3 + k * 2, y + h - 3, 1, 1, C.gold);
      const lx = x + 5, ly = y + 5, lw = w - 10, lh = h - 10;
      R(c, lx, ly, lw, lh, C.aluDark);
      R(c, lx, ly, lw - 1, lh - 1, C.alu);
      R(c, lx, ly, lw - 1, 1, C.aluHi);
      if (p.label) drawText(c, p.label, lx + Math.round((lw - textWidth(p.label)) / 2), ly + Math.round((lh - 7) / 2), C.aluDark);
      break;
    }
    case 'asic': {
      R(c, x, y, w, h, '#1f281e');
      R(c, x + 1, y + 1, w - 2, h - 2, C.substrate);
      for (let k = 0; k < w - 6; k += 3) { R(c, x + 3 + k, y + 2, 1, 1, C.gold); R(c, x + 3 + k, y + h - 3, 1, 1, C.gold); }
      const s = 24, dx = x + (w - s) / 2, dy = y + (h - s) / 2;
      R(c, dx - 1, dy - 1, s + 2, s + 2, C.gold);
      chip(c, dx, dy, s, s, '#141418');
      if (L.byId.has('asic') && (L.membw === L.core)) {
        for (const [hx, hy] of [[x + 2, y + 6], [x + 2, y + 20], [x + w - 6, y + 6], [x + w - 6, y + 20]]) {
          R(c, hx, hy, 4, 10, C.chipDark);
          for (let k = 1; k < 10; k += 3) R(c, hx, hy + k, 4, 1, C.chipHi);
        }
      }
      drawText(c, 'FA', dx + Math.round((s - textWidth('FA')) / 2), dy + 5, C.goldHi);
      R(c, dx + 4, dy + 15, s - 8, 1, C.gold);
      R(c, dx + 7, dy + 18, s - 14, 1, C.copper);
      break;
    }
    case 'sensor':
      if (L.stage === 'pcb') R(c, x - 1, y - 1, w + 2, h + 2, m.dark);
      sensor(c, p);
      break;
    case 'crystal':
      if (p.v === 0) {
        R(c, x + 1, y, w - 2, h, C.alu); R(c, x, y + 1, w, h - 2, C.alu);
        R(c, x + 1, y, w - 2, 1, C.aluHi); R(c, x + 1, y + h - 1, w - 2, 1, C.aluDark);
      } else {
        R(c, x, y, w, h, C.aluDark); R(c, x + 1, y + 1, w - 2, h - 2, C.alu); R(c, x + 1, y + 1, w - 2, 1, C.aluHi);
      }
      break;
    case 'soic': {
      for (let k = x + 1; k < x + w - 1; k += 2) { R(c, k, y - 1, 1, 1, C.pin); R(c, k, y + h, 1, 1, C.pinDark); }
      chip(c, x, y, w, h);
      R(c, x + 1, y + h - 2, 1, 1, C.etch);
      break;
    }
    case 'sot':
      R(c, x + 1, y + h, 1, 1, C.pin); R(c, x + w - 2, y + h, 1, 1, C.pin); R(c, x + (w >> 1), y - 1, 1, 1, C.pin);
      chip(c, x, y, w, h);
      break;
    case 'tsop':
      for (let k = x + 1; k < x + w - 1; k += 2) { R(c, k, y - 1, 1, 1, C.pin); R(c, k, y + h, 1, 1, C.pinDark); }
      chip(c, x, y, w, h);
      R(c, x + 2, y + h - 3, 1, 1, C.etch);
      break;
    case 'bga':
      R(c, x, y, w, h, C.substrate);
      chip(c, x + 1, y + 1, w - 2, h - 2, p.v === 2 ? '#24242a' : C.chip);
      break;
    case 'hbm':
      R(c, x, y, w, h, C.chipDark);
      for (let k = y + 2; k < y + h - 1; k += 3) R(c, x + 1, k, w - 2, 1, C.chipHi);
      R(c, x, y, w, 1, '#4b5160');
      break;
    case 'breakout': {
      const flash = p.v >= 10;
      R(c, x, y, w, h, flash ? '#12365e' : '#331c54');
      R(c, x + 1, y + 1, w - 2, h - 2, flash ? C.modBlue : '#4b2a7a');
      for (let k = 0; k < 4; k++) R(c, x + 1, y + 2 + 2 * k, 1, 1, C.gold);
      for (let k = x + 5; k < x + 12; k += 2) { R(c, k, y + 2, 1, 1, C.pin); R(c, k, y + 7, 1, 1, C.pinDark); }
      chip(c, x + 4, y + 3, 9, 4);
      break;
    }
    case 'usbmod':
      R(c, x, y, w, h, C.modBlueDark);
      R(c, x + 1, y + 1, w - 2, h - 2, C.modBlue);
      R(c, x + 1, y + 1, w - 2, 1, C.modBlueHi);
      for (let k = 0; k < 5; k++) R(c, x + 1, y + 3 + 3 * k, 2, 1, C.gold);
      chip(c, x + 6, y + 6, 7, 7);
      R(c, x + w - 3, y + 5, 9, 10, C.aluDark);
      R(c, x + w - 3, y + 5, 8, 9, C.alu);
      R(c, x + w - 3, y + 5, 8, 1, C.aluHi);
      R(c, x + w + 1, y + 8, 4, 4, '#2b2b31');
      break;
    case 'header':
      R(c, x, y, w, h, '#141418');
      for (let yy = y + 1; yy < y + h; yy += 2) for (let xx = x + 1; xx < x + w; xx += 2) R(c, xx, yy, 1, 1, C.gold);
      break;
    case 'spimod':
      R(c, x, y, w, h, C.modBlueDark);
      R(c, x + 1, y + 1, w - 2, h - 2, C.modBlue);
      R(c, x + 1, y + 1, w - 2, 1, C.modBlueHi);
      chip(c, x + 3, y + 3, 8, 8);
      R(c, x + w - 8, y + 2, 7, h - 4, '#d8dce0');
      for (let k = y + 4; k < y + h - 3; k += 2) R(c, x + w - 6, k, 3, 1, C.gold);
      if (p.v >= 2) R(c, x + 13, y + 4, 2, 2, C.dma);
      break;
    case 'canmod':
      chip(c, x, y + 3, 8, 6);
      for (let k = x + 1; k < x + 8; k += 2) { R(c, k, y + 2, 1, 1, C.pin); R(c, k, y + 9, 1, 1, C.pinDark); }
      R(c, x + 10, y, 8, h, '#256e3e');
      R(c, x + 10, y, 8, 1, '#3d9a5e');
      for (const sy of [y + 2, y + 7]) { R(c, x + 12, sy, 3, 3, C.alu); R(c, x + 13, sy + 1, 1, 1, C.aluDark); }
      break;
    case 'rj45':
      R(c, x, y, w, h, C.aluDark);
      R(c, x + 1, y + 1, w - 2, h - 2, C.alu);
      R(c, x + 1, y + 1, w - 2, 1, C.aluHi);
      R(c, x + w - 8, y + 3, 8, 8, '#141418');
      R(c, x + w - 5, y + 11, 3, 2, '#141418');
      R(c, x + 2, y + 2, 2, 2, '#1f4d33');
      R(c, x + 2, y + h - 4, 2, 2, '#4d4420');
      break;
    case 'qsfp':
      R(c, x, y, w, h, C.aluDark);
      R(c, x + 1, y + 1, w - 2, h - 2, C.alu);
      for (let k = x + 3; k < x + w - 4; k += 3) R(c, k, y + 1, 1, h - 2, C.aluHi);
      R(c, x + w - 3, y + 2, 3, h - 4, '#141418');
      break;
    case 'ldo':
      R(c, x, y, w, 3, C.alu);
      R(c, x, y, w, 1, C.aluHi);
      R(c, x + 3, y + 1, 1, 1, C.mat);
      chip(c, x, y + 3, w, 5);
      for (const lx of [x + 1, x + 3, x + 5]) R(c, lx, y + 8, 1, h - 8, C.pin);
      break;
    case 'jack':
      R(c, x, y, w, h, '#141418');
      R(c, x + 1, y + 1, w - 2, 1, '#3a3f4a');
      R(c, x, y + 3, 3, 4, '#060607');
      R(c, x + 1, y + 4, 1, 2, C.alu);
      break;
    case 'pwrconn':
      R(c, x, y, w, h, '#a7adb7');
      R(c, x + 1, y + 1, w - 2, h - 2, '#e6e8eb');
      for (let k = 0; k < 4; k++) R(c, x + 2 + 2 * k, y + 3, 1, 4, C.gold);
      break;
    case 'buck':
      R(c, x, y + 2, 8, 8, '#3a3f4a');
      R(c, x + 1, y + 3, 6, 6, '#6b7280');
      R(c, x + 1, y + 3, 6, 1, '#9aa3ae');
      R(c, x + 2, y + 5, 4, 1, '#3a3f4a');
      R(c, x + 2, y + 7, 4, 1, '#3a3f4a');
      chip(c, x + 10, y + 3, 5, 5);
      R(c, x + 10, y + 10, 3, 2, '#c8b27a');
      R(c, x + 1, y + 11, 3, 2, '#c8b27a');
      if (p.v >= 4) { R(c, x + 4, y + 11, 3, 2, '#c8b27a'); R(c, x + 14, y + 10, 2, 2, '#c8b27a'); }
      break;
    case 'ecap':
      R(c, x, y, w, h, '#2c3e78');
      R(c, x, y, w, 2, C.alu);
      R(c, x, y, w, 1, C.aluHi);
      R(c, x + w - 2, y + 2, 1, h - 2, '#8fa8d8');
      break;
    case 'pmic':
      for (let k = 1; k < w - 1; k += 2) { R(c, x + k, y - 1, 1, 1, C.pin); R(c, x + k, y + h, 1, 1, C.pinDark); }
      chip(c, x, y, w, h);
      break;
    case 'dvfs':
      R(c, x, y, w, h, '#141418');
      R(c, x + 1, y + 1, w - 2, h - 2, C.screen);
      break;
    case 'heatsink':
      R(c, x, y, w, h, C.aluDark);
      R(c, x + 1, y + 1, w - 2, h - 2, C.alu);
      for (let k = x + 2; k < x + w - 1; k += p.v ? 2 : 3) R(c, k, y + 1, 1, h - 2, C.aluDark);
      R(c, x + 1, y + 1, w - 2, 1, C.aluHi);
      if (p.v) { R(c, x + 1, y + 5, w - 2, 1, C.copper); R(c, x + 1, y + h - 6, w - 2, 1, C.copper); }
      break;
    case 'fan': {
      R(c, x, y, w, h, '#141418');
      R(c, x + 1, y + 1, w - 2, h - 2, '#26292e');
      R(c, x + 1, y + 1, w - 2, 1, '#3a3f4a');
      disk(c, x + (w >> 1), y + (h >> 1), Math.floor(Math.min(w, h) / 2) - 2, '#0d0e10');
      for (const [sx, sy] of [[x + 1, y + 1], [x + w - 3, y + 1], [x + 1, y + h - 3], [x + w - 3, y + h - 3]]) R(c, sx, sy, 2, 2, C.aluDark);
      break;
    }
    case 'coldplate':
      R(c, x, y, w, h, '#232a33');
      R(c, x + 1, y + 1, w - 2, h - 2, '#3b4756');
      R(c, x + 1, y + 1, w - 2, 1, '#52606f');
      for (let k = y + 4; k < y + h - 3; k += 4) R(c, x + 3, k, w - 6, 1, C.water);
      break;
    case 'radiator':
      R(c, x, y, w, h, C.aluDark);
      for (let k = x + 1; k < x + w - 1; k += 2) R(c, k, y + 1, 1, h - 2, C.alu);
      R(c, x, y, w, 1, C.aluHi);
      break;
    case 'leds': {
      const off = p.v === 4 ? ['#1f4d33', '#1f3f4d', '#4d4420', '#4d2020'] : ['#1f4d33', '#1f3f4d', '#4d2020'];
      off.forEach((col, i) => { R(c, x + i * 6 - 1, y - 1, 5, 5, '#141418'); R(c, x + i * 6, y, 3, 3, col); });
      break;
    }
    case 'telemetry':
      R(c, x + (w >> 1) - 6, y - 2, 12, 3, C.copper);
      R(c, x, y, w, h, '#141418');
      R(c, x + 1, y + 1, w - 2, h - 2, C.screenEdge);
      R(c, x + 3, y + 3, w - 6, h - 6, C.screen);
      break;
    case 'npu':
      R(c, x, y, w, h, C.substrate);
      chip(c, x + 1, y + 1, w - 2, h - 2, '#1e1c2a');
      for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) R(c, x + 3 + gx * 4, y + 3 + gy * 4, 3, 3, C.npuDark);
      break;
    case 'fpga':
      R(c, x, y, w, h, C.substrate);
      chip(c, x + 1, y + 1, w - 2, h - 2, '#26262c');
      for (let yy = y + 3; yy < y + h - 3; yy += 2) for (let xx = x + 3 + ((yy >> 1) & 1); xx < x + w - 3; xx += 2) R(c, xx, yy, 1, 1, '#3a3f4a');
      break;
    case 'dsp':
      for (let k = 1; k < w - 1; k += 2) { R(c, x + k, y - 1, 1, 1, C.pin); R(c, x + k, y + h, 1, 1, C.pinDark); }
      chip(c, x, y, w, h);
      if (p.v >= 2) R(c, x + (w >> 1), y + 2, 1, h - 4, C.chipHi);
      R(c, x + 2, y + 2, 1, 1, C.etch);
      break;
    case 'node': {
      R(c, x + 1, y + 2, w, h, '#0e1013');
      R(c, x, y, w, h, m.edge);
      R(c, x + 1, y + 1, w - 2, h - 2, m.mask);
      R(c, x + 1, y + 1, w - 2, 1, m.hi);
      R(c, x + 13, y, 10, 2, C.gold);
      for (const [hx, hy] of [[x + 2, y + 2], [x + w - 4, y + h - 4]]) R(c, hx, hy, 2, 2, C.copper);
      for (let k = 0; k < 3; k++) {
        const col = ['#1b1b1f', '#c96f2d', '#2c6cb0'][k];
        R(c, x + 4, y + 7 + 6 * k, 4, 4, col);
      }
      if (p.v) {
        R(c, x + 16, y + 9, 12, 12, C.substrate);
        R(c, x + 18, y + 11, 8, 8, C.alu);
        R(c, x + 18, y + 11, 8, 1, C.aluHi);
      } else {
        for (let k = 0; k < 4; k++) { R(c, x + 18 + 2 * k, y + 10, 1, 1, C.pin); R(c, x + 18 + 2 * k, y + 21, 1, 1, C.pinDark); }
        chip(c, x + 17, y + 11, 9, 10);
      }
      R(c, x + w - 6, y + 4, 2, 2, '#1f4d33');
      R(c, x + w - 6, y + 8, 2, 2, '#4d4420');
      break;
    }
    case 'camera':
      R(c, x, y, w, h, '#141418');
      R(c, x + 1, y + 1, w - 2, h - 2, '#26292e');
      disk(c, x + (w >> 1), y + (h >> 1), 4, '#3a3f4a');
      disk(c, x + (w >> 1), y + (h >> 1), 3, '#0b1a2e');
      R(c, x + (w >> 1) - 2, y + (h >> 1) - 2, 1, 1, C.dataHi);
      break;
    case 'edge':
      R(c, x, y, w, h, C.gold);
      for (let k = x + 1; k < x + w; k += 2) R(c, k, y, 1, h, C.copperDark);
      break;
    case 'cap':
      R(c, x, y, w, h, '#c8b27a');
      R(c, x, y, 1, h, C.pin);
      R(c, x + w - 1, y, 1, h, C.pin);
      break;
    case 'res':
      R(c, x, y, w, h, '#1b1b1f');
      R(c, x, y, 1, h, C.pin);
      R(c, x + w - 1, y, 1, h, C.pin);
      break;
    case 'vrm':
      for (let k = 0; k < 3; k++) {
        R(c, x + k * 5, y, 4, 4, '#6b7280');
        R(c, x + k * 5, y, 4, 1, '#9aa3ae');
        R(c, x + k * 5 + 1, y + 5, 2, 2, C.chipDark);
      }
      break;
    case 'osc':
      R(c, x, y, w, h, C.aluDark);
      R(c, x, y, w - 1, h - 1, C.alu);
      R(c, x, y, w - 1, 1, C.aluHi);
      break;
    case 'breadboard':
      break;
  }
}

function drawStatic(c: Ctx, L: Layout, m: Mask): void {
  R(c, 0, 0, W, H, C.mat);
  for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) R(c, x, y, 1, 1, C.matDot);
  if (L.stage === 'breadboard') drawBreadboard(c, L.parts[0]);
  else {
    if (L.rack) drawRack(c, L);
    drawPcb(c, L.board, m);
  }
  const under = L.traces.filter((t) => t.kind !== 'cable' && t.kind !== 'tube');
  const over = L.traces.filter((t) => t.kind === 'cable' || t.kind === 'tube');
  for (const t of under) if (t.kind !== 'wire') drawTrace(c, t, m);
  if (L.stage === 'pcb') {
    const label = `FA REV ${'ABCDEF'[Math.max(0, Math.min(5, L.era - 1))]}`;
    c.globalAlpha = 0.55;
    drawText(c, label, L.board.x + L.board.w - 60, L.board.y + L.board.h - 11, m.silk);
    c.globalAlpha = 1;
  }
  for (const t of under) if (t.kind === 'wire') drawTrace(c, t, m);
  for (const p of L.parts) drawPart(c, p, m, L);
  for (const t of over) drawTrace(c, t, m);
}

// ---------------------------------------------------------------------------
// Dynamic layer
// ---------------------------------------------------------------------------
type PacketKind = 'in' | 'dma' | 'out' | 'node' | 'cable' | 'accel';
interface Packet {
  path: Path; d: number; speed: number; color: string; size: number; kind: PacketKind;
  willDrop: boolean; fade: number; src: number;
}

const MAX_PACKETS = 200;

/** A scrolling logic-analyzer view of the RTOS tasks (G.7 stage 6). */
class TaskTrace {
  private readonly cols = new Int8Array(82).fill(-1);
  private readonly miss = new Uint8Array(82);
  private head = 0;
  private acc = 0;
  private cur = 0;

  update(dt: number, rate: number, tasks: number, load: number, missRate: number, rand: () => number): void {
    this.acc += dt * rate;
    while (this.acc >= 1) {
      this.acc -= 1;
      let v = -1;
      if (rand() < load) {
        if (rand() > 0.7) this.cur = Math.floor(rand() * tasks);
        v = this.cur;
      }
      this.cols[this.head] = v;
      this.miss[this.head] = rand() < Math.min(0.3, missRate * 6) ? 1 : 0;
      this.head = (this.head + 1) % this.cols.length;
    }
  }

  draw(c: Ctx, p: Part, tasks: number): void {
    const x0 = p.x + 3, y0 = p.y + 3, n = this.cols.length;
    const rows = Math.max(2, Math.min(4, tasks));
    const rh = Math.floor(16 / rows) - 1;
    for (let k = 0; k < n; k += 10) R(c, x0 + k, y0 + 15, 1, 1, '#1f3329');
    for (let i = 0; i < n; i++) {
      const j = (this.head + i) % n;
      const v = this.cols[j];
      if (v >= 0) R(c, x0 + i, y0 + (v % rows) * (rh + 1), 1, rh, TASK_COLORS[v % TASK_COLORS.length]);
      if (this.miss[j]) R(c, x0 + i, y0, 1, 16, C.bad);
    }
  }
}

export function createBoardRenderer(canvas: HTMLCanvasElement): BoardRenderer {
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const stat = document.createElement('canvas');
  stat.width = W; stat.height = H;
  const sctx = stat.getContext('2d')!;
  const prev = document.createElement('canvas');
  prev.width = W; prev.height = H;
  const pctx = prev.getContext('2d')!;
  const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  let layout: Layout | null = null;
  let layoutLevels: Levels | null = null;
  let layoutColor = '';
  let layoutNodes = 0;
  let time = 0;
  let spawnAcc = 0;
  let txFlash = 0, accelFlash = 0, fwFlash = 0, fanPhase = 0;
  let lastClicks = -1;
  let transition = -1;
  let hoverId: string | null = null;
  const packets: Packet[] = [];
  const pops: { part: Part; t: number }[] = [];
  const sparks: { x: number; y: number; t: number }[] = [];
  const trace = new TaskTrace();
  let seed = 0x2f6b9a3d;
  const rand = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };

  function ensureLayout(state: GameState, stats: Stats, snap: Snapshot, reduced: boolean): Layout {
    const nodes = Math.round(snap.nodes);
    if (layout && layoutLevels === state.levels && layoutColor === state.settings.boardColor && layoutNodes === nodes) return layout;
    const next = buildLayout({ levels: state.levels, stats, snap });
    const mask = MASK_COLORS[state.settings.boardColor] ?? MASK_COLORS.green;
    if (layout) {
      const stageChanged = layout.stage !== next.stage || layout.rack !== next.rack;
      if (stageChanged && !reduced) {
        pctx.drawImage(stat, 0, 0);
        transition = 0;
        packets.length = 0;
      } else if (layoutColor === state.settings.boardColor) {
        const fresh = next.parts.filter((p) => !layout!.byId.has(p.id) && p.kind !== 'cap' && p.kind !== 'res');
        for (const p of fresh) pops.push({ part: p, t: 0 });
        if (!fresh.length && layoutLevels !== state.levels) fwFlash = 0.6;
      }
    }
    layout = next;
    layoutLevels = state.levels;
    layoutColor = state.settings.boardColor;
    layoutNodes = nodes;
    drawStatic(sctx, next, mask);
    return next;
  }

  function spawn(L: Layout, snap: Snapshot, kind: PacketKind, opts: Partial<Packet> = {}): void {
    if (packets.length >= MAX_PACKETS) return;
    const list = kind === 'in' ? L.inPaths : kind === 'dma' ? L.dmaPaths : kind === 'out' ? L.outPaths
      : kind === 'node' ? L.nodePaths : kind === 'accel' ? L.accelPaths : L.cable ? [L.cable] : [];
    if (!list.length) return;
    const src = Math.floor(rand() * list.length);
    const tier = Math.max(0, Math.min(3, Math.floor(Math.log10(Math.max(snap.valuePerOp, 1e-9)) / 3) + 1));
    const color = kind === 'in' ? PACKET_TIERS[0] : kind === 'dma' ? C.dma : PACKET_TIERS[Math.max(1, tier)];
    const base = 34 * (1 + 0.12 * Math.log10(1 + snap.fEffMHz));
    packets.push({
      path: list[src], d: 0, speed: base * (0.85 + rand() * 0.3), color, size: tier >= 2 && kind !== 'in' && kind !== 'dma' ? 3 : 2,
      kind, willDrop: false, fade: 0, src, ...opts,
    });
  }

  function draw(state: GameState, dtReal: number): void {
    const reduced = state.settings.reducedMotion || !!mq?.matches;
    const dt = Math.min(0.1, Math.max(0, dtReal));
    // Paused: the running system freezes (packets, fan, LEDs, trace); install pop-ins and the era wipe still play.
    const live = state.settings.paused ? 0 : dt;
    time += live;
    const stats = statsOf(state);
    const snap = snapshotOf(state);
    const L = ensureLayout(state, stats, snap, reduced);
    const lv = (id: string) => state.levels[id] ?? 0;

    // ---- base: static layer (or the era transition wipe) ----
    if (transition >= 0) {
      transition += dt;
      const k = Math.min(1, transition / 1.5);
      const front = Math.floor(k * (W + 24)) - 12;
      ctx.drawImage(prev, 0, 0);
      if (front > 0) ctx.drawImage(stat, 0, 0, Math.min(W, front), H, 0, 0, Math.min(W, front), H);
      for (let i = 0; i < 18; i++) R(ctx, front + Math.floor(rand() * 3) - 1, Math.floor(rand() * H), 1, 1, rand() < 0.5 ? C.goldHi : '#ffffff');
      if (k >= 1) transition = -1;
      return;
    }
    ctx.drawImage(stat, 0, 0);

    // ---- heat ----
    const amb = stats['th.ambientC'], tmax = stats['th.maxC'];
    const heat = clamp01((snap.tempC - amb) / Math.max(1, tmax - amb));
    const hot = L.hot;
    if (heat > 0.55 && !reduced) {
      const x0 = Math.max(0, hot.x - 3), w = Math.min(W - x0, hot.w + 6);
      const amp = heat > 0.85 ? 2 : 1;
      for (let y = hot.y - 10; y < hot.y - 1; y++) {
        if (y < 0) continue;
        const off = Math.round(Math.sin(time * 7 + y * 0.9) * amp * ((y - hot.y + 10) / 10));
        if (off) ctx.drawImage(stat, x0, y, w, 1, x0 + off, y, w, 1);
      }
    }
    if (snap.limitReason === 'thermal' || heat > 0.8) {
      ctx.globalAlpha = reduced ? 0.18 : 0.14 + 0.08 * Math.sin(time * 3);
      R(ctx, hot.x, hot.y, hot.w, hot.h, C.heat);
      ctx.globalAlpha = 1;
    }

    // ---- fan, DVFS, RTOS trace ----
    if (L.fan) {
      fanPhase += live * (reduced ? 2 : 6 + 22 * heat);
      drawFan(ctx, L.fan, Math.floor(fanPhase) % 4);
    }
    if (L.dvfs) {
      const p = L.dvfs, ratio = clamp01(snap.fEffMHz / Math.max(1e-9, snap.fNomMHz));
      for (let k = 0; k < 3; k++) {
        const hgt = Math.max(1, Math.round(6 * ratio * (0.75 + 0.25 * Math.sin(time * (reduced ? 0.5 : 3) + k * 1.7))));
        R(ctx, p.x + 2 + k * 2, p.y + 8 - hgt, 1, hgt, snap.limitReason === 'power' ? C.warn : C.ok);
      }
    }
    if (L.telemetry) {
      const cols = reduced ? 3 : 8 + 4 * Math.log10(1 + snap.fEffMHz);
      trace.update(live, cols, Math.max(1, Math.round(stats['wl.tasks'])), clamp01(snap.cpuLoad), snap.missRate, rand);
      trace.draw(ctx, L.telemetry, Math.round(stats['wl.tasks']));
    }

    // ---- packets ----
    const binding = snap.binding;
    const lossShare = binding && snap.demand > 0 ? clamp01(1 - snap.throughput / snap.demand) : 0;
    const coreBound = binding !== null && binding !== 'comms';
    const linkBound = binding === 'comms';
    const polling = lv('interrupt_firmware') === 0 && lv('rtos') === 0;
    const sparksOn = !polling && !reduced;

    if (lastClicks < 0) lastClicks = state.stats.clicks;
    const clicked = state.stats.clicks - lastClicks;
    lastClicks = state.stats.clicks;
    for (let i = 0; i < Math.min(3, clicked); i++) spawn(L, snap, 'in', { color: '#ffffff', speed: 70 });

    if (live > 0) {
      const rate = (reduced ? 0.35 : 1) * Math.min(30, 1.5 + 4.5 * Math.log10(1 + snap.throughput));
      spawnAcc += rate * dt;
      while (spawnAcc >= 1) {
        spawnAcc -= 1;
        const r = rand();
        if (L.nodePaths.length && r < 0.25) spawn(L, snap, 'node', { willDrop: linkBound && rand() < Math.min(0.7, lossShare) });
        else if (L.accelPaths.length && r < 0.38) spawn(L, snap, 'accel');
        else if (r < 0.55) spawn(L, snap, 'out', { willDrop: linkBound && rand() < Math.min(0.7, lossShare) });
        else if (L.dmaPaths.length && rand() < 0.5) spawn(L, snap, 'dma', { willDrop: binding === 'memory' && rand() < Math.min(0.7, lossShare) });
        else spawn(L, snap, 'in', { willDrop: coreBound && rand() < Math.min(0.7, lossShare) });
      }
    }

    const gate = polling ? (Math.sin(time * 5) > 0.2 ? 1 : 0.08) : 1;
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      if (p.fade > 0) {
        p.fade += live;
        if (p.fade > 0.45) { packets.splice(i, 1); continue; }
      } else {
        const remaining = p.path.len - p.d;
        let v = p.speed * (reduced ? 0.5 : 1);
        if (p.kind === 'in') v *= gate;
        const queued = (coreBound && (p.kind === 'in' || p.kind === 'dma')) || (linkBound && (p.kind === 'out' || p.kind === 'node'));
        if (queued && remaining < 14) v *= 0.22;
        p.d += v * live;
        if (p.willDrop && p.path.len - p.d < 10) p.fade = 0.0001;
        else if (p.d >= p.path.len) {
          packets.splice(i, 1);
          if (p.kind === 'in' && sparksOn && sparks.length < 8) { const [x, y] = p.path.at(p.path.len); sparks.push({ x, y, t: 0 }); }
          if (p.kind === 'out' || p.kind === 'node') { txFlash = 0.08; if (p.kind === 'out') spawn(L, snap, 'cable', { color: p.color, size: p.size }); }
          if (p.kind === 'accel') accelFlash = 0.2;
          continue;
        }
      }
      const [x, y] = p.path.at(p.d);
      const s = p.size;
      if (p.fade > 0) { ctx.globalAlpha = 1 - p.fade / 0.45; R(ctx, Math.round(x) - (s >> 1), Math.round(y) - (s >> 1), s, s, C.bad); ctx.globalAlpha = 1; }
      else R(ctx, Math.round(x) - (s >> 1), Math.round(y) - (s >> 1), s, s, p.color);
    }

    // ---- NPU tiles ----
    const npu = L.byId.get('npu');
    if (npu) {
      const load = Number.isFinite(snap.caps.accel) && snap.caps.accel > 0 ? clamp01(snap.throughput / snap.caps.accel) : 0.5;
      const lit = Math.min(16, 4 + 3 * npu.v);
      for (let k = 0; k < lit; k++) {
        const on = reduced ? 0.8 : clamp01(0.35 + load * 0.5 + accelFlash * 2 + 0.25 * Math.sin(time * 9 + k * 2.3));
        ctx.globalAlpha = on;
        R(ctx, npu.x + 3 + (k % 4) * 4, npu.y + 3 + Math.floor(k / 4) * 4, 3, 3, k % 5 === 0 ? C.npuHi : C.npu);
      }
      ctx.globalAlpha = 1;
    }

    // ---- LEDs ----
    txFlash = Math.max(0, txFlash - live);
    accelFlash = Math.max(0, accelFlash - live);
    const period = 1.6 / (1 + 0.35 * Math.log10(1 + snap.fEffMHz));
    const hb = (time % period) / period < 0.18 ? 1 : 0;
    const err = state.events.active.length > 0 ? 1 : binding ? (reduced || Math.floor(time * 2) % 2 === 0 ? 1 : 0) : 0;
    if (L.leds) {
      const states = L.leds.v === 4
        ? [[C.ok, 1], [C.info, hb], [C.warn, txFlash > 0 ? 1 : 0], [C.bad, err]] as const
        : [[C.ok, 1], [C.info, hb], [C.bad, err]] as const;
      states.forEach(([col, on], i) => led(ctx, L.leds!.x + i * 6, L.leds!.y, col, on));
    }
    if (L.stage === 'breadboard') led(ctx, L.link.x + 3, L.link.y + 15, C.warn, txFlash > 0 ? 1 : 0);
    const eth = L.byId.get('ethernet');
    if (eth) {
      led2(ctx, eth.x + 2, eth.y + 2, C.ok, 1);
      led2(ctx, eth.x + 2, eth.y + eth.h - 4, C.warn, txFlash > 0 ? 1 : 0);
    }
    L.nodes.forEach((n, i) => {
      const ph = ((time + i * 0.37) % period) / period < 0.18 ? 1 : 0;
      led2(ctx, n.x + n.w - 6, n.y + 4, C.ok, ph);
      led2(ctx, n.x + n.w - 6, n.y + 8, C.warn, live > 0 && rand() < 0.08 ? 1 : 0);
    });

    // ---- sparks (interrupts), firmware flash, pop-ins ----
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.t += live;
      if (s.t > 0.18) { sparks.splice(i, 1); continue; }
      const f = Math.floor(s.t / 0.06);
      const x = Math.round(s.x), y = Math.round(s.y);
      if (f === 0) { R(ctx, x, y, 1, 1, '#ffffff'); R(ctx, x - 1, y, 3, 1, C.goldHi); R(ctx, x, y - 1, 1, 3, C.goldHi); }
      else if (f === 1) { R(ctx, x - 2, y, 1, 1, C.goldHi); R(ctx, x + 2, y, 1, 1, C.goldHi); R(ctx, x, y - 2, 1, 1, C.goldHi); R(ctx, x, y + 2, 1, 1, C.goldHi); }
      else { ctx.globalAlpha = 0.5; R(ctx, x - 2, y - 2, 1, 1, C.goldHi); R(ctx, x + 2, y + 2, 1, 1, C.goldHi); R(ctx, x + 2, y - 2, 1, 1, C.goldHi); R(ctx, x - 2, y + 2, 1, 1, C.goldHi); ctx.globalAlpha = 1; }
    }
    if (fwFlash > 0) {
      fwFlash = Math.max(0, fwFlash - dt);
      const p = L.core, k = 1 - fwFlash / 0.6;
      const yy = p.y + Math.floor(k * p.h);
      ctx.globalAlpha = 0.85;
      R(ctx, p.x, Math.min(p.y + p.h - 1, yy), p.w, 1, C.dataHi);
      ctx.globalAlpha = 0.18;
      R(ctx, p.x, p.y, p.w, Math.max(0, yy - p.y), C.data);
      ctx.globalAlpha = 1;
    }
    for (let i = pops.length - 1; i >= 0; i--) {
      const pop = pops[i];
      pop.t += dt;
      const p = pop.part, t = pop.t;
      if (t > (reduced ? 0.15 : 0.55)) { pops.splice(i, 1); continue; }
      if (t < 0.12) {
        ctx.globalAlpha = 0.9 * (1 - t / 0.12);
        R(ctx, p.x - 1, p.y - 1, p.w + 2, p.h + 2, '#ffffff');
        ctx.globalAlpha = 1;
      }
      if (!reduced) {
        const a = clamp01(1 - t / 0.55);
        ctx.globalAlpha = a;
        for (let k = 0; k < 6; k++) {
          const dx = (k - 2.5) * 10 * t, dy = -14 * t + 30 * t * t;
          R(ctx, Math.round(p.x + (k / 5) * p.w + dx), Math.round(p.y + p.h + 1 + dy), 1, 1, '#a7adb7');
        }
        if (t < 0.3) {
          const corner = Math.floor(t * 24) % 4;
          const sx = corner % 2 ? p.x + p.w : p.x - 1, sy = corner > 1 ? p.y + p.h : p.y - 1;
          R(ctx, sx - 1, sy, 3, 1, C.goldHi); R(ctx, sx, sy - 1, 1, 3, C.goldHi);
        }
        ctx.globalAlpha = 1;
      }
    }

    // ---- bottleneck outline ----
    const bp = partFor(L, binding);
    if (bp) {
      const pad = (bp.pins ?? 0) + 2;
      const x = bp.x - pad, y = bp.y - pad, w = bp.w + pad * 2, h = bp.h + pad * 2;
      ctx.globalAlpha = reduced ? 0.9 : 0.5 + 0.5 * (0.5 + 0.5 * Math.sin((time * 2 * Math.PI) / 2.4));
      R(ctx, x, y, w, 1, C.bad); R(ctx, x, y + h - 1, w, 1, C.bad);
      R(ctx, x, y, 1, h, C.bad); R(ctx, x + w - 1, y, 1, h, C.bad);
      ctx.globalAlpha = 1;
      for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w - 1, y, -1, 1], [x, y + h - 1, 1, -1], [x + w - 1, y + h - 1, -1, -1]]) {
        R(ctx, Math.min(cx, cx + dx * 2), cy, 3, 1, '#ff9b9b');
        R(ctx, cx, Math.min(cy, cy + dy * 2), 1, 3, '#ff9b9b');
      }
    }

    // ---- hover outline (the part the hover card describes): just inside the bottleneck outline ----
    const hp = hoverId && !state.settings.paused ? L.byId.get(hoverId) : undefined;
    if (hp) {
      const b = hoverBox(L, hp);
      const x = b.x - 1, y = b.y - 1, w = b.w + 2, h = b.h + 2;
      ctx.globalAlpha = 0.85;
      R(ctx, x, y, w, 1, '#ffffff'); R(ctx, x, y + h - 1, w, 1, '#ffffff');
      R(ctx, x, y, 1, h, '#ffffff'); R(ctx, x + w - 1, y, 1, h, '#ffffff');
      ctx.globalAlpha = 1;
    }
  }

  return {
    draw,
    layout: () => layout,
    hit: (x, y) => (layout ? hitPart(layout, x, y) : null),
    setHover(id) { hoverId = id; },
    destroy() { packets.length = 0; pops.length = 0; sparks.length = 0; },
  };
}

function led(c: Ctx, x: number, y: number, col: string, on: number): void {
  if (on <= 0) return;
  c.globalAlpha = 0.3 * on;
  R(c, x - 1, y - 1, 5, 5, col);
  c.globalAlpha = on;
  R(c, x, y, 3, 3, col);
  R(c, x, y, 1, 1, '#ffffff');
  c.globalAlpha = 1;
}

function led2(c: Ctx, x: number, y: number, col: string, on: number): void {
  if (on <= 0) return;
  c.globalAlpha = 0.3;
  R(c, x - 1, y - 1, 4, 4, col);
  c.globalAlpha = 1;
  R(c, x, y, 2, 2, col);
}

function drawFan(c: Ctx, p: Part, frame: number): void {
  const cx = p.x + p.w / 2 - 0.5, cy = p.y + p.h / 2 - 0.5;
  const r = Math.floor(Math.min(p.w, p.h) / 2) - 3;
  const a0 = frame * (Math.PI / 8);
  c.fillStyle = '#4b5160';
  for (let k = 0; k < 4; k++) {
    for (const da of [0, 0.32]) {
      const a = a0 + k * (Math.PI / 2) + da;
      for (let t = 2; t <= r; t += 0.7) c.fillRect(Math.round(cx + Math.cos(a) * t), Math.round(cy + Math.sin(a) * t), 1, 1);
    }
  }
  c.fillStyle = '#6b7280';
  for (let k = 0; k < 4; k++) {
    const a = a0 + k * (Math.PI / 2);
    for (let t = 2; t <= r; t += 0.7) c.fillRect(Math.round(cx + Math.cos(a) * t), Math.round(cy + Math.sin(a) * t), 1, 1);
  }
  R(c, Math.round(cx) - 1, Math.round(cy) - 1, 3, 3, C.alu);
  R(c, Math.round(cx), Math.round(cy), 1, 1, C.aluHi);
}
