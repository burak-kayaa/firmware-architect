// Player actions: thin wrappers around the engine that add feedback (sound, toasts, log) and saving.

import { applyOffline, acknowledgeOffline } from '../core/game/advance.ts';
import {
  ClickLimiter, buy, buyPerk, click, fixEvent, preview, prestige, purchaseError, startResearch, type PurchaseError,
} from '../core/game/engine.ts';
import { clearSave, exportSave, importSave, saveToStorage, writeBackup, type KV, type SaveError } from '../core/game/save.ts';
import { addLog, newGame, type GameState, type Settings, type Speed } from '../core/game/state.ts';
import { UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { RESEARCH_BY_ID } from '../core/content/research.ts';
import { EVENT_BY_ID } from '../core/content/events.ts';
import { fmt, fmtDuration } from '../core/format.ts';
import type { AudioEngine } from '../audio/audio.ts';
import type { GameStore } from './store.ts';

export function purchaseErrorText(state: GameState, id: string, e: PurchaseError): string {
  const def = UPGRADE_BY_ID[id];
  switch (e) {
    case 'funds': return 'Not enough credits yet.';
    case 'research': return `Needs research: ${RESEARCH_BY_ID[def.research ?? '']?.name ?? 'unknown'}.`;
    case 'requirements': {
      const target = (state.levels[id] ?? 0) + 1;
      const reqs = [...(def.requires ?? []), ...(def.levelRequires?.[target] ?? [])]
        .filter((r) => (state.levels[r.id] ?? 0) < (r.level ?? 1))
        .map((r) => `${UPGRADE_BY_ID[r.id]?.name ?? r.id}${(r.level ?? 1) > 1 ? ` L${r.level}` : ''}`);
      return `Requires ${reqs.join(' and ')}.`;
    }
    case 'maxed': return 'Already at its highest level.';
    case 'hidden': return 'Replaced by newer hardware.';
    case 'unknown': return 'Unknown upgrade.';
    case 'blocked:flash': return 'The firmware would not fit in flash. Expand the flash first.';
    case 'blocked:sram': return 'Static data would use more than 85 % of the SRAM. Add RAM first.';
    case 'blocked:power': return 'Fixed loads would use more than 70 % of the power supply. Upgrade the supply first.';
    case 'blocked:thermal': return 'Fixed heat would use more than 70 % of the thermal budget. Improve cooling first.';
  }
}

export const SAVE_ERROR_TEXT: Record<SaveError, string> = {
  empty: 'There is no save to load.',
  syntax: 'This is not a Firmware Architect save string, or it was cut off while copying.',
  shape: 'The data is not a Firmware Architect save.',
  future: 'This save comes from a newer version of the game. Update the game to load it.',
  migration: 'This save is from an old version that can no longer be converted.',
};

export class Actions {
  private limiter = new ClickLimiter();
  /** Set by main: true while this tab holds the single-tab lock. */
  ownsSave: () => boolean = () => true;
  /** Set by main: called when a save attempt finds that another tab took over. */
  onLockLost: () => void = () => {};

  private readonly store: GameStore;
  private readonly kv: KV;
  private readonly audio: AudioEngine;

  constructor(store: GameStore, kv: KV, audio: AudioEngine) {
    this.store = store;
    this.kv = kv;
    this.audio = audio;
  }

  private get s(): GameState { return this.store.state; }

  save(): boolean {
    if (this.store.ui.lockedOut || this.store.ui.fatal) return false;
    if (!this.ownsSave()) { this.onLockLost(); return false; }
    return saveToStorage(this.kv, this.s, Date.now());
  }

  /** Install an upgrade. Purchases that lower income ask first (setting: confirmLoss). */
  install(id: string, confirmed = false): void {
    this.audio.unlock();
    const err = purchaseError(this.s, id);
    if (err) {
      this.audio.play('error');
      this.store.toast({ kind: 'warning', title: UPGRADE_BY_ID[id]?.name ?? id, text: purchaseErrorText(this.s, id, err) }, 3500);
      return;
    }
    const p = preview(this.s, id)!;
    if (!confirmed && this.s.settings.confirmLoss && p.delta < -1e-9 * Math.max(1, p.before.income)) {
      this.store.setUi({ modal: { kind: 'confirm-install', id } });
      return;
    }
    const r = buy(this.s, id);
    if (!r.ok) { this.audio.play('error'); return; }
    const def = UPGRADE_BY_ID[id];
    const lvl = this.s.levels[id];
    const name = def.levelNames ? `${def.name}: ${def.levelNames[lvl - 1] ?? `L${lvl}`}` : def.maxLevel > 1 ? `${def.name} L${lvl}` : def.name;
    addLog(this.s, 'install', `Installed ${name}`);
    this.audio.play(def.firmware ? 'installFw' : 'install');
    if (this.store.ui.modal?.kind === 'confirm-install') this.store.setUi({ modal: null });
    this.store.notify();
  }

  manualOp(): void {
    this.audio.unlock();
    if (!this.limiter.accept(performance.now())) return;
    click(this.s);
    this.audio.play('click');
    this.store.notify();
  }

  research(id: string): void {
    this.audio.unlock();
    const err = startResearch(this.s, id);
    if (err) {
      this.audio.play('error');
      const text = err === 'funds' ? 'Not enough credits yet.' : err === 'slots' ? 'All research slots are busy. An R&D Lab adds slots.' : 'Not available yet.';
      this.store.toast({ kind: 'warning', title: RESEARCH_BY_ID[id]?.name ?? id, text }, 3500);
      return;
    }
    this.audio.play('installFw');
    this.store.notify();
  }

  fix(id: string): void {
    this.audio.unlock();
    if (fixEvent(this.s, id)) {
      addLog(this.s, 'info', `${EVENT_BY_ID[id]?.name ?? id} fixed.`);
      this.audio.play('fix');
      this.store.notify();
    }
  }

  settings(patch: Partial<Settings>): void {
    this.s.settings = { ...this.s.settings, ...patch };
    this.audio.configure(this.s.settings);
    this.save();
    this.store.notify();
  }

  setSpeed(speed: Speed): void {
    if (speed === this.s.settings.speed) return;
    this.settings({ speed });
    addLog(this.s, 'info', `Game speed set to ×${speed}.`);
  }

  /** First screen: the player picks a speed and powers the board on. */
  start(speed: Speed): void {
    this.audio.unlock();
    this.s.settings = { ...this.s.settings, speed };
    this.s.started = true;
    this.s.time.lastSaved = Date.now();
    addLog(this.s, 'info', `Power on. Game speed ×${speed}.`);
    this.audio.configure(this.s.settings);
    this.audio.play('unlock');
    this.save();
    this.store.notify();
  }

  ackOffline(): void {
    acknowledgeOffline(this.s);
    this.save();
    this.store.notify();
  }

  /** Time away while the page stayed open (hidden tab, sleeping laptop). */
  away(fromWall: number, toWall: number): void {
    this.s.time.lastSaved = fromWall;
    const r = applyOffline(this.s, toWall);
    if (r && r.realSeconds >= 60) this.store.feedback?.skip();   // the offline report summarises it
    if (r && r.realSeconds < 60) {
      acknowledgeOffline(this.s);
      if (r.credits > 0) this.store.toast({ kind: 'info', title: `+${fmt(r.credits, this.s.settings.notation)} credits`, text: `while away for ${fmtDuration(r.realSeconds)}` }, 3000);
    }
    this.save();
    this.store.notify();
  }

  prestigeNow(): void {
    writeBackup(this.kv, this.s);           // the finished generation stays recoverable
    const gained = prestige(this.s, Date.now());
    if (gained > 0) {
      this.audio.play('era');
      this.store.setUi({ modal: { kind: 'generation' } });
      this.save();
    }
  }

  perk(id: string): void {
    if (buyPerk(this.s, id)) { this.audio.play('unlock'); this.save(); this.store.notify(); }
    else this.audio.play('error');
  }

  exportCode(): string {
    this.save();
    return exportSave(this.s);
  }

  importCode(text: string): string | null {
    const r = importSave(text);
    if (!r.ok) return r.detail && r.error === 'syntax' ? SAVE_ERROR_TEXT.syntax : SAVE_ERROR_TEXT[r.error];
    writeBackup(this.kv, this.s);           // the current game stays recoverable
    r.state.time.lastSaved = Date.now();    // an imported save does not earn offline progress
    r.state.pendingOffline = null;
    this.store.state = r.state;
    addLog(this.store.state, 'info', 'Save imported.');
    this.audio.configure(this.store.state.settings);
    this.save();
    this.store.setUi({ modal: null });
    this.store.toast({ kind: 'info', title: 'Save imported' });
    return null;
  }

  reset(): void {
    clearSave(this.kv);                     // main save and backup: a reset is final
    const settings = this.s.settings;
    this.store.state = newGame(Date.now(), (Math.random() * 2 ** 32) >>> 0);
    this.store.state.settings = settings;
    this.save();
    this.store.setUi({ modal: null });
  }
}
