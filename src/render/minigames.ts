// Drawing of the Mission Control minigames (src/core/minigames/) on the probe scene's 320x180 canvas. Only short
// technical labels are drawn here (the pixel font has no Turkish letters); instructions are HTML below the canvas.

import { MINI_BY_ID } from '../core/content/minigames.ts';
import { Ascent, BURNS, CARDS, FIELD, type Pt2 } from '../core/minigames/ascent.ts';
import { Attitude, CENTER, HEADING, HOT_HALF } from '../core/minigames/attitude.ts';
import { Bits, CELL, COLS, GRID, ROWS } from '../core/minigames/bits.ts';
import type { AnyGame } from '../core/minigames/index.ts';
import type { Lesson } from '../core/minigames/lesson.ts';
import { HISTORY, RAILS, Rails } from '../core/minigames/rails.ts';
import { COMMANDS, PALETTE, PROGRAM_Y, ROW_H, ROW_Y, RUN_BOX, STEP_S, Sequence, coverage, slotBox } from '../core/minigames/sequence.ts';
import { Signal, WATERFALL } from '../core/minigames/signal.ts';
import { drawText, textWidth } from './font.ts';
import { H, W } from './layout.ts';
import { P, R, disk, drawProbe } from './probe.ts';
import { SKY, STAGES, drawClouds, drawRocket, mix } from './rocket.ts';

type Ctx = CanvasRenderingContext2D;
export interface MiniView { time: number; reduced: boolean }

const C = { panel: '#0a0d14', cell: '#141a26', cellHi: '#1f2a3c', line: '#2b3446', dim: '#5c6880', text: '#d6dce6' };
const SHAPE_COL = ['#f2c94c', '#56ccf2', '#ff8a5c', '#bb86fc'];
/** 7x7 marks, told apart by shape as well as by colour. */
const SHAPE: string[][] = [
  ['...#...', '..###..', '..###..', '.#####.', '.#####.', '#######', '#######'],
  ['#######', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'],
  ['..###..', '.#####.', '#######', '#######', '#######', '.#####.', '..###..'],
  ['##...##', '###.###', '.#####.', '..###..', '.#####.', '###.###', '##...##'],
];

function mark(c: Ctx, k: number, x: number, y: number, alpha = 1): void {
  c.globalAlpha = alpha;
  SHAPE[k].forEach((row, j) => { for (let i = 0; i < 7; i++) if (row[i] === '#') R(c, x + i, y + j, 1, 1, SHAPE_COL[k]); });
  c.globalAlpha = 1;
}
function frame(c: Ctx, x: number, y: number, w: number, h: number, col: string): void {
  R(c, x, y, w, 1, col); R(c, x, y + h - 1, w, 1, col); R(c, x, y, 1, h, col); R(c, x + w - 1, y, 1, h, col);
}
function center(c: Ctx, s: string, x: number, y: number, col: string): void { drawText(c, s, Math.round(x - textWidth(s) / 2), y, col); }
function dim(c: Ctx, a = 0.84): void { c.globalAlpha = a; R(c, 0, 0, W, H, '#04060b'); c.globalAlpha = 1; }
function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, col: string, every = 1): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let i = 0; i <= n; i += every) R(c, x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, 1, 1, col);
}

/** The big number before a game starts. */
export function drawReady(c: Ctx, left: number): void {
  dim(c, 0.6);
  const s = String(Math.max(1, Math.ceil(left)));
  c.save();
  c.translate(W / 2 - 15, H / 2 - 24);
  c.scale(6, 6);
  drawText(c, s, 0, 0, P.warn);
  c.restore();
}

const HAND = [
  '...##......', '..#oo#.....', '..#oo#.....', '..#oo#.....', '..#oo###...', '..#oo#oo##.', '###oo#oo#o#', '#oooooooo##',
  '.#oooooooo#', '.#oooooooo#', '..#oooooo#.', '..#oooooo#.', '...######..',
];
let shade: HTMLCanvasElement | null = null;

