// Turns new log entries into toasts and sounds, so the engine stays free of UI concerns.
// Entries created while the player was away are summarised by the offline report instead (Actions.away calls skip).

import type { GameState, LogEntry } from '../core/game/state.ts';
import { snapshotOf } from '../core/game/engine.ts';
import type { GameStore } from './store.ts';

export class Feedback {
  private seen = 0;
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
    this.store.audio.setBoard(snap.era, (s.levels.active_cooling ?? 0) > 0);
    if (s.logSeq <= this.seen) return;
    const fresh = s.log.filter((l) => l.n > this.seen);
    this.seen = s.logSeq;
    for (const l of fresh) this.entry(l);
  }

  private entry(l: LogEntry): void {
    const { store } = this;
    const audio = store.audio;
    switch (l.kind) {
      case 'era': {
        const [title, ...rest] = l.text.split(': ');
        const complete = l.text.startsWith('Custom silicon');
        store.toast({ kind: 'era', title: complete ? 'System complete' : title, text: complete ? l.text : rest.join(': ') || undefined }, 7000);
        audio.play('era');
        break;
      }
      case 'achievement':
        store.toast({ kind: 'achievement', title: 'Achievement unlocked', text: l.text.replace(/^Achievement: /, '') });
        audio.play('achievement');
        break;
      case 'research':
        store.toast({ kind: 'research', title: 'Research complete', text: l.text.replace(/^Research complete: /, '') });
        audio.play('research');
        break;
      case 'unlock':
        store.toast({ kind: 'unlock', title: l.text.startsWith('New metric') ? 'New metric' : 'Unlocked', text: l.text.replace(/^New metric: /, '') }, 6000);
        audio.play('unlock');
        break;
      case 'event': {
        const [name, ...rest] = l.text.split(': ');
        store.toast({ kind: 'warning', title: name, text: rest.join(': ') }, 5000);
        audio.play('alert');
        break;
      }
      default:
        break;
    }
  }
}
