// Mission Control (docs/MISSION_CARRINGTON.md §14): the minigames of the final mission and what they mean for it.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COOL_PER_STAR, MAX_STARS, MINIS, S_PLUS_STARS, starAp, starTotal, starsFor, type MiniId } from '../src/core/content/minigames.ts';
import { CRUISE_S, INTEGRITY_MAX, STORM_S, WAVES } from '../src/core/content/mission.ts';
import { ACHIEVEMENTS } from '../src/core/content/achievements.ts';
import { advance, effectiveSpeed } from '../src/core/game/advance.ts';
import { abortMini, finishMini, miniContext, miniNow, miniPlayable, prepPicks, sendPreps, startMini } from '../src/core/game/control.ts';
import { devLaunch, devPhase } from '../src/core/game/dev.ts';
import { acceptMission, conditionsOf, flightEval, overheating, scienceRatio } from '../src/core/game/mission.ts';
import { deserialize, serialize } from '../src/core/game/save.ts';
import type { GameState } from '../src/core/game/state.ts';
import { createGame } from '../src/core/minigames/index.ts';
import { LESSON_STEPS, Lesson } from '../src/core/minigames/lesson.ts';
import { setLang, t } from '../src/i18n/index.ts';
import { CAPTIONS, DEPLOY_S, SOUNDS, UP_S } from '../src/render/launch.ts';
import { Sequence, coverage } from '../src/core/minigames/sequence.ts';
import { BARE, GAMES, MAXED, SKILLS, average, play, solve } from '../tools/balance/minigames.ts';

function flying(full = true): GameState {
  const r = deserialize(readFileSync(new URL('./fixtures/complete-save.json', import.meta.url), 'utf8'));
  if (!r.ok) throw new Error(r.error);
  acceptMission(r.state);
  expect(devLaunch(r.state, full)).toBe(true);
  return r.state;
}
const run = (s: GameState, seconds: number) => { for (let i = 0; i < seconds; i++) advance(s, 1); };
/** Near the end of the storm, with a given share of the science returned. */
function ending(ratio: number, stars: number): GameState {
  const s = flying();
  devPhase(s, WAVES.length - 1);
  const m = s.mission!;
  m.stormT = STORM_S - 1;
  m.baseline = 1e15;
  m.science = 1e15 * ratio;
  let left = stars;
  for (const d of MINIS) { const k = Math.min(3, left); m.stars[d.id] = k; left -= k; }
  return s;
}

describe('how to play', () => {
  /** One whole demonstration: the steps in order, the state just before it starts over, and the seconds it took. */
  function watch(l: Lesson) {
    const steps: number[] = [];
    let t = 0, game = l.game;
    for (; l.loops === 0 && t < 60; t += 1 / 60) {
      game = l.game;
      if (steps[steps.length - 1] !== l.step) steps.push(l.step);
      l.advance(1 / 60);
    }
    return { steps, game, t };
  }

  it('walks through every step of every game, then starts over', () => {
    for (const id of GAMES) for (const ctx of [BARE, MAXED]) {
      const { steps, t: s } = watch(new Lesson(id, ctx));
      expect(steps, id).toEqual(Array.from({ length: LESSON_STEPS }, (_, i) => i));
      expect(s, id).toBeGreaterThan(10);
      expect(s, id).toBeLessThan(25);
    }
  });

  it('shows the game played right', () => {
    for (const ctx of [BARE, MAXED]) {
      const end = (id: (typeof GAMES)[number]) => watch(new Lesson(id, ctx)).game as unknown as Record<string, number> & { roundOk: boolean[]; burnPoints: number[] };
      expect(end('ascent').burnPoints).toEqual([1, 1]);
      expect(end('ascent').roundOk).toEqual([true]);
      expect(end('bits')).toMatchObject({ fixed: 4, lost: 0, wrong: 0 });
      expect(end('rails')).toMatchObject({ caught: 2, burned: 0, falseCuts: 0 });
      expect(end('attitude').shutdowns).toBe(0);
      expect(end('attitude').linked).toBeGreaterThan(6);
      const cme = end('sequence');
      expect(cme.stopped).toBe(cme.total);
      expect(end('signal').locked).toBeGreaterThan(6);
    }
  });

  it('is explained in both languages', () => {
    const texts = (['en', 'tr'] as const).map((l) => {
      setLang(l);
      return GAMES.map((id) => t.mission.control.lessons[id]);
    });
    setLang('en');
    for (const all of texts) for (const x of all) {
      expect(x.steps).toHaveLength(LESSON_STEPS);
      for (const line of [x.goal, x.tip, ...x.steps]) expect(line.length).toBeGreaterThan(10);
    }
    expect(texts[0][0].goal).not.toBe(texts[1][0].goal);
  });
});