/** The demonstration: the game, everything but the things to look at in the shade, and the hand that plays. */
export function drawLesson(c: Ctx, l: Lesson, v: MiniView): void {
  drawGame(c, l.game, v);
  if (l.rings.length) {
    if (!shade) { shade = document.createElement('canvas'); shade.width = W; shade.height = H; }
    const s = shade.getContext('2d')!;
    s.clearRect(0, 0, W, H);
    R(s, 0, 0, W, H, '#04060b');
    for (const b of l.rings) s.clearRect(Math.round(b.x), Math.round(b.y), Math.round(b.w), Math.round(b.h));
    c.globalAlpha = 0.55;
    c.drawImage(shade, 0, 0);
    c.globalAlpha = 1;
    const out = v.reduced ? 1 : 1 + Math.floor((Math.sin(v.time * 5) + 1) * 1);
    for (const b of l.rings) frame(c, Math.round(b.x) - out, Math.round(b.y) - out, Math.round(b.w) + out * 2, Math.round(b.h) + out * 2, '#ffffff');
  }
  const h = l.hand;
  if (!h.on) return;
  const x = Math.round(h.x), y = Math.round(h.y);
  if (h.held || h.tap > 0) {
    const r = h.held ? 7 : 4 + (0.4 - h.tap) * 22;
    c.globalAlpha = h.held ? 0.5 : h.tap / 0.4;
    for (let a = 0; a < 40; a++) R(c, x + Math.cos(a * 0.157) * r, y + Math.sin(a * 0.157) * r, 1, 1, '#ffffff');
    c.globalAlpha = 0.35;
    disk(c, x, y, 4, '#ffffff');
    c.globalAlpha = 1;
  }
  const down = h.held || h.tap > 0.25 ? 1 : 0;
  HAND.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== '.') R(c, x - 3 + i, y + j + down, 1, 1, row[i] === '#' ? '#10141c' : '#ffffff'); });
}

export function drawGame(c: Ctx, g: AnyGame, v: MiniView): void {
  if (g instanceof Ascent) ascent(c, g, v);
  else if (g instanceof Bits) bits(c, g, v);
  else if (g instanceof Rails) rails(c, g, v);
  else if (g instanceof Attitude) attitude(c, g, v);
  else if (g instanceof Sequence) sequence(c, g, v);
  else if (g instanceof Signal) signal(c, g, v);
}

/** The score bar of the games where it only grows, with the three star marks. */
function scoreBar(c: Ctx, g: Attitude | Signal, y: number, h: number): void {
  const x = 312;
  R(c, x, y, 5, h, C.cell);
  const k = g.score();
  R(c, x, y + h - Math.round(h * k), 5, Math.round(h * k), P.ok);
  for (const s of MINI_BY_ID[g.id].stars) R(c, x - 3, y + h - Math.round(h * s), 8, 1, k >= s ? P.warn : P.grey);
}

// ---------------------------------------------------------------- launch
let skyStars: { x: number; y: number; b: number }[] | null = null;
function stars(): { x: number; y: number; b: number }[] {
  if (!skyStars) {
    let s = 7;
    const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    skyStars = Array.from({ length: 110 }, () => ({ x: Math.floor(r() * W), y: Math.floor(r() * H), b: Math.floor(r() * 3) }));
  }
  return skyStars;
}

