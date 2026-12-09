// UI helpers: notation-aware formatting and short descriptions of the current platform.

import { fmt, fmtDuration, fmtPct, type Notation } from '../core/format.ts';
import type { Snapshot, Stats } from '../core/sim/model.ts';
import type { GameState } from '../core/game/state.ts';
import { t } from '../i18n/index.ts';

export const n = (state: GameState, v: number) => fmt(v, state.settings.notation as Notation);
export const rate = (state: GameState, v: number) => `${fmt(v, state.settings.notation as Notation)}/${t.units.s}`;

/** Game time as h:mm:ss (log timestamps). */
export function clock(gameSeconds: number): string {
  const s = Math.floor(gameSeconds);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

/** Real time until `cost` is affordable at the current income (game speed included). */
export function readyIn(state: GameState, cost: number, income: number): string | null {
  const missing = cost - state.credits;
  if (missing <= 0) return null;
  if (!(income > 0)) return '∞';
  return fmtDuration(missing / (income * state.settings.speed));
}

/** Real time for the income gain to repay the cost. */
export function payback(state: GameState, cost: number, delta: number): string {
  if (!(delta > 0)) return '—';
  return fmtDuration(cost / (delta * state.settings.speed));
}

/** One line describing the board: chip, clock, sensors, firmware style. */
export function platformLine(state: GameState, snap: Snapshot, stats: Stats): { chip: string; detail: string } {
  const lv = (id: string) => state.levels[id] ?? 0;
  const mhz = snap.fEffMHz >= 1000 ? `${(snap.fEffMHz / 1000).toFixed(2)} GHz` : `${snap.fEffMHz.toFixed(snap.fEffMHz < 100 ? 1 : 0)} MHz`;
  let chip: string;
  const P = t.platform;
  if (lv('custom_asic')) chip = P.asic;
  else if (lv('npu')) chip = P.npu;
  else if (lv('hp_soc')) chip = P.soc(snap.cores);
  else if (lv('dual_core')) chip = P.dual;
  else if (lv('mcu_m7')) chip = P.m7;
  else if (lv('mcu_32bit')) chip = P.mcu32;
  else chip = P.mcu8;
  const sensors = stats['wl.sensors'];
  const hz = stats['wl.sampleHz'];
  const fw = lv('rtos') ? P.rtos : lv('state_machine') ? P.sm : lv('interrupt_firmware') ? P.irq : P.loop;
  const hzText = hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`;
  return { chip, detail: P.detail({ nodes: snap.nodes, mhz, sensors, hz: hzText, fw }) };
}

/** Share of the hits stopped, rounded down so that "100 %" only shows when nothing got through. */
export function fmtStopped(x: number): string {
  const digits = x >= 0.99 ? 2 : 1;
  const k = 10 ** (digits + 2);
  return fmtPct(Math.floor(x * k) / k, digits);
}
