// Entry point: load the save, wire the store, actions, audio and loop together, and render.

import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
// latin-ext carries the Turkish letters (ğ, ş, ı, İ); browsers fetch it only when such a glyph is shown.
import '@fontsource/ibm-plex-sans/latin-ext-400.css';
import '@fontsource/ibm-plex-sans/latin-ext-500.css';
import '@fontsource/ibm-plex-sans/latin-ext-600.css';
import '@fontsource/ibm-plex-mono/latin-ext-400.css';
import '@fontsource/ibm-plex-mono/latin-ext-500.css';
import './ui/styles.css';

import { render } from 'preact';
import { loadFromStorage } from './core/game/save.ts';
import { newGame, type GameState } from './core/game/state.ts';
import { fmt } from './core/format.ts';
import { GameStore, StoreContext } from './app/store.ts';
import { Actions, PEEK_KEY, saveErrorText } from './app/actions.ts';
import { DEV_KEY } from './core/game/dev.ts';
import { applyLanguage, initialLanguage } from './app/language.ts';
import { t } from './i18n/index.ts';
import { GameLoop } from './app/loop.ts';
import { Feedback } from './app/feedback.ts';
import { browserKV, TabLock } from './app/storage.ts';
import { registerServiceWorker } from './app/pwa.ts';
import { AudioEngine } from './audio/audio.ts';
import { App } from './ui/App.tsx';

const { kv, persistent } = browserKV();
applyLanguage(initialLanguage(kv));     // before anything renders or logs
const seed = () => (Math.random() * 2 ** 32) >>> 0;

function loadState(): { state: GameState; notice: string | null; fatal: string | null } {
  const o = loadFromStorage(kv);
  switch (o.kind) {
    case 'new':
      return { state: newGame(Date.now(), seed()), notice: null, fatal: null };
    case 'loaded':
      return { state: o.state, notice: o.repaired.length ? t.boot.repaired : null, fatal: null };
    case 'recovered':
      return {
        state: o.state, fatal: null,
        notice: o.error === 'empty' ? null : t.boot.recovered(saveErrorText(o.error)),
      };
    case 'corrupt':
      if (o.error === 'future') return { state: newGame(Date.now(), seed()), notice: null, fatal: saveErrorText('future') };
      return {
        state: newGame(Date.now(), seed()), fatal: null,
        notice: t.boot.corrupt(saveErrorText(o.error)),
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
let peekPinned = false;
let devMode = false;
try { peekPinned = kv.getItem(PEEK_KEY) === '1'; devMode = kv.getItem(DEV_KEY) === '1'; } catch { /* default */ }
store.ui = { ...store.ui, storageOk: persistent, fatal: boot.fatal, peekPinned, devMode, devKept: actions.hasKept() };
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
  actions.adoptName();
  const s = store.state;
  if (s.started) actions.away(s.time.lastSaved, Date.now());   // offline progress since the last save
  store.setUi({ lockedOut: false });
  loop.start();
}

store.subscribe(() => feedback.sync());
store.subscribe(() => actions.syncMini());
let lastTitle = '';
store.subscribe(() => {
  const s = store.state;
  const c = fmt(s.credits, s.settings.notation);
  const title = !s.started ? 'Firmware Architect' : s.settings.paused ? t.top.pausedTitle(c) : t.boot.titleCredits(c);
  if (title !== lastTitle) { document.title = title; lastTitle = title; }
});

if (!boot.fatal) {
  if (lock.otherActive()) store.ui = { ...store.ui, lockedOut: true };
  else play(false);
  if (boot.notice) store.toast({ kind: 'warning', title: t.boot.restored, text: boot.notice }, 15000);
  if (!persistent) store.toast({ kind: 'warning', title: t.boot.notSaved, text: t.boot.notSavedText }, 12000);
}

// Browsers allow sound only after a gesture. Any gesture will do, on whatever it lands: the music of a loaded game must
// not wait for a button that happens to make a sound. Kept for good, because the browser may suspend the audio again.
for (const type of ['pointerdown', 'pointerup', 'keydown'] as const) {
  window.addEventListener(type, () => { if (audio.sfxOn || audio.musicOn) audio.unlock(); }, { capture: true, passive: true });
}

// A soft tick when the mouse reaches something clickable. Moving within one item (a card and its button) is silent.
const HOVERABLE = 'button:not(:disabled), [role="tab"], .card, summary, a[href], input[type="range"]:not(:disabled), .seg button';
let hovered: Element | null = null;
document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const el = (e.target as Element | null)?.closest?.(HOVERABLE) ?? null;
  if (el === hovered) return;
  const nested = el !== null && hovered !== null && (hovered.contains(el) || el.contains(hovered));
  hovered = el;
  if (el && !nested) audio.play('hover');
});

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

registerServiceWorker(() => store.toast({ kind: 'info', title: t.boot.update, text: t.boot.updateText }, 20000));
