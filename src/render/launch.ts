// The launch sequence (final mission): the player's own board shrinks into the probe, the rocket leaves the pad, and,
// past the Launch minigame, the fairing opens and the probe unfolds. Two parts drawn from a clock alone, on the same
// 320x180 pixels as the bench, so that the picture can grow out of the bench and settle back into it (ui/Cinema.tsx).

import type { GameState } from '../core/game/state.ts';
import { createBoardRenderer } from './board.ts';
import { drawText } from './font.ts';
import { H, W } from './layout.ts';
import { P, R, disk, drawProbe } from './probe.ts';
import { SKY, drawClouds, drawRocket, mix } from './rocket.ts';

type Ctx = CanvasRenderingContext2D;
export type CinemaPart = 'up' | 'deploy';

// ---- timeline of the first part (seconds) ----
const SHRINK = 1.2, DOOR = 2.7, CLOSED = 3.4;                 // the board goes into the probe
const PAD = 4.0, COUNT = 4.8, COUNT_STEP = 0.9;               // T-3, T-2, T-1
const IGNITION = COUNT + 2 * COUNT_STEP + 0.5, LIFT = COUNT + 3 * COUNT_STEP;
export const UP_S = LIFT + 3.4;                               // the rocket climbs; holds here for the player's choice
// ---- second part ----
const OPEN = 1.0, BOOMS = 2.3, DISH = 3.2, SIGNAL = 4.2;
export const DEPLOY_S = 6.2;

export const CAPTIONS: Record<CinemaPart, { at: number; id: 'board' | 'probe' | 'pad' | 'liftoff' | 'fairing' | 'unfold' | 'signal' }[]> = {
  up: [{ at: 0.7, id: 'board' }, { at: DOOR, id: 'probe' }, { at: PAD + 0.2, id: 'pad' }, { at: LIFT, id: 'liftoff' }],
  deploy: [{ at: OPEN, id: 'fairing' }, { at: BOOMS + 0.4, id: 'unfold' }, { at: SIGNAL, id: 'signal' }],
};
export const SOUNDS: Record<CinemaPart, { at: number; sfx: 'miniTick' | 'miniStage' | 'rumble' | 'unlock' | 'install' }[]> = {
  up: [
    { at: SHRINK, sfx: 'miniTick' }, { at: CLOSED - 0.1, sfx: 'install' },
    { at: COUNT, sfx: 'miniTick' }, { at: COUNT + COUNT_STEP, sfx: 'miniTick' }, { at: COUNT + 2 * COUNT_STEP, sfx: 'miniTick' },
    { at: IGNITION, sfx: 'rumble' },
  ],
  deploy: [{ at: OPEN, sfx: 'miniStage' }, { at: BOOMS, sfx: 'miniTick' }, { at: DISH, sfx: 'miniTick' }, { at: SIGNAL, sfx: 'unlock' }],
};

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x: number) => { const k = clamp01(x); return k * k * (3 - 2 * k); };
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function bigText(c: Ctx, s: string, x: number, y: number, scale: number, col: string): void {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  drawText(c, s, 0, 0, col);
  c.restore();
}

/** Black everywhere but inside a circle. */
function iris(c: Ctx, cx: number, cy: number, r: number): void {
  for (let y = 0; y < H; y++) {
    const d = r * r - (y - cy) ** 2;
    const half = d > 0 ? Math.sqrt(d) : 0;
    R(c, 0, y, Math.max(0, cx - half), 1, P.space);
    R(c, cx + half, y, Math.max(0, W - cx - half), 1, P.space);
  }
}

/** Earth, lit from the left: oceans, land and clouds from a little value noise. */
function earthSprite(): HTMLCanvasElement {
  const n = 128;
  const cv = document.createElement('canvas');
  cv.width = n; cv.height = n;
  const c = cv.getContext('2d')!;
  const hash = (x: number, y: number) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x: number, y: number) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = ease(x - ix), fy = ease(y - iy);
    return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), fx), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
  };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1;
    const rr = u * u + v * v;
    if (rr > 1) continue;
    const land = noise(u * 2.6 + 9, v * 2.6 + 4) * 0.65 + noise(u * 7 + 3, v * 7) * 0.35;
    const cloud = noise(u * 3 + v * 2 + 20, v * 9 + 5) * 0.6 + noise(u * 9, v * 14 + 2) * 0.4;
    let col = land > 0.56 ? (land > 0.66 ? '#8a7f4d' : '#2f8f5b') : land > 0.5 ? '#2b7ba8' : '#1d5c8a';
    if (cloud > 0.6) col = mix(col, '#eef3f8', cloud > 0.68 ? 0.9 : 0.5);
    if (rr > 0.9) col = mix(col, '#8bd1ff', (rr - 0.9) * 6);
    const z = Math.sqrt(1 - rr);
    const light = -u * 0.75 - v * 0.2 + z * 0.55;
    col = mix('#04060b', col, light > 0.35 ? 1 : light > 0.15 ? 0.7 : light > -0.05 ? 0.4 : 0.14);
    R(c, x, y, 1, 1, col);
  }
  return cv;
}