function ascent(c: Ctx, g: Ascent, v: MiniView): void {
  if (g.part === 'stars' || g.part === 'starGap') { starTracker(c, g); return; }
  const burning = g.part === 'burn';
  const alt = Math.min(3, g.stage + (burning ? Math.min(1, g.pt / BURNS[g.stage]) : 0));
  const i = Math.min(2, Math.floor(alt));
  const top = mix(SKY[i], SKY[i + 1], alt - i), low = mix(SKY[Math.max(0, i - 1)], SKY[i], Math.min(1, alt - i));
  for (let y = 0; y < H; y += 6) R(c, 0, y, W, 6, mix(top, low, y / H));
  c.globalAlpha = Math.min(1, Math.max(0, (alt - 0.9) / 1.4));
  for (const s of stars()) R(c, s.x, (s.y + (v.reduced ? 0 : v.time * 26)) % H, 1, 1, P.star[s.b]);
  c.globalAlpha = 1;
  if (alt < 1.2 && !v.reduced) drawClouds(c, v.time, 0.28 * (1.2 - alt), W, H);
  // the rocket: three stages, the burnt-out ones drop away
  const shake = burning && !v.reduced ? Math.round(Math.sin(v.time * 55)) : 0;
  const x = 110 + shake, base = 146;
  if (g.stage > 0 && !burning) {
    const st = g.stage - 1;
    const [w, h] = STAGES[st];
    const d = g.pt * g.pt * 120;
    const gy = base - 46 + (st ? 12 : 0) + d;
    c.globalAlpha = Math.max(0, 1 - g.pt);
    R(c, x - w / 2 - d * 0.1, gy + 20, w, h, P.grey);
    R(c, x - w / 2 - d * 0.1, gy + 20, 3, h, P.white);
    c.globalAlpha = 1;
  }
  drawRocket(c, x, base, g.stage, burning && g.fuel() > 0 ? (v.reduced ? 0.4 : Math.max(0.01, Math.abs(Math.sin(v.time * 40)))) : 0);
  // the tank
  const gx = 218, gy = 24, gw = 34, gh = 128;
  R(c, gx - 4, gy - 4, gw + 8, gh + 8, C.panel);
  frame(c, gx - 4, gy - 4, gw + 8, gh + 8, C.line);
  const fuel = g.fuel();
  const low2 = burning && fuel < 0.25;
  R(c, gx, gy + gh * (1 - fuel), gw, gh * fuel, low2 ? P.warn : P.data);
  for (let k = 1; k < 4; k++) R(c, gx, gy + (gh * k) / 4, 6, 1, C.dim);
  R(c, gx - 8, gy + gh - 1, gw + 16, 2, P.bad);
  center(c, `STAGE ${Math.min(3, g.stage + 1)}/3`, gx + gw / 2, 8, P.white);
  if (burning && fuel <= 0.02 && (v.reduced || Math.floor(v.time * 14) % 2 === 0)) center(c, 'SEP', gx + gw / 2, gy + gh / 2 - 4, P.bad);
  if (!burning && g.lastOff !== null) {
    const pts = g.burnPoints[g.burnPoints.length - 1];
    center(c, `${g.lastOff >= 0 ? '+' : '-'}${Math.abs(g.lastOff).toFixed(2)}`, gx + gw / 2, gy + gh / 2 - 4, pts >= 0.7 ? P.ok : pts > 0 ? P.warn : P.bad);
  }
}

function starTracker(c: Ctx, g: Ascent): void {
  R(c, 0, 0, W, H, '#04060b');
  const r = g.rounds[g.round];
  const done = g.part === 'starGap';
  R(c, FIELD.x, FIELD.y, FIELD.w, FIELD.h, '#060a12');
  for (const s of stars()) if (s.x > FIELD.x && s.x < FIELD.x + FIELD.w && s.y > FIELD.y && s.y < FIELD.y + FIELD.h) R(c, s.x, s.y, 1, 1, P.star[0]);
  frame(c, FIELD.x, FIELD.y, FIELD.w, FIELD.h, C.line);
  const cx = FIELD.x + FIELD.w / 2, cy = FIELD.y + FIELD.h / 2;
  const at = ([x, y]: Pt2): Pt2 => {
    const ca = Math.cos(r.angle), sa = Math.sin(r.angle);
    return [cx + (x * ca - y * sa) * 70, cy + (x * sa + y * ca) * 70];
  };
  const pts = r.points.map(at);
  if (done) for (let i = 1; i < pts.length; i++) line(c, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], P.info, 2);
  for (const [x, y] of pts) { R(c, x - 1, y - 1, 3, 3, P.white); R(c, x - 2, y, 5, 1, P.dataHi); R(c, x, y - 2, 1, 5, P.dataHi); }
  // time left
  if (!done) R(c, FIELD.x, FIELD.y + FIELD.h - 2, FIELD.w * Math.max(0, 1 - g.pt / 7), 2, P.warn);
  CARDS.forEach((b, i) => {
    const right = done && i === r.answer, wrong = done && i === g.picked && i !== r.answer;
    R(c, b.x, b.y, b.w, b.h, right ? '#12301f' : wrong ? '#331518' : C.cell);
    frame(c, b.x, b.y, b.w, b.h, right ? P.ok : wrong ? P.bad : C.line);
    drawText(c, String(i + 1), b.x + 5, b.y + 5, C.dim);
    const q = r.cards[i].map(([x, y]): Pt2 => [b.x + b.w / 2 + x * 23, b.y + b.h / 2 + y * 23]);
    for (let k = 1; k < q.length; k++) line(c, q[k - 1][0], q[k - 1][1], q[k][0], q[k][1], '#3b5a80');
    for (const [x, y] of q) R(c, x - 1, y - 1, 3, 3, P.white);
  });
}

