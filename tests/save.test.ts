// Spec §31: saves load correctly, old saves keep working, offline income is correct and cannot be
// collected twice, corrupt or invalid saves are handled safely.

import { describe, expect, it } from 'vitest';
import { OFFLINE_CAP_S, applyOffline, acknowledgeOffline } from '../src/core/game/advance.ts';
import { baselineSnapshot, snapshotOf } from '../src/core/game/engine.ts';
import {
  BACKUP_KEY, CORRUPT_KEY, SAVE_KEY, deserialize, exportSave, importSave, loadFromStorage, memoryKV, migrate,
  saveToStorage, serialize, validate, type Migration,
} from '../src/core/game/save.ts';
import { SAVE_VERSION, newGame, type GameState } from '../src/core/game/state.ts';

const T0 = Date.UTC(2026, 0, 1);

function midGame(): GameState {
  const s = newGame(T0);
  s.started = true;
  s.credits = 123456.789;
  s.totalCredits = 9.87e6;
  s.levels = { sensor_expansion: 7, sampling_rate: 6, interrupt_firmware: 1, uart_upgrade: 4, clock_speed: 3 };
  s.research.done = [];
  s.achievements = { hello_world: 3, first_upgrade: 10 };
  s.settings.speed = 3;
  s.settings.notation = 'scientific';
  s.stats.gameTime = 4321;
  return s;
}

describe('save / load', () => {
  it('round-trips through JSON without loss', () => {
    const s = midGame();
    const r = deserialize(serialize(s));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.repaired).toEqual([]);
    expect(r.state).toEqual(s);
  });

  it('round-trips through the export string', () => {
    const s = midGame();
    const code = exportSave(s);
    expect(code.startsWith('FA1:')).toBe(true);
    const r = importSave(`  ${code.slice(0, 20)}\n${code.slice(20)}  `);   // whitespace from copy/paste is tolerated
    expect(r.ok && r.state).toEqual(s);
  });

  it('round-trips through storage, and keeps a backup', () => {
    const kv = memoryKV();
    const s = midGame();
    expect(saveToStorage(kv, s, T0 + 5000)).toBe(true);
    const out = loadFromStorage(kv);
    expect(out.kind).toBe('loaded');
    if (out.kind !== 'loaded') return;
    expect(out.state.credits).toBe(s.credits);
    expect(out.state.time.lastSaved).toBe(T0 + 5000);
    expect(kv.data.get(BACKUP_KEY)).toBe(kv.data.get(SAVE_KEY));
  });

  it('starts a new game when nothing is stored', () => {
    expect(loadFromStorage(memoryKV()).kind).toBe('new');
  });

  it('keeps running when storage throws (private mode, quota)', () => {
    const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => {} };
    expect(saveToStorage(broken, midGame(), T0)).toBe(false);
    expect(loadFromStorage(broken).kind).toBe('new');
  });
});

