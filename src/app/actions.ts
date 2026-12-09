// Player actions: thin wrappers around the engine that add feedback (sound, toasts, log) and saving.

import { applyOffline, acknowledgeOffline } from '../core/game/advance.ts';
import {
  ClickLimiter, buy, buyPerk, click, fixEvent, preview, prestige, purchaseError, startResearch, type PurchaseError,
} from '../core/game/engine.ts';
import { clearSave, deserialize, exportSave, importSave, saveToStorage, serialize, writeBackup, type KV, type SaveError } from '../core/game/save.ts';
import { newGame, type GameState, type Settings, type Speed } from '../core/game/state.ts';
import { UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { RESEARCH_BY_ID } from '../core/content/research.ts';
import { fmt, fmtDuration } from '../core/format.ts';
import type { AudioEngine } from '../audio/audio.ts';
import type { GameStore } from './store.ts';
import { t, type Lang } from '../i18n/index.ts';
import { log } from '../i18n/log.ts';
import { applyLanguage, saveLanguage } from './language.ts';
import {
  acceptMission, buildSpare, buyMissionUpgrade, flightLevels, launch, resumeFromSafe, sendFix, setConfig, type MissionBuyError,
} from '../core/game/mission.ts';
import { MISSION_UPGRADE_BY_ID } from '../core/content/mission.ts';
import {
  DEV_KEEP_KEY, DEV_KEY, TapCounter, finishActiveResearch, finishEraResearch, grantIncome, grantPoints, stageState, warp,
} from '../core/game/dev.ts';
import { DEV_STAGES } from '../core/content/dev-stages.ts';

export function missionBuyErrorText(state: GameState, id: string, e: MissionBuyError): string {
  const def = MISSION_UPGRADE_BY_ID[id];
  const E = t.mission.errors;
  switch (e) {
    case 'research': return E.research(RESEARCH_BY_ID[def?.research ?? '']?.name ?? t.errors.unknownResearch);
    case 'requirements': {
      const L = flightLevels(state);
      const reqs = (def?.requires ?? []).filter((r) => (L[r.id] ?? 0) < (r.level ?? 1))
        .map((r) => `${MISSION_UPGRADE_BY_ID[r.id]?.name ?? UPGRADE_BY_ID[r.id]?.name ?? r.id}${(r.level ?? 1) > 1 ? ` L${r.level}` : ''}`);
      return reqs.length ? t.errors.requires(reqs) : E.requirements;
    }
    default: return E[e] as string;
  }
}

export function purchaseErrorText(state: GameState, id: string, e: PurchaseError): string {
  const def = UPGRADE_BY_ID[id];
  const E = t.errors;
  switch (e) {
    case 'funds': return E.funds;
    case 'research': return E.research(RESEARCH_BY_ID[def.research ?? '']?.name ?? E.unknownResearch);
    case 'requirements': {
      const target = (state.levels[id] ?? 0) + 1;
      const reqs = [...(def.requires ?? []), ...(def.levelRequires?.[target] ?? [])]
        .filter((r) => (state.levels[r.id] ?? 0) < (r.level ?? 1))
        .map((r) => `${UPGRADE_BY_ID[r.id]?.name ?? r.id}${(r.level ?? 1) > 1 ? ` L${r.level}` : ''}`);
      return E.requires(reqs);
    }
    case 'maxed': return E.maxed;
    case 'hidden': return E.hidden;
    case 'unknown': return E.unknown;
    case 'blocked:flash': return E.flash;
    case 'blocked:sram': return E.sram;
    case 'blocked:power': return E.power;
    case 'blocked:thermal': return E.thermal;
  }
}

export const PEEK_KEY = 'firmware-architect/peek';

export const saveErrorText = (e: SaveError): string => t.saveErrors[e];

export class Actions {
  private limiter = new ClickLimiter();
  private devTaps = new TapCounter();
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
    log(this.s, 'install', { k: 'install', id, lvl });
    this.audio.play(def.firmware ? 'installFw' : 'install');
    const lastInstall = { id, lvl, at: performance.now() };
    this.store.setUi(this.store.ui.modal?.kind === 'confirm-install' ? { modal: null, lastInstall } : { lastInstall });
  }

  /** Switch the interface and content language; stored per browser, not in the save. */
  setLanguage(l: Lang): void {
    applyLanguage(l);
    saveLanguage(this.kv, l);
    this.store.notify();
  }

  /** Narrow screens: keep the board visible above the store (device preference). */
  setPeekPinned(on: boolean): void {
    try { this.kv.setItem(PEEK_KEY, on ? '1' : '0'); } catch { /* ignore */ }
    this.store.setUi({ peekPinned: on });
  }

  manualOp(): void {
    this.audio.unlock();
    if (this.s.settings.paused || !this.limiter.accept(performance.now())) return;
    click(this.s);
    this.audio.play('click');
    this.store.notify();
  }

  research(id: string): void {
    this.audio.unlock();
    const err = startResearch(this.s, id);
    if (err) {
      this.audio.play('error');
      const text = err === 'funds' ? t.errors.funds : err === 'slots' ? t.errors.slots : t.errors.notAvailable;
      this.store.toast({ kind: 'warning', title: RESEARCH_BY_ID[id]?.name ?? id, text }, 3500);
      return;
    }
    this.audio.play('installFw');
    this.store.notify();
  }

  fix(id: string): void {
    this.audio.unlock();
    if (fixEvent(this.s, id)) {
      log(this.s, 'info', { k: 'fixed', id });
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

  /** Picking a speed also resumes a paused game. */
  setSpeed(speed: Speed): void {
    if (this.s.settings.paused) this.setPaused(false);
    if (speed === this.s.settings.speed) return;
    this.settings({ speed });
    log(this.s, 'info', { k: 'speed', speed });
  }

  /** Freeze or resume game time. Upgrades and research can still be bought while paused. */
  setPaused(paused: boolean): void {
    if (paused === this.s.settings.paused || !this.s.started) return;
    this.audio.unlock();
    log(this.s, 'info', { k: paused ? 'pause' : 'resume' });
    this.settings({ paused });
    this.audio.play('click');
  }

  togglePause(): void { this.setPaused(!this.s.settings.paused); }

  /** First screen: the player picks a speed and powers the board on. */
  start(speed: Speed): void {
    this.audio.unlock();
    this.s.settings = { ...this.s.settings, speed, paused: false };
    this.s.started = true;
    this.s.time.lastSaved = Date.now();
    log(this.s, 'info', { k: 'powerOn', speed });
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
      if (r.credits > 0) this.store.toast({ kind: 'info', title: t.toast.away(fmt(r.credits, this.s.settings.notation)), text: t.toast.awayText(fmtDuration(r.realSeconds)) }, 3000);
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

  // ---- final mission ----
  acceptMission(): void {
    this.audio.unlock();
    if (acceptMission(this.s)) {
      this.audio.play('era');
      this.store.setUi({ storeTab: 'mission' });
      this.save();
    }
  }

  setFlightConfig(id: string, level: number): void {
    if (setConfig(this.s, id, level)) { this.audio.play('click'); this.store.notify(); }
  }

  missionUpgrade(id: string): void {
    this.audio.unlock();
    const err = buyMissionUpgrade(this.s, id);
    if (err) {
      this.audio.play('error');
      this.store.toast({ kind: 'warning', title: MISSION_UPGRADE_BY_ID[id]?.name ?? id, text: missionBuyErrorText(this.s, id, err) }, 3500);
      return;
    }
    const m = this.s.mission!;
    if (m.phase === 'prep' || m.phase === 'safe') log(this.s, 'install', { k: 'ota', ev: 'applied', id });
    this.audio.play(MISSION_UPGRADE_BY_ID[id]?.firmware ? 'installFw' : 'install');
    this.save();
    this.store.notify();
  }

  /** Launch: asks first, because the hardware is frozen afterwards. */
  launch(confirmed = false): void {
    this.audio.unlock();
    if (!confirmed) { this.store.setUi({ modal: { kind: 'confirm-launch' } }); return; }
    if (launch(this.s) === null) {
      this.audio.play('era');
      this.store.setUi({ modal: null, benchView: 'probe', mobileTab: 'board' });
      this.save();
    } else {
      this.audio.play('error');
      this.store.setUi({ modal: null });
    }
  }

  sendFix(eventId: string): void {
    this.audio.unlock();
    if (sendFix(this.s, eventId)) { this.audio.play('fix'); this.store.notify(); }
    else this.audio.play('error');
  }

  resumeFromSafe(): void {
    if (resumeFromSafe(this.s)) { this.audio.play('unlock'); this.store.notify(); }
  }

  buildSpare(confirmed = false): void {
    if (!confirmed) { this.store.setUi({ modal: { kind: 'confirm-spare' } }); return; }
    if (buildSpare(this.s)) { this.audio.play('install'); this.save(); }
    else this.audio.play('error');
    this.store.setUi({ modal: null });
  }

  showEnding(on: boolean): void {
    const m = this.s.mission;
    if (!on && m) { m.endingSeen = true; this.save(); }
    this.store.setUi({ ending: on });
  }

  // ---- hidden developer mode (src/core/game/dev.ts) ----
  /** Logo tap: seven quick taps unlock the developer mode; once unlocked, one tap opens it. */
  devTap(): void {
    if (this.store.ui.devMode) { this.store.setUi({ modal: { kind: 'dev' } }); return; }
    if (!this.devTaps.tap(performance.now())) return;
    this.audio.unlock();
    try { this.kv.setItem(DEV_KEY, '1'); } catch { /* still on for this session */ }
    this.audio.play('unlock');
    this.store.setUi({ devMode: true });
    this.store.toast({ kind: 'unlock', title: t.dev.unlocked, text: t.dev.unlockedText }, 6000);
  }

  devDisable(): void {
    try { this.kv.removeItem(DEV_KEY); } catch { /* ignore */ }
    this.store.setUi({ devMode: false, modal: null });
    this.store.toast({ kind: 'info', title: t.dev.disabled, text: t.dev.disableHelp });
  }

  /** Replace the game with a ready-made stage. The player's own game is kept aside on the first jump. */
  devStage(id: string, mission = false, label = id): void {
    const stage = DEV_STAGES.find((x) => x.id === id);
    if (!stage) return;
    if (!this.store.ui.devKept) {
      try { this.kv.setItem(DEV_KEEP_KEY, serialize(this.s)); } catch { /* storage full: jump anyway */ }
    }
    this.replaceState(stageState(this.s, stage, Date.now(), mission));
    this.store.setUi({ modal: null, devKept: this.hasKept(), storeTab: mission ? 'mission' : 'upgrades', lastInstall: null, hover: null });
    this.audio.play('era');
    this.store.toast({ kind: 'info', title: t.dev.jumped(label) });
  }

  /** Back to the game that was kept aside before the first jump. */
  devRestore(): void {
    let kept: string | null = null;
    try { kept = this.kv.getItem(DEV_KEEP_KEY); } catch { /* ignore */ }
    const r = kept === null ? null : deserialize(kept);
    if (!r?.ok) return;
    r.state.time.lastSaved = Date.now();    // time spent in the developer mode is not offline progress
    r.state.pendingOffline = null;
    this.replaceState(r.state);
    try { this.kv.removeItem(DEV_KEEP_KEY); } catch { /* ignore */ }
    this.store.setUi({ modal: null, devKept: false, lastInstall: null, hover: null });
    this.audio.play('unlock');
    this.store.toast({ kind: 'info', title: t.dev.restored });
  }

  hasKept(): boolean {
    try { return this.kv.getItem(DEV_KEEP_KEY) !== null; } catch { return false; }
  }

  devIncome(seconds: number): void { this.devGranted(grantIncome(this.s, seconds)); }

  devTimes10(): void {
    const gain = Math.max(this.s.credits * 9, 100);
    this.s.credits += gain;
    this.s.totalCredits += gain;
    this.s.allTimeCredits += gain;
    this.devGranted(gain);
  }

  devPoints(n: number): void {
    grantPoints(this.s, n);
    this.done(t.dev.pointsGranted(n));
  }

  devResearch(all: boolean): void {
    const n = all ? finishEraResearch(this.s) : finishActiveResearch(this.s);
    this.done(n ? t.dev.researchDone(n) : t.dev.nothing);
  }

  devWarp(gameSeconds: number): void {
    const earned = warp(this.s, gameSeconds);
    this.done(t.dev.warped(fmtDuration(gameSeconds), fmt(earned, this.s.settings.notation)));
  }

  private devGranted(gain: number): void { this.done(t.dev.granted(fmt(gain, this.s.settings.notation))); }

  private done(text: string): void {
    this.audio.play('install');
    this.save();
    this.store.notify();
    this.store.toast({ kind: 'info', title: t.dev.title, text }, 2500);
  }

  private replaceState(state: GameState): void {
    this.store.state = state;
    this.audio.configure(state.settings);
    this.save();
  }

  exportCode(): string {
    this.save();
    return exportSave(this.s);
  }

  importCode(text: string): string | null {
    const r = importSave(text);
    if (!r.ok) return saveErrorText(r.error);
    writeBackup(this.kv, this.s);           // the current game stays recoverable
    r.state.time.lastSaved = Date.now();    // an imported save does not earn offline progress
    r.state.pendingOffline = null;
    this.store.state = r.state;
    log(this.store.state, 'info', { k: 'imported' });
    this.audio.configure(this.store.state.settings);
    this.save();
    this.store.setUi({ modal: null });
    this.store.toast({ kind: 'info', title: t.toast.imported });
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
