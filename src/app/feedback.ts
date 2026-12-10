// Turns new log entries into toasts and sounds, so the engine stays free of UI concerns.
// Entries created while the player was away are summarised by the offline report instead (Actions.away calls skip).

import type { GameState, LogEntry } from '../core/game/state.ts';
import { snapshotOf } from '../core/game/engine.ts';
import type { GameStore, UiState } from './store.ts';
import { ACHIEVEMENT_BY_ID } from '../core/content/achievements.ts';
import { RESEARCH_BY_ID } from '../core/content/research.ts';
import { EVENT_BY_ID } from '../core/content/events.ts';
import { t } from '../i18n/index.ts';
import { logText, researchUnlocks } from '../i18n/log.ts';
import { STRIKES, WAVES } from '../core/content/mission.ts';
import { autoFixAfter, conditionsOf, flightEval, inFlight, missionOffered } from '../core/game/mission.ts';
import { miniPlayable } from '../core/game/control.ts';
import { miniKey } from './actions.ts';
import { isDiscovered } from '../core/game/engine.ts';
import { fmtDuration } from '../core/format.ts';
import type { MusicCues, MusicScene } from '../audio/music.ts';

/** What the music should play: the lab of the current era, or the scene of the final mission. */
function musicCues(s: GameState, era: number, ui: UiState): MusicCues {
  const m = s.mission;
  const c = conditionsOf(m);
  const scene: MusicScene = ui.ending || m?.phase === 'done' ? 'ending'
    : ui.cinema?.part === 'up' && !ui.cinema.out ? 'ground'
    : m?.phase === 'cruise' ? 'cruise' : m?.phase === 'storm' ? 'storm' : m?.phase === 'safe' ? 'safe' : 'ground';
  return {
    scene, era, fan: (s.levels.active_cooling ?? 0) > 0,
    flux: scene === 'storm' ? Math.round(c.flux * 50) / 50 : 0,
    wave: scene === 'storm' && c.wave >= 0 ? WAVES[c.wave].id : null,
    blackout: scene === 'storm' && c.blackout,
  };
}

/** Discovery key set once the mission offer has been put in front of the player (once per generation). */
export const OFFER_SEEN = 'mission_offer';

export class Feedback {
  private seen = 0;
  private offeredMini = '';
  private state: GameState | null = null;

  private readonly store: GameStore;

  constructor(store: GameStore) { this.store = store; }

  /** Mark everything logged so far as seen (state replaced, offline progress applied). */
  skip(): void {
    this.state = this.store.state;
    this.seen = this.store.state.logSeq;
  }

  /** Call after every store notification. */
  sync(): void {
    const s = this.store.state;
    if (s !== this.state) this.skip();
    const snap = snapshotOf(s);
    this.store.audio.setMusic(musicCues(s, snap.era, this.store.ui));
    this.askName(s);
    this.offer(s);
    this.offerMini(s);
    if (s.logSeq <= this.seen) return;
    const fresh = s.log.filter((l) => l.n > this.seen);
    this.seen = s.logSeq;
    for (const l of fresh) this.entry(l);
  }

  private entry(l: LogEntry): void {
    const { store } = this;
    const audio = store.audio;
    const m = l.m;
    const text = logText(l);
    if (m?.k === 'mission' || m?.k === 'wave' || m?.k === 'grade' || m?.k === 'flight') { this.mission(l); return; }
    switch (l.kind) {
      case 'era': {
        if (m?.k === 'complete') store.toast({ kind: 'era', title: t.toast.systemComplete, text }, 7000);
        else if (m?.k === 'era') store.toast({ kind: 'era', title: t.top.era(m.era), text: t.eras[m.era] }, 7000);
        else {
          const [title, ...rest] = text.split(': ');
          store.toast({ kind: 'era', title, text: rest.join(': ') || undefined }, 7000);
        }
        audio.play('era');
        break;
      }
      case 'achievement':
        store.toast({ kind: 'achievement', title: t.toast.achievement, text: m?.k === 'achievement' ? ACHIEVEMENT_BY_ID[m.id]?.name ?? text : text });
        audio.play('achievement');
        break;
      case 'research': {
        const r = m?.k === 'research' ? RESEARCH_BY_ID[m.id] : undefined;
        const unlocks = r ? researchUnlocks(r.id) : [];
        store.toast({ kind: 'research', title: t.toast.research, text: r ? `${r.name}${unlocks.length ? ` (${unlocks.join(', ')})` : ''}` : text });
        audio.play('research');
        break;
      }
      case 'unlock': {
        const metric = m?.k === 'discover' && m.key !== 'nodes' && m.key !== 'automation';
        const [, ...rest] = text.split(': ');
        store.toast({ kind: 'unlock', title: metric ? t.toast.newMetric : t.toast.unlocked, text: metric ? rest.join(': ') : text }, 6000);
        audio.play('unlock');
        break;
      }
      case 'event': {
        const def = m?.k === 'event' ? EVENT_BY_ID[m.id] : undefined;
        if (def) store.toast({ kind: 'warning', title: def.name, text: def.desc }, 5000);
        else {
          const [name, ...rest] = text.split(': ');
          store.toast({ kind: 'warning', title: name, text: rest.join(': ') }, 5000);
        }
        audio.play('alert');
        break;
      }
      default:
        break;
    }
  }