// ---------------------------------------------------------------- proton storm
function bits(c: Ctx, g: Bits, v: MiniView): void {
  dim(c, 0.88);
  for (let r = 0; r < ROWS; r++) for (let k = 0; k < COLS; k++) {
    const x = GRID.x + k * CELL, y = GRID.y + r * CELL;
    R(c, x + 1, y + 1, CELL - 2, CELL - 2, C.cell);
    const bit = g.bits[r][k];
    drawText(c, String(bit), x + 10, y + 9, bit ? '#8fa3c4' : '#4b5a75');
  }
  for (const m of g.marks) {
    const x = GRID.x + m.c * CELL, y = GRID.y + m.r * CELL;
    const a = 1 - m.t / 0.8;
    c.globalAlpha = a * (m.kind === 'auto' ? 0.5 : 0.8);
    R(c, x + 1, y + 1, CELL - 2, CELL - 2, m.kind === 'fixed' ? P.ok : m.kind === 'auto' ? '#bb86fc' : P.bad);
    c.globalAlpha = 1;
    if (m.kind === 'wrong') { line(c, x + 7, y + 7, x + 16, y + 16, '#ffffff'); line(c, x + 16, y + 7, x + 7, y + 16, '#ffffff'); }
  }
  for (const f of g.flips) {
    const left = 1 - f.t / f.life;
    const blink = left < 0.3 && !v.reduced && Math.floor(v.time * 8) % 2 === 0 ? 0.35 : 1;
    const x = GRID.x + f.c * CELL, y = GRID.y + f.r * CELL;
    mark(c, f.shape, x + 9, GRID.y - 18, blink);
    mark(c, f.shape, GRID.x - 20, y + 9, blink);
    R(c, x + 4, GRID.y - 7, Math.round((CELL - 8) * left), 2, SHAPE_COL[f.shape]);
    R(c, GRID.x - 8, y + 4 + Math.round((CELL - 8) * (1 - left)), 2, Math.round((CELL - 8) * left), SHAPE_COL[f.shape]);
  }
  if (g.cursor) frame(c, GRID.x + g.cursor.c * CELL, GRID.y + g.cursor.r * CELL, CELL, CELL, '#ffffff');
  drawText(c, 'PARITY', 6, 12, C.dim);
  drawText(c, `${g.fixed}`, 286, 60, P.ok);
  drawText(c, `${g.lost + g.wrong}`, 286, 76, g.lost + g.wrong ? P.bad : C.dim);
  R(c, 276, 61, 5, 5, P.ok); R(c, 276, 77, 5, 5, P.bad);
}

// ---------------------------------------------------------------- latch-up barrage
function rails(c: Ctx, g: Rails, v: MiniView): void {
  dim(c, 0.9);
  RAILS.forEach((b, i) => {
    const r = g.rails[i];
    const good = r.flash === 'good', bad = r.flash === 'bad';
    R(c, b.x, b.y, b.w, b.h, r.mode === 'burned' ? '#2a1214' : good ? '#12301f' : bad ? '#331518' : C.cell);
    frame(c, b.x, b.y, b.w, b.h, good ? P.ok : bad ? P.bad : C.line);
    drawText(c, String(i + 1), b.x + 4, b.y + 4, C.text);
    const px = b.x + 5, py = b.y + 14, ph = b.h - 18;
    const y = (val: number) => py + ph - 1 - val * (ph - 2);
    if (g.showBase) for (let k = 0; k < HISTORY; k += 4) R(c, px + k, y(r.base), 2, 1, '#3d6b52');
    R(c, px, y(0.95), HISTORY, 1, '#4a2226');
    let last: number | null = null;
    r.trace.forEach((val, k) => {
      const yy = y(val);
      const col = val >= 0.75 ? P.bad : val >= 0.55 ? P.warn : P.ok;
      if (last !== null) R(c, px + k, Math.min(last, yy), 1, Math.max(1, Math.abs(last - yy) + 1), col);
      last = yy;
    });
    if (r.mode === 'off') center(c, good ? 'OK' : 'OFF', b.x + b.w / 2, b.y + 4, good ? P.ok : P.warn);
    if (r.mode === 'burned' && (v.reduced || Math.floor(v.time * 6) % 2 === 0)) center(c, 'BURNED', b.x + b.w / 2, b.y + b.h / 2, P.bad);
  });
  const n = g.caught + g.burned;
  if (n) center(c, `${g.caught}/${n}`, W / 2, H - 8, C.dim);
}

