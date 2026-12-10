// Hidden developer mode: the generated stages still fit the current content (regenerate with
// `npm run dev:stages` when this fails) and the helpers do what they say.

import { describe, expect, it } from 'vitest';
import { DEV_STAGES } from '../src/core/content/dev-stages.ts';
import { MAX_STARS, starTotal } from '../src/core/content/minigames.ts';
import { WAVES } from '../src/core/content/mission.ts';
import { RESEARCH, RESEARCH_BY_ID } from '../src/core/content/research.ts';
import { UPGRADE_BY_ID } from '../src/core/content/upgrades.ts';
import {
  DEV_TAPS, DEV_TAP_WINDOW_MS, TapCounter, devFinish, devLaunch, devPass, finishActiveResearch, finishEraResearch, grantIncome, grantPoints, stageState, warp,
} from '../src/core/game/dev.ts';
import { snapshotOf, statsOf } from '../src/core/game/engine.ts';
import { deserialize, serialize } from '../src/core/game/save.ts';
import { newGame } from '../src/core/game/state.ts';
import { maxLevelOf } from '../src/core/sim/model.ts';

const T0 = Date.UTC(2026, 0, 1);
const player = () => {
  const s = newGame(T0);
  s.started = true;
  s.settings.speed = 3;
  s.achievements = { hello_world: 3 };
  s.prestige = { generation: 2, points: 4, earned: 9, perks: {} };
  return s;
};

describe('developer stages', () => {
  it('cover every era and the finished system', () => {
    for (let era = 1; era <= 6; era++) {
      expect(DEV_STAGES.some((s) => s.era === era && s.kind === 'mid'), `era ${era}`).toBe(true);
      expect(DEV_STAGES.some((s) => s.era === era && s.kind === 'end'), `era ${era}`).toBe(true);
    }
    expect(DEV_STAGES.filter((s) => s.kind === 'complete')).toHaveLength(1);
    expect(new Set(DEV_STAGES.map((s) => s.id)).size).toBe(DEV_STAGES.length);
  });

  it('only name parts and research that exist, within their levels', () => {
    for (const st of DEV_STAGES) {
      const stats = statsOf(stageState(player(), st, T0));
      for (const [id, l] of Object.entries(st.levels)) {
        const def = UPGRADE_BY_ID[id];
        expect(def, `${st.id}: ${id}`).toBeDefined();
        expect(l, `${st.id}: ${id}`).toBeLessThanOrEqual(maxLevelOf(def, stats));
      }
      for (const id of st.research) expect(RESEARCH_BY_ID[id], `${st.id}: ${id}`).toBeDefined();
    }
  });

  it('load into the era they claim and survive a save round trip', () => {
    for (const st of DEV_STAGES) {
      const s = stageState(player(), st, T0);
      expect(snapshotOf(s).era, st.id).toBe(st.era);
      expect(statsOf(s)['sys.complete'] >= 1, st.id).toBe(st.kind === 'complete');
      const r = deserialize(serialize(s));
      expect(r.ok && r.repaired, st.id).toEqual([]);
    }
  });

  it("keep the player's settings, achievements and generations", () => {
    const st = DEV_STAGES.find((x) => x.id === 'e4-mid')!;
    const s = stageState(player(), st, T0);
    expect(s.settings.speed).toBe(3);
    expect(s.achievements).toEqual({ hello_world: 3 });
    expect(s.prestige.generation).toBe(2);
    expect(s.levels).toEqual(st.levels);
    expect(s.started).toBe(true);
    expect(s.discovered).toContain('power');
  });

  it('can start the final mission', () => {
    const done = DEV_STAGES.find((x) => x.kind === 'complete')!;
    expect(stageState(player(), done, T0, true).mission?.phase).toBe('prep');
    expect(stageState(player(), done, T0).mission).toBeNull();
  });
});

describe('passing the flight', () => {
  const flying = () => {
    const s = stageState(player(), DEV_STAGES.find((x) => x.kind === 'complete')!, T0, true);
    expect(devLaunch(s, false)).toBe(true);
    return s;
  };

  it('goes phase by phase to the end of the mission', () => {
    const s = flying();
    const seen: string[] = [];
    while (s.mission!.phase !== 'done' && seen.length < 20) {
      seen.push(s.mission!.phase === 'cruise' ? 'cruise' : WAVES[s.mission!.wave].id);
      expect(devPass(s, false)).toBe(true);
    }
    expect(seen).toEqual(['cruise', ...WAVES.map((w) => w.id)]);
    expect(s.mission!.grade).toBe('S');
    expect(devPass(s, false)).toBe(false);
  });

  it('with every star reaches S+, in safe mode it goes on from there', () => {
    const s = flying();
    for (let i = 0; i < 7; i++) devPass(s, true);
    expect(s.mission).toMatchObject({ phase: 'done', grade: 'S+' });
    expect(starTotal(s.mission!.stars)).toBe(MAX_STARS);

    const safe = flying();
    devPass(safe, false);
    devPass(safe, false);
    Object.assign(safe.mission!, { phase: 'safe', integrity: 0, safeModes: 1, t: 0 });
    devPass(safe, false);
    expect(safe.mission).toMatchObject({ phase: 'storm', wave: 2 });
  });

  it('finishes everything that is left at once, and nothing before the launch', () => {
    const s = flying();
    expect(devFinish(s)).toBe(true);
    expect(s.mission!.phase).toBe('done');
    const ground = stageState(player(), DEV_STAGES.find((x) => x.kind === 'complete')!, T0, true);
    expect(devFinish(ground)).toBe(false);
    expect(ground.mission!.phase).toBe('prep');
  });
});

describe('developer helpers', () => {
  const at = (id: string) => stageState(player(), DEV_STAGES.find((x) => x.id === id)!, T0);

  it('grant income, points and time', () => {
    const s = at('e3-mid');
    const income = snapshotOf(s).income;
    const before = s.credits;
    expect(grantIncome(s, 3600)).toBeCloseTo(income * 3600);
    expect(s.credits).toBeCloseTo(before + income * 3600);
    grantPoints(s, 10);
    expect(s.prestige.points).toBe(14);
    const t = s.stats.gameTime;
    expect(warp(s, 600)).toBeGreaterThan(0);
    expect(s.stats.gameTime).toBeCloseTo(t + 600);
  });

  it('finish research up to the era reached, never beyond', () => {
    const s = at('e3-start');
    s.research.active = [];
    const n = finishEraResearch(s);
    expect(n).toBeGreaterThan(0);
    const era = statsOf(s)['sys.era'];
    for (const id of s.research.done) expect(RESEARCH_BY_ID[id].era).toBeLessThanOrEqual(era);
    expect(finishEraResearch(s)).toBe(0);
    const open = RESEARCH.find((r) => !s.research.done.includes(r.id))!;
    s.research.active = [{ id: open.id, progress: 0 }];
    expect(finishActiveResearch(s)).toBe(1);
    expect(s.research.done).toContain(open.id);
  });

  it('unlock only on quick taps', () => {
    const c = new TapCounter();
    for (let i = 0; i < DEV_TAPS - 1; i++) expect(c.tap(i * 100)).toBe(false);
    expect(c.tap(DEV_TAPS * 100)).toBe(true);
    const slow = new TapCounter();
    for (let i = 0; i < DEV_TAPS * 2; i++) expect(slow.tap(i * DEV_TAP_WINDOW_MS)).toBe(false);
  });
});