describe('old saves', () => {
  it('a save missing newer fields loads with defaults', () => {
    const s = midGame();
    const raw = JSON.parse(serialize(s));
    delete raw.prestige; delete raw.discovered; delete raw.settings.autoSpend; delete raw.events; delete raw.allTime;
    const r = validate(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.prestige.generation).toBe(1);
    expect(r.state.settings.autoSpend).toBe(0.5);
    expect(r.state.settings.speed).toBe(3);
    expect(r.state.discovered).toContain('cpu');
    expect(r.state.levels).toEqual(s.levels);
  });

  it('content removed in a later release is dropped, not fatal', () => {
    const raw = JSON.parse(serialize(midGame()));
    raw.levels.flux_capacitor = 3;
    raw.research.done.push('r_time_travel');
    raw.achievements.unknown_badge = 1;
    const r = validate(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.levels.flux_capacitor).toBeUndefined();
    expect(r.state.research.done).not.toContain('r_time_travel');
    expect(r.repaired.length).toBeGreaterThanOrEqual(3);
  });

  it('migrations run in order from the save version to the current version', () => {
    const chain: Record<number, Migration> = {
      1: (r) => ({ ...r, renamed: r.oldName, oldName: undefined }),
      2: (r) => ({ ...r, credits: (r.credits as number) * 10 }),
    };
    const m = migrate({ version: 1, oldName: 'x', credits: 5 }, chain, 3);
    expect(m.ok).toBe(true);
    if (!m.ok) return;
    expect(m.raw).toMatchObject({ version: 3, renamed: 'x', credits: 50 });
  });

  it('a save from a newer game version is refused (never silently downgraded)', () => {
    const raw = JSON.parse(serialize(midGame()));
    raw.version = SAVE_VERSION + 1;
    const r = deserialize(JSON.stringify(raw));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toBe('future');
  });

  it('a version 1 save (before the final mission) loads without a mission', () => {
    const raw = JSON.parse(serialize(midGame()));
    raw.version = 1;
    delete raw.mission;
    const r = deserialize(JSON.stringify(raw));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.mission).toBeNull();
    expect(r.state.version).toBe(SAVE_VERSION);
  });

  it('a damaged mission is repaired or dropped, never fatal', () => {
    // no finished system: the mission cannot exist
    const raw = JSON.parse(serialize(midGame()));
    raw.mission = { phase: 'storm' };
    const r = validate(raw);
    expect(r.ok && r.state.mission).toBeNull();
    // a finished system: unknown ids are dropped, a launched probe without its configuration goes back to preparation
    const done = JSON.parse(serialize(midGame()));
    done.levels.custom_asic = 1;
    done.mission = {
      phase: 'storm', levels: { rtg: 99, warp_drive: 1 }, integrity: 1e9, events: [{ id: 'seu', remaining: 5, age: 1 }, { id: 'nope' }],
      uplink: [{ kind: 'fix', id: 'seu', eta: 3 }, { kind: 'ota', id: 'rtg_x', eta: 1 }], grade: 'Z', stormT: -5,
    };
    const v = validate(done);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    const m = v.state.mission!;
    expect(m.phase).toBe('prep');
    expect(m.levels).toEqual({ rtg: 3 });
    expect(m.integrity).toBe(100);
    expect(m.events.map((e) => e.id)).toEqual(['seu']);
    expect(m.uplink.map((u) => u.id)).toEqual(['seu']);
    expect(m.grade).toBeNull();
    expect(m.stormT).toBe(0);
  });

  it('a missing migration step is reported', () => {
    const m = migrate({ version: 1 }, {}, 2);
    expect(m.ok).toBe(false);
  });
});

