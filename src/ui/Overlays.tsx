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
import { t } from '../i18n/index.ts';
import { LanguagePicker } from './LanguagePicker.tsx';

// ---------------------------------------------------------------- first screen
export function StartScreen() {
  const store = useGame();
  const [speed, setSpeed] = useState<Speed>(store.state.settings.speed);
  return (
    <div class="start" role="dialog" aria-modal="true" aria-labelledby="start-title">
      <div class="start-inner">
        <div class="start-copy">
        <div class="start-top">
          <div class="brand"><BrandMark /><span>Firmware Architect</span></div>
          <LanguagePicker label={t.start.language} />
        </div>
        <h1 id="start-title">{t.start.title}</h1>
        <p class="lede">{t.start.lede}</p>
        <div class="speeds" role="radiogroup" aria-label={t.top.speed}>
          {SPEEDS.map((k) => (
            <button key={k} class="speed-card" role="radio" aria-checked={speed === k} aria-pressed={speed === k} onClick={() => setSpeed(k)}>
              <span class="speed-x">×{k}</span>
              <span class="speed-text">
                <span class="speed-name">{t.start.speeds[k][0]}</span>
                <span class="speed-time">{t.start.speeds[k][1]}</span>
              </span>
            </button>
          ))}
        </div>
        <p class="start-note">{t.start.note}</p>
        <button class="btn btn-primary" style="padding:10px 22px;font-size:15px" data-autofocus onClick={() => store.actions.start(speed)}>{t.start.powerOn}</button>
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
    <Dialog title={t.offline.title} onClose={() => store.actions.ackOffline()}
      foot={<button class="btn btn-primary" data-autofocus onClick={() => store.actions.ackOffline()}>{t.offline.continue}</button>}>
      <p>
        {t.offline.away(fmtDuration(capped ? r.cappedFrom : r.realSeconds))}
        {capped && t.offline.capped(fmtDuration(r.realSeconds))}
        {s.settings.speed > 1 && t.offline.speed(s.settings.speed, fmtDuration(r.gameSeconds))}
      </p>
      <dl class="report">
        <dt>{t.offline.credits}</dt><dd class="num big">+{n(s, r.credits)}</dd>
        <dt>{t.offline.ops}</dt><dd class="num">{n(s, r.ops)}</dd>
        <dt>{t.offline.eff}</dt><dd class="num">{fmtPct(r.efficiency)}</dd>
        {r.autoBought > 0 && <><dt>{t.offline.auto}</dt><dd class="num">{r.autoBought}</dd></>}
      </dl>
      {r.researchDone.length > 0 && <p>{t.offline.research(r.researchDone.map((id) => RESEARCH_BY_ID[id]?.name ?? id).join(', '))}</p>}
      <p class="muted" style="font-size:13px">{t.offline.note(fmtPct(r.efficiency))}</p>
    </Dialog>
  );
}

// ---------------------------------------------------------------- toasts
export function Toasts() {
  const store = useGame();
  const now = performance.now();
  const list = store.ui.toasts.filter((x) => x.until > now);
  return (
    <div class="toasts" aria-live="polite" aria-atomic="false">
      {list.map((x) => (
        <div key={x.id} class={`toast tk-${x.kind}`} role="status" onClick={() => store.setUi({ toasts: store.ui.toasts.filter((y) => y.id !== x.id) })}>
          <div class="toast-title">{x.title}</div>
          {x.text && <div class="toast-text">{x.text}</div>}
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
  const tr = track.current;
  if (snap.binding !== tr.cand) { tr.cand = snap.binding; tr.since = now; }
  if (tr.cand !== tr.shown && now - tr.since >= DEBOUNCE_MS) tr.shown = tr.cand;
  const b = tr.shown;
  const openDiag = () => {
    store.setUi({ diagnoseOpen: true, mobileTab: 'system' });
    requestAnimationFrame(() => document.getElementById('diagnostics')?.scrollIntoView({ behavior: s.settings.reducedMotion ? 'auto' : 'smooth', block: 'nearest' }));
  };

  let body;
  if (s.stats.purchases === 0) {
    body = <>
      <Icon name="info" class="st-icon" />
      <span class="banner-title">{t.banner.gettingStarted}</span>
      <span class="banner-text">{t.banner.gettingStartedText}</span>
    </>;
  } else if (b && snap.binding === b) {
    const loss = Math.max(0, snap.potential - snap.income);
    const stacked = RESOURCES.filter((r) => r !== b && snap.caps[r] < snap.demand).sort((x, y) => snap.caps[y] - snap.caps[x]);
    body = <>
      <Icon name="bad" class="st-icon st-bad" />
      <span class="banner-title">{t.diag.title(RESOURCE_NAMES[b])}</span>
      <span class="banner-text">
        {stacked.length > 0 && t.banner.overToo(namesOf(stacked))}
        {t.banner.losing} <span class="num">{rate(s, loss)}</span>{t.banner.ofPotential(fmtPct(loss / Math.max(1e-12, snap.potential)))}
      </span>
      <button class="btn btn-small" onClick={openDiag}>{t.banner.diagnose}</button>
    </>;
  } else if (!snap.binding) {
    body = <>
      <Icon name="ok" class="st-icon st-ok" />
      <span class="banner-title">{t.banner.none}</span>
      <span class="banner-text">{t.banner.noneText}</span>
    </>;
  } else {
    body = <>
      <Icon name="warn" class="st-icon st-warn" />
      <span class="banner-title">{t.banner.analysing}</span>
      <span class="banner-text">{t.banner.analysingText}</span>
    </>;
  }
  return (
    <footer class={`banner ${b && snap.binding === b && s.stats.purchases > 0 ? 'is-bad' : ''}`} aria-live="polite">
      {body}
      {s.events.active.length > 0 && (
        <span class="badge badge-loss" style="margin-left:auto"><Icon name="alert" size={14} /> {t.banner.events(s.events.active.length)}</span>
      )}
    </footer>
  );
}

// ---------------------------------------------------------------- other tab
export function LockedOut({ onPlayHere }: { onPlayHere: () => void }) {
  return (
    <div class="scrim" style="z-index:60">
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="lock-title">
        <div class="modal-head"><h2 class="modal-title" id="lock-title">{t.locked.title}</h2></div>
        <div class="modal-body">
          <p>{t.locked.text}</p>
        </div>
        <div class="modal-foot"><button class="btn btn-primary" onClick={onPlayHere}>{t.locked.play}</button></div>
      </div>
    </div>
  );
}
