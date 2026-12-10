// Safe attitude: steer the probe by commands that arrive late. Solid marks are now; outlines are where the commands on
// their way will take the antenna, and where Earth will be by then. Match the outlines, and keep out of the sunlit arc.

import { MiniGame, clamp, type MiniContext, type MiniKey } from './base.ts';

const DUR = 34;
const GRACE = 2;                    // nothing counts while the player finds the controls
const RATE = 42;                    // degrees per second at full command
const RESPONSE = 0.18;              // seconds until the wheels follow the command
const LIMIT = 75;
export const HOT_HALF = 9;          // half width of the sunlit arc (degrees)
export const CENTER = { x: 160, y: 122, r: 86 };
export const HEADING = -90;         // screen angle of "0 degrees": straight up

export class Attitude extends MiniGame {
  readonly id = 'attitude' as const;
  readonly half: number;            // half width of the Earth window
  readonly heatRate: number;
  theta = 0;
  temp = 0.25;
  shutdown = 0;                     // seconds left of a thermal shutdown
  linked = 0;                       // seconds with a link
  shutdowns = 0;
  input = 0;                        // what the player holds now
  private omega = 0;
  private readonly queue: { at: number; u: number }[] = [];
  private applied = 0;
  private held = { left: false, right: false, pointer: 0 };
  private readonly ph: number[];
  private wasLinked = false;

  constructor(seed: number, ctx: MiniContext) {
    super(seed);
    this.half = ctx.optical ? 10 : 13;
    this.heatRate = 0.5 * (ctx.optical ? 0.75 : 1) * (ctx.prep.includes('precool') ? 0.5 : 1);
    if (ctx.prep.includes('precool')) this.temp = 0;
    this.ph = [0, 1, 2].map(() => this.between(0, Math.PI * 2));
    this.theta = clamp(this.earth(0) + 20, -LIMIT, LIMIT);
  }

  /** Light delay of a command sent now (compressed: the real one cannot be played). */
  delay(): number { return 0.6 + 0.6 * clamp(this.t / DUR, 0, 1); }
  earth(t: number): number { return 42 * Math.sin(0.26 * t + this.ph[0]) + 13 * Math.sin(0.6 * t + this.ph[1]); }
  /** Centre of the sunlit arc: it sweeps across the Earth window. */
  sun(t: number): number { return this.earth(t) + (this.half + 8) * Math.sin(0.42 * t + this.ph[2]); }

  linkedNow(): boolean { return this.shutdown <= 0 && Math.abs(this.theta - this.earth(this.t)) <= this.half; }
  heatingNow(): boolean { return Math.abs(this.theta - this.sun(this.t)) <= HOT_HALF; }

  /** Where the commands already sent will have turned the antenna once the last of them has arrived. */
  predicted(): number {
    let th = this.theta, om = this.omega, u = this.applied, t = this.t;
    const end = this.t + this.delay();
    let i = 0;
    while (t < end) {
      t += 1 / 30;
      while (i < this.queue.length && this.queue[i].at <= t) u = this.queue[i++].u;
      om += (u * RATE - om) * (1 / 30 / RESPONSE);
      th = clamp(th + om / 30, -LIMIT, LIMIT);
    }
    return th;
  }

  /** Commands on their way to the probe, 0 (Earth) .. 1 (probe), for drawing. */
  inFlight(): { k: number; u: number }[] {
    const d = this.delay();
    return this.queue.filter((q) => q.u !== 0).map((q) => ({ k: clamp(1 - (q.at - this.t) / d, 0, 1), u: q.u }));
  }

  protected override tick(): void {
    const u = this.held.left !== this.held.right ? (this.held.left ? -1 : 1) : this.held.pointer;
    if (u !== this.input) {
      this.input = u;
      // a command never overtakes the one before it
      const last = this.queue.length ? this.queue[this.queue.length - 1].at : 0;
      this.queue.push({ at: Math.max(last, this.t + this.delay()), u });
    }
    while (this.queue.length && this.queue[0].at <= this.t) this.applied = this.queue.shift()!.u;
    this.omega += (this.applied * RATE - this.omega) * (1 / 60 / RESPONSE);
    this.theta = clamp(this.theta + this.omega / 60, -LIMIT, LIMIT);

    this.shutdown = Math.max(0, this.shutdown - 1 / 60);
    this.temp = clamp(this.temp + (this.heatingNow() ? this.heatRate : -0.22) / 60, 0, 1);
    if (this.temp >= 1 && this.shutdown <= 0) {
      this.shutdown = 2.5;
      this.temp = 0.4;
      this.shutdowns += 1;
      this.cues.push('bad');
    }
    const link = this.linkedNow();
    if (link && this.t > GRACE) this.linked += 1 / 60;
    if (link && !this.wasLinked) this.cues.push('tick');
    this.wasLinked = link;
    if (this.t >= DUR) this.over = true;
  }

  override press(x: number, _y: number): void { this.held.pointer = x < CENTER.x ? -1 : 1; }
  override release(): void { this.held.pointer = 0; }
  override key(k: MiniKey, down: boolean): void {
    if (k === 'left') this.held.left = down;
    if (k === 'right') this.held.right = down;
  }

  override score(): number { return clamp(this.linked / (DUR - GRACE), 0, 1); }
  override progress(): number { return clamp(this.t / DUR, 0, 1); }
}