// ---------------------------------------------------------------- safe attitude
let probeSprite: HTMLCanvasElement | null = null;
function sprite(): HTMLCanvasElement {
  if (!probeSprite) {
    probeSprite = document.createElement('canvas');
    probeSprite.width = probeSprite.height = 100;
    const p = probeSprite.getContext('2d')!;
    drawProbe(p, 50, 50, { away: false, hot: false, dim: false, time: 0, outage: false });
  }
  return probeSprite;
}
const rad = (deg: number) => ((deg + HEADING) * Math.PI) / 180;
const onRing = (deg: number, r: number): Pt2 => [CENTER.x + Math.cos(rad(deg)) * r, CENTER.y + Math.sin(rad(deg)) * r];
function arc(c: Ctx, from: number, to: number, r: number, thick: number, col: string, dash = 0): void {
  const a0 = Math.max(-100, from), a1 = Math.min(100, to);
  let k = 0;
  for (let a = a0; a <= a1; a += 0.6, k++) {
    if (dash && Math.floor(k / dash) % 2) continue;
    for (let t = 0; t < thick; t++) { const [x, y] = onRing(a, r + t); R(c, x, y, 1, 1, col); }
  }
}

function attitude(c: Ctx, g: Attitude, v: MiniView): void {
  R(c, 0, 0, W, H, P.space);
  for (const s of stars()) R(c, s.x, s.y, 1, 1, P.star[s.b]);
  const r = CENTER.r;
  const e = g.earth(g.t), s = g.sun(g.t), T = g.t + g.delay();
  arc(c, -80, 80, r, 1, C.line);
  // now: solid
  arc(c, e - g.half, e + g.half, r - 2, 5, g.linkedNow() ? P.ok : P.data);
  arc(c, s - HOT_HALF, s + HOT_HALF, r - 11, 4, g.heatingNow() ? P.bad : P.sunGlow);
  // when the commands sent now arrive: dashed, on the outer ring
  const e2 = g.earth(T), s2 = g.sun(T);
  arc(c, e2 - g.half, e2 + g.half, r + 9, 2, P.dataHi, 5);
  for (const k of [-1, 1]) { const [x0, y0] = onRing(e2 + k * g.half, r + 6), [x1, y1] = onRing(e2 + k * g.half, r + 13); line(c, x0, y0, x1, y1, P.dataHi); }
  arc(c, s2 - HOT_HALF, s2 + HOT_HALF, r + 14, 2, P.sunGlow, 3);
  const [ex, ey] = onRing(e, r);
  disk(c, ex, ey, 5, P.earth); R(c, ex - 2, ey - 2, 2, 2, P.land); R(c, ex + 1, ey + 1, 2, 1, P.land);
  // the probe, turned in steps so that its pixels stay crisp
  c.save();
  c.imageSmoothingEnabled = false;
  c.translate(CENTER.x, CENTER.y);
  c.rotate((Math.round((g.theta - 45) / 3) * 3 * Math.PI) / 180);
  if (g.shutdown > 0) c.globalAlpha = 0.45;
  c.drawImage(sprite(), -50, -50);
  c.restore();
  // where the antenna points now (solid) and where the commands under way take it (outlined)
  const [a0x, a0y] = onRing(g.theta, 30), [a1x, a1y] = onRing(g.theta, r - 4);
  line(c, a0x, a0y, a1x, a1y, g.linkedNow() ? P.ok : P.white);
  const pr = g.predicted();
  const [p0x, p0y] = onRing(pr, r - 4), [p1x, p1y] = onRing(pr, r + 18);
  line(c, p0x, p0y, p1x, p1y, P.warn, 2);
  const [dx, dy] = onRing(pr, r + 20);
  R(c, dx - 1, dy - 3, 3, 7, P.warn); R(c, dx - 3, dy - 1, 7, 3, P.warn); R(c, dx - 1, dy - 1, 3, 3, P.black);
  // commands on their way from Earth (lower left) to the probe
  for (const q of g.inFlight()) R(c, 40 + (CENTER.x - 40) * q.k, 168 + (CENTER.y - 168) * q.k, 3, 3, P.up);
  center(c, g.input < 0 ? '- - -' : g.input > 0 ? '+ + +' : '', 40, 168, P.up);
  // temperature
  const ty = 40, th = 110;
  drawText(c, 'TEMP', 4, 28, g.temp > 0.7 ? P.bad : C.dim);
  R(c, 10, ty, 8, th, C.cell);
  R(c, 10, ty + th * (1 - g.temp), 8, th * g.temp, g.temp > 0.7 ? P.bad : g.temp > 0.4 ? P.warn : P.info);
  frame(c, 9, ty - 1, 10, th + 2, C.line);
  const blink = v.reduced || Math.floor(v.time * 6) % 2 === 0;
  if (g.shutdown > 0) { if (blink) center(c, 'SHUTDOWN', CENTER.x, 166, P.bad); }
  else center(c, g.linkedNow() ? 'LINK' : 'NO LINK', CENTER.x, 166, g.linkedNow() ? P.ok : C.dim);
  scoreBar(c, g, 40, 110);
}

