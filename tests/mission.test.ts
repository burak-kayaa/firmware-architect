// Final mission (docs/MISSION_CARRINGTON.md): offer, configuration, launch gate, frozen hardware, light delay,
// exact time integration, safe mode, grading and rewards. Starts from a finished system (tests/fixtures).

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { advance, applyOffline, effectiveSpeed } from '../src/core/game/advance.ts';
import { prestige, snapshotOf } from '../src/core/game/engine.ts';
import { deserialize, serialize } from '../src/core/game/save.ts';
import { newGame, type GameState } from '../src/core/game/state.ts';
import {
  acceptMission, buildSpare, buyMissionUpgrade, configBounds, flightCalm, flightLevels, goalRateOf, gradeFor, launch,
  launchError, layerShares, missionBuyError, missionOffered, resumeFromSafe, sendFix, setConfig, speedLocked, flightEval,
} from '../src/core/game/mission.ts';
import { CRUISE_S, MISSION_UPGRADES, OTA_REBOOT_S, SAFE_S, STORM_S, STRIKES, WAVES, waveAt } from '../src/core/content/mission.ts';

function fixture(): GameState {
  const r = deserialize(readFileSync(new URL('./fixtures/complete-save.json', import.meta.url), 'utf8'));
  if (!r.ok) throw new Error(r.error);
  return r.state;
}

/** A finished system with the mission accepted, the mission research done and plenty of credits. */
function ready(): GameState {
  const s = fixture();
  acceptMission(s);
  s.research.done = [...s.research.done, 'r_radiation', 'r_deep_space_comms', 'r_fdir'];
  s.credits = 1e20;
  return s;
}

/** Ready and launched with a faster link and compression (the bare X-band link cannot meet the goal). */
function launched(extra: string[] = []): GameState {
  const s = ready();
  for (const id of ['deep_space_link', ...extra]) expect(buyMissionUpgrade(s, id)).toBeNull();
  buyMissionUpgrade(s, 'onboard_compression');
  expect(launch(s)).toBeNull();
  return s;
}

function run(s: GameState, seconds: number, step = 1): void {
  for (let t = 0; t < seconds - 1e-9; t += step) advance(s, Math.min(step, seconds - t));
}

describe('offer and preparation', () => {
  it('is offered only for a finished system, and accepted once', () => {
    expect(missionOffered(newGame(0))).toBe(false);
    expect(acceptMission(newGame(0))).toBe(false);
    const s = fixture();
    expect(missionOffered(s)).toBe(true);
    expect(acceptMission(s)).toBe(true);
    expect(acceptMission(s)).toBe(false);
    expect(s.mission?.phase).toBe('prep');
  });

  it('flies a subset of the ground system, never more', () => {
    const s = ready();
    const max = s.levels.node_expansion;
    expect(configBounds(s, 'node_expansion').max).toBe(max);
    setConfig(s, 'node_expansion', max + 5);
    expect(flightLevels(s).node_expansion).toBe(max);
    const min = configBounds(s, 'node_expansion').min;
    expect(min).toBeLessThan(max);
    setConfig(s, 'node_expansion', 0);
    expect(flightLevels(s).node_expansion).toBe(min);   // never below what other flown parts need
    expect(flightCalm(s).snap.nodes).toBeLessThan(snapshotOf(s).nodes);
    expect(s.levels.node_expansion).toBe(max);   // the ground keeps its nodes
  });

  it('mission upgrades only change the probe', () => {
    const s = ready();
    const ground = snapshotOf(s).income;
    const before = flightCalm(s).snap.supplymW;
    expect(buyMissionUpgrade(s, 'rtg')).toBeNull();
    expect(snapshotOf(s).income).toBe(ground);
    expect(flightCalm(s).snap.supplymW).toBeGreaterThan(before);
  });

  it('launch needs the mission goal', () => {
    const s = ready();
    expect(launchError(s)).toBe('goal');   // the baseline X-band link is too slow
    buyMissionUpgrade(s, 'deep_space_link');
    buyMissionUpgrade(s, 'onboard_compression');
    expect(flightCalm(s).snap.successful).toBeGreaterThanOrEqual(goalRateOf(s));
    expect(launchError(s)).toBeNull();
  });
});