describe('the games', () => {
  it('do not depend on the frame rate', () => {
    for (const id of GAMES) {
      const a = createGame(id, 7, BARE), b = createGame(id, 7, BARE);
      for (let i = 0; i < 20 * 60; i++) a.advance(1 / 60);
      for (let i = 0; i < 20 * 144; i++) b.advance(1 / 144);
      expect(Math.abs(b.t - a.t), id).toBeLessThan(0.05);
      expect(b.score(), id).toBeCloseTo(a.score(), 1);
    }
  });

  it('end by themselves within the time the phase keeps free for them', () => {
    for (const id of GAMES) for (const ctx of [BARE, MAXED]) {
      const g = createGame(id, 3, ctx);
      for (let i = 0; i < 120 * 60 && !g.over; i++) g.advance(1 / 60);
      expect(g.over, id).toBe(true);
      expect(g.t + 3, id).toBeLessThanOrEqual(MINIS.find((d) => d.id === id)!.need);
      expect(starsFor(id, g.score()), `${id} untouched`).toBe(0);
    }
  });

  it('reward skill, on a bare and on a fully equipped probe', () => {
    for (const id of GAMES) for (const ctx of [BARE, MAXED]) {
      const novice = average(id, ctx, SKILLS.novice, 12).stars, expert = average(id, ctx, SKILLS.expert, 12).stars;
      expect(expert, id).toBeGreaterThanOrEqual(2.4);
      expect(expert, id).toBeGreaterThan(novice);
    }
  });

  it('play the same for the same seed', () => {
    for (const id of GAMES) expect(play(id, 42, BARE, SKILLS.average)).toBe(play(id, 42, BARE, SKILLS.average));
  });

  it('only pose programs that can be solved completely', () => {
    for (let seed = 1; seed <= 12; seed++) for (const ctx of [BARE, MAXED]) {
      for (const p of new Sequence(seed, ctx).puzzles) {
        const cov = coverage(solve(p.threats, p.slots, () => 1, 0));
        p.threats.forEach((row, c) => row.forEach((on, k) => { if (on) expect(cov[c][k]).toBe(true); }));
      }
    }
  });
});

