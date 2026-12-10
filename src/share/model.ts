// What a share card says: pure functions of the game state, in the current language. src/share/draw.ts paints it,
// src/ui/Share.tsx is the dialog. Nothing leaves the device unless the player sends the picture somewhere.

import { ACHIEVEMENTS } from '../core/content/achievements.ts';
import { MAX_STARS, starTotal } from '../core/content/minigames.ts';
import { INTEGRITY_MAX } from '../core/content/mission.ts';
import { CATALOGUE } from '../core/content/upgrades.ts';
import { fmtDuration, fmtPct, fmtTemp } from '../core/format.ts';
import { resourceRows, RESOURCE_NAMES, type Status } from '../core/game/diagnostics.ts';
import { snapshotOf, statsOf } from '../core/game/engine.ts';
import { launched, scienceRatio, stoppedShare } from '../core/game/mission.ts';
import type { GameState } from '../core/game/state.ts';
import { upgradeLevelName } from '../i18n/log.ts';
import { t } from '../i18n/index.ts';
import { buildLayout, hoverBox, type Layout, type Part, type Rect } from '../render/layout.ts';
import { clock, n, platformLine, rate } from '../ui/helpers.ts';
import { CATEGORY_COLOR, CATEGORY_ICON, RESOURCE_ICON, type IconName } from '../ui/icons.tsx';
import { partInfo } from '../ui/partInfo.ts';

export type CardKind = 'showcase' | 'parts' | 'usage' | 'upgrades' | 'journey' | 'mission' | 'plain';
export const CARD_KINDS: CardKind[] = ['showcase', 'parts', 'usage', 'upgrades', 'journey', 'mission', 'plain'];
export type CardFormat = 'wide' | 'portrait' | 'story';
export const FORMATS: Record<CardFormat, { w: number; h: number }> = {
  wide: { w: 1600, h: 900 }, portrait: { w: 1080, h: 1350 }, story: { w: 1080, h: 1920 },
};
export const NAME_MAX = 28;
export const MAX_MARKS = 8;

export interface Cell {
  label: string;
  value?: string;
  sub?: string;
  ratio?: number;           // a bar, 0..1
  tone?: Status;
  color?: string;           // of the icon and the bar; the tone's if absent
  icon?: IconName;
  num?: number;             // the marker on the board this row describes
}
export interface Card {
  kind: CardKind;
  scene: 'board' | 'probe';
  title: string;
  detail: string;
  heading: string;
  style: 'rows' | 'stats';
  cells: Cell[];
  marks: { num: number; box: Rect }[];                           // in board pixels
  eras: { label: string; at: string | null }[];
  grade: string | null;
  footer: string;
}

/** The cards this game can show: the mission's only once the probe has flown. */
export const availableCards = (state: GameState): CardKind[] => CARD_KINDS.filter((k) => k !== 'mission' || launched(state.mission));

export const cleanName = (name: string): string => name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);

export function buildCard(state: GameState, kind: CardKind, name = ''): Card {
  const snap = snapshotOf(state);
  const stats = statsOf(state);
  const p = platformLine(state, snap, stats);
  const own = cleanName(name);
  const gen = state.prestige.generation;
  const card: Card = {
    kind, scene: kind === 'mission' ? 'probe' : 'board',
    title: own || p.chip,
    detail: own ? `${p.chip}: ${p.detail}` : p.detail,
    heading: '', style: 'rows', cells: [], marks: [], eras: [], grade: null,
    footer: `${t.top.era(snap.era)}${gen > 1 ? t.top.generation(gen) : ''} · ${fmtDuration(state.stats.gameTime)}`,
  };
  switch (kind) {
    case 'showcase': return { ...card, style: 'stats', ...showcase(state) };
    case 'parts': return { ...card, ...parts(state) };
    case 'usage': return { ...card, ...usage(state) };
    case 'upgrades': return { ...card, ...upgrades(state) };
    case 'journey': return { ...card, style: 'stats', ...journey(state) };
    case 'mission': return { ...card, style: 'stats', ...mission(state) };
    case 'plain': return card;
  }
}

const installed = (state: GameState) => CATALOGUE.filter((d) => (state.levels[d.id] ?? 0) > 0);

function showcase(state: GameState): Partial<Card> {
  const C = t.share.cells;
  const snap = snapshotOf(state);
  return {
    heading: t.eras[snap.era],
    cells: [
      { label: C.income, value: rate(state, snap.income) },
      { label: C.efficiency, value: fmtPct(snap.efficiency) },
      { label: C.ops, value: n(state, state.allTimeOps) },
      { label: C.upgrades, value: String(installed(state).length) },
    ],
  };
}

const WORSE: Status[] = ['ok', 'warn', 'next', 'bad'];

/** The parts worth pointing at, the processor first: at most one for every role. */
function keyParts(l: Layout): Part[] {
  const id = (...ids: string[]) => ids.map((x) => l.byId.get(x)).find((x) => x !== undefined) ?? null;
  const list = [
    l.core, l.accel, l.membw ?? l.memory, l.link, l.power,
    id('radiator', 'sensor-hub', 'adc') ?? l.parts.find((x) => x.kind === 'sensor') ?? null,
    id('emmc', 'flash'), l.nodes[0] ?? null, l.telemetry, id('backup-mcu', 'watchdog'), l.memory,
    l.parts.find((x) => x.kind === 'sensor') ?? null, id('crystal'),
  ];
  return [...new Set(list.filter((x): x is Part => x !== null))];
}

