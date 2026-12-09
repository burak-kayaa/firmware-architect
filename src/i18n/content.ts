// Translates game content in place. Upgrade, research, event, achievement, perk and encyclopedia objects
// keep their English text in a backup the first time a language is applied, so switching back is exact.
// Patching the shared objects means every reader (store cards, logs, diagnostics, tooltips) follows the
// language without passing it around. Content without a translation keeps its English text.

import { CATALOGUE } from '../core/content/upgrades.ts';
import { RESEARCH } from '../core/content/research.ts';
import { EVENTS } from '../core/content/events.ts';
import { ACHIEVEMENTS, BOARD_COLORS } from '../core/content/achievements.ts';
import { PERKS } from '../core/content/prestige.ts';
import { ENCYCLOPEDIA } from '../core/content/encyclopedia.ts';
import type { Lang } from './index.ts';
import { TR_ACHIEVEMENTS, TR_BOARD_COLORS, TR_EVENTS, TR_PERKS, TR_RESEARCH, TR_UPGRADES } from './content-tr.ts';
import { TR_ENCYCLOPEDIA } from './ency-tr.ts';
import { MISSION_UPGRADES, STORM_EVENTS } from '../core/content/mission.ts';
import { TR_MISSION_UPGRADES, TR_STORM_EVENTS } from './mission-tr.ts';

type Obj = Record<string, unknown>;
const originals = new WeakMap<object, Obj>();

function patch(target: object, keys: string[], text: Obj | undefined): void {
  const t = target as Obj;
  let orig = originals.get(target);
  if (!orig) {
    orig = {};
    for (const k of keys) orig[k] = t[k];
    originals.set(target, orig);
  }
  for (const k of keys) t[k] = orig[k];
  if (!text) return;
  for (const k of keys) if (text[k] !== undefined) t[k] = text[k];
}

export function applyContentLanguage(lang: Lang): void {
  const tr = lang === 'tr';
  const pick = <T,>(table: Record<string, T>, id: string) => (tr ? (table[id] as Obj | undefined) : undefined);
  for (const u of CATALOGUE) patch(u, ['name', 'desc', 'tradeoff', 'levelNames'], pick(TR_UPGRADES, u.id));
  for (const r of RESEARCH) patch(r, ['name', 'desc'], pick(TR_RESEARCH, r.id));
  for (const e of EVENTS) patch(e, ['name', 'fix', 'prevention', 'desc'], pick(TR_EVENTS, e.id));
  for (const u of MISSION_UPGRADES) patch(u, ['name', 'desc', 'tradeoff', 'levelNames'], pick(TR_MISSION_UPGRADES, u.id));
  for (const e of STORM_EVENTS) patch(e, ['name', 'fix', 'prevention', 'desc'], pick(TR_STORM_EVENTS, e.id));
  for (const a of ACHIEVEMENTS) patch(a, ['name', 'desc'], pick(TR_ACHIEVEMENTS, a.id));
  for (const p of PERKS) patch(p, ['name', 'desc'], pick(TR_PERKS, p.id));
  for (const e of ENCYCLOPEDIA) patch(e, ['title', 'short', 'body', 'inGame'], pick(TR_ENCYCLOPEDIA, e.id));
  for (const c of BOARD_COLORS) patch(c, ['name'], tr && TR_BOARD_COLORS[c.id] ? { name: TR_BOARD_COLORS[c.id] } : undefined);
}