describe('in the mission', () => {
  it('offers one task per phase, and none after its window has closed', () => {
    const s = flying();
    expect(miniPlayable(s)?.id).toBe('ascent');
    const seen: (MiniId | undefined)[] = [];
    for (let w = 0; w < WAVES.length; w++) { devPhase(s, w); seen.push(miniPlayable(s)?.id); }
    expect(seen).toEqual(['prep', 'bits', 'rails', 'attitude', 'sequence', 'signal']);
    s.mission!.stormT = WAVES[5].end - 5;
    expect(miniNow(s)).toBeNull();
  });

  it('keeps the best attempt, repairs a little, and never takes anything away', () => {
    const s = flying();
    devPhase(s, 1);
    const m = s.mission!;
    m.integrity = 60;
    expect(startMini(s, 'rails')).toBe(false);
    expect(startMini(s, 'bits')).toBe(true);
    expect(startMini(s, 'bits')).toBe(false);          // already running
    expect(finishMini(s, 0.7)).toBe(2);
    expect(m.integrity).toBe(68);
    expect(startMini(s, 'bits')).toBe(true);
    expect(finishMini(s, 0)).toBe(0);
    expect(m.stars.bits).toBe(2);
    expect(m.integrity).toBe(68);
    startMini(s, 'bits');
    expect(finishMini(s, 1)).toBe(3);
    expect(m.integrity).toBe(72);
    expect(miniPlayable(s)).toBeNull();
    expect(finishMini(s, 1)).toBeNull();
    m.integrity = INTEGRITY_MAX - 1;
    devPhase(s, 2); startMini(s, 'rails'); finishMini(s, 1);
    expect(m.integrity).toBe(INTEGRITY_MAX);
    expect(m.manual).toBe(0);                          // Autonomous Flight is about repairs
  });

  it('skipping or leaving a game changes nothing', () => {
    const a = flying(), b = flying();
    startMini(b, 'ascent'); abortMini(b);
    run(a, CRUISE_S + 90); run(b, CRUISE_S + 90);
    expect(b.mission!.science).toBe(a.mission!.science);
    expect(b.mission!.integrity).toBe(a.mission!.integrity);
    expect(scienceRatio(b.mission!)).toBe(scienceRatio(a.mission!));
  });

  it('plays the cruise at ×1 during a game only', () => {
    const s = flying();
    s.settings.speed = 10;
    expect(effectiveSpeed(s)).toBe(10);
    startMini(s, 'ascent');
    expect(effectiveSpeed(s)).toBe(1);
    abortMini(s);
    expect(effectiveSpeed(s)).toBe(10);
  });

  it('prepares three things, four with FDIR, and they ease the later games', () => {
    const bare = flying(false), full = flying();
    expect(prepPicks(bare)).toBe(3);
    expect(prepPicks(full)).toBe(4);
    expect(miniContext(bare)).toEqual(BARE);
    expect(miniContext(full)).toEqual(MAXED);
    devPhase(bare, 0);
    expect(sendPreps(bare, ['scrub'])).toBeNull();     // not started
    startMini(bare, 'prep');
    expect(sendPreps(bare, ['flush', 'scrub', 'limits', 'golden'])).toBe(3);
    expect(bare.mission!.prep).toHaveLength(3);
    expect(miniPlayable(bare)).toBeNull();
    expect(miniContext(bare).prep).toContain('scrub');
  });

  it('a well-flown safe attitude keeps the probe cool, so that even every upgrade at once can reach S+', () => {
    const s = flying();
    devPhase(s, 3);
    const m = s.mission!;
    const hot = flightEval(s).snap;
    expect(conditionsOf(m).ambientAdd).toBe(90);
    expect(overheating(hot)).toBe(true);
    startMini(s, 'attitude');
    expect(finishMini(s, 0)).toBe(0);
    expect(conditionsOf(m).ambientAdd).toBe(90);       // nothing gained, nothing lost
    startMini(s, 'attitude');
    expect(finishMini(s, 0.7)).toBe(2);
    expect(conditionsOf(m).ambientAdd).toBe(90 - 2 * COOL_PER_STAR);
    expect(overheating(flightEval(s).snap)).toBe(false);
    devPhase(s, 4);
    expect(conditionsOf(m).ambientAdd).toBe(0);        // only the phase the stars are from

    // a whole flight: without the stars the heat costs the S
    const flight = (stars: number) => {
      const f = flying();
      for (let i = 0; i < CRUISE_S + STORM_S + 60 && f.mission!.phase !== 'done'; i++) {
        if (f.mission!.phase === 'storm' && f.mission!.stormT >= 430) f.mission!.stars = { ascent: 3, prep: 3, bits: 3, rails: 3, attitude: stars, sequence: 3, signal: 3 };
        advance(f, 1);
      }
      return f.mission!.grade;
    };
    expect(flight(0)).toBe('A');
    expect(flight(2)).toBe('S+');
  });

  it('a safe mode takes the controls away but keeps the stars', () => {
    const s = flying(false);
    devPhase(s, 2);
    const m = s.mission!;
    m.stars = { ascent: 3 };
    startMini(s, 'rails');
    m.integrity = 1e-6;
    m.events = [{ id: 'deadlock', remaining: 20, age: 0 }];
    advance(s, 1);
    expect(m.phase).toBe('safe');
    expect(m.playing).toBeNull();
    expect(m.stars.ascent).toBe(3);
    expect(miniPlayable(s)).toBeNull();
  });

  it('survives a save, except for a running game', () => {
    const s = flying();
    s.mission!.stars = { ascent: 2 };
    s.mission!.prep = ['scrub', 'flush'];
    s.mission!.playing = 'ascent';
    const raw = JSON.parse(serialize(s));
    raw.mission.stars.bits = 99;
    raw.mission.stars.hack = 3;
    raw.mission.prep.push('nonsense');
    const r = deserialize(JSON.stringify(raw));
    if (!r.ok) throw new Error(r.error);
    expect(r.state.mission!.stars).toEqual({ ascent: 2, bits: 3 });
    expect(r.state.mission!.prep).toEqual(['scrub', 'flush']);
    expect(r.state.mission!.playing).toBeNull();
    delete raw.mission.stars; delete raw.mission.prep;       // saved before Mission Control existed
    const old = deserialize(JSON.stringify(raw));
    expect(old.ok && old.state.mission!.stars).toEqual({});
  });
});

