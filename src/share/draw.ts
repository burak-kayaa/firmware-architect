// Paints a share card (model.ts) on a canvas. The picture, a 320×180 pixel scene at a whole multiple of its size, is
// left out of the still layer, so the preview and the video can run it live underneath everything else.

import { H, W, type Rect } from '../render/layout.ts';
import { C } from '../render/palette.ts';
import { iconRows, type IconName } from '../ui/icons.tsx';
import { FORMATS, type Card, type CardFormat, type Cell } from './model.ts';

type Ctx = CanvasRenderingContext2D;
const UI = '"IBM Plex Sans", system-ui, sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const COL = { text: '#e6e8eb', text2: '#a7adb7', muted: '#7b8392', panel: 'rgb(20 22 27 / 0.9)', edge: '#3a3f4a', track: '#2a2e36', copper: '#d9a441', ink: '#1d1407' };
const TONE = { ok: '#3ddc84', warn: '#f2c94c', next: '#f2994a', bad: '#eb5757' };

/** The canvas needs the fonts in hand, the Turkish letters too. */
export async function loadCardFonts(): Promise<void> {
  const fonts = [`500 20px ${UI}`, `600 20px ${UI}`, `400 20px ${UI}`, `400 20px ${MONO}`, `500 20px ${MONO}`];
  try { await Promise.all(fonts.map((f) => document.fonts.load(f, 'Aağışİ0'))); } catch { /* the fallback fonts do */ }
}

interface Plan { picture: Rect; scale: number; head: Rect; info: Rect | null; strip: Rect | null; foot: Rect }

/** Where everything goes. `strip`: the showcase's line of numbers under a large picture. */
export function planCard(kind: Card['kind'], format: CardFormat): Plan {
  const { w, h } = FORMATS[format];
  const pic = (scale: number, x: number, y: number): { picture: Rect; scale: number } => ({ picture: { x, y, w: W * scale, h: H * scale }, scale });
  const none = { x: 0, y: 0, w: 0, h: 0 };
  if (kind === 'plain') {
    const k = Math.floor(Math.min(w / W, h / H));
    return { ...pic(k, (w - W * k) / 2, Math.round((h - H * k) / 2)), head: none, info: null, strip: null, foot: { x: 40, y: h - 56, w: w - 80, h: 32 } };
  }
  if (format === 'wide') {
    if (kind === 'showcase') {
      return { ...pic(4, 160, 76), head: { x: 60, y: 808, w: 620, h: 70 }, info: null, strip: { x: 720, y: 798, w: 844, h: 84 }, foot: { x: 60, y: 28, w: 1480, h: 32 } };
    }
    return { ...pic(3, 48, 212), head: { x: 48, y: 48, w: 960, h: 140 }, info: { x: 1040, y: 48, w: 512, h: 764 }, strip: null, foot: { x: 48, y: 830, w: 1504, h: 32 } };
  }
  if (format === 'portrait') {
    return { ...pic(3, 60, 204), head: { x: 60, y: 48, w: 960, h: 140 }, info: { x: 60, y: 768, w: 960, h: 494 }, strip: null, foot: { x: 60, y: 1288, w: 960, h: 32 } };
  }
  return { ...pic(3, 60, 324), head: { x: 60, y: 160, w: 960, h: 140 }, info: { x: 60, y: 904, w: 960, h: 800 }, strip: null, foot: { x: 60, y: 1736, w: 960, h: 32 } };
}

/** Everything but the picture, whose place is left clear; draw the picture first, then this. */
export function drawCard(c: Ctx, card: Card, format: CardFormat, url: string): void {
  const { w, h } = FORMATS[format];
  const plan = planCard(card.kind, format);
  c.clearRect(0, 0, w, h);
  c.textBaseline = 'alphabetic';
  // the bench mat goes on around the board
  c.fillStyle = card.scene === 'probe' ? '#0b0d12' : C.mat;
  c.fillRect(0, 0, w, h);
  if (card.scene === 'board') {
    const step = 8 * plan.scale, off = 4 * plan.scale;
    c.fillStyle = C.matDot;
    const start = (o: number) => ((o + off) % step + step) % step - step;
    for (let y = start(plan.picture.y); y < h; y += step) for (let x = start(plan.picture.x); x < w; x += step) c.fillRect(x, y, plan.scale, plan.scale);
  }
  const p = plan.picture;
  c.clearRect(p.x, p.y, p.w, p.h);
  if (card.scene === 'probe') { c.strokeStyle = COL.edge; c.lineWidth = 2; c.strokeRect(p.x - 1, p.y - 1, p.w + 2, p.h + 2); }
  for (const m of card.marks) outline(c, m.box, p, plan.scale);
  for (const m of card.marks) marker(c, m.num, m.box, p, plan.scale);

  footer(c, plan.foot, card, url);
  if (card.kind === 'plain') return;
  header(c, plan.head, card, plan.strip !== null);
  if (plan.strip) stats(c, card.cells, plan.strip, card.cells.length, false);
  if (plan.info) info(c, card, plan.info);
}

