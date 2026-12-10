// Player actions: thin wrappers around the engine that add feedback (sound, toasts, log) and saving.

import { applyOffline, acknowledgeOffline } from '../core/game/advance.ts';
import {
  ClickLimiter, buy, buyPerk, click, fixEvent, preview, prestige, purchaseError, startResearch, type PurchaseError,
} from '../core/game/engine.ts';
import { clearSave, deserialize, exportSave, importSave, saveToStorage, serialize, writeBackup, type KV, type SaveError } from '../core/game/save.ts';
import { abortMini, finishMini, miniContext, miniPlayable, miniSeed, prepPicks, sendPreps, startMini } from '../core/game/control.ts';
import type { CinemaPart } from '../render/launch.ts';
import type { MiniId, PrepId } from '../core/content/minigames.ts';
import { CARD_KINDS, FORMATS, type CardFormat, type CardKind } from '../share/model.ts';
import { Lesson } from '../core/minigames/lesson.ts';
import { createGame } from '../core/minigames/index.ts';
import { cleanName } from '../core/game/name.ts';
import { newGame, type GameState, type Settings, type Speed } from '../core/game/state.ts';
import { UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { RESEARCH_BY_ID } from '../core/content/research.ts';
import { fmt, fmtDuration } from '../core/format.ts';
import type { AudioEngine } from '../audio/audio.ts';
import type { GameStore, UiState } from './store.ts';
import { t, type Lang } from '../i18n/index.ts';
import { log } from '../i18n/log.ts';
import { applyLanguage, saveLanguage } from './language.ts';
import {
  acceptMission, buildSpare, buyMissionUpgrade, flightLevels, inFlight, launch, resumeFromSafe, sendFix, setConfig, type MissionBuyError,
} from '../core/game/mission.ts';
import { MISSION_UPGRADE_BY_ID } from '../core/content/mission.ts';
import {
  devFinish, devLaunch, devPass, devPhase,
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

/** Identifies one offer of a minigame: the same phase after a safe mode is offered again. */
export const miniKey = (s: GameState, id: MiniId): string => `${s.prestige.generation}:${s.mission?.launches ?? 0}:${s.mission?.safeModes ?? 0}:${id}`;
const MINI_READY_S = 3;
const MINI_RESULT_S = 6;

/** Minigames whose lesson the player has seen, on this device. */
export const LESSONS_KEY = 'firmware-architect/lessons';
export const SHARE_KEY = 'firmware-architect/share';
export interface SharePrefs { kind: CardKind; format: CardFormat }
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

  /** The last choices of the share dialog (device preference). */
  sharePrefs(): SharePrefs {
    const out: SharePrefs = { kind: 'showcase', format: 'wide' };
    try {
      const raw = JSON.parse(this.kv.getItem(SHARE_KEY) ?? '{}') as Record<string, unknown>;
      if (CARD_KINDS.includes(raw.kind as CardKind)) out.kind = raw.kind as CardKind;
      if (typeof raw.format === 'string' && Object.hasOwn(FORMATS, raw.format)) out.format = raw.format as CardFormat;
    } catch { /* the defaults do */ }
    return out;
  }

  saveSharePrefs(p: SharePrefs): void {
    try { this.kv.setItem(SHARE_KEY, JSON.stringify(p)); } catch { /* ignore */ }
  }

  /** The player's name for the system; '' leaves it unnamed. Saved with the game. */
  nameProject(name: string): void {
    this.s.name = cleanName(name);
    this.store.notify();
  }

  /** The answer to the one-time question in games that began before systems had names. */
  answerName(name: string): void {
    this.s.name = cleanName(name);
    this.save();
    this.store.setUi({ modal: null });
    if (this.s.name) this.store.toast({ kind: 'unlock', title: this.s.name, text: t.project.named });
  }

  /** The share dialog used to keep a name of its own on the device: a game without one takes it over, once. */
  adoptName(): void {
    if (!this.s.started || this.s.name !== null) return;
    try {
      const raw = JSON.parse(this.kv.getItem(SHARE_KEY) ?? '{}') as Record<string, unknown>;
      const name = typeof raw.name === 'string' ? cleanName(raw.name) : '';
      if (!name) return;
      this.s.name = name;
      this.saveSharePrefs(this.sharePrefs());              // without the name
      this.save();
    } catch { /* the question does */ }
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
  start(speed: Speed, name = ''): void {
    this.audio.unlock();
    this.s.name = cleanName(name);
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
      const cinema = this.cinemaFor('up');
      this.audio.play(cinema ? 'click' : 'era');
      this.store.setUi({ modal: null, benchView: 'probe', mobileTab: 'board', cinema });
      this.save();
    } else {
      this.audio.play('error');
      this.store.setUi({ modal: null });
    }
  }

  // ---- the launch sequence (ui/Cinema.tsx) ----
  private cinemaFor(part: CinemaPart): UiState['cinema'] {
    const still = this.s.settings.reducedMotion || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return still ? null : { part, out: false };
  }

  /** Take the stick for the stages; the probe unfolds once the minigame is over. */
  cinemaFly(): void {
    this.startMini('ascent');
    this.store.unfoldNext = this.store.mini !== null;
    this.cinemaOut();
  }

  cinemaWatch(): void {
    this.skipMini();
    this.store.setUi({ cinema: this.cinemaFor('deploy') });
  }

  /** Straight to the flight. The Launch task is still offered on the bench. */
  cinemaSkip(): void {
    if (this.store.ui.cinema && !this.store.ui.cinema.out) this.store.setUi({ cinema: { part: 'deploy', out: true } });
  }

  cinemaOut(): void {
    const c = this.store.ui.cinema;
    if (c) this.store.setUi({ cinema: { ...c, out: true } });
  }

  cinemaEnd(): void { this.store.setUi({ cinema: null }); }

  /** After the Launch minigame: the second half of the sequence it interrupted. */
  private unfold(): void {
    if (!this.store.unfoldNext) return;
    this.store.unfoldNext = false;
    if (this.s.mission?.phase === 'cruise' && !this.store.ui.modal) this.store.setUi({ cinema: this.cinemaFor('deploy'), benchView: 'probe', mobileTab: 'board' });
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

  // ---- Mission Control (the minigames of the final mission) ----
  /** `lesson`: show how to play first (by itself only the first time on this device). */
  startMini(id: MiniId, lesson = !this.lessonSeen(id)): void {
    this.audio.unlock();
    if (this.s.settings.paused) this.setPaused(false);
    if (!startMini(this.s, id)) return;
    const ctx = miniContext(this.s);
    this.store.mini = {
      id, game: id === 'prep' ? null : createGame(id, miniSeed(this.s), ctx), lesson: id !== 'prep' && lesson ? new Lesson(id, ctx) : null,
      ready: id === 'prep' ? 0 : MINI_READY_S, result: null, repaired: 0, resultLeft: 0, picks: [],
    };
    this.audio.play('unlock');
    this.store.setUi({ benchView: 'probe', mobileTab: 'board', hover: null });
  }

  /** From the lesson into the game. */
  beginMini(): void {
    const m = this.store.mini;
    if (!m?.lesson) return;
    m.lesson = null;
    try { this.kv.setItem(LESSONS_KEY, [...new Set([...this.lessons(), m.id])].join(',')); } catch { /* shown again next time */ }
    this.audio.play('click');
    this.store.notify();
  }

  private lessons(): string[] {
    try { return (this.kv.getItem(LESSONS_KEY) ?? '').split(',').filter(Boolean); } catch { return []; }
  }
  lessonSeen(id: MiniId): boolean { return this.lessons().includes(id); }

  skipMini(): void {
    const def = miniPlayable(this.s);
    if (def) this.store.setUi({ miniSkipped: miniKey(this.s, def.id) });
  }

  /** Leave a running game: nothing is recorded, it can be started again while its phase lasts. */
  quitMini(): void {
    const id = this.store.mini?.id;
    abortMini(this.s);
    this.store.mini = null;
    this.store.setUi(id ? { miniSkipped: miniKey(this.s, id) } : {});
    this.unfold();
  }

  closeMini(): void {
    this.store.mini = null;
    this.store.notify();
    this.unfold();
  }

  togglePrep(id: PrepId): void {
    const m = this.store.mini;
    if (m?.id !== 'prep') return;
    if (m.picks.includes(id)) m.picks = m.picks.filter((x) => x !== id);
    else if (m.picks.length < prepPicks(this.s)) m.picks = [...m.picks, id];
    this.audio.play('click');
    this.store.notify();
  }

  sendPreps(): void {
    const m = this.store.mini;
    if (m?.id === 'prep' && m.picks.length) this.miniResult(() => sendPreps(this.s, m.picks));
  }

  private miniResult(finish: () => number | null): void {
    const m = this.store.mini;
    if (!m) return;
    const before = this.s.mission?.integrity ?? 0;
    const stars = finish();
    if (stars === null) { this.store.mini = null; this.store.notify(); return; }
    m.result = stars;
    m.repaired = Math.round((this.s.mission?.integrity ?? 0) - before);
    m.resultLeft = MINI_RESULT_S;
    this.audio.play(stars === 3 ? 'achievement' : stars > 0 ? 'unlock' : 'error');
    this.save();
    this.store.notify();
  }

  /** Every animation frame in which the probe scene is on screen. */
  miniFrame(dt: number): void {
    const m = this.store.mini;
    if (!m || this.s.settings.paused || this.store.ui.modal) return;
    if (m.result !== null) {
      m.resultLeft -= dt;
      if (m.resultLeft <= 0) this.closeMini();
      return;
    }
    if (!m.game) return;
    if (m.lesson) { m.lesson.advance(dt); return; }
    if (m.ready > 0) {
      const before = Math.ceil(m.ready);
      m.ready -= dt;
      if (Math.ceil(m.ready) < before) this.audio.play(m.ready > 0 ? 'miniTick' : 'miniStage');
      return;
    }
    m.game.advance(dt);
    for (const c of m.game.drainCues()) this.audio.play(c === 'good' ? 'miniGood' : c === 'bad' ? 'miniBad' : c === 'stage' ? 'miniStage' : 'miniTick');
    if (m.game.over) { const g = m.game; this.miniResult(() => finishMini(this.s, g.score())); }
  }

  /** Keep the session and the mission in step (safe mode, a loaded save, the end of the alert phase). */
  syncMini(): void {
    const m = this.store.mini;
    const playing = this.s.mission?.playing ?? null;
    if (!m || m.result !== null) { if (playing !== null) abortMini(this.s); return; }
    if (playing !== m.id) { this.store.mini = null; return; }
    if (m.id === 'prep' && (this.s.mission!.wave !== 0 || this.s.mission!.phase !== 'storm')) {
      if (m.picks.length) this.sendPreps(); else this.quitMini();
    }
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
    this.devKeep();
    this.replaceState(stageState(this.s, stage, Date.now(), mission));
    this.store.setUi({ modal: null, devKept: this.hasKept(), storeTab: mission ? 'mission' : 'upgrades', lastInstall: null, hover: null });
    this.audio.play('era');
    this.store.toast({ kind: 'info', title: t.dev.jumped(label) });
  }

  private devKeep(): void {
    if (this.hasKept()) return;
    try { this.kv.setItem(DEV_KEEP_KEY, serialize(this.s)); } catch { /* storage full: go on anyway */ }
  }

  /** A finished system with the probe just launched. */
  devFlight(full: boolean): void {
    const stage = DEV_STAGES.find((x) => x.kind === 'complete');
    if (!stage) return;
    this.devStage(stage.id, true, full ? t.dev.flightFull : t.dev.flightBare);
    if (devLaunch(this.s, full)) this.store.setUi({ benchView: 'probe', mobileTab: 'board', miniSkipped: null, cinema: this.cinemaFor('up') });
    this.save();
  }

  devPhase(wave: number): void { this.devFly(() => devPhase(this.s, wave)); }
  /** Pass the flight phase on screen (and its minigame), or all that are left. */
  devPass(stars: boolean): void { this.devFly(() => devPass(this.s, stars)); }
  devFinish(): void { this.devFly(() => devFinish(this.s)); }

  private devFly(move: () => boolean): void {
    if (!inFlight(this.s.mission)) return;
    this.devKeep();                         // a real flight must not be spent on a try
    if (!move()) return;
    this.store.mini = null;
    this.store.unfoldNext = false;
    this.save();
    this.store.setUi({ modal: null, devKept: this.hasKept(), benchView: 'probe', mobileTab: 'board', miniSkipped: null, cinema: null });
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