describe('corrupt or invalid saves', () => {
  it('rejects garbage', () => {
    for (const bad of ['', 'not json', '{"a":', '[1,2,3]', 'null', '42', '"text"']) {
      const r = deserialize(bad);
      expect(r.ok).toBe(false);
    }
    expect(importSave('FA1:@@@not-base64@@@').ok).toBe(false);
    expect(importSave('hello').ok).toBe(false);
    expect(deserialize(JSON.stringify({ version: 1, hello: 'world' })).ok).toBe(false);
  });

  it('repairs invalid numbers instead of crashing', () => {
    const raw = JSON.parse(serialize(midGame()));
    raw.credits = -50;
    raw.totalCredits = 'lots';
    raw.levels.sensor_expansion = 9999;      // above the max level
    raw.levels.clock_speed = 2.7;            // not an integer
    raw.levels.uart_upgrade = -3;
    raw.settings.speed = 7;                  // not an allowed speed
    raw.settings.volume = 12;
    raw.settings.musicVolume = -2;
    raw.stats.gameTime = null;
    const r = validate(raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const s = r.state;
    expect(s.credits).toBe(0);
    expect(Number.isFinite(s.totalCredits)).toBe(true);
    expect(s.levels.sensor_expansion).toBe(30);
    expect(s.levels.clock_speed).toBe(2);
    expect(s.levels.uart_upgrade).toBeUndefined();
    expect(s.settings.speed).toBe(1);
    expect(s.settings.volume).toBe(1);
    expect(s.settings.musicVolume).toBe(0);
    expect(s.stats.gameTime).toBe(0);
    expect(r.repaired.length).toBeGreaterThan(0);
    expect(() => snapshotOf(s)).not.toThrow();
  });

  it('NaN and Infinity cannot enter the game through a save', () => {
    const text = serialize(midGame()).replace('"credits":123456.789', '"credits":1e999');
    const r = deserialize(text);
    expect(r.ok).toBe(true);
    if (r.ok) expect(Number.isFinite(r.state.credits)).toBe(true);
  });

  it('a corrupt main save falls back to the backup and is kept for inspection', () => {
    const kv = memoryKV();
    const s = midGame();
    saveToStorage(kv, s, T0);
    loadFromStorage(kv);                       // refreshes the backup
    kv.setItem(SAVE_KEY, '{"credits": 12, "levels": ');   // truncated write
    const out = loadFromStorage(kv);
    expect(out.kind).toBe('recovered');
    if (out.kind === 'recovered') expect(out.state.credits).toBe(s.credits);
    expect(kv.data.get(CORRUPT_KEY)).toBe('{"credits": 12, "levels": ');
  });

  it('with no usable backup the player gets a fresh game and the data is preserved', () => {
    const kv = memoryKV();
    kv.setItem(SAVE_KEY, '%%%');
    const out = loadFromStorage(kv);
    expect(out.kind).toBe('corrupt');
    expect(kv.data.get(CORRUPT_KEY)).toBe('%%%');
  });
});

describe('offline progress', () => {
  it('grants income x real time x speed x offline efficiency', () => {
    for (const speed of [1, 3, 10] as const) {
      const s = midGame();
      s.settings.speed = speed;
      s.time.lastSaved = T0;
      const snap = baselineSnapshot(s);
      const credits = s.credits;
      const report = applyOffline(s, T0 + 3600 * 1000)!;
      expect(report).not.toBeNull();
      expect(report.realSeconds).toBe(3600);
      expect(report.gameSeconds).toBe(3600 * speed);
      expect(report.credits).toBeCloseTo(snap.income * snap.offlineEff * 3600 * speed, 3);
      expect(s.credits - credits).toBeCloseTo(report.credits, 3);
    }
  });

  it('is capped at 8 hours of real time', () => {
    const s = midGame();
    s.settings.speed = 1;
    s.time.lastSaved = T0;
    const report = applyOffline(s, T0 + 3 * 24 * 3600 * 1000)!;
    expect(report.realSeconds).toBe(OFFLINE_CAP_S);
    expect(report.cappedFrom).toBe(3 * 24 * 3600);
  });

  it('cannot be collected twice', () => {
    const kv = memoryKV();
    const s = midGame();
    s.time.lastSaved = T0;
    const now = T0 + 2 * 3600 * 1000;
    applyOffline(s, now);
    const after = s.credits;
    expect(applyOffline(s, now)).toBeNull();               // same moment again
    expect(s.credits).toBe(after);
    saveToStorage(kv, s, now);                               // reload right away
    const re = loadFromStorage(kv);
    expect(re.kind).toBe('loaded');
    if (re.kind !== 'loaded') return;
    expect(applyOffline(re.state, now + 2000)).toBeNull();   // < 10 s: nothing to grant
    expect(re.state.credits).toBe(after);
  });

  it('does nothing when the clock moved backwards', () => {
    const s = midGame();
    s.time.lastSaved = T0 + 1e9;
    const credits = s.credits;
    expect(applyOffline(s, T0)).toBeNull();
    expect(s.credits).toBe(credits);
    expect(s.time.lastSaved).toBe(T0);           // no future timestamp kept
  });

  it('never applies events while away, and completes research', () => {
    const s = midGame();
    s.levels = { ...s.levels, mcu_32bit: 1, state_machine: 1 };
    s.research.active = [{ id: 'r_rtos', progress: 0 }];
    s.events.active = [{ id: 'bus_congestion', remaining: 50, age: 1 }];
    s.time.lastSaved = T0;
    const report = applyOffline(s, T0 + 600 * 1000)!;
    expect(s.events.active).toEqual([]);
    expect(report.researchDone).toContain('r_rtos');
    acknowledgeOffline(s);
    expect(s.pendingOffline).toBeNull();
  });
});

describe('pause and offline progress', () => {
  it('a paused game earns nothing while away and moves its clock forward', () => {
    const s = midGame();
    s.time.lastSaved = T0;
    s.settings.paused = true;
    const credits = s.credits;
    expect(applyOffline(s, T0 + 3600 * 1000)).toBeNull();
    expect(s.credits).toBe(credits);
    expect(s.pendingOffline).toBeNull();
    expect(s.time.lastSaved).toBe(T0 + 3600 * 1000);   // resuming later does not grant the paused hour
  });

  it('the paused setting survives a save round-trip, and old saves load unpaused', () => {
    const s = midGame();
    s.settings.paused = true;
    const r = deserialize(serialize(s));
    expect(r.ok && r.state.settings.paused).toBe(true);
    const old = JSON.parse(serialize(midGame()));
    delete old.settings.paused;
    const r2 = deserialize(JSON.stringify(old));
    expect(r2.ok && r2.state.settings.paused).toBe(false);
  });
});
