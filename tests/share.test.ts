// Share cards (src/share): what they say, in both languages and at every stage of the game.

import { afterEach, describe, expect, it } from 'vitest';
import { DEV_STAGES } from '../src/core/content/dev-stages.ts';
import { devFinish, devLaunch, devPass, stageState } from '../src/core/game/dev.ts';
import { newGame, type GameState } from '../src/core/game/state.ts';
import { setLang } from '../src/i18n/index.ts';
import { H, W } from '../src/render/layout.ts';
import { planCard } from '../src/share/draw.ts';
import {
  CARD_KINDS, FORMATS, HOME_URL, MAX_MARKS, availableCards, buildCard, gameUrl, shareText, type CardFormat,
} from '../src/share/model.ts';

const T0 = Date.UTC(2026, 0, 1);
const at = (id: string, mission = false): GameState => stageState(newGame(T0), DEV_STAGES.find((x) => x.id === id)!, T0, mission);
const flown = (): GameState => {
  const s = at(DEV_STAGES.find((x) => x.kind === 'complete')!.id, true);
  expect(devLaunch(s, true)).toBe(true);
  devPass(s, true);
  expect(devFinish(s)).toBe(true);
  return s;
};
afterEach(() => setLang('en'));

describe('share cards', () => {
  it('have something to say from the first minute to the end, in both languages', () => {
    for (const l of ['en', 'tr'] as const) {
      setLang(l);
      for (const s of [newGame(T0), ...DEV_STAGES.map((x) => at(x.id)), flown()]) {
        for (const kind of availableCards(s)) {
          const c = buildCard(s, kind);
          expect(c.title, kind).not.toBe('');
          for (const x of c.cells) expect(`${x.label}${x.value ?? ''}${x.sub ?? ''}`, kind).not.toMatch(/undefined|NaN/);
          if (kind !== 'plain' && kind !== 'upgrades') expect(c.cells.length, kind).toBeGreaterThan(0);
        }
        expect(shareText(s, HOME_URL)).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it('offer the mission only once the probe has flown', () => {
    const done = DEV_STAGES.find((x) => x.kind === 'complete')!.id;
    expect(availableCards(at(done))).not.toContain('mission');
    expect(availableCards(at(done, true))).not.toContain('mission');
    const s = flown();
    expect(availableCards(s)).toEqual(CARD_KINDS);
    expect(buildCard(s, 'mission')).toMatchObject({ scene: 'probe', grade: s.mission!.grade });
    expect(shareText(s, HOME_URL)).toContain('Carrington');
  });

  it('number the parts of the list on the board', () => {
    for (const st of DEV_STAGES) {
      const c = buildCard(at(st.id), 'parts');
      expect(c.marks.map((m) => m.num), st.id).toEqual(c.cells.map((x) => x.num));
      expect(c.cells.length, st.id).toBeGreaterThanOrEqual(3);
      expect(c.cells.length, st.id).toBeLessThanOrEqual(MAX_MARKS);
      expect(new Set(c.cells.map((x) => x.label)).size, st.id).toBe(c.cells.length);
      for (const m of c.marks) expect(m.box.x >= 0 && m.box.y >= 0 && m.box.x + m.box.w <= W && m.box.y + m.box.h <= H, st.id).toBe(true);
    }
  });

  it('keep every bar between empty and full', () => {
    for (const st of DEV_STAGES) for (const kind of ['usage', 'upgrades'] as const) {
      for (const c of buildCard(at(st.id), kind).cells) { expect(c.ratio!).toBeGreaterThanOrEqual(0); expect(c.ratio!).toBeLessThanOrEqual(1); }
    }
  });

  it('carry the name the player gave the system', () => {
    const s = at('e3-mid');
    const chip = buildCard(s, 'showcase').title;
    s.name = '';
    expect(buildCard(s, 'showcase').title).toBe(chip);
    s.name = 'My rover';
    expect(buildCard(s, 'showcase')).toMatchObject({ title: 'My rover', detail: expect.stringContaining(chip) });
    expect(shareText(s, HOME_URL).split('\n')[0]).toBe('My rover · Firmware Architect');
    expect(shareText(s, HOME_URL).split('\n').at(-1)).toBe(HOME_URL);
  });

  it('scale the board by a whole number and keep everything on the card', () => {
    for (const f of Object.keys(FORMATS) as CardFormat[]) for (const kind of CARD_KINDS) {
      const { w, h } = FORMATS[f];
      const p = planCard(kind, f);
      expect(Number.isInteger(p.scale)).toBe(true);
      expect(p.picture).toMatchObject({ w: W * p.scale, h: H * p.scale });
      for (const r of [p.picture, p.head, p.foot, p.info, p.strip]) if (r) expect(r.x >= 0 && r.y >= 0 && r.x + r.w <= w && r.y + r.h <= h, `${f} ${kind}`).toBe(true);
    }
  });

  it('link to where the game is played, never to a local address', () => {
    const loc = (u: string) => new URL(u);
    expect(gameUrl(loc('https://example.org/play/index.html'))).toBe('https://example.org/play/');
    for (const u of ['http://localhost:5173/', 'http://127.0.0.1:4000/', 'http://192.168.1.4/', 'file:///home/me/index.html']) expect(gameUrl(loc(u))).toBe(HOME_URL);
  });
});
