// Start screen, offline report, toasts, the bottleneck banner and the other-tab lock screen.

import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createProbeRenderer } from '../render/probe.ts';
import { H, W } from '../render/layout.ts';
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
import { MAX_STARS, starTotal } from '../core/content/minigames.ts';
import { t } from '../i18n/index.ts';
import { LanguagePicker } from './LanguagePicker.tsx';
import { NameField } from './NameField.tsx';

// ---------------------------------------------------------------- first screen
export function StartScreen() {
  const store = useGame();
  const [speed, setSpeed] = useState<Speed>(store.state.settings.speed);
  const [name, setName] = useState('');
  return (
    <div class="start" role="dialog" aria-modal="true" aria-labelledby="start-title">
      <div class="start-inner">
        <form class="start-copy" onSubmit={(e) => { e.preventDefault(); store.actions.start(speed, name); }}>
        <div class="start-top">
          <div class="brand"><BrandMark /><span>Firmware Architect</span></div>
          <LanguagePicker label={t.start.language} />
        </div>
        <h1 id="start-title">{t.start.title}</h1>
        <p class="lede">{t.start.lede}</p>
        <div class="speeds" role="radiogroup" aria-label={t.top.speed}>
          {SPEEDS.map((k) => (
            <button key={k} type="button" class="speed-card" role="radio" aria-checked={speed === k} aria-pressed={speed === k} onClick={() => setSpeed(k)}>
              <span class="speed-x">×{k}</span>
              <span class="speed-text">
                <span class="speed-name">{t.start.speeds[k][0]}</span>
                <span class="speed-time">{t.start.speeds[k][1]}</span>
              </span>
            </button>
          ))}
        </div>
        <p class="start-note">{t.start.note}</p>
        <NameField value={name} onChange={setName} />
        <button class="btn btn-primary" style="padding:10px 22px;font-size:15px" data-autofocus type="submit">{t.start.powerOn}</button>
        </form>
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

// ---------------------------------------------------------------- the ending (final mission)
/** The probe drifts out of the heliosphere while the uptime counter runs; then the journey in numbers. */
export function Ending() {
  const store = useGame();
  const s = store.state;
  const m = s.mission;
  const ref = useRef<HTMLCanvasElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const [skipped, setSkipped] = useState(false);
  useEffect(() => {
    const canvas = ref.current!;
    const r = createProbeRenderer(canvas);
    let t0 = 0;
    const off = store.loop.onFrame((dt) => {
      t0 += dt;
      r.draw(store.state, dt, 'ending');
      setElapsed((prev) => (Math.floor(t0 * 4) !== Math.floor(prev * 4) ? t0 : prev));
    });
    r.draw(store.state, 0, 'ending');
    return () => { off(); r.destroy(); };
  }, [store]);
  if (!m || m.phase !== 'done') return null;
  const T = t.mission;
  const reduced = s.settings.reducedMotion;
  const k = reduced || skipped ? 99 : elapsed;
  // uptime: one real second is 41 days of flight; distance grows from 1 AU towards the heliopause (~120 AU)
  const days = Math.floor(k * 41);
  const au = Math.min(160, 1 + k * 3.2);
  const era = Math.max(...Object.keys(s.stats.eraReachedAt).map(Number));
  const close = (next: 'generation' | 'share' | null) => {
    store.actions.showEnding(false);
    store.setUi(next === 'generation' ? { modal: { kind: next } } : next === 'share' ? { benchView: 'probe', modal: { kind: next, card: 'mission' } } : { benchView: 'probe' });
  };
  const rows: [string, string][] = [
    [T.endRows.eras, `${era} · ${t.eras[era]}`],
    [T.endRows.ops, n(s, s.allTimeOps)],
    [T.endRows.bottlenecks, String(s.stats.bottlenecksSolved)],
    [T.endRows.events, String(s.stats.eventsTotal)],
    [T.endRows.grade, `${m.grade ?? '—'} · ${m.grade ? T.gradeText[m.grade] : ''}`],
    [T.endRows.science, fmtPct(m.ratio)],
    [T.endRows.stars, `${starTotal(m.stars)} / ${MAX_STARS}`],
    [T.endRows.hits, `${n(s, Math.floor(m.hits.shield + m.hits.hard + m.hits.ecc))} / ${n(s, Math.floor(m.hits.total))}`],
    [T.endRows.commands, String(m.manual)],
    [T.endRows.time, fmtDuration(s.stats.gameTime)],
  ];
  return (
    <div class="ending" role="dialog" aria-modal="true" aria-labelledby="ending-title">
      <canvas ref={ref} class="ending-canvas" width={W} height={H} aria-hidden="true" />
      <div class="ending-text">
        <h1 id="ending-title" class={`fade ${k > 0.5 ? 'in' : ''}`}>{T.endPassed}</h1>
        <p class={`fade ${k > 3 ? 'in' : ''}`}>
          {T.endUptime} <span class="num ending-uptime">{T.years(Math.floor(days / 365), days % 365)}</span>
        </p>
        <p class={`fade ${k > 6 ? 'in' : ''} num`}>{T.endDistance(au.toFixed(1))}</p>
        <p class={`fade ending-still ${k > 9 ? 'in' : ''}`}>{s.name ? T.endStillNamed(s.name) : T.endStill}</p>
        <div class={`fade ending-journey ${k > 13 ? 'in' : ''}`}>
          <h2>{T.endJourney}</h2>
          <p class="muted">{T.endFrom}</p>
          <dl class="report">{rows.map(([a, b]) => <Fragment key={a}><dt>{a}</dt><dd class="num">{b}</dd></Fragment>)}</dl>
          <p class="muted">{T.endTo}</p>
          <div class="ending-actions">
            <button class="btn btn-primary" onClick={() => close('generation')}>{T.endNext}</button>
            <button class="btn" onClick={() => close('share')}><Icon name="share" size={12} /> {t.share.result}</button>
            <button class="btn" onClick={() => close(null)}>{T.endStay}</button>
          </div>
        </div>
        {k <= 13 && <button class="btn btn-quiet btn-small ending-skip" onClick={() => setSkipped(true)}>{t.mission.endSkip}</button>}
      </div>
    </div>
  );
}
