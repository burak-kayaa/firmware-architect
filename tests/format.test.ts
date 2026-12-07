// Spec §31: big numbers are displayed correctly.

import { describe, expect, it } from 'vitest';
import { fmt, fmtBytes, fmtDeltaPct, fmtDuration, fmtHz, fmtPct, fmtPower, fmtRate } from '../src/core/format.ts';

describe('fmt (suffix notation)', () => {
  it('small numbers', () => {
    expect(fmt(0)).toBe('0');
    expect(fmt(7)).toBe('7');
    expect(fmt(6.5)).toBe('6.5');
    expect(fmt(1.234)).toBe('1.23');
    expect(fmt(12.34)).toBe('12.3');
    expect(fmt(999)).toBe('999');
    expect(fmt(0.5)).toBe('0.5');
    expect(fmt(-42)).toBe('-42');
  });

  it('suffixes with three significant digits', () => {
    expect(fmt(1000)).toBe('1.00K');
    expect(fmt(1234)).toBe('1.23K');
    expect(fmt(12345)).toBe('12.3K');
    expect(fmt(123456)).toBe('123K');
    expect(fmt(1.5e6)).toBe('1.50M');
    expect(fmt(2.5e9)).toBe('2.50B');
    expect(fmt(7e12)).toBe('7.00T');
    expect(fmt(3.3e15)).toBe('3.30Qa');
    expect(fmt(4e18)).toBe('4.00Qi');
  });

  it('rounding never produces "1000K"', () => {
    expect(fmt(999_999)).toBe('1.00M');
    expect(fmt(999_499)).toBe('999K');
    expect(fmt(9.9999e8)).toBe('1.00B');
  });

  it('huge numbers fall back to scientific notation', () => {
    expect(fmt(1e66)).toBe('1.00e66');
    expect(fmt(1.5e300)).toBe('1.50e300');
    expect(fmt(Number.MAX_VALUE)).toMatch(/^1\.80e308$/);
  });

  it('scientific notation on request', () => {
    expect(fmt(12345, 'scientific')).toBe('1.23e4');
    expect(fmt(1e15, 'scientific')).toBe('1.00e15');
    expect(fmt(999_999, 'scientific')).toBe('1.00e6');
    expect(fmt(12, 'scientific')).toBe('12');
  });

  it('special values', () => {
    expect(fmt(Infinity)).toBe('∞');
    expect(fmt(Number.NaN)).toBe('—');
    expect(fmt(-1.5e6)).toBe('-1.50M');
  });
});

describe('units', () => {
  it('rates, percentages and deltas', () => {
    expect(fmtRate(1500)).toBe('1.50K/s');
    expect(fmtPct(0.674)).toBe('67%');
    expect(fmtPct(0.004)).toBe('<1%');
    expect(fmtPct(0.998)).toBe('>99%');
    expect(fmtDeltaPct(100, 112.5)).toBe('+12.5%');
    expect(fmtDeltaPct(100, 97)).toBe('-3%');
    expect(fmtDeltaPct(100, 100)).toBe('±0%');
    expect(fmtDeltaPct(0, 5)).toBe('+∞%');
  });

  it('durations', () => {
    expect(fmtDuration(42)).toBe('42s');
    expect(fmtDuration(185)).toBe('3m 05s');
    expect(fmtDuration(3720)).toBe('1h 02m');
    expect(fmtDuration(2 * 86400 + 4 * 3600)).toBe('2d 4h');
    expect(fmtDuration(Infinity)).toBe('∞');
    expect(fmtDuration(-5)).toBe('0s');
  });

  it('physical units', () => {
    expect(fmtBytes(2048)).toBe('2 KB');
    expect(fmtBytes(1536)).toBe('1.5 KB');
    expect(fmtBytes(16 * 1024 * 1024)).toBe('16 MB');
    expect(fmtHz(8e6)).toBe('8 MHz');
    expect(fmtHz(1.2e9)).toBe('1.2 GHz');
    expect(fmtPower(250)).toBe('250 mW');
    expect(fmtPower(2500)).toBe('2.5 W');
    expect(fmtPower(2e6)).toBe('2 kW');
  });
});