  /** A game that began before systems had names asks for one, once, when nothing else is on screen and no probe is flying. */
  private askName(s: GameState): void {
    const { ui } = this.store;
    if (!s.started || s.name !== null || s.pendingOffline || ui.modal !== null || ui.ending || ui.fatal || ui.lockedOut || ui.cinema || inFlight(s.mission)) return;
    this.store.setUi({ modal: { kind: 'name' } });
  }

  /** The mission offer comes as a dialog, once, as soon as the system is finished and nothing else is on screen. */
  private offer(s: GameState): void {
    const { ui } = this.store;
    if (s.mission !== null || ui.modal !== null || ui.ending || ui.fatal || ui.lockedOut || isDiscovered(s, OFFER_SEEN) || !missionOffered(s)) return;
    s.discovered.push(OFFER_SEEN);
    this.store.setUi({ modal: { kind: 'mission-offer' } });
    this.store.audio.play('era');
  }

  /** A new Mission Control task: a sound, and a toast when the bench is not on screen. */
  private offerMini(s: GameState): void {
    const { store } = this;
    const def = miniPlayable(s);
    if (!def || s.mission!.stars[def.id] !== undefined || store.mini || store.ui.cinema) return;
    const key = miniKey(s, def.id);
    if (key === this.offeredMini || key === store.ui.miniSkipped) return;
    this.offeredMini = key;
    store.audio.play('unlock');
    if (store.ui.mobileTab !== 'board' && window.matchMedia('(max-width: 1000px)').matches) {
      store.toast({ kind: 'era', title: t.mission.control.offer, text: t.mission.control.names[def.id] }, 8000);
    }
  }

  /** Final mission entries: the storm phases and big moments get a toast, faults on board only a sound. */
  private mission(l: LogEntry): void {
    const { store } = this;
    const audio = store.audio;
    const m = l.m!;
    const T = t.mission;
    if (m.k === 'wave') {
      const w = WAVES[m.wave];
      if (w) store.toast({ kind: 'warning', title: T.waves[w.id], text: T.waveText[w.id] }, 6000);
      audio.play('alert');
    } else if (m.k === 'flight') {
      if (m.ev === 'event' || m.ev === 'burned' || m.ev === 'failover') audio.play('alert');
      if (m.ev === 'burned' || m.ev === 'failover') store.toast({ kind: 'warning', title: T.hud, text: logText(l) }, 5000);
      if (m.ev === 'fixed' || m.ev === 'autoFixed') audio.play('fix');
    } else if (m.k === 'grade') {
      audio.play('era');
      store.setUi({ ending: true });
    } else if (m.k === 'mission') {
      switch (m.key) {
        case 'accepted':
        case 'launch':
          // the launch sequence speaks for itself
          if (m.key === 'accepted' || !store.ui.cinema) store.toast({ kind: 'era', title: T.title, text: logText(l) }, 6000);
          break;
        case 'strike': {
          const strike = STRIKES[m.v ?? -1];
          if (!strike) break;
          const s = store.state;
          const stats = flightEval(s).stats;
          const onboard = strike.events.every((id) => Number.isFinite(autoFixAfter(stats, id)));
          const text = onboard ? T.strikeAuto : T.strikeManual(fmtDuration(conditionsOf(s.mission).delay));
          store.toast({ kind: 'warning', title: T.strikes[strike.wave], text }, 8000);
          audio.play('alert');
          break;
        }
        case 'hot':
          store.toast({ kind: 'warning', title: T.hotToast, text: logText(l) }, 7000);
          break;
        case 'storm':
        case 'safe':
          store.toast({ kind: 'warning', title: m.key === 'safe' ? T.safeTitle : T.storm, text: logText(l) }, 6000);
          audio.play('alert');
          break;
        default:
          break;
      }
    }
  }
}
