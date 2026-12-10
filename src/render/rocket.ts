// The launch vehicle and the sky it climbs through, shared by the launch sequence and the Launch minigame.

import { P, R } from './probe.ts';

type Ctx = CanvasRenderingContext2D;
export const SKY = ['#2f6fa8', '#17406e', '#0a1c38', '#04060b'];
export const STAGES: [number, number][] = [[22, 46], [18, 34], [14, 24]];   // width, height from the bottom up

export function mix(a: string, b: string, k: number): string {
  const f = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(f(a, i) + (f(b, i) - f(a, i)) * k).toString(16).padStart(2, '0')).join('')}`;
}

/** What is left of the rocket above `base`, from stage `from` up. `flame` 0..1, 0 = engines off. */
export function drawRocket(c: Ctx, x: number, base: number, from: number, flame: number): void {
  let y = base;
  for (let s = from; s < STAGES.length; s++) {
    const [w, h] = STAGES[s];
    y -= h;
    R(c, x - w / 2, y, w, h - 1, P.white);
    R(c, x - w / 2, y, 3, h - 1, '#ffffff');
    R(c, x + w / 2 - 4, y, 4, h - 1, P.grey);
    R(c, x - w / 2, y + h - 4, w, 2, P.bad);
  }
  // the payload bay: what is left when the last stage is gone
  y -= 12;
  R(c, x - 6, y, 12, 12, P.foil); R(c, x - 6, y, 2, 12, P.foilHi); R(c, x + 3, y, 3, 12, P.foilDark);
  for (let k = 0; k < 10; k++) R(c, x - 6 + Math.floor(k / 2) + 1, y - k - 1, 11 - Math.floor(k / 2) * 2, 1, P.white);
  if (flame > 0) {
    const f = 14 + flame * 10;
    R(c, x - 6, base, 12, f * 0.5, '#fff1b8'); R(c, x - 5, base + f * 0.5, 10, f * 0.3, P.sunGlow); R(c, x - 3, base + f * 0.8, 6, f * 0.3, P.bad);
  }
}

/** Cloud streaks rushing past in the lower atmosphere. */
export function drawClouds(c: Ctx, time: number, alpha: number, W: number, H: number): void {
  if (alpha <= 0) return;
  c.globalAlpha = alpha;
  for (let k = 0; k < 9; k++) R(c, (k * 83) % W, (k * 47 + time * 210) % (H + 30) - 15, 26 + (k % 3) * 10, 3, '#ffffff');
  c.globalAlpha = 1;
}