function parts(state: GameState): Partial<Card> {
  const snap = snapshotOf(state);
  const stats = statsOf(state);
  const l = buildLayout({ levels: state.levels, stats, snap });
  const cells: Cell[] = [], marks: Card['marks'] = [];
  for (const p of keyParts(l)) {
    if (cells.length >= MAX_MARKS) break;
    if (p.id === 'crystal' && cells.length >= 5) continue;            // only a nearly empty board needs it
    const info = partInfo(state, l, p, snap, stats);
    if (!info || cells.some((c) => c.label === info.title)) continue;
    const num = cells.length + 1;
    const tones = info.rows.map((r) => WORSE.indexOf(r.tone as Status));
    const worst = Math.max(info.bottleneck ? 3 : -1, ...tones);
    cells.push({
      num, label: info.title, tone: worst >= 0 ? WORSE[worst] : undefined,
      sub: info.rows.length ? info.rows.slice(0, 2).map((r) => `${r.label} ${r.value}`).join(' · ') : info.source,
    });
    marks.push({ num, box: hoverBox(l, p) });
  }
  return { heading: t.share.headings.parts, cells, marks };
}

function usage(state: GameState): Partial<Card> {
  const snap = snapshotOf(state);
  const cells = resourceRows(state).map((r): Cell => ({
    icon: RESOURCE_ICON[r.key], label: r.name, tone: r.status, ratio: Math.max(0, Math.min(1, r.ratio)), sub: r.note,
    value: r.kind === 'temp' ? fmtTemp(snap.tempC) : r.kind === 'pct' ? fmtPct(r.ratio, 1) : fmtPct(r.ratio),
  }));
  const H = t.share.headings;
  return { heading: `${snap.binding ? t.diag.title(RESOURCE_NAMES[snap.binding]) : H.noBottleneck} · ${H.efficiency(fmtPct(snap.efficiency))}`, cells };
}

function upgrades(state: GameState): Partial<Card> {
  const own = installed(state);
  const cells: Cell[] = [];
  for (const cat of Object.keys(t.categories) as (keyof typeof t.categories)[]) {
    const mine = own.filter((d) => d.category === cat);
    if (!mine.length) continue;
    const all = CATALOGUE.filter((d) => d.category === cat).length;
    // the newest ones say the most about the system
    const newest = [...mine].sort((a, b) => b.era - a.era).slice(0, 2);
    cells.push({
      icon: CATEGORY_ICON[cat], color: CATEGORY_COLOR[cat], label: t.categories[cat], value: `${mine.length}/${all}`, ratio: mine.length / all,
      sub: newest.map((d) => upgradeLevelName(d.id, state.levels[d.id])).join(', '),
    });
  }
  const levels = own.reduce((a, d) => a + state.levels[d.id], 0);
  return { heading: t.share.headings.upgrades(own.length, levels, state.research.done.length), cells };
}

function journey(state: GameState): Partial<Card> {
  const C = t.share.cells;
  const st = state.stats;
  return {
    heading: t.share.headings.journey,
    eras: [1, 2, 3, 4, 5, 6].map((e) => ({ label: t.top.era(e), at: st.eraReachedAt[String(e)] === undefined ? null : e === 1 ? t.gen.start : clock(st.eraReachedAt[String(e)]) })),
    cells: [
      { label: C.time, value: fmtDuration(st.gameTime) },
      { label: C.ops, value: n(state, state.allTimeOps) },
      { label: C.bottlenecks, value: String(st.bottlenecksSolved) },
      { label: C.events, value: String(st.eventsTotal) },
      { label: C.research, value: String(state.research.done.length) },
      { label: C.achievements, value: `${Object.keys(state.achievements).length}/${ACHIEVEMENTS.length}` },
    ],
  };
}

function mission(state: GameState): Partial<Card> {
  const m = state.mission;
  if (!m) return {};
  const C = t.share.cells;
  return {
    heading: m.grade ? t.mission.gradeText[m.grade] : t.mission.phase[m.phase],
    grade: m.grade,
    cells: [
      { label: C.science, value: fmtPct(m.phase === 'done' ? m.ratio : scienceRatio(m)) },
      { label: C.stars, value: `${starTotal(m.stars)}/${MAX_STARS}` },
      { label: C.integrity, value: fmtPct(m.integrity / INTEGRITY_MAX) },
      { label: C.hits, value: fmtPct(stoppedShare(m.hits)) },
      { label: C.safeModes, value: String(m.safeModes) },
      { label: C.commands, value: String(m.manual) },
    ],
  };
}

/** The card in words, for a message. */
export function shareText(state: GameState, name: string, url: string): string {
  const S = t.share.text;
  const snap = snapshotOf(state);
  const p = platformLine(state, snap, statsOf(state));
  const own = cleanName(name);
  const up = installed(state);
  const m = state.mission;
  return [
    own ? `${own} · Firmware Architect` : 'Firmware Architect',
    `${p.chip}: ${p.detail}`,
    S.era(`${t.top.era(snap.era)}, ${t.eras[snap.era]}`),
    S.income(rate(state, snap.income), fmtPct(snap.efficiency)),
    S.upgrades(up.length, up.reduce((a, d) => a + state.levels[d.id], 0), state.research.done.length),
    snap.binding ? t.diag.title(RESOURCE_NAMES[snap.binding]) : t.share.headings.noBottleneck,
    ...(m?.grade ? [S.mission(m.grade, starTotal(m.stars), MAX_STARS)] : []),
    url,
  ].join('\n');
}

export const HOME_URL = 'https://burak-kayaa.github.io/firmware-architect/';
/** Where a friend can play: this page if it is on the web, the public address otherwise. */
export function gameUrl(loc: { protocol: string; hostname: string; origin: string; pathname: string }): string {
  const local = !/^https?:$/.test(loc.protocol) || /^(localhost|\[::1\]|(127|10|192\.168)\..*)$/.test(loc.hostname);
  return local ? HOME_URL : `${loc.origin}${loc.pathname.replace(/index\.html$/, '')}`;
}
