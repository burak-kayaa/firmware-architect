// UI helpers: notation-aware formatting and short descriptions of the current platform.

import { fmt, fmtDuration, type Notation } from '../core/format.ts';
import type { Snapshot, Stats } from '../core/sim/model.ts';
import type { GameState } from '../core/game/state.ts';

export const n = (state: GameState, v: number) => fmt(v, state.settings.notation as Notation);
export const rate = (state: GameState, v: number) => `${fmt(v, state.settings.notation as Notation)}/s`;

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

const plural = (k: number, one: string, many = `${one}s`) => `${k} ${k === 1 ? one : many}`;

/** One line describing the board: chip, clock, sensors, firmware style. */
export function platformLine(state: GameState, snap: Snapshot, stats: Stats): { chip: string; detail: string } {
  const lv = (id: string) => state.levels[id] ?? 0;
  const mhz = snap.fEffMHz >= 1000 ? `${(snap.fEffMHz / 1000).toFixed(2)} GHz` : `${snap.fEffMHz.toFixed(snap.fEffMHz < 100 ? 1 : 0)} MHz`;
  let chip: string;
  if (lv('custom_asic')) chip = 'Custom edge-AI ASIC';
  else if (lv('npu')) chip = 'Edge-AI SoC with NPU';
  else if (lv('hp_soc')) chip = `${snap.cores}-core application SoC`;
  else if (lv('dual_core')) chip = 'Dual-core microcontroller';
  else if (lv('mcu_m7')) chip = 'Superscalar 32-bit microcontroller';
  else if (lv('mcu_32bit')) chip = '32-bit microcontroller';
  else chip = '8-bit microcontroller';
  const sensors = stats['wl.sensors'];
  const hz = stats['wl.sampleHz'];
  const fw = lv('rtos') ? 'RTOS' : lv('state_machine') ? 'state machine firmware' : lv('interrupt_firmware') ? 'interrupt-driven firmware' : 'blocking super loop';
  const nodes = snap.nodes > 1 ? `${plural(snap.nodes, 'node')}, ` : '';
  const hzText = hz >= 1000 ? `${hz / 1000} kHz` : `${hz} Hz`;
  return { chip, detail: `${nodes}${mhz}, ${plural(sensors, 'sensor')}${snap.nodes > 1 ? ' per node' : ''} at ${hzText}, ${fw}` };
}
