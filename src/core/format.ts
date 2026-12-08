// Number and unit formatting for the UI (spec §31: "big numbers are displayed correctly").
// Pure functions; the notation setting is passed in explicitly.

import { t } from '../i18n/index.ts';

export type Notation = 'suffix' | 'scientific';

// short-scale suffixes: thousand, million, billion, trillion, quadrillion, quintillion, ...
const SUFFIXES = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc', 'UDc', 'DDc', 'TDc', 'QaDc', 'QiDc', 'SxDc', 'SpDc', 'OcDc', 'NoDc', 'Vg'];

function trim(s: string): string {
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** 3 significant digits for the mantissa: 1.23, 12.3, 123. */
function mantissa(x: number): string {
  const a = Math.abs(x);
  return a >= 100 ? x.toFixed(0) : a >= 10 ? x.toFixed(1) : x.toFixed(2);
}

/**
 * Format a (possibly huge) quantity.
 *  - below 1000: up to 2 decimals for small values, integers stay integers
 *  - suffix notation: 1.23K ... 999Vg, beyond that scientific
 *  - scientific notation: 1.23e15
 */
export function fmt(n: number, notation: Notation = 'suffix', smallDecimals = 2): string {
  if (Number.isNaN(n)) return '—';
  if (n === Infinity) return '∞';
  if (n === -Infinity) return '-∞';
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  if (a < 1000) {
    if (a === 0) return '0';
    if (Number.isInteger(a)) return sign + a.toString();
    if (a < 0.01) return sign + a.toExponential(1);
    return sign + trim(a.toFixed(a >= 100 ? 0 : a >= 10 ? Math.min(1, smallDecimals) : smallDecimals));
  }
  let exp = Math.floor(Math.log10(a));
  let m = a / 10 ** exp;
  if (Number(mantissa(m)) >= 10) { exp += 1; m /= 10; }   // 9.999e5 -> 1.00e6
  if (notation === 'scientific') return `${sign}${m.toFixed(2)}e${exp}`;
  let group = Math.floor(exp / 3);
  if (group >= SUFFIXES.length) return `${sign}${m.toFixed(2)}e${exp}`;
  let v = a / 10 ** (group * 3);
  if (Number(mantissa(v)) >= 1000) { group += 1; v /= 1000; }
  if (group >= SUFFIXES.length) return `${sign}${m.toFixed(2)}e${exp}`;
  return sign + mantissa(v) + SUFFIXES[group];
}

export const fmtCredits = (n: number, notation: Notation = 'suffix') => fmt(n, notation);
export const fmtRate = (n: number, notation: Notation = 'suffix') => `${fmt(n, notation)}/${t.units.s}`;

export function fmtPct(x: number, digits = 0): string {
  if (!Number.isFinite(x)) return '—';
  const p = x * 100;
  if (digits === 0 && p > 0 && p < 1) return `<${t.percent('1')}`;
  if (digits === 0 && p < 100 && p > 99.5) return `>${t.percent('99')}`;
  return t.percent(p.toFixed(digits));
}

/** Signed percentage change, e.g. +12.5% / -3% (for what-if previews). */
export function fmtDeltaPct(before: number, after: number): string {
  if (!(before > 0)) return after > 0 ? `+${t.percent('∞')}` : `±${t.percent('0')}`;
  const d = (after - before) / before;
  if (Math.abs(d) < 0.0005) return `±${t.percent('0')}`;
  const p = d * 100;
  const s = Math.abs(p) >= 100 ? p.toFixed(0) : Math.abs(p) >= 10 ? p.toFixed(1) : p.toFixed(2);
  return d > 0 ? `+${t.percent(trim(s))}` : `-${t.percent(trim(s).replace(/^-/, ''))}`;
}

/** Durations: 45s, 3m 05s, 1h 02m, 2d 4h. */
export function fmtDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return '∞';
  if (seconds < 0) seconds = 0;
  const u = t.units;
  const s = Math.floor(seconds);
  if (s < 60) return `${s}${u.s}`;
  const m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (m < 60) return `${m}${u.m} ${String(s % 60).padStart(2, '0')}${u.s}`;
  if (h < 24) return `${h}${u.h} ${String(m % 60).padStart(2, '0')}${u.m}`;
  if (d < 1000) return `${d}${u.d} ${h % 24}${u.h}`;
  return `${fmt(d)}${u.d}`;
}

function unit(n: number, units: [number, string][], decimals = 1): string {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '—';
  const a = Math.abs(n);
  for (const [v, u] of units) {
    if (a >= v) {
      const x = n / v;
      return `${trim(x.toFixed(Math.abs(x) >= 100 ? 0 : decimals))} ${u}`;
    }
  }
  const [v, u] = units[units.length - 1];
  return `${trim((n / v).toFixed(decimals))} ${u}`;
}

/** Bytes with binary prefixes (memory sizes). */
export const fmtBytes = (b: number) => unit(b, [[1024 ** 4, 'TB'], [1024 ** 3, 'GB'], [1024 ** 2, 'MB'], [1024, 'KB'], [1, 'B']]);
/** Byte rates with decimal prefixes (bus and memory bandwidth). */
export const fmtByteRate = (b: number) => unit(b, [[1e12, 'TB/s'], [1e9, 'GB/s'], [1e6, 'MB/s'], [1e3, 'KB/s'], [1, 'B/s']]);
export const fmtBitRate = (bps: number) => unit(bps, [[1e9, 'Gbit/s'], [1e6, 'Mbit/s'], [1e3, 'kbit/s'], [1, 'bit/s']]);
export const fmtHz = (hz: number) => unit(hz, [[1e9, 'GHz'], [1e6, 'MHz'], [1e3, 'kHz'], [1, 'Hz']]);
export const fmtMHz = (mhz: number) => fmtHz(mhz * 1e6);
export const fmtPower = (mW: number) => unit(mW, [[1e6, 'kW'], [1e3, 'W'], [1, 'mW']]);
export const fmtTemp = (c: number) => (Number.isFinite(c) ? `${c.toFixed(0)} °C` : '—');
export const fmtOps = (n: number, notation: Notation = 'suffix') => `${fmt(n, notation)} ${t.units.ops}`;