// ---------------------------------------------------------------- pieces
function text(c: Ctx, s: string, x: number, y: number, font: string, col: string, align: CanvasTextAlign = 'left'): void {
  c.font = font;
  c.fillStyle = col;
  c.textAlign = align;
  c.fillText(s, x, y);
}

/** The largest size from `max` down to `min` at which the line fits; cut with an ellipsis below that. */
function line(c: Ctx, s: string, x: number, y: number, w: number, o: { max: number; min?: number; weight?: number; family?: string; col: string; align?: CanvasTextAlign }): void {
  const font = (px: number) => `${o.weight ?? 400} ${px}px ${o.family ?? UI}`;
  let px = o.max;
  const min = o.min ?? Math.round(o.max * 0.7);
  for (c.font = font(px); px > min && c.measureText(s).width > w; c.font = font(px)) px -= 1;
  let out = s;
  while (out.length > 1 && c.measureText(out === s ? s : `${out}…`).width > w) out = out.slice(0, -1);
  text(c, out === s ? s : `${out.trimEnd()}…`, x, y, font(px), o.col, o.align);
}

function icon(c: Ctx, name: IconName, x: number, y: number, size: number, col: string): void {
  const k = Math.max(1, Math.round(size / 7));
  c.fillStyle = col;
  iconRows(name).forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') c.fillRect(Math.round(x) + i * k, Math.round(y) + j * k, k, k); });
}

function badge(c: Ctx, num: number, cx: number, cy: number, r: number): void {
  c.fillStyle = COL.copper;
  c.fillRect(cx - r, cy - r, r * 2, r * 2);
  text(c, String(num), cx, cy + r * 0.52, `500 ${Math.round(r * 1.5)}px ${MONO}`, COL.ink, 'center');
}

function outline(c: Ctx, b: Rect, p: Rect, k: number): void {
  const x = p.x + (b.x - 1) * k, y = p.y + (b.y - 1) * k, w = (b.w + 2) * k, h = (b.h + 2) * k;
  c.strokeStyle = '#ffffff';
  c.lineWidth = k;
  c.strokeRect(x + k / 2, y + k / 2, w - k, h - k);
}

/** Off the corner of the outline, so that it does not cover a small part. */
function marker(c: Ctx, num: number, b: Rect, p: Rect, k: number): void {
  const r = 15;
  badge(c, num, Math.max(p.x + r, p.x + b.x * k - r), Math.max(p.y + r, p.y + b.y * k - r), r);
}

function header(c: Ctx, r: Rect, card: Card, compact: boolean): void {
  if (compact) {
    line(c, card.title, r.x, r.y + 34, r.w, { max: 38, weight: 600, col: COL.text });
    line(c, card.detail, r.x, r.y + 68, r.w, { max: 22, min: 19, col: COL.text2 });
    return;
  }
  text(c, 'FIRMWARE ARCHITECT', r.x, r.y + 22, `500 22px ${MONO}`, COL.copper);
  line(c, card.title, r.x, r.y + 78, r.w, { max: 48, min: 30, weight: 600, col: COL.text });
  line(c, card.detail, r.x, r.y + 120, r.w, { max: 26, min: 20, col: COL.text2 });
}

function footer(c: Ctx, r: Rect, card: Card, url: string): void {
  const short = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const plain = card.kind === 'plain';
  const y = r.y + 24;
  if (plain) { text(c, `Firmware Architect · ${short}`, r.x + r.w, y, `400 20px ${MONO}`, COL.muted, 'right'); return; }
  text(c, short, r.x, y, `400 22px ${MONO}`, COL.muted);
  text(c, card.footer, r.x + r.w, y, `400 22px ${MONO}`, COL.muted, 'right');
}

function info(c: Ctx, card: Card, r: Rect): void {
  c.fillStyle = COL.panel;
  c.fillRect(r.x, r.y, r.w, r.h);
  c.strokeStyle = COL.edge;
  c.lineWidth = 2;
  c.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
  const pad = 24;
  const x = r.x + pad, w = r.w - pad * 2;
  let y = r.y + 20;
  const bottom = r.y + r.h - 16;
  if (card.grade) {
    text(c, card.grade, x, y + 92, `600 104px ${UI}`, COL.copper);
    const gw = c.measureText(card.grade).width + 24;
    line(c, card.heading, x + gw, y + 70, w - gw, { max: 34, min: 20, weight: 500, col: COL.text });
    y += 124;
  } else if (card.heading) {
    line(c, card.heading, x, y + 28, w, { max: 27, min: 20, weight: 600, col: COL.text });
    y += 48;
  }
  if (card.eras.length) y += eras(c, card, { x, y, w, h: 0 }) + 14;
  const box = { x, y, w, h: bottom - y };
  if (card.style === 'stats') stats(c, card.cells, box, w < 700 || box.h > 560 || card.cells.length <= 4 ? 2 : 3, true);
  else rows(c, card.cells, box);
}

