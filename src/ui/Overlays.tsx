// Start screen, offline report, toasts, the bottleneck banner and the other-tab lock screen.

import { useRef, useState } from 'preact/hooks';
import { snapshotOf } from '../core/game/engine.ts';
import { namesOf, RESOURCE_NAMES } from '../core/game/diagnostics.ts';
import { RESOURCES } from '../core/sim/model.ts';
import { RESEARCH_BY_ID } from '../core/content/research.ts';
import { SPEEDS, type Speed } from '../core/game/state.ts';
import { fmtDuration, fmtPct } from '../core/format.ts';
import type { Resource } from '../core/sim/model.ts';
import { useGame } from '../app/store.ts';
import { Dialog } from './Modals.tsx';
import { BrandMark, Icon } from './icons.tsx';
import { BoardView } from './Bench.tsx';
import { n, rate } from './helpers.ts';

// ---------------------------------------------------------------- first screen
const SPEED_INFO: Record<Speed, { name: string; time: string }> = {
  1: { name: 'Standard', time: 'About 8 to 13 hours to finish. Made for idle play across a few days.' },
  3: { name: 'Brisk', time: 'About 2½ to 4½ hours. Upgrades and research arrive three times faster.' },
  10: { name: 'Sprint', time: 'About 45 to 80 minutes. Everything runs ten times faster.' },
};

