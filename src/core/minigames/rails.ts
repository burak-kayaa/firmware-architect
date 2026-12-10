// Latch-up barrage: six supply rails. A latch-up stays up until its rail is power-cycled; a load transient falls back by
// itself. With latch-up protection the plain ones are cleared on board and the small, creeping ones are left.

import { MiniGame, clamp, inBox, type Box, type MiniContext, type MiniKey } from './base.ts';

const DUR = 33;
const LATCHES = 12;
export const HISTORY = 90;                        // samples per trace, 30 per second
export const RAILS: Box[] = Array.from({ length: 6 }, (_, i) => ({ x: 5 + (i % 3) * 105, y: 6 + Math.floor(i / 3) * 86, w: 100, h: 82 }));

export type RailMode = 'ok' | 'spike' | 'latch' | 'creep' | 'auto' | 'off' | 'burned';
export interface Rail { base: number; v: number; mode: RailMode; t: number; size: number; trace: number[]; flash: 'good' | 'bad' | null; flashT: number }
type FaultKind = 'spike' | 'latch' | 'creep' | 'auto';

export class Rails extends MiniGame {
  readonly id = 'rails' as const;
  readonly protectedRails: boolean;
  readonly showBase: boolean;
  readonly rails: Rail[];
  caught = 0;
  burned = 0;
  falseCuts = 0;
  private readonly plan: { at: number; kind: FaultKind }[];
  private sample = 0;

  /** `faults`: a given list instead of a drawn one (the demonstration). */
  constructor(seed: number, ctx: MiniContext, faults?: { at: number; kind: FaultKind }[]) {
    super(seed);
    this.protectedRails = ctx.latchup;
    this.showBase = ctx.prep.includes('limits');
    this.rails = RAILS.map(() => {
      const base = this.between(0.28, 0.4);
      return { base, v: base, mode: 'ok' as RailMode, t: 0, size: 0, trace: Array.from({ length: HISTORY }, () => base + this.noise()), flash: null, flashT: 0 };
    });
    const real: FaultKind = ctx.latchup ? 'creep' : 'latch';
    const plan: { at: number; kind: FaultKind }[] = [];
    for (let i = 0; i < LATCHES; i++) plan.push({ at: 1.6 + i * 2.2 + this.between(0, 1.2), kind: real });
    for (let i = 0; i < 7; i++) plan.push({ at: 2.4 + i * 3.7 + this.between(0, 1.6), kind: 'spike' });
    if (ctx.latchup) for (let i = 0; i < 5; i++) plan.push({ at: 3 + i * 5 + this.between(0, 2), kind: 'auto' });
    this.plan = faults ?? plan.sort((a, b) => a.at - b.at);
  }

  private noise(): number { return (this.rand() - 0.5) * 0.06; }
  static latched(r: Rail): boolean { return r.mode === 'latch' || r.mode === 'creep'; }
  /** Seconds until a latched rail burns out. */
  burnAfter(): number { return this.protectedRails ? 5 : 3.8; }

  protected override tick(): void {
    while (this.plan.length && this.plan[0].at <= this.t) {
      const p = this.plan.shift()!;
      const free = this.rails.filter((r) => r.mode === 'ok' && r.t > 0.6);
      if (!free.length) { if (p.kind !== 'spike' && p.kind !== 'auto') this.plan.unshift({ at: this.t + 0.5, kind: p.kind }); break; }
      const r = this.pick(free);
      r.mode = p.kind;
      r.t = 0;
      r.size = p.kind === 'creep' ? 0.17 : p.kind === 'spike' ? this.between(this.protectedRails ? 0.15 : 0.3, 0.5) : 0.42;
    }
    for (const r of this.rails) {
      r.t += 1 / 60;
      r.flashT = Math.max(0, r.flashT - 1 / 60);
      if (r.flashT === 0) r.flash = null;
      const rise = Math.min(1, r.t / 0.15);
      switch (r.mode) {
        case 'spike':
          r.v = r.base + r.size * rise * Math.exp(-Math.max(0, r.t - 0.2) / 0.45);
          if (r.t > 2) this.set(r, 'ok');
          break;
        case 'auto':
          r.v = r.base + r.size * rise;
          if (r.t > 0.6) { this.set(r, 'off'); r.flash = 'good'; r.flashT = 0.6; }
          break;
        case 'latch':
        case 'creep': {
          const k = r.t / this.burnAfter();
          r.v = r.base + r.size * rise + (1 - r.base - r.size) * 0.75 * k * k * (r.mode === 'creep' ? k : 1);
          if (k >= 1) { this.burned += 1; this.set(r, 'burned'); r.flash = 'bad'; r.flashT = 0.8; this.cues.push('bad'); }
          break;
        }
        case 'off':
          r.v = 0;
          if (r.t > 0.9) this.set(r, 'ok');
          break;
        case 'burned':
          r.v = 0;
          if (r.t > 3) this.set(r, 'ok');         // the node is isolated, a spare takes over the rail
          break;
        default:
          r.v = r.base;
      }
    }
    this.sample += 1;
    if (this.sample % 2 === 0) for (const r of this.rails) {
      r.trace.push(r.v > 0 ? clamp(r.v + this.noise(), 0, 1) : 0);
      if (r.trace.length > HISTORY) r.trace.shift();
    }
    if (this.t >= DUR || (this.t > 28 && !this.plan.length && !this.rails.some(Rails.latched))) this.over = true;
  }

  private set(r: Rail, mode: RailMode): void { r.mode = mode; r.t = 0; }

  cut(i: number): void {
    const r = this.rails[i];
    if (!r || r.mode === 'off' || r.mode === 'burned') return;
    if (Rails.latched(r)) {
      this.caught += 1;
      r.flash = 'good';
      this.cues.push('good');
    } else if (r.mode === 'auto') {
      r.flash = 'good';
      this.cues.push('tick');
    } else {
      this.falseCuts += 1;
      r.flash = 'bad';
      this.cues.push('bad');
    }
    r.flashT = 0.6;
    this.set(r, 'off');
  }

  override press(x: number, y: number): void { this.cut(RAILS.findIndex((b) => inBox(b, x, y))); }
  override key(k: MiniKey, down: boolean): void { if (down && k >= '1' && k <= '6' && k.length === 1) this.cut(Number(k) - 1); }

  override score(): number {
    const total = this.caught + this.burned;
    return total ? clamp((this.caught - 0.5 * this.falseCuts) / total, 0, 1) : 0;
  }
  override progress(): number { return clamp(this.t / DUR, 0, 1); }
}
