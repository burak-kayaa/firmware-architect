import type { MiniId } from '../content/minigames.ts';
import { Ascent } from './ascent.ts';
import { Attitude } from './attitude.ts';
import type { MiniContext } from './base.ts';
import { Bits } from './bits.ts';
import { Rails } from './rails.ts';
import { Sequence } from './sequence.ts';
import { Signal } from './signal.ts';

/** The games drawn on the probe scene; the alert phase's preparations are a plain choice (game/control.ts). */
export type AnyGame = Ascent | Bits | Rails | Attitude | Sequence | Signal;
export type GameId = Exclude<MiniId, 'prep'>;

export function createGame(id: GameId, seed: number, ctx: MiniContext): AnyGame {
  switch (id) {
    case 'ascent': return new Ascent(seed);
    case 'bits': return new Bits(seed, ctx);
    case 'rails': return new Rails(seed, ctx);
    case 'attitude': return new Attitude(seed, ctx);
    case 'sequence': return new Sequence(seed, ctx);
    case 'signal': return new Signal(seed, ctx);
  }
}