// ---------------------------------------------------------------- CME
const THREAT_COL = ['#56ccf2', '#f2c94c', '#bb86fc', '#ff8a5c'];
function sequence(c: Ctx, g: Sequence, v: MiniView): void {
  dim(c, 0.9);
  const p = g.puzzle();
  const n = p.slots;
  const cov = coverage(g.program);
  const at = g.part === 'run' ? Math.min(n - 1, Math.floor(g.pt / STEP_S)) : -1;
  // the forecast: one row per threat, one column per step
  COMMANDS.forEach((cmd, row) => {
    const y = ROW_Y + row * ROW_H;
    drawText(c, cmd.threat, 6, y + 7, THREAT_COL[row]);
    for (let i = 0; i < n; i++) {
      const b = slotBox(i, n);
      const threat = p.threats[row][i], covered = cov[row][i];
      R(c, b.x + 1, y + 1, b.w - 2, ROW_H - 2, covered ? '#173324' : C.cell);
      if (threat) {
        const res = g.results[i]?.[row];
        const col = res === 'hit' ? P.bad : res ? P.ok : covered ? P.ok : THREAT_COL[row];
        const mx = b.x + b.w / 2, my = y + ROW_H / 2;
        R(c, mx - 5, my - 5, 10, 10, col);
        R(c, mx - 3, my - 3, 6, 6, covered || (res && res !== 'hit') ? '#173324' : C.cell);
        if (covered || (res && res !== 'hit')) { line(c, mx - 3, my, mx - 1, my + 2, P.ok); line(c, mx - 1, my + 2, mx + 3, my - 3, P.ok); }
        else if (res === 'hit') { line(c, mx - 2, my - 2, mx + 2, my + 2, P.bad); line(c, mx + 2, my - 2, mx - 2, my + 2, P.bad); }
      }
    }
  });
  // the program
  drawText(c, 'PROG', 6, PROGRAM_Y + 9, C.text);
  for (let i = 0; i < n; i++) {
    const b = slotBox(i, n);
    const cmd = g.program[i];
    R(c, b.x + 1, b.y, b.w - 2, b.h, cmd === null ? '#0d1119' : C.cellHi);
    const here = g.part === 'edit' && (g.cursor < n ? g.cursor : g.program.indexOf(null)) === i;
    frame(c, b.x + 1, b.y, b.w - 2, b.h, here && (v.reduced || Math.floor(v.time * 4) % 2 === 0) ? '#ffffff' : C.line);
    if (cmd !== null) center(c, COMMANDS[cmd].id, b.x + b.w / 2, b.y + 9, THREAT_COL[cmd]);
    else center(c, String(i + 1), b.x + b.w / 2, b.y + 9, C.dim);
  }
  if (at >= 0) {
    const b = slotBox(at, n);
    frame(c, b.x, ROW_Y - 2, b.w, PROGRAM_Y + b.h - ROW_Y + 4, '#ffffff');
    if (g.results[at]?.includes('hit') && !v.reduced) { c.globalAlpha = 0.2; R(c, 0, 0, W, H, P.bad); c.globalAlpha = 1; }
  }
  // commands, with the steps they last
  const edit = g.part === 'edit';
  c.globalAlpha = edit ? 1 : 0.3;
  COMMANDS.forEach((cmd, i) => {
    const b = PALETTE[i];
    R(c, b.x, b.y, b.w, b.h, C.cellHi);
    frame(c, b.x, b.y, b.w, b.h, THREAT_COL[i]);
    center(c, cmd.id, b.x + b.w / 2, b.y + 8, THREAT_COL[i]);
    for (let k = 0; k < cmd.steps; k++) R(c, b.x + b.w / 2 - (cmd.steps * 8 - 2) / 2 + k * 8, b.y + 22, 6, 6, THREAT_COL[i]);
    if (cmd.id === 'RESET') { line(c, b.x + b.w / 2 + 10, b.y + 22, b.x + b.w / 2 + 15, b.y + 27, P.bad); line(c, b.x + b.w / 2 + 15, b.y + 22, b.x + b.w / 2 + 10, b.y + 27, P.bad); }
    drawText(c, String(i + 1), b.x + 3, b.y + 28, C.dim);
  });
  R(c, RUN_BOX.x, RUN_BOX.y, RUN_BOX.w, RUN_BOX.h, g.program.includes(null) ? C.cellHi : '#1c5a3a');
  frame(c, RUN_BOX.x, RUN_BOX.y, RUN_BOX.w, RUN_BOX.h, P.ok);
  center(c, 'RUN', RUN_BOX.x + RUN_BOX.w / 2, RUN_BOX.y + 8, P.ok);
  if (edit) center(c, `${Math.max(0, Math.ceil(g.editS - g.pt))}`, RUN_BOX.x + RUN_BOX.w / 2, RUN_BOX.y + 22, g.editS - g.pt < 5 ? P.bad : C.text);
  c.globalAlpha = 1;
  drawText(c, `${g.round + 1}/2`, W - 20, 2, C.dim);
}

