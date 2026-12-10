// Root component: three columns on wide screens (System | Bench | Store), tabs on narrow ones.

import { useEffect } from 'preact/hooks';
import { useStore } from '../app/store.ts';
import { TopBar } from './TopBar.tsx';
import { SystemPanel } from './SystemPanel.tsx';
import { Bench } from './Bench.tsx';
import { StorePanel } from './StorePanel.tsx';
import { Modals } from './Modals.tsx';
import { Banner, Ending, LockedOut, OfflineReport, StartScreen, Toasts } from './Overlays.tsx';
import { miniPlayable } from '../core/game/control.ts';
import { Cinema } from './Cinema.tsx';
import { Icon } from './icons.tsx';
import { t } from '../i18n/index.ts';

const TABS = ['system', 'board', 'store'] as const;

export function App({ onPlayHere }: { onPlayHere: () => void }) {
  const store = useStore();
  const s = store.state;
  const ui = store.ui;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code !== 'Space' && e.code !== 'KeyP') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (store.ui.cinema || store.ui.modal || store.ui.lockedOut || store.ui.fatal || !store.state.started || store.state.pendingOffline) return;
      if (e.code === 'KeyP') {
        if (t?.closest('input, textarea, select, [contenteditable="true"]')) return;
        e.preventDefault();
        store.actions.togglePause();
        return;
      }
      if (t?.closest('input, textarea, select, button, a, [role="switch"], [contenteditable="true"]')) return;
      e.preventDefault();
      store.actions.manualOp();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store]);

  if (ui.fatal) {
    return (
      <div class="start">
        <div class="start-inner">
          <h1 style="font-size:28px">{t.fatal.title}</h1>
          <p class="lede">{ui.fatal}</p>
          <button class="btn btn-primary" onClick={() => location.reload()}>{t.fatal.reload}</button>
        </div>
      </div>
    );
  }

  return (
    <div class={`app ${s.settings.reducedMotion ? 'reduced' : ''}`}>
      <TopBar />
      <nav class="mobile-tabs" role="tablist" aria-label={t.tabs.aria}>
        {TABS.map((id) => (
          <button key={id} role="tab" data-tab={id} data-board={ui.mobileTab === 'board' ? 'true' : undefined}
            aria-selected={ui.mobileTab === id} onClick={() => store.setUi({ mobileTab: id })}>
            {t.tabs[id]}
            {id === 'system' && s.events.active.length > 0 && <Icon name="alert" class="st-icon st-bad" size={14} />}
            {id === 'board' && ((s.mission?.events.length ?? 0) > 0 || s.mission?.phase === 'safe' || miniPlayable(s) !== null) && <Icon name="probe" class="st-icon st-bad" size={14} />}
          </button>
        ))}
      </nav>
      <main class="main" data-tab={ui.mobileTab}>
        <SystemPanel />
        <Bench />
        <StorePanel />
      </main>
      <Banner />
      <Toasts />
      {s.started && !s.pendingOffline && <Modals />}
      {s.started && s.pendingOffline && <OfflineReport />}
      {s.started && ui.ending && !ui.modal && <Ending />}
      {s.started && ui.cinema && <Cinema />}
      {!s.started && !ui.lockedOut && <StartScreen />}
      {ui.lockedOut && <LockedOut onPlayHere={onPlayHere} />}
    </div>
  );
}
