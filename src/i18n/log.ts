// Log messages: the engine records what happened (LogMsg); the text is rendered in the current language,
// both when the entry is written (`text`, the fallback for old saves and unknown messages) and when shown.

import { addLog, type GameState, type LogEntry, type LogKind, type LogMsg } from '../core/game/state.ts';
import { CATALOGUE, UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { RESEARCH_BY_ID } from '../core/content/research.ts';
import { EVENT_BY_ID } from '../core/content/events.ts';
import { ACHIEVEMENT_BY_ID } from '../core/content/achievements.ts';
import { t } from './index.ts';

/** "Name: level name", "Name L3" or just "Name" for the level an upgrade has reached. */
export function upgradeLevelName(id: string, lvl: number): string {
  const def = UPGRADE_BY_ID[id];
  if (!def) return id;
  if (def.levelNames) return `${def.name}: ${def.levelNames[lvl - 1] ?? `L${lvl}`}`;
  return def.maxLevel > 1 ? `${def.name} L${lvl}` : def.name;
}

/** Render a message in the current language; null if it refers to content that no longer exists. */
export function renderLog(m: LogMsg): string | null {
  switch (m.k) {
    case 'install': return UPGRADE_BY_ID[m.id] ? t.log.install(upgradeLevelName(m.id, m.lvl)) : null;
    case 'autoBuy': return UPGRADE_BY_ID[m.id] ? t.log.autoBuy(upgradeLevelName(m.id, m.lvl)) : null;
    case 'fixed': return EVENT_BY_ID[m.id] ? t.log.fixed(EVENT_BY_ID[m.id].name) : null;
    case 'resolved': return EVENT_BY_ID[m.id] ? t.log.resolved(EVENT_BY_ID[m.id].name) : null;
    case 'autoFixed': return EVENT_BY_ID[m.id] ? t.log.autoFixed(EVENT_BY_ID[m.id].name) : null;
    case 'event': return EVENT_BY_ID[m.id] ? `${EVENT_BY_ID[m.id].name}: ${EVENT_BY_ID[m.id].desc}` : null;
    case 'autoResearch': return RESEARCH_BY_ID[m.id] ? t.log.autoResearch(RESEARCH_BY_ID[m.id].name) : null;
    case 'research': return RESEARCH_BY_ID[m.id] ? t.log.research(RESEARCH_BY_ID[m.id].name, researchUnlocks(m.id)) : null;
    case 'achievement': return ACHIEVEMENT_BY_ID[m.id] ? t.log.achievement(ACHIEVEMENT_BY_ID[m.id].name) : null;
    case 'discover': return t.log.discover[m.key] ?? null;
    case 'era': return t.log.era(m.era, t.eras[m.era] ?? '');
    case 'complete': return t.log.complete;
    case 'generation': return t.log.generation(m.gen, m.ap);
    case 'speed': return t.log.speed(m.speed);
    case 'powerOn': return t.log.powerOn(m.speed);
    case 'imported': return t.log.imported;
    case 'pause': return t.log.paused;
    case 'resume': return t.log.resumed;
    default: return null;
  }
}

export function researchUnlocks(id: string): string[] {
  return CATALOGUE.filter((d) => d.research === id).map((d) => d.name);
}

/** Text of a log entry in the current language. */
export function logText(e: LogEntry): string {
  if (e.m && typeof e.m === 'object') {
    try { return renderLog(e.m) ?? e.text; } catch { return e.text; }
  }
  return e.text;
}

/** Add a structured entry to the log. */
export function log(state: GameState, kind: LogKind, m: LogMsg): void {
  addLog(state, kind, renderLog(m) ?? m.k, m);
}