// ---------------------------------------------------------------- recovery
function signal(c: Ctx, g: Signal, v: MiniView): void {
  dim(c, 0.88);
  const w = WATERFALL;
  R(c, w.x, w.y, w.w, w.h, '#050a12');
  const x = (f: number) => w.x + f * (w.w - 1);
  // falling noise
  for (let i = 0; i < 150; i++) {
    const nx = (i * 97) % w.w, ny = (i * 53 + (v.reduced ? 0 : Math.floor(v.time * 20))) % w.h;
    R(c, w.x + nx, w.y + ny, 1, 1, '#16263a');
  }
  g.rows.forEach((row, i) => {
    const y = w.y + i * 2;
    c.globalAlpha = 1 - (i / g.rows.length) * 0.65;
    for (const f of row.noise) R(c, x(f), y, 2, 2, '#31506e');
    if (row.packet) { R(c, x(row.f) - 2, y, 5, 2, '#8bd1ff'); R(c, x(row.f), y, 1, 2, '#ffffff'); }
    c.globalAlpha = 1;
  });
  frame(c, w.x - 1, w.y - 1, w.w + 2, w.h + 2, C.line);
  // the receiver
  const lock = g.lockedNow();
  const bx = x(g.tuned) - g.half * w.w, bw = g.half * 2 * w.w;
  c.globalAlpha = 0.16;
  R(c, bx, w.y, bw, w.h, lock ? P.ok : P.warn);
  c.globalAlpha = 1;
  R(c, bx, w.y - 4, bw, 3, lock ? P.ok : P.warn);
  R(c, bx, w.y, 1, w.h, lock ? P.ok : P.warn); R(c, bx + bw, w.y, 1, w.h, lock ? P.ok : P.warn);
  // the recorder, emptying
  R(c, w.x, 162, w.w, 10, C.cell);
  R(c, w.x, 162, w.w * g.score(), 10, lock ? P.ok : P.data);
  for (const s of MINI_BY_ID.signal.stars) R(c, w.x + w.w * s, 159, 2, 16, g.score() >= s ? P.warn : P.grey);
}
