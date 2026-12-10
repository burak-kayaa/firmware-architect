// The probe view (final mission): a 320×180 pixel-art scene drawn every frame from the mission state.
// Stars, the Sun shrinking with distance, the probe (gold multi-layer insulation, the high-gain antenna, the
// RTG boom, the magnetometer boom), the particle flux, the CME shock front, the downlink to Earth, commands
// travelling up the uplink, and the storm events on board. The ending reuses it as a slow drift into the dark.

import type { GameState } from '../core/game/state.ts';
import { conditionsOf, flightEval, layerShares } from '../core/game/mission.ts';
import { CRUISE_S, STORM_S, WAVES } from '../core/content/mission.ts';
import { drawText, textWidth } from './font.ts';
import { H, W } from './layout.ts';

type Ctx = CanvasRenderingContext2D;
export const R = (c: Ctx, x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

export const P = {
  space: '#04060b', star: ['#3a4152', '#7c8699', '#d6dce6'],
  sun: '#fff1b8', sunMid: '#ffcf5c', sunGlow: '#ff9f1c',
  foil: '#d9a441', foilHi: '#ffd166', foilDark: '#8c5523', foilDeep: '#5e3a17',
  white: '#e6e8eb', grey: '#9aa3ae', greyDark: '#4b5260', black: '#14161a',
  rtg: '#5a2b20', rtgHot: '#c2412d', fin: '#6b7280',
  earth: '#2b7ba8', earthHi: '#8bd1ff', land: '#3ddc84',
  data: '#39a0ff', dataHi: '#8bd1ff', up: '#3ddc84',
  proton: '#ffe9a8', ion: '#ff8a5c', bad: '#eb5757', warn: '#f2c94c', ok: '#3ddc84', info: '#56ccf2',
};

export interface ProbeRenderer {
  draw(state: GameState, dtReal: number, mode?: 'live' | 'ending'): void;
  destroy(): void;
}

interface Streak { x: number; y: number; v: number; len: number; heavy: boolean; fate: Fate }
/** Where a particle that meets the probe ends: the shield, hardened silicon, error correction or the logic. */
type Fate = 'shield' | 'hard' | 'ecc' | 'reach' | 'miss';
interface Flash { x: number; y: number; t: number; fate: Fate }
const FLASH: Record<Fate, string> = { shield: '#56ccf2', hard: '#3ddc84', ecc: '#bb86fc', reach: '#ffffff', miss: '#ffffff' };

export function createProbeRenderer(canvas: HTMLCanvasElement): ProbeRenderer {
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  let seed = 0x5eed1234;
  const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };
  const stars = Array.from({ length: 140 }, () => ({ x: rand() * W, y: rand() * H, b: rand() < 0.12 ? 2 : rand() < 0.4 ? 1 : 0, ph: rand() * 6.28 }));
  const streaks: Streak[] = [];
  const sparks: { x: number; y: number; t: number }[] = [];
  const flashes: Flash[] = [];
  let shares = { shield: 0, hard: 0, ecc: 0, reach: 1 };
  /** About one streak in four flies at the probe; its fate follows the protection layers' shares. */
  const fate = (): Fate => {
    if (rand() > 0.25) return 'miss';
    let r = rand();
    for (const k of ['shield', 'hard', 'ecc'] as const) { if (r < shares[k]) return k; r -= shares[k]; }
    return 'reach';
  };
  let time = 0;
  let drift = 0;
  let endT = 0;

  function draw(state: GameState, dtReal: number, mode: 'live' | 'ending' = 'live'): void {
    const m = state.mission;
    const reduced = state.settings.reducedMotion;
    const dt = Math.min(0.1, Math.max(0, dtReal));
    const live = state.settings.paused && mode === 'live' ? 0 : dt;
    time += live;
    const c = conditionsOf(m);
    const phase = m?.phase ?? 'prep';
    const storm = phase === 'storm';
    const safe = phase === 'safe';
    const wave = storm || safe ? WAVES[Math.max(0, c.wave)] : null;
    if (mode === 'ending') endT += dt;

    // ---- distance: the Sun shrinks as the probe moves out ----
    const progress = mode === 'ending' ? 1 + Math.min(1, endT / 40)
      : phase === 'cruise' ? (m!.t / CRUISE_S) * 0.3
      : storm || safe ? 0.3 + 0.6 * (m!.stormT / STORM_S)
      : phase === 'done' ? 1 : 0;
    drift += live * (reduced ? 0.5 : mode === 'ending' ? 6 : 2.5);

    // ---- background ----
    R(ctx, 0, 0, W, H, P.space);
    for (const s of stars) {
      const x = ((s.x - drift * (0.3 + s.b * 0.25)) % W + W) % W;
      const tw = reduced ? 0 : Math.sin(time * 1.5 + s.ph) > 0.92 ? 1 : 0;
      R(ctx, x, s.y, 1, 1, P.star[Math.min(2, s.b + tw)]);
    }

    // ---- the Sun (left), smaller with distance ----
    const sunR = Math.max(3, 34 - progress * 22);
    const sunX = -sunR * 0.45, sunY = 60;
    const pulse = storm && !reduced ? 1 + 0.06 * Math.sin(time * 4) : 1;
    disk(ctx, sunX, sunY, sunR * 1.9 * pulse, '#1a1206');
    disk(ctx, sunX, sunY, sunR * 1.45 * pulse, '#2e1d08');
    disk(ctx, sunX, sunY, sunR * 1.15, P.sunGlow);
    disk(ctx, sunX, sunY, sunR, P.sunMid);
    disk(ctx, sunX, sunY, sunR * 0.72, P.sun);

    // ---- heliopause shimmer (ending) ----
    if (mode === 'ending') {
      const hx = W - 40 - Math.min(160, endT * 5);
      for (let y = 0; y < H; y += 2) {
        const off = reduced ? 0 : Math.round(Math.sin(y * 0.15 + time * 1.2) * 2);
        ctx.globalAlpha = 0.18;
        R(ctx, hx + off, y, 1, 1, P.info);
        ctx.globalAlpha = 1;
      }
    }

    // ---- Earth (upper right) ----
    const ex = 296, ey = 26;
    if (mode !== 'ending') {
      disk(ctx, ex, ey, 4, P.earth);
      R(ctx, ex - 2, ey - 2, 2, 2, P.land);
      R(ctx, ex + 1, ey + 1, 2, 1, P.land);
      R(ctx, ex - 3, ey - 3, 1, 1, P.earthHi);
      drawText(ctx, 'EARTH', ex - textWidth('EARTH') / 2, ey + 7, P.greyDark);
    }

    // ---- particle flux ----
    const flux = storm ? c.flux : 0;
    const flight = m && storm ? flightEval(state) : null;
    if (flight) shares = layerShares(flight.stats);
    // the probe's centre, needed before it is drawn: particles that fly at it end on its protection layers
    const pcx = mode === 'ending' ? 160 + Math.min(120, endT * 2.4) : 158, pcy = mode === 'ending' ? 92 + Math.min(50, endT * 3) : 92;
    const want = Math.round((reduced ? 10 : 40) * Math.min(1.6, flux));
    const spawn = (st: Streak) => {
      st.fate = fate();
      // a particle aimed at the probe starts on a line that crosses it
      if (st.fate !== 'miss') st.y = pcy - 6 + rand() * 12 - (pcx - st.x) * 0.12;
    };
    while (streaks.length < want) {
      const st: Streak = { x: -10 - rand() * 60, y: rand() * H, v: 160 + rand() * 140, len: 3 + Math.floor(rand() * 5), heavy: rand() < (wave?.id === 'latchup' ? 0.35 : 0.08), fate: 'miss' };
      spawn(st);
      streaks.push(st);
    }
    if (streaks.length > want) streaks.length = want;
    for (const st of streaks) {
      st.x += st.v * live;
      st.y += st.v * 0.12 * live;
      if (st.fate !== 'miss') {
        // the shield stops it at the hull, the other layers inside it
        const stopX = st.fate === 'shield' ? pcx - 16 : pcx - 6 + (st.y % 7);
        if (st.x >= stopX) {
          if (!reduced || rand() < 0.5) flashes.push({ x: stopX, y: st.y, t: 0, fate: st.fate });
          st.x = -10 - rand() * 40; st.y = rand() * H * 0.9;
          spawn(st);
          continue;
        }
      }
      if (st.x > W + 10 || st.y > H + 5) { st.x = -10 - rand() * 40; st.y = rand() * H * 0.9; spawn(st); }
      ctx.globalAlpha = 0.85;
      R(ctx, st.x - st.len, st.y, st.len, 1, st.heavy ? P.ion : P.proton);
      ctx.globalAlpha = 1;
    }
    // CME shock front: a bright arc sweeping out from the Sun during its phase
    if (storm && wave?.id === 'cme') {
      const k = (m!.stormT - wave.start) / (wave.end - wave.start);
      const fx = 20 + k * 300;
      for (let y = 0; y < H; y++) {
        const bend = Math.round(((y - sunY) * (y - sunY)) / 900);
        const x = fx - bend;
        for (let i = 1; i <= 3; i++) {
          ctx.globalAlpha = 0.32 - i * 0.08;
          R(ctx, x - i * 3, y, 3, 1, '#ffb347');
        }
        ctx.globalAlpha = 0.85;
        R(ctx, x, y, 1, 1, '#fff4d6');
        ctx.globalAlpha = 1;
      }
    }

    // ---- the probe ----
    const bob = reduced ? 0 : Math.round(Math.sin(time * 0.8) * 1);
    const px = mode === 'ending' ? 160 + Math.min(120, endT * 2.4) : 158;
    const py = (mode === 'ending' ? 92 + Math.min(50, endT * 3) : 92) + bob;
    const away = wave?.id === 'attitude' && storm;   // antenna turned away from Earth, radiators to the Sun
    const flightSnap = flight ? flight.snap : m ? flightEval(state).snap : null;
    const hot = flightSnap ? flightSnap.limitReason === 'thermal' : false;
    drawProbe(ctx, px, py, { away, hot, dim: safe, time: reduced ? 0 : time, outage: m ? m.otaOutage > 0 || m.events.some((e) => e.id === 'sefi') : false });

    // events on board
    if (m && storm) {
      if (m.events.some((e) => e.id === 'seu') && !reduced && rand() < 0.4) sparks.push({ x: px - 12 + rand() * 24, y: py - 8 + rand() * 16, t: 0 });
      if (m.events.some((e) => e.id === 'sel')) {
        ctx.globalAlpha = 0.35 + (reduced ? 0 : 0.25 * Math.sin(time * 10));
        R(ctx, px - 6, py - 4, 12, 8, P.bad);
        ctx.globalAlpha = 1;
      }
    }
    // particles stopped by the protection layers: a ring on the shield, a tick inside the hull
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.t += dt;
      if (f.t > 0.3) { flashes.splice(i, 1); continue; }
      const col = FLASH[f.fate];
      ctx.globalAlpha = 1 - f.t / 0.3;
      if (f.fate === 'shield') {
        const r = 2 + Math.floor(f.t * 12);
        R(ctx, f.x - 1, f.y - r, 1, r * 2 + 1, col);
        R(ctx, f.x - 2, f.y - r + 1, 1, 1, col);
        R(ctx, f.x - 2, f.y + r - 1, 1, 1, col);
      } else if (f.fate === 'reach') {
        R(ctx, f.x - 1, f.y, 3, 1, col); R(ctx, f.x, f.y - 1, 1, 3, col);
        if (f.t < 0.08) R(ctx, f.x - 2, f.y - 2, 5, 5, P.bad);
      } else {
        R(ctx, f.x, f.y, 2, 2, col);
      }
      ctx.globalAlpha = 1;
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.t += dt;
      if (s.t > 0.25) { sparks.splice(i, 1); continue; }
      R(ctx, s.x, s.y, 1, 1, '#ffffff');
      if (s.t < 0.1) { R(ctx, s.x - 1, s.y, 3, 1, P.proton); R(ctx, s.x, s.y - 1, 1, 3, P.proton); }
    }

    // ---- downlink: wave packets from the dish to Earth ----
    const dishX = px + 15, dishY = py - 15;
    if (m && mode === 'live' && (phase === 'cruise' || storm || phase === 'done')) {
      if (c.blackout || c.downlink <= 0) {
        for (let i = 0; i < 14; i++) R(ctx, dishX + (rand() - 0.5) * 18, dishY + (rand() - 0.5) * 12, 1, 1, rand() < 0.5 ? P.greyDark : P.grey);
      } else if (!away && !(m.otaOutage > 0)) {
        const n = 5;
        for (let i = 0; i < n; i++) {
          const k = ((time * 0.35 + i / n) % 1);
          const x = dishX + (ex - dishX) * k, y = dishY + (ey - dishY) * k;
          R(ctx, x, y, 2, 1, i % 2 ? P.data : P.dataHi);
        }
      } else if (away) {
        for (let i = 0; i < 3; i++) {
          const k = ((time * 0.35 + i / 3) % 1);
          ctx.globalAlpha = 0.35;
          R(ctx, dishX + (ex - dishX) * k, dishY + (ey - dishY) * k, 1, 1, P.data);
          ctx.globalAlpha = 1;
        }
      }
      // commands on their way up
      for (const u of m.uplink) {
        const total = Math.max(1, c.delay);
        const k = Math.max(0, Math.min(1, 1 - (u.eta - m.clock) / total));
        const x = ex + (dishX - ex) * k, y = ey + (dishY - ey) * k;
        R(ctx, x - 1, y - 1, 3, 3, u.kind === 'ota' ? P.info : P.up);
      }
    }

    // ---- captions ----
    if (safe) {
      if (reduced || Math.floor(time * 2) % 2 === 0) drawText(ctx, 'SAFE MODE', px - textWidth('SAFE MODE') / 2, py + 26, P.warn);
    } else if (storm && c.blackout) {
      drawText(ctx, 'NO SIGNAL', W - 4 - textWidth('NO SIGNAL'), ey + 18, P.bad);
    }
  }

  return { draw, destroy: () => { streaks.length = 0; sparks.length = 0; flashes.length = 0; } };
}