function eras(c: Ctx, card: Card, r: Rect): number {
  const cols = r.w < 700 ? 3 : 6, h = 76, gap = 8;
  const w = (r.w - gap * (cols - 1)) / cols;
  card.eras.forEach((e, i) => {
    const x = r.x + (i % cols) * (w + gap), y = r.y + Math.floor(i / cols) * (h + gap);
    c.fillStyle = e.at === null ? '#1a1d23' : '#2b2517';
    c.fillRect(x, y, w, h);
    c.fillStyle = e.at === null ? COL.track : COL.copper;
    c.fillRect(x, y, w, 4);
    text(c, e.label, x + 10, y + 32, `500 22px ${UI}`, e.at === null ? COL.muted : COL.text);
    line(c, e.at ?? '-', x + 10, y + 62, w - 20, { max: 22, min: 16, family: MONO, col: e.at === null ? COL.muted : COL.copper });
  });
  return Math.ceil(card.eras.length / cols) * (h + gap) - gap;
}

/** Large numbers with a label under each. */
function stats(c: Ctx, cells: Cell[], r: Rect, cols: number, lines: boolean): void {
  const n = Math.ceil(cells.length / cols);
  const w = r.w / cols, h = Math.min(340, r.h / n);
  const big = Math.min(80, h * (lines ? 0.36 : 0.5)), small = Math.max(20, Math.min(26, h * 0.2));
  cells.forEach((cell, i) => {
    const x = r.x + (i % cols) * w, y = r.y + Math.floor(i / cols) * h;
    if (lines) { c.fillStyle = COL.track; c.fillRect(x, y, w - 24, 2); }
    const top = y + (h - big - small * 1.5) / 2;
    line(c, cell.value ?? '', x, top + big * 0.85, w - 24, { max: Math.round(big), min: 22, weight: 500, family: MONO, col: COL.copper });
    line(c, cell.label, x, top + big + small * 1.2, w - 24, { max: Math.round(small), min: 17, col: COL.text2 });
  });
}

/** A list: icon or marker, name, value, then a bar and a second line where there is room. */
function rows(c: Ctx, cells: Cell[], r: Rect): void {
  const cols = r.w < 700 || r.h > 560 ? 1 : 2;
  const n = Math.ceil(cells.length / cols);
  const gap = 36;
  const w = (r.w - gap * (cols - 1)) / cols, h = Math.min(116, r.h / Math.max(1, n));
  cells.forEach((cell, i) => {
    const x = r.x + Math.floor(i / n) * (w + gap), y = r.y + (i % n) * h;
    if (i % n) { c.fillStyle = COL.track; c.fillRect(x, y, w, 1); }
    const hasBar = cell.ratio !== undefined && (!cell.sub || h >= 84);
    const px = Math.min(28, Math.max(20, h * 0.34)), px2 = Math.min(22, Math.max(17, h * 0.26));
    const total = px + (hasBar ? 20 : 0) + (cell.sub ? px2 * 1.35 : 0);
    let ty = y + (h - total) / 2;
    const col = cell.color ?? (cell.tone ? TONE[cell.tone] : COL.text2);
    const left = x + 46;
    if (cell.num !== undefined) badge(c, cell.num, x + 16, ty + px * 0.55, 15);
    else if (cell.icon) icon(c, cell.icon, x + 2, ty + (px - 28) / 2 + 2, 28, col);
    let vw = 0;
    if (cell.value) { c.font = `500 ${px}px ${MONO}`; vw = c.measureText(cell.value).width + 16; text(c, cell.value, x + w, ty + px * 0.85, c.font, cell.tone && cell.tone !== 'ok' ? TONE[cell.tone] : COL.text, 'right'); }
    else if (cell.tone) { c.fillStyle = TONE[cell.tone]; c.fillRect(x + w - 14, ty + px * 0.3, 14, 14); vw = 30; }
    line(c, cell.label, left, ty + px * 0.85, x + w - left - vw, { max: Math.round(px), min: 18, weight: 500, col: COL.text });
    ty += px;
    if (hasBar) {
      c.fillStyle = COL.track;
      c.fillRect(left, ty + 8, x + w - left, 8);
      c.fillStyle = col;
      c.fillRect(left, ty + 8, Math.max(cell.ratio! > 0 ? 3 : 0, (x + w - left) * cell.ratio!), 8);
      ty += 20;
    }
    if (cell.sub) line(c, cell.sub, left, ty + px2 * 1.1, x + w - left, { max: Math.round(px2), min: 16, col: COL.text2 });
  });
}