describe('after launch', () => {
  it('freezes the hardware; firmware travels at the speed of light', () => {
    const s = launched();
    const m = s.mission!;
    setConfig(s, 'node_expansion', 0);
    expect(m.base?.node_expansion).toBe(fixture().levels.node_expansion);
    expect(missionBuyError(s, 'rtg')).toBe('frozen');
    expect(buyMissionUpgrade(s, 'memory_scrubbing')).toBeNull();
    expect(m.levels.memory_scrubbing).toBeUndefined();
    expect(missionBuyError(s, 'memory_scrubbing')).toBe('pending');
    const eta = m.uplink[0].eta;
    expect(eta).toBeGreaterThan(m.clock);
    run(s, eta - m.clock + 0.5, 0.5);
    expect(m.levels.memory_scrubbing).toBe(1);
    expect(m.otaOutage).toBeGreaterThan(0);          // the probe reboots for the patch
    run(s, OTA_REBOOT_S);
    expect(m.otaOutage).toBe(0);
  });

  it('cruise can be sped up, the storm always runs at x1', () => {
    const s = launched();
    s.settings.speed = 10;
    expect(speedLocked(s)).toBe(false);
    expect(effectiveSpeed(s)).toBe(10);
    run(s, CRUISE_S + 1);
    expect(s.mission!.phase).toBe('storm');
    expect(effectiveSpeed(s)).toBe(1);
  });

  it('never advances while the player is away', () => {
    const s = launched();
    run(s, CRUISE_S + 30);
    const before = JSON.stringify(s.mission);
    s.time.lastSaved = 0;
    applyOffline(s, 3600 * 1000);
    expect(JSON.stringify(s.mission)).toBe(before);
  });

  it('a repair command arrives after the light delay', () => {
    const s = launched();
    run(s, CRUISE_S + WAVES[1].start);
    const m = s.mission!;
    let guard = 0;
    while (m.events.length === 0 && m.phase === 'storm' && guard++ < 400) advance(s, 1);
    const e = m.events[0];
    expect(e).toBeDefined();
    expect(sendFix(s, e.id)).toBe(true);
    expect(sendFix(s, e.id)).toBe(false);            // one command per fault
    expect(m.manual).toBe(1);
    const eta = m.uplink.find((u) => u.kind === 'fix')!.eta;
    expect(eta - m.clock).toBe(WAVES[waveAt(m.stormT)].delay);
  });
});

describe('exact integration', () => {
  it('gives the same mission for any partition of time', () => {
    const a = launched(['rtg', 'ssr']), b = structuredClone(a);
    const total = CRUISE_S + STORM_S + 60;
    run(a, total, 1);
    const steps = [0.3, 7.7, 2.5, 13, 0.05, 31];
    for (let t = 0, i = 0; t < total - 1e-9; i++) {
      const d = Math.min(steps[i % steps.length], total - t);
      advance(b, d);
      t += d;
    }
    const ma = a.mission!, mb = b.mission!;
    expect(mb.phase).toBe(ma.phase);
    expect(mb.grade).toBe(ma.grade);
    expect(mb.safeModes).toBe(ma.safeModes);
    expect(mb.science).toBeCloseTo(ma.science, 0);
    expect(mb.science / ma.science).toBeCloseTo(1, 9);
    expect(mb.ratio).toBeCloseTo(ma.ratio, 9);
    expect(mb.hits.total).toBeGreaterThan(100);
    expect(mb.hits.total / ma.hits.total).toBeCloseTo(1, 9);
    expect(mb.hits.ecc / ma.hits.ecc).toBeCloseTo(1, 9);
    expect(mb.autoFixed + mb.cmdFixed).toBe(ma.autoFixed + ma.cmdFixed);
  });
});

/** Everything bought: the probe that made the storm look empty before the scripted strikes. */
function maxed(): GameState {
  const s = ready();
  s.research.done = [...s.research.done, 'r_auto_recovery'];
  for (let k = 0; k < 3; k++) for (const d of MISSION_UPGRADES) buyMissionUpgrade(s, d.id);
  expect(launch(s)).toBeNull();
  return s;
}

