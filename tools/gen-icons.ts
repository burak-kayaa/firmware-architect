// Generates the app icons from one 32×32 pixel-art drawing: a QFP chip on a green board.
// Output goes to public/icons/ (PNG via node:zlib, plus an SVG favicon). Run: npm run icons

import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const N = 32;
type RGBA = [number, number, number, number];
const hex = (h: string, a = 255): RGBA => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];

const COL = {
  mask: hex('#145a3e'),
  maskDark: hex('#114d35'),
  trace: hex('#1f7a55'),
  via: hex('#2a8c62'),
  hole: hex('#0d3a28'),
  pin: hex('#d9a441'),
  pinTip: hex('#a67c2e'),
  body: hex('#26272d'),
  bodyHi: hex('#3a3f4a'),
  bodyLo: hex('#1b1b1f'),
  mark: hex('#565c69'),
  dot: hex('#c9ccd2'),
  clear: [0, 0, 0, 0] as RGBA,
};

/** The drawing, as a 32×32 grid of colours. `rounded` cuts pixel-art corners for the "any" icons. */
function draw(rounded: boolean): RGBA[] {
  const px: RGBA[] = Array.from({ length: N * N }, () => COL.mask);
  const set = (x: number, y: number, c: RGBA) => { if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = c; };
  const rect = (x: number, y: number, w: number, h: number, c: RGBA) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };

  // Faint solder-mask texture.
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if ((x * 7 + y * 13) % 11 === 0) set(x, y, COL.maskDark);

  // Chip body 13×13 at (9, 9); six pins per side at 10, 12, ... 20.
  const B0 = 9, B1 = 21;
  const pins = [10, 12, 14, 16, 18, 20];
  pins.forEach((p, i) => {
    const long = i % 2 === 0;
    // Traces: every other pin runs to the board edge, the rest end in a via.
    if (long) {
      rect(p, 0, 1, B0 - 2, COL.trace);          // top
      rect(p, B1 + 3, 1, N - B1 - 3, COL.trace); // bottom
      rect(0, p, B0 - 2, 1, COL.trace);          // left
      rect(B1 + 3, p, N - B1 - 3, 1, COL.trace); // right
    } else {
      for (const [x, y] of [[p, B0 - 5], [p, B1 + 4], [B0 - 5, p], [B1 + 4, p]] as const) {
        rect(x, y, 1, 1, COL.trace);
      }
      rect(p, B0 - 4, 1, 2, COL.trace);
      rect(p, B1 + 3, 1, 1, COL.trace);
      rect(B0 - 4, p, 2, 1, COL.trace);
      rect(B1 + 3, p, 1, 1, COL.trace);
      for (const [x, y] of [[p, B0 - 6], [p, B1 + 5], [B0 - 6, p], [B1 + 5, p]] as const) {
        rect(x - 1, y - 1, 3, 3, COL.via);
        set(x, y, COL.hole);
      }
    }
    // Gull-wing pins, two pixels long with a darker tip.
    set(p, B0 - 2, COL.pinTip); set(p, B0 - 1, COL.pin);
    set(p, B1 + 2, COL.pinTip); set(p, B1 + 1, COL.pin);
    set(B0 - 2, p, COL.pinTip); set(B0 - 1, p, COL.pin);
    set(B1 + 2, p, COL.pinTip); set(B1 + 1, p, COL.pin);
  });

  rect(B0, B0, 13, 13, COL.body);
  rect(B0, B0, 13, 1, COL.bodyHi);
  rect(B0, B1, 13, 1, COL.bodyLo);
  rect(B1, B0 + 1, 1, 12, COL.bodyLo);
  set(B0 + 2, B0 + 2, COL.dot);                 // pin-1 marker

  // Laser marking "FA" in a 3×5 font.
  const F = ['###', '#..', '##.', '#..', '#..'];
  const A = ['.#.', '#.#', '###', '#.#', '#.#'];
  const glyph = (g: string[], x: number, y: number) => g.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') set(x + i, y + j, COL.mark); }));
  glyph(F, 12, 13);
  glyph(A, 16, 13);

  if (rounded) {
    // Pixel-art corner radius 4: two pixels off the first row, one off the second.
    for (const [cx, cy] of [[0, 0], [N - 1, 0], [0, N - 1], [N - 1, N - 1]]) {
      const dx = cx === 0 ? 1 : -1, dy = cy === 0 ? 1 : -1;
      set(cx, cy, COL.clear); set(cx + dx, cy, COL.clear); set(cx, cy + dy, COL.clear);
    }
  }
  return px;
}

/** Nearest-neighbour scale to `size`, centred, padding with the board colour (or transparency). */
function raster(grid: RGBA[], size: number, pad: RGBA): Uint8Array {
  const k = Math.floor(size / N);
  const off = Math.floor((size - N * k) / 2);
  const out = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x - off) / k), gy = Math.floor((y - off) / k);
      const c = gx >= 0 && gy >= 0 && gx < N && gy < N ? grid[gy * N + gx] : pad;
      out.set(c, (y * size + x) * 4);
    }
  }
  return out;
}

function png(rgba: Uint8Array, size: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;   // 8-bit RGBA, no interlace
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;                                        // filter: none
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** One <path> per colour, built from horizontal runs: crisp at any size. */
function svg(grid: RGBA[]): string {
  const runs = new Map<string, string[]>();
  for (let y = 0; y < N; y++) {
    let x = 0;
    while (x < N) {
      const c = grid[y * N + x];
      let w = 1;
      while (x + w < N && grid[y * N + x + w].join() === c.join()) w++;
      if (c[3] > 0) {
        const key = `#${c.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        if (!runs.has(key)) runs.set(key, []);
        runs.get(key)!.push(`M${x} ${y}h${w}v1h-${w}z`);
      }
      x += w;
    }
  }
  const paths = [...runs].map(([fill, d]) => `<path fill="${fill}" d="${d.join('')}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" shape-rendering="crispEdges">${paths}</svg>\n`;
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'icons');
mkdirSync(out, { recursive: true });

const rounded = draw(true);
const full = draw(false);
const files: [string, Buffer | string][] = [
  ['icon-32.png', png(raster(rounded, 32, COL.clear), 32)],
  ['icon-192.png', png(raster(rounded, 192, COL.clear), 192)],
  ['icon-512.png', png(raster(rounded, 512, COL.clear), 512)],
  // Maskable and Apple icons are full-bleed: the platform applies its own shape. The chip sits well inside the safe zone.
  ['maskable-512.png', png(raster(full, 512, COL.mask), 512)],
  ['apple-touch-icon.png', png(raster(full, 180, COL.mask), 180)],
  ['favicon.svg', svg(rounded)],
];
for (const [name, data] of files) {
  writeFileSync(join(out, name), data);
  console.log(`public/icons/${name}  ${typeof data === 'string' ? data.length : data.length} bytes`);
}