export function StartScreen() {
  const store = useGame();
  const [speed, setSpeed] = useState<Speed>(store.state.settings.speed);
  return (
    <div class="start" role="dialog" aria-modal="true" aria-labelledby="start-title">
      <div class="start-inner">
        <div class="start-copy">
        <div class="brand" style="margin-bottom:18px"><BrandMark /><span>Firmware Architect</span></div>
        <h1 id="start-title">One embedded system, from a breadboard to custom silicon.</h1>
        <p class="lede">
          It starts as an 8-bit microcontroller reading one sensor. Find what limits it, fix it, and watch the next limit
          appear: CPU, memory, the bus, power, heat. Six eras later it runs neural networks on its own chip.
        </p>
        <div class="speeds" role="radiogroup" aria-label="Game speed">
          {SPEEDS.map((k) => (
            <button key={k} class="speed-card" role="radio" aria-checked={speed === k} aria-pressed={speed === k} onClick={() => setSpeed(k)}>
              <span class="speed-x">×{k}</span>
              <span class="speed-text">
                <span class="speed-name">{SPEED_INFO[k].name}</span>
                <span class="speed-time">{SPEED_INFO[k].time}</span>
              </span>
            </button>
          ))}
        </div>
        <p class="start-note">You can change the speed at any time. While the game is closed the system keeps running at the same speed, for up to 8 hours of real time.</p>
        <button class="btn btn-primary" style="padding:10px 22px;font-size:15px" data-autofocus onClick={() => store.actions.start(speed)}>Power on</button>
        </div>
        <div class="board-frame start-board"><BoardView /></div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- offline report
export function OfflineReport() {
  const store = useGame();
  const s = store.state;
  const r = s.pendingOffline;
  if (!r) return null;
  const capped = r.cappedFrom > r.realSeconds + 1;
  return (
    <Dialog title="The system kept running" onClose={() => store.actions.ackOffline()}
      foot={<button class="btn btn-primary" data-autofocus onClick={() => store.actions.ackOffline()}>Continue</button>}>
      <p>
        You were away for {fmtDuration(capped ? r.cappedFrom : r.realSeconds)}.
        {capped && ` Offline progress stops after ${fmtDuration(r.realSeconds)}.`}
        {s.settings.speed > 1 && ` At ×${s.settings.speed} that is ${fmtDuration(r.gameSeconds)} of system time.`}
      </p>
      <dl class="report">
        <dt>Credits earned</dt><dd class="num big">+{n(s, r.credits)}</dd>
        <dt>Operations processed</dt><dd class="num">{n(s, r.ops)}</dd>
        <dt>Offline efficiency</dt><dd class="num">{fmtPct(r.efficiency)}</dd>
        {r.autoBought > 0 && <><dt>Installed by automation</dt><dd class="num">{r.autoBought}</dd></>}
      </dl>
      {r.researchDone.length > 0 && <p>Research completed: {r.researchDone.map((id) => RESEARCH_BY_ID[id]?.name ?? id).join(', ')}.</p>}
      <p class="muted" style="font-size:13px">
        Unattended systems earn {fmtPct(r.efficiency)} of their online income. Watchdogs, error correction and fault tolerance raise it.
        No system events happen while you are away.
      </p>
    </Dialog>
  );
}

// ---------------------------------------------------------------- toasts
export function Toasts() {
  const store = useGame();
  const now = performance.now();
  const list = store.ui.toasts.filter((t) => t.until > now);
  return (
    <div class="toasts" aria-live="polite" aria-atomic="false">
      {list.map((t) => (
        <div key={t.id} class={`toast tk-${t.kind}`} role="status" onClick={() => store.setUi({ toasts: store.ui.toasts.filter((x) => x.id !== t.id) })}>
          <div class="toast-title">{t.title}</div>
          {t.text && <div class="toast-text">{t.text}</div>}
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- bottleneck banner
const DEBOUNCE_MS = 3000;

/** The status line at the bottom. Changes of bottleneck are debounced so a flickering limit does not spam. */
export function Banner() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const track = useRef<{ shown: Resource | null; cand: Resource | null; since: number }>({ shown: snap.binding, cand: snap.binding, since: 0 });
  const now = performance.now();
  const t = track.current;
  if (snap.binding !== t.cand) { t.cand = snap.binding; t.since = now; }
  if (t.cand !== t.shown && now - t.since >= DEBOUNCE_MS) t.shown = t.cand;
  const b = t.shown;
  const openDiag = () => {
    store.setUi({ diagnoseOpen: true, mobileTab: 'system' });
    requestAnimationFrame(() => document.getElementById('diagnostics')?.scrollIntoView({ behavior: s.settings.reducedMotion ? 'auto' : 'smooth', block: 'nearest' }));
  };

  let body;
  if (s.stats.purchases === 0) {
    body = <>
      <Icon name="info" class="st-icon" />
      <span class="banner-title">Getting started</span>
      <span class="banner-text">Process a few samples by hand, then install your first upgrade from the store on the right.</span>
    </>;
  } else if (b && snap.binding === b) {
    const loss = Math.max(0, snap.potential - snap.income);
    const stacked = RESOURCES.filter((r) => r !== b && snap.caps[r] < snap.demand).sort((x, y) => snap.caps[y] - snap.caps[x]);
    body = <>
      <Icon name="bad" class="st-icon st-bad" />
      <span class="banner-title">{RESOURCE_NAMES[b]} bottleneck</span>
      <span class="banner-text">
        {stacked.length > 0 && `${namesOf(stacked)} over capacity too. `}
        Losing <span class="num">{rate(s, loss)}</span>, {fmtPct(loss / Math.max(1e-12, snap.potential))} of potential income.
      </span>
      <button class="btn btn-small" onClick={openDiag}>Diagnose</button>
    </>;
  } else if (!snap.binding) {
    body = <>
      <Icon name="ok" class="st-icon st-ok" />
      <span class="banner-title">No bottleneck</span>
      <span class="banner-text">The system processes every sample it is given. More workload earns more.</span>
    </>;
  } else {
    body = <>
      <Icon name="warn" class="st-icon st-warn" />
      <span class="banner-title">Analysing</span>
      <span class="banner-text">The limiting resource is changing.</span>
    </>;
  }
  return (
    <footer class={`banner ${b && snap.binding === b && s.stats.purchases > 0 ? 'is-bad' : ''}`} aria-live="polite">
      {body}
      {s.events.active.length > 0 && (
        <span class="badge badge-loss" style="margin-left:auto"><Icon name="alert" size={14} /> {s.events.active.length} system event{s.events.active.length > 1 ? 's' : ''}</span>
      )}
    </footer>
  );
}

// ---------------------------------------------------------------- other tab
export function LockedOut({ onPlayHere }: { onPlayHere: () => void }) {
  return (
    <div class="scrim" style="z-index:60">
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="lock-title">
        <div class="modal-head"><h2 class="modal-title" id="lock-title">Open in another tab</h2></div>
        <div class="modal-body">
          <p>Firmware Architect is running in another tab or window. Only one can play at a time, so the two never overwrite each other's progress.</p>
        </div>
        <div class="modal-foot"><button class="btn btn-primary" onClick={onPlayHere}>Play here</button></div>
      </div>
    </div>
  );
}