export interface LaunchRenderer {
  draw(state: GameState, part: CinemaPart, t: number, dt: number): void;
  destroy(): void;
}

export function createLaunchRenderer(canvas: HTMLCanvasElement): LaunchRenderer {
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = W; boardCanvas.height = H;
  const board = createBoardRenderer(boardCanvas);
  let earth: HTMLCanvasElement | null = null;
  let seed = 99;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const stars = Array.from({ length: 130 }, () => ({ x: rand() * W, y: rand() * H, b: rand() < 0.12 ? 2 : rand() < 0.4 ? 1 : 0 }));

  // ---------------------------------------------------------------- the clean room
  function cleanRoom(state: GameState, t: number, dt: number): void {
    const c = ctx;
    for (let y = 0; y < 136; y += 4) R(c, 0, y, W, 4, mix('#1b2230', '#10151f', y / 136));
    for (let x = 16; x < W; x += 48) R(c, x, 0, 1, 136, '#242d3d');
    for (let y = 24; y < 136; y += 40) R(c, 0, y, W, 1, '#242d3d');
    R(c, 0, 136, W, 44, '#0c1017'); R(c, 0, 136, W, 1, '#39445a');
    for (let x = 0; x < W; x += 32) R(c, x, 137 + ((x / 32) % 2) * 12, 32, 12, '#10151f');
    for (const x of [44, 236]) {
      R(c, x, 6, 40, 3, '#eaf2ff');
      c.globalAlpha = 0.05;
      for (let i = 0; i < 64; i++) R(c, x - i * 0.5, 9 + i * 2, 40 + i, 2, '#eaf2ff');
      c.globalAlpha = 1;
    }
    // the work stand, then the probe three times as large, its booms still folded
    R(c, 128, 122, 64, 5, '#39445a'); R(c, 136, 127, 4, 22, '#2b3446'); R(c, 180, 127, 4, 22, '#2b3446'); R(c, 120, 149, 80, 4, '#39445a');
    c.save();
    c.translate(160, 92);
    c.scale(3, 3);
    drawProbe(c, 0, 0, { away: false, hot: false, dim: false, time: t < CLOSED - 0.1 ? 0 : t, outage: t < CLOSED - 0.1, deploy: 0, dish: 0 });
    c.restore();
    // the open bay, the board on its way in, then the gold panel slides over it
    const bay = { x: 126, y: 70, w: 68, h: 44 };
    if (t < CLOSED) { R(c, bay.x, bay.y, bay.w, bay.h, '#14161a'); R(c, bay.x, bay.y, bay.w, 1, P.foilDeep); }
    const k = ease((t - SHRINK) / (DOOR - SHRINK));
    if (t < CLOSED) {
      board.draw(state, dt);
      const w = lerp(W, 64, k), h = lerp(H, 36, k);
      c.drawImage(boardCanvas, Math.round(lerp(0, 128, k)), Math.round(lerp(0, 74, k)), Math.round(w), Math.round(h));
    }
    const door = Math.round(bay.w * ease((t - DOOR) / (CLOSED - 0.1 - DOOR)));
    if (door > 0 && t < CLOSED) {
      R(c, bay.x, bay.y, door, bay.h, P.foil);
      for (let i = 0; i < 12; i++) { const x = (i * 23) % 60; if (x + 6 < door) R(c, bay.x + x, bay.y + 4 + ((i * 13) % 36), 6, 3, i % 3 ? P.foilHi : P.foilDeep); }
      R(c, bay.x + door - 1, bay.y, 1, bay.h, P.foilDark);
    }
    if (t > CLOSED - 0.1 && t < CLOSED + 0.15) { c.globalAlpha = 0.35; R(c, 0, 0, W, H, '#ffffff'); c.globalAlpha = 1; }
  }

  // ---------------------------------------------------------------- the pad and the climb
  function smoke(tau: number, cam: number): void {
    const c = ctx;
    for (let i = 0; i < 34; i++) {
      const age = tau - i * 0.07;
      if (age <= 0) continue;
      const side = i % 2 ? 1 : -1;
      const reach = 1 - Math.exp(-age * 1.6);
      const x = 110 + side * (6 + reach * (14 + ((i * 37) % 92)));
      const y = 154 + cam - age * (3 + ((i * 13) % 11));
      const r = 4 + reach * (6 + ((i * 7) % 8));
      c.globalAlpha = Math.max(0, 0.85 - age * 0.16);
      disk(c, x, y, r, age < 0.35 ? '#ffcf9a' : i % 3 ? '#d6dce6' : '#b4bdcb');
    }
    c.globalAlpha = 1;
  }

  function pad(t: number): void {
    const c = ctx;
    const lift = t - LIFT;
    const cam = lift > 0.5 ? 58 * (lift - 0.5) ** 2 : 0;
    const sky = ease((lift - 0.7) / 2);
    for (let y = 0; y < H; y += 3) {
      const k = y / H;
      const dawn = k < 0.55 ? mix('#122a52', '#3a6a9c', k / 0.55) : mix('#3a6a9c', '#f0b27a', (k - 0.55) / 0.35 > 1 ? 1 : (k - 0.55) / 0.35);
      R(c, 0, y, W, 3, mix(dawn, SKY[0], sky));
    }
    drawClouds(c, t, 0.28 * sky, W, H);
    if (cam < 220) {
      // the rising Sun, hills, the ground with the pad and its tower
      disk(c, 262, 150 + cam * 0.5, 15, '#ffcf8a'); disk(c, 262, 150 + cam * 0.5, 11, '#fff1d0');
      for (let x = 0; x < W; x += 2) {
        const a = 8 + Math.sin(x * 0.021 + 1) * 7 + Math.sin(x * 0.07) * 3, b = 4 + Math.sin(x * 0.034 + 4) * 4;
        R(c, x, 152 - a + cam * 0.8, 2, 60, '#33506e');
        R(c, x, 154 - b + cam * 0.9, 2, 60, '#22384f');
      }
      R(c, 0, 156 + cam, W, H, '#0f1a24');
      R(c, 78, 151 + cam, 82, 6, '#39445a'); R(c, 98, 151 + cam, 24, 9, '#14161a');
      // the tower: a lattice, and arms that swing away at T-1
      const tx = 138, top = 22 + cam, foot = 151 + cam;
      R(c, tx, top, 2, foot - top, '#8c5523'); R(c, tx + 12, top, 2, foot - top, '#8c5523');
      for (let y = 0; y < foot - top; y += 12) {
        R(c, tx, top + y, 14, 1, '#a8682c');
        for (let i = 0; i < 12; i++) R(c, tx + 1 + i, top + y + (Math.floor(y / 12) % 2 ? i : 11 - i), 1, 1, '#6e431c');
      }
      const arm = Math.round(17 * (1 - ease((t - (COUNT + COUNT_STEP)) / 1.1)));
      for (const y of [48, 84, 120]) R(c, tx - arm, y + cam, arm, 3, '#a8682c');
      if (Math.floor(t * 2) % 2 === 0) R(c, tx + 6, top - 3, 2, 2, P.bad);
    }
    const lit = t >= IGNITION;
    const climb = lift > 0 ? (lift < 1.4 ? 14 * ease(lift / 1.4) : 14 * (1 - ease((lift - 1.4) / 1.4))) : 0;
    const shake = lit && t < UP_S ? Math.round(Math.sin(t * 55)) : 0;
    if (!lit && t < IGNITION) {
      // oxygen venting while it waits
      for (let i = 0; i < 8; i++) {
        const age = (t * 0.7 + i / 8) % 1;
        c.globalAlpha = 0.5 * (1 - age);
        disk(c, 110 + (i % 2 ? 1 : -1) * (12 + age * 16), 76 + (i % 4) * 16 + age * 8, 1 + age * 4, '#ffffff');
      }
      c.globalAlpha = 1;
    }
    if (lit && cam < 220) smoke(t - IGNITION, cam);
    drawRocket(c, 110 + shake, 150 - climb - 4 * ease(lift / 2.8), 0, lit ? 0.35 + Math.abs(Math.sin(t * 40)) * 0.65 : 0);
    // the front smoke hides the engine until the rocket is clear of it
    if (lit && cam < 60) smoke(Math.max(0, t - IGNITION - 0.25), cam + 6);
    // the count
    if (t >= COUNT && t < LIFT) {
      const n = 3 - Math.floor((t - COUNT) / COUNT_STEP);
      bigText(c, `T-${Math.max(1, n)}`, 198, 52, 5, n <= 1 ? P.warn : P.white);
    }
  }

  function drawUp(state: GameState, t: number, dt: number): void {
    const irisT = CLOSED + 0.1;
    if (t < PAD - 0.15) {
      cleanRoom(state, t, dt);
      if (t > irisT) iris(ctx, 160, 92, 190 * (1 - ease((t - irisT) / (PAD - 0.15 - irisT))));
    } else {
      pad(t);
      if (t < PAD + 0.6) iris(ctx, 110, 92, 260 * ease((t - PAD + 0.15) / 0.75));
    }
  }

  // ---------------------------------------------------------------- unfolding in space
  function fairing(x: number, y: number, side: -1 | 1, alpha: number): void {
    const c = ctx;
    c.globalAlpha = alpha;
    for (let j = 1; j < 62; j++) {
      const w = j < 28 ? 25 * Math.sqrt(j / 28) : 25;
      const x0 = side < 0 ? x - w : x;
      R(c, x0, y - 36 + j, w, 1, side < 0 ? P.white : '#c9cfd6');
      if (w > 8) R(c, side < 0 ? x0 : x + w - 4, y - 36 + j, 4, 1, side < 0 ? '#ffffff' : P.grey);
      if (j === 40 || j === 41) R(c, x0, y - 36 + j, w, 1, P.bad);
    }
    R(c, side < 0 ? x - 1 : x, y - 34, 1, 60, P.greyDark);
    c.globalAlpha = 1;
  }

  function drawDeploy(t: number): void {
    const c = ctx;
    R(c, 0, 0, W, H, P.space);
    const drift = t * 2.5 + 26 * (1 - Math.exp(-t * 0.7));
    for (const s of stars) R(c, ((s.x - drift * (0.3 + s.b * 0.25)) % W + W) % W, s.y, 1, 1, P.star[s.b]);
    // the Sun comes in from the left
    const sx = lerp(-100, -15.3, ease((t - 0.3) / 4));
    disk(c, sx, 60, 64.6, '#1a1206'); disk(c, sx, 60, 49, '#2e1d08'); disk(c, sx, 60, 39, P.sunGlow); disk(c, sx, 60, 34, P.sunMid); disk(c, sx, 60, 24.5, P.sun);
    // Earth falls behind, down to the blue dot of the probe scene
    const k = ease((t - 0.2) / 4.6);
    const r = 120 * (4 / 120) ** k;
    const ex = lerp(250, 296, k), ey = lerp(214, 26, k);
    if (r > 6) {
      earth ??= earthSprite();
      c.globalAlpha = 0.25; disk(c, ex, ey, r + Math.max(1, r * 0.03), P.earthHi); c.globalAlpha = 1;
      c.drawImage(earth, Math.round(ex - r), Math.round(ey - r), Math.round(r * 2), Math.round(r * 2));
    } else {
      disk(c, ex, ey, 4, P.earth);
      R(c, ex - 2, ey - 2, 2, 2, P.land); R(c, ex + 1, ey + 1, 2, 1, P.land); R(c, ex - 3, ey - 3, 1, 1, P.earthHi);
    }
    // the probe, out of its fairing
    const px = 158, py = 92 + Math.round(Math.sin(t * 0.8));
    drawProbe(c, px, py, { away: false, hot: false, dim: false, time: t, outage: t < BOOMS, deploy: ease((t - BOOMS) / 1.5), dish: clamp01((t - DISH) / 0.8) });
    const open = clamp01((t - OPEN) / 1.5);
    if (open < 1) for (const side of [-1, 1] as const) fairing(px + side * 80 * open * open, py + 26 * open * open, side, 1 - open * open);
    if (t > OPEN && t < OPEN + 0.12) { c.globalAlpha = 0.5; R(c, px - 1, py - 36, 2, 62, '#ffffff'); c.globalAlpha = 1; }
    // the first packets home
    if (t > SIGNAL) for (let i = 0; i < 5; i++) {
      const q = (t - SIGNAL) * 0.6 - i * 0.16;
      if (q > 0 && q < 1) R(c, lerp(px + 15, 296, q), lerp(py - 15, 26, q), 2, 1, i % 2 ? P.data : P.dataHi);
    }
    if (t < 0.5) { c.globalAlpha = 1 - t / 0.5; R(c, 0, 0, W, H, P.space); c.globalAlpha = 1; }
  }

  return {
    draw(state, part, t, dt) { if (part === 'up') drawUp(state, t, dt); else drawDeploy(t); },
    destroy: () => board.destroy(),
  };
}