describe('a fully protected probe', () => {
  it('still meets the three strikes, and its automation clears them on board', () => {
    const s = maxed();
    run(s, CRUISE_S + STORM_S + 5);
    const m = s.mission!;
    expect(m.phase).toBe('done');
    const strikes = s.log.filter((l) => l.m?.k === 'mission' && l.m.key === 'strike').map((l) => (l.m as { v: number }).v);
    expect(strikes).toEqual(STRIKES.map((_, i) => i));
    // a processor hang is never scripted, so Zero Downtime stays reachable
    expect(STRIKES.every((x) => !x.events.includes('sefi'))).toBe(true);
    expect(m.autoFixed).toBeGreaterThanOrEqual(STRIKES.reduce((k, x) => k + x.events.length, 0));
    expect(m.cmdFixed).toBe(0);
    expect(m.integrity).toBeGreaterThan(90);
  });

  it('counts the hits each protection layer stopped', () => {
    const s = maxed();
    run(s, CRUISE_S + STORM_S + 5);
    const h = s.mission!.hits;
    expect(h.total).toBeGreaterThan(1000);
    expect(h.shield).toBeGreaterThan(0);
    expect(h.hard).toBeGreaterThan(0);
    expect(h.ecc).toBeGreaterThan(0);
    expect((h.shield + h.hard + h.ecc) / h.total).toBeGreaterThan(0.99);
    const sh = layerShares(flightEval(s).stats);
    expect(sh.shield + sh.hard + sh.ecc + sh.reach).toBeCloseTo(1, 12);
  });

  it('says when it overheats in the safe attitude, and when it cools down', () => {
    const s = maxed();
    run(s, CRUISE_S + STORM_S + 5);
    const keys = s.log.filter((l) => l.m?.k === 'mission' && (l.m.key === 'hot' || l.m.key === 'cool')).map((l) => (l.m as { key: string }).key);
    expect(keys.slice(0, 2)).toEqual(['hot', 'cool']);
  });

  it('a strike comes even without any hardening, and survives a save', () => {
    const s = launched();
    run(s, CRUISE_S + STRIKES[0].at + 0.5);
    expect(s.mission!.events.some((e) => e.id === STRIKES[0].events[0])).toBe(true);
    const r = deserialize(serialize(s));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.state.mission!.hits).toEqual(s.mission!.hits);
  });
});

describe('safe mode', () => {
  it('rewinds to the start of the failed storm phase with a weaker storm', () => {
    const s = launched();
    run(s, CRUISE_S + 300);
    const m = s.mission!;
    expect(m.phase).toBe('storm');
    const wave = m.wave;
    const checkpoint = { ...m.checkpoint };
    const before = m.safeModes;
    m.integrity = 1e-6;
    m.events = [{ id: 'deadlock', remaining: 20, age: 0 }];
    advance(s, 1);
    expect(m.phase).toBe('safe');
    expect(m.safeModes).toBe(before + 1);
    expect(missionBuyError(s, 'rtg')).toBe('frozen');
    run(s, SAFE_S + 0.5);
    expect(m.phase).toBe('storm');
    expect(m.stormT).toBeLessThan(WAVES[wave].start + 2);
    expect(m.integrity).toBeGreaterThan(90);
    expect(m.science).toBeGreaterThanOrEqual(checkpoint.science);
    expect(resumeFromSafe(s)).toBe(false);           // not in safe mode any more
  });

  it('a spare probe goes back to preparation and keeps the mission upgrades', () => {
    const s = launched(['rtg']);
    run(s, 10);
    expect(buildSpare(s)).toBe(true);
    const m = s.mission!;
    expect(m.phase).toBe('prep');
    expect(m.base).toBeNull();
    expect(m.levels.rtg).toBe(1);
    expect(m.levels.deep_space_link).toBe(1);
  });
});

describe('the end', () => {
  it('grades the science returned; every safe mode costs one step', () => {
    expect(gradeFor(0.95, 0)).toBe('S');
    expect(gradeFor(0.95, 1)).toBe('A');
    expect(gradeFor(0.8, 0)).toBe('A');
    expect(gradeFor(0.6, 0)).toBe('B');
    expect(gradeFor(0.4, 0)).toBe('C');
    expect(gradeFor(0.95, 7)).toBe('C');
  });

  it('rewards Flight Heritage and AP, which survive the next generation', () => {
    const s = launched(['rtg', 'ssr', 'latchup_protection', 'fdir']);
    const ap = s.prestige.points;
    run(s, CRUISE_S + STORM_S + 120);
    const m = s.mission!;
    if (m.phase === 'safe') { resumeFromSafe(s); run(s, STORM_S); }
    expect(m.phase).toBe('done');
    expect(m.grade).not.toBeNull();
    expect(s.prestige.perks.flight_heritage).toBe(1);
    expect(s.prestige.points).toBeGreaterThan(ap);
    const back = deserialize(serialize(s));
    expect(back.ok && back.state.mission?.grade).toBe(m.grade);
    prestige(s, Date.now());
    expect(s.mission).toBeNull();
    expect(s.prestige.perks.flight_heritage).toBe(1);
  });
});