describe('the launch sequence', () => {
  it('has its captions and sounds in order, inside its two parts', () => {
    for (const [part, end] of [['up', UP_S], ['deploy', DEPLOY_S]] as const) for (const list of [CAPTIONS[part], SOUNDS[part]]) {
      const at = list.map((x) => x.at);
      expect(at).toEqual([...at].sort((a, b) => a - b));
      expect(at[at.length - 1]).toBeLessThan(end);
    }
    for (const l of ['en', 'tr'] as const) {
      setLang(l);
      for (const c of [...CAPTIONS.up, ...CAPTIONS.deploy]) expect(t.mission.cinema.captions[c.id], c.id).toBeTruthy();
    }
    setLang('en');
  });
});

describe('the reward', () => {
  it('pays an AP for every three stars', () => {
    const pay = (stars: number) => { const s = ending(0.95, stars); const ap = s.prestige.points; run(s, 5); expect(s.mission!.phase).toBe('done'); return s.prestige.points - ap; };
    const none = pay(0);
    expect(pay(9) - none).toBe(3);
    expect(starAp(Object.fromEntries(MINIS.map((d) => [d.id, 3])))).toBe(7);
    expect(MAX_STARS).toBe(21);
  });

  it('turns a grade S with enough stars into S+, and only a grade S', () => {
    const grade = (ratio: number, stars: number) => { const s = ending(ratio, stars); run(s, 5); return s.mission!.grade; };
    expect(grade(0.95, S_PLUS_STARS - 1)).toBe('S');
    expect(grade(0.95, S_PLUS_STARS)).toBe('S+');
    expect(grade(0.75, 21)).toBe('A');
  });

  it('has achievements for it', () => {
    const got = (id: string, s: GameState) => ACHIEVEMENTS.find((a) => a.id === id)!.check(s, {} as never, {} as never);
    const s = ending(0.95, 21);
    expect(starTotal(s.mission!.stars)).toBe(21);
    expect(got('mission_control', s)).toBe(true);
    expect(got('flight_director', s)).toBe(true);
    s.mission!.stars.bits = 1;
    expect(got('flight_director', s)).toBe(false);
    expect(got('mission_control', s)).toBe(true);
    delete s.mission!.stars.bits;
    expect(got('mission_control', s)).toBe(false);
    s.mission!.stars = Object.fromEntries(MINIS.map((d) => [d.id, 3]));
    run(s, 5);
    expect(got('beyond_flawless', s)).toBe(true);
    expect(got('rad_hard', s)).toBe(true);
  });
});
