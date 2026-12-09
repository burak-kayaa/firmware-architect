// Generated music (src/audio/music.ts): the parts that do not need WebAudio.

import { describe, expect, it } from 'vitest';
import { closeVoicing } from '../src/audio/music.ts';
import { validate } from '../src/core/game/save.ts';
import { newGame } from '../src/core/game/state.ts';

describe('music', () => {
  it('voices every chord with its root, third, fifth and seventh inside one octave', () => {
    const maj7 = closeVoicing(60, [5, 9, 12, 16, 19]);          // IVmaj9 in C: F A C E (the ninth is left out)
    expect(maj7.map((n) => n % 12).sort((a, b) => a - b)).toEqual([0, 4, 5, 9]);
    for (const n of maj7) expect(n >= 60 && n < 72).toBe(true);
    expect(closeVoicing(60, [9, 12, 16, 19, 23])).toEqual([60, 64, 67, 69]);   // Am7
  });

  it('older saves get the default music volume', () => {
    const raw = JSON.parse(JSON.stringify(newGame(0)));
    delete raw.settings.musicVolume;
    const r = validate(raw);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.settings.musicVolume).toBe(0.8);
  });
});