export function disk(c: Ctx, cx: number, cy: number, r: number, col: string): void {
  c.fillStyle = col;
  const rr = r * r;
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++) {
    const dy = y + 0.5 - cy;
    if (dy * dy > rr) continue;
    const half = Math.sqrt(rr - dy * dy);
    const x0 = Math.max(0, Math.round(cx - half)), x1 = Math.min(W, Math.round(cx + half));
    if (x1 > x0) c.fillRect(x0, y, x1 - x0, 1);
  }
}

export function drawProbe(c: Ctx, x: number, y: number, o: { away: boolean; hot: boolean; dim: boolean; time: number; outage: boolean; deploy?: number; dish?: number }): void {
  const out = o.deploy ?? 1, dish = o.dish ?? 1;     // how far the booms and the antenna are unfolded (launch)
  const mag = Math.round(26 * out), arm = Math.round(18 * out);
  if (o.dim) c.globalAlpha = 0.75;
  // magnetometer boom (upper left) with sensor tip
  for (let i = 0; i < mag; i++) R(c, x - 12 - i, y - 6 - Math.floor(i * 0.55), 1, 1, P.grey);
  R(c, x - 13 - mag, y - 7 - Math.floor(mag * 0.55), 3, 3, P.greyDark);
  // RTG boom (lower left) and the finned RTG
  for (let i = 0; i < arm; i++) R(c, x - 12 - i, y + 6 + Math.floor(i * 0.5), 1, 1, P.grey);
  const rx = x - 22 - arm, ry = y + 4 + Math.round(arm * 0.5);
  R(c, rx, ry, 12, 6, P.rtg);
  for (let i = 0; i < 4; i++) R(c, rx + 1 + i * 3, ry - 2, 1, 10, P.fin);
  R(c, rx + 2, ry + 2, 8, 2, o.time ? (Math.sin(o.time * 2) > 0 ? P.rtgHot : '#9c3524') : P.rtgHot);
  // bus: gold multi-layer insulation with crinkle highlights
  R(c, x - 13, y - 9, 26, 18, P.foilDark);
  R(c, x - 12, y - 8, 24, 16, P.foil);
  for (let i = 0; i < 9; i++) R(c, x - 11 + ((i * 7) % 22), y - 7 + ((i * 5) % 14), 2, 1, P.foilHi);
  for (let i = 0; i < 6; i++) R(c, x - 10 + ((i * 9) % 20), y - 5 + ((i * 7) % 12), 1, 1, P.foilDeep);
  // radiator panel (bottom) glows when hot
  R(c, x - 10, y + 9, 20, 3, o.hot ? '#ff6b35' : P.greyDark);
  R(c, x - 10, y + 9, 20, 1, o.hot ? '#ffb38a' : P.grey);
  // status LEDs
  const ledOn = !o.outage || Math.floor(o.time * 6) % 2 === 0;
  R(c, x + 8, y - 6, 2, 1, ledOn ? P.ok : P.black);
  R(c, x + 8, y - 4, 2, 1, o.outage ? P.bad : P.greyDark);
  // high-gain antenna: points at Earth (up-right), or away during the safe attitude
  const ax = x + 13, ay = y - 12;
  R(c, x + 10, y - 11, 4, 3, P.grey);
  if (!o.away) {
    // dish seen at an angle, opening towards the upper right
    const rows: [number, number][] = [[3, 6], [1, 10], [0, 13], [0, 14], [1, 13], [3, 11], [6, 7]];
    // unfolding: the rim opens from the hub outwards
    rows.forEach(([dx, w], i) => { const open = Math.round(w * dish); if (open > 0) R(c, ax + dx - 2 + (w - open) / 2, ay - 6 + i, open, 1, i < 2 ? P.white : i < 5 ? '#c9cfd6' : P.grey); });
    if (dish >= 1) { R(c, ax + 5, ay - 9, 1, 4, P.grey); R(c, ax + 4, ay - 10, 3, 1, P.white); }
  } else {
    const rows: [number, number][] = [[4, 6], [2, 10], [1, 12], [1, 12], [2, 10], [4, 6]];
    rows.forEach(([dx, w], i) => R(c, ax - 18 + dx, ay + 18 + i, w, 1, i < 2 ? P.grey : '#c9cfd6'));
  }
  c.globalAlpha = 1;
}
