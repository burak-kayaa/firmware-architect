// The name of the system: tidied up, kept with the game, and unknown in games that began before there was one.

import { describe, expect, it } from 'vitest';
import { Actions, SHARE_KEY } from '../src/app/actions.ts';
import { GameStore } from '../src/app/store.ts';
import type { AudioEngine } from '../src/audio/audio.ts';
import { DEV_STAGES } from '../src/core/content/dev-stages.ts';
import { stageState } from '../src/core/game/dev.ts';
import { prestige, prestigeAvailable } from '../src/core/game/engine.ts';
import { NAME_MAX, cleanName } from '../src/core/game/name.ts';
import { deserialize, exportSave, importSave, memoryKV, serialize } from '../src/core/game/save.ts';
import { newGame, type GameState } from '../src/core/game/state.ts';

const T0 = Date.UTC(2026, 0, 1);
const named = (name: string | null): GameState => Object.assign(newGame(T0), { name, started: true });

describe('the name of the system', () => {
  it('is one tidy line', () => {
    expect(cleanName('  My \n  rover\t')).toBe('My rover');
    expect(cleanName('x'.repeat(99))).toHaveLength(NAME_MAX);
    expect(cleanName(' \u0007 ')).toBe('');
    expect(cleanName('Çığ ğşıİ')).toBe('Çığ ğşıİ');
    // never half an emoji: links cannot carry one
    for (const x of ['🚀'.repeat(40), 'a\ud83d', '\ude80b']) expect(() => encodeURIComponent(cleanName(x))).not.toThrow();
  });

  it('is saved and exported with the game', () => {
    for (const name of ['Kıvılcım', '']) {
      for (const r of [deserialize(serialize(named(name))), importSave(exportSave(named(name)))]) expect(r.ok && r.state.name).toBe(name);
    }
  });

  it('is simply unknown in an older save, which loads unharmed', () => {
    const s = stageState(named('x'), DEV_STAGES.find((x) => x.id === 'e3-mid')!, T0);
    const { name: _, ...old } = JSON.parse(serialize(s)) as Record<string, unknown>;
    const r = deserialize(JSON.stringify(old));
    expect(r).toMatchObject({ ok: true, repaired: [], state: { name: null, credits: s.credits, levels: s.levels, research: s.research } });
    const odd = deserialize(JSON.stringify({ ...old, name: 42 }));
    expect(odd.ok && odd.state.name).toBeNull();
  });

  it('survives a new silicon generation and the developer stages', () => {
    const s = stageState(named('Volta'), DEV_STAGES.find((x) => x.kind === 'complete')!, T0);
    expect(s.name).toBe('Volta');
    expect(prestigeAvailable(s)).toBe(true);
    prestige(s, T0);
    expect(s.name).toBe('Volta');
  });

  it('comes from the share dialog in a game without one', () => {
    const setup = (s: GameState, share: object) => {
      const kv = memoryKV();
      kv.setItem(SHARE_KEY, JSON.stringify(share));
      const a = new Actions(new GameStore(s), kv, {} as AudioEngine);
      a.adoptName();
      return { name: s.name, share: JSON.parse(kv.getItem(SHARE_KEY)!) as Record<string, unknown> };
    };
    expect(setup(named(null), { kind: 'parts', format: 'story', name: ' My rover ' })).toEqual({ name: 'My rover', share: { kind: 'parts', format: 'story' } });
    expect(setup(named(null), { name: '' }).name).toBeNull();                 // the game asks
    expect(setup(named(''), { name: 'My rover' }).name).toBe('');             // the player left it unnamed
    expect(setup(named('Volta'), { name: 'My rover' }).name).toBe('Volta');
    expect(setup(Object.assign(newGame(T0)), { name: 'My rover' }).name).toBeNull();   // a new game asks on its first screen
  });
});
