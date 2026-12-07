// Entry point: load the save, wire the store, actions, audio and loop together, and render.

import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import './ui/styles.css';

import { render } from 'preact';
import { loadFromStorage } from './core/game/save.ts';
import { newGame, type GameState } from './core/game/state.ts';
import { fmt } from './core/format.ts';
import { GameStore, StoreContext } from './app/store.ts';
import { Actions, SAVE_ERROR_TEXT } from './app/actions.ts';
import { GameLoop } from './app/loop.ts';
import { Feedback } from './app/feedback.ts';
import { browserKV, TabLock } from './app/storage.ts';
import { registerServiceWorker } from './app/pwa.ts';
import { AudioEngine } from './audio/audio.ts';
import { App } from './ui/App.tsx';

const { kv, persistent } = browserKV();
const seed = () => (Math.random() * 2 ** 32) >>> 0;

function loadState(): { state: GameState; notice: string | null; fatal: string | null } {
  const o = loadFromStorage(kv);
  switch (o.kind) {
    case 'new':
      return { state: newGame(Date.now(), seed()), notice: null, fatal: null };
    case 'loaded':
      return { state: o.state, notice: o.repaired.length ? 'Some values in the save were out of range and have been repaired.' : null, fatal: null };
    case 'recovered':
      return {
        state: o.state, fatal: null,
        notice: o.error === 'empty' ? null : `The save could not be read, so the backup copy was loaded. ${SAVE_ERROR_TEXT[o.error]}`,
      };
    case 'corrupt':
      if (o.error === 'future') return { state: newGame(Date.now(), seed()), notice: null, fatal: SAVE_ERROR_TEXT.future };
      return {
        state: newGame(Date.now(), seed()), fatal: null,
        notice: `The save could not be read and there is no backup, so a new game was started. The damaged data is kept in browser storage. ${SAVE_ERROR_TEXT[o.error]}`,
      };
  }
}

const boot = loadState();
const store = new GameStore(boot.state);
const audio = new AudioEngine();
const actions = new Actions(store, kv, audio);
const loop = new GameLoop(store, actions);
const feedback = new Feedback(store);
store.actions = actions;
store.audio = audio;
store.loop = loop;
store.feedback = feedback;
store.ui = { ...store.ui, storageOk: persistent, fatal: boot.fatal };
audio.configure(boot.state.settings);

const lock = new TabLock(kv, () => lockOut());
actions.ownsSave = () => lock.owns();
actions.onLockLost = () => lockOut();

function lockOut(): void {
  loop.stop();
  lock.stop();
  store.setUi({ lockedOut: true, modal: null, hover: null });
}

/** Start playing in this tab. `takeOver`: another tab played last, so reload its save first. */
function play(takeOver: boolean): void {
  lock.acquire();
  if (takeOver) {
    const r = loadState();
    if (r.fatal) { store.setUi({ fatal: r.fatal }); return; }
    store.state = r.state;
    audio.configure(r.state.settings);
  }
  const s = store.state;
  if (s.started) actions.away(s.time.lastSaved, Date.now());   // offline progress since the last save
  store.setUi({ lockedOut: false });
  loop.start();
}

store.subscribe(() => feedback.sync());
let lastTitle = '';
store.subscribe(() => {
  const s = store.state;
  const t = s.started ? `${fmt(s.credits, s.settings.notation)} credits | Firmware Architect` : 'Firmware Architect';
  if (t !== lastTitle) { document.title = t; lastTitle = t; }
});

if (!boot.fatal) {
  if (lock.otherActive()) store.ui = { ...store.ui, lockedOut: true };
  else play(false);
  if (boot.notice) store.toast({ kind: 'warning', title: 'Save restored', text: boot.notice }, 15000);
  if (!persistent) store.toast({ kind: 'warning', title: 'Progress is not saved', text: 'This browser blocks local storage. Use Settings to copy a save code.' }, 12000);
}

window.addEventListener('pagehide', () => {
  if (store.ui.lockedOut || store.ui.fatal) return;
  actions.save();
  lock.release();
});
window.addEventListener('pageshow', (e) => {
  if (!e.persisted || store.ui.lockedOut || store.ui.fatal) return;
  if (lock.otherActive()) lockOut(); else lock.acquire();     // restored from the back/forward cache
});

render(
  <StoreContext.Provider value={store}>
    <App onPlayHere={() => play(true)} />
  </StoreContext.Provider>,
  document.getElementById('app')!,
);

registerServiceWorker(() => store.toast({ kind: 'info', title: 'Update installed', text: 'Reload the page to use the new version. Your progress is saved.' }, 20000));
