import { afterEach, describe, expect, it } from 'vitest';
import { CATALOGUE, UPGRADE_BY_ID } from '../src/core/content/upgrades.ts';
import { RESEARCH } from '../src/core/content/research.ts';
import { EVENTS } from '../src/core/content/events.ts';
import { ACHIEVEMENTS, BOARD_COLORS } from '../src/core/content/achievements.ts';
import { PERKS } from '../src/core/content/prestige.ts';
import { ENCYCLOPEDIA } from '../src/core/content/encyclopedia.ts';
import { newGame, type LogMsg } from '../src/core/game/state.ts';
import { fmtDeltaPct, fmtDuration, fmtPct } from '../src/core/format.ts';
import { detectLang, setLang, t } from '../src/i18n/index.ts';
import { applyContentLanguage } from '../src/i18n/content.ts';
import { TR_ACHIEVEMENTS, TR_BOARD_COLORS, TR_EVENTS, TR_PERKS, TR_RESEARCH, TR_UPGRADES } from '../src/i18n/content-tr.ts';
import { TR_ENCYCLOPEDIA } from '../src/i18n/ency-tr.ts';
import { log, logText, renderLog } from '../src/i18n/log.ts';

function use(l: 'en' | 'tr') {
  setLang(l);
  applyContentLanguage(l);
}

afterEach(() => use('en'));

describe('Turkish content', () => {
  it('translates every content item', () => {
    for (const u of CATALOGUE) expect(TR_UPGRADES[u.id], u.id).toBeDefined();
    for (const r of RESEARCH) expect(TR_RESEARCH[r.id], r.id).toBeDefined();
    for (const e of EVENTS) expect(TR_EVENTS[e.id], e.id).toBeDefined();
    for (const a of ACHIEVEMENTS) expect(TR_ACHIEVEMENTS[a.id], a.id).toBeDefined();
    for (const p of PERKS) expect(TR_PERKS[p.id], p.id).toBeDefined();
    for (const e of ENCYCLOPEDIA) expect(TR_ENCYCLOPEDIA[e.id], e.id).toBeDefined();
    for (const c of BOARD_COLORS) expect(TR_BOARD_COLORS[c.id], c.id).toBeDefined();
  });

  it('has no translations for content that does not exist', () => {
    const ids = new Set(CATALOGUE.map((u) => u.id));
    for (const id of Object.keys(TR_UPGRADES)) expect(ids.has(id), id).toBe(true);
    const eids = new Set(ENCYCLOPEDIA.map((e) => e.id));
    for (const id of Object.keys(TR_ENCYCLOPEDIA)) expect(eids.has(id), id).toBe(true);
  });

  it('keeps level names aligned with the levels', () => {
    for (const u of CATALOGUE) {
      const tr = TR_UPGRADES[u.id]?.levelNames;
      if (tr) expect(tr.length, u.id).toBe(u.levelNames?.length);
      if (TR_UPGRADES[u.id]?.tradeoff) expect(u.tradeoff, `${u.id} tradeoff only in Turkish`).toBeDefined();
    }
  });

  it('switches content in place and restores English exactly', () => {
    const before = JSON.stringify(CATALOGUE.map((u) => [u.name, u.desc, u.tradeoff, u.levelNames]));
    use('tr');
    expect(UPGRADE_BY_ID.sensor_expansion.name).toBe('Sensör Genişletme');
    expect(UPGRADE_BY_ID.sampling_rate.levelNames?.[0]).toBe('15 Hz');   // numeric level names stay
    expect(ENCYCLOPEDIA[0].title).toBe('Darboğaz');
    use('en');
    expect(JSON.stringify(CATALOGUE.map((u) => [u.name, u.desc, u.tradeoff, u.levelNames]))).toBe(before);
  });
});

describe('interface language', () => {
  it('detects the preferred language', () => {
    expect(detectLang(['tr-TR', 'en'])).toBe('tr');
    expect(detectLang(['de-DE', 'en-US'])).toBe('en');
    expect(detectLang([])).toBe('en');
  });

  it('formats percentages and durations per language', () => {
    expect(fmtPct(0.5)).toBe('50%');
    expect(fmtDuration(185)).toBe('3m 05s');
    use('tr');
    expect(fmtPct(0.5)).toBe('%50');
    expect(fmtDeltaPct(100, 97)).toBe('-%3');
    expect(fmtDuration(185)).toBe('3dk 05sn');
  });
});

describe('structured log', () => {
  const msgs: LogMsg[] = [
    { k: 'install', id: 'sampling_rate', lvl: 2 }, { k: 'autoBuy', id: 'sensor_expansion', lvl: 3 },
    { k: 'fixed', id: 'deadlock' }, { k: 'resolved', id: 'deadlock' }, { k: 'autoFixed', id: 'deadlock' },
    { k: 'event', id: 'memory_leak' }, { k: 'autoResearch', id: 'r_rtos' }, { k: 'research', id: 'r_rtos' },
    { k: 'achievement', id: 'hello_world' }, { k: 'discover', key: 'memory' }, { k: 'era', era: 3 },
    { k: 'complete' }, { k: 'generation', gen: 2, ap: 5 }, { k: 'speed', speed: 3 }, { k: 'powerOn', speed: 1 },
    { k: 'imported' },
  ];

  it('renders every message in both languages', () => {
    for (const m of msgs) expect(renderLog(m), m.k).toBeTruthy();
    use('tr');
    for (const m of msgs) expect(renderLog(m), m.k).toBeTruthy();
  });

  it('keeps the English text the old engine wrote', () => {
    expect(renderLog({ k: 'install', id: 'sampling_rate', lvl: 2 })).toBe('Installed Sampling Rate Upgrade: 20 Hz');
    expect(renderLog({ k: 'event', id: 'memory_leak' })).toMatch(/^Memory Leak: /);
    expect(renderLog({ k: 'era', era: 2 })).toBe('Era 2: Advanced Microcontroller');
  });

  it('re-renders stored entries in the current language and falls back to text', () => {
    const s = newGame(0);
    log(s, 'install', { k: 'install', id: 'sensor_expansion', lvl: 1 });
    use('tr');
    expect(logText(s.log[0])).toBe('Kuruldu: Sensör Genişletme L1');
    expect(logText({ n: 1, t: 0, kind: 'info', text: 'old entry' })).toBe('old entry');
    expect(logText({ n: 1, t: 0, kind: 'info', text: 'gone', m: { k: 'install', id: 'no_such', lvl: 1 } })).toBe('gone');
    expect(t.langName).toBe('Türkçe');
  });
});
