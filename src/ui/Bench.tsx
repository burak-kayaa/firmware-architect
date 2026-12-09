// Centre column: the bench. The board (canvas), the manual operation button, system events and the log.

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { clickValue, snapshotOf, statsOf } from '../core/game/engine.ts';
import { EVENT_BY_ID } from '../core/content/events.ts';
import { fmtDuration } from '../core/format.ts';
import { useGame } from '../app/store.ts';
import { createBoardRenderer, type BoardRenderer } from '../render/board.ts';
import { H, W, hoverBox, type Rect } from '../render/layout.ts';
import { partInfo, type PartInfo } from './partInfo.ts';
import { Icon } from './icons.tsx';
import { clock, n, platformLine } from './helpers.ts';
import { t } from '../i18n/index.ts';
import { logText } from '../i18n/log.ts';
import { createProbeRenderer } from '../render/probe.ts';
import {
  autoFixAfter, canBuildSpare, commandPending, conditionsOf, flightEval, inFlight, retryEasing, scienceRatio, spareCost,
} from '../core/game/mission.ts';
import { CRUISE_S, FLIGHT_EVENT_BY_ID, INTEGRITY_MAX, SAFE_S, WAVES } from '../core/content/mission.ts';
import { fmtPct } from '../core/format.ts';

export function Bench() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const p = platformLine(s, snap, statsOf(s));
  const m = s.mission;
  const probeOn = m !== null && m.phase !== 'prep';
  const showProbe = probeOn && store.ui.benchView === 'probe';
  return (
    <div class="column col-bench bench">
      <div class="board-frame">
        {showProbe ? <ProbeView /> : <BoardView />}
        {probeOn && (
          <div class="view-toggle seg" role="group" aria-label={t.mission.viewAria}>
            <button aria-pressed={showProbe} onClick={() => store.setUi({ benchView: 'probe' })}><Icon name="probe" size={11} /> {t.mission.viewProbe}</button>
            <button aria-pressed={!showProbe} onClick={() => store.setUi({ benchView: 'ground' })}>{t.mission.viewGround}</button>
          </div>
        )}
        {showProbe && <StormHud />}
        {m?.phase === 'safe' && <SafeMode />}
        {s.settings.paused && (
          <div class="paused-overlay" role="status">
            <span class="paused-title"><Icon name="pause" /> {t.bench.paused}</span>
            <span class="paused-text">{t.bench.pausedText}</span>
            <button class="btn btn-primary btn-small" onClick={() => store.actions.setPaused(false)}><Icon name="play" /> {t.bench.resume}</button>
          </div>
        )}
        <p class="platform"><strong>{p.chip}</strong>: {p.detail}</p>
      </div>
      <div class="bench-row">
        <button class="manual" onClick={() => store.actions.manualOp()} title={t.bench.manualTitle} disabled={s.settings.paused}>
          <span class="manual-label">{t.bench.manual}</span>
          <span class="manual-value num">{t.bench.manualValue(n(s, clickValue(s)))}</span>
        </button>
        <Events />
      </div>
      {inFlight(m) && <FlightEvents />}
      <section class="panel">
        <div class="panel-head"><h2 class="panel-title">{t.bench.log}</h2></div>
        <div class="panel-body">
          <ul class="log">
            {s.log.slice(-8).reverse().map((l) => (
              <li key={l.n}><span class="t num">{clock(l.t)}</span><span class={`k-${l.kind}`}>{logText(l)}</span></li>
            ))}
            {s.log.length === 0 && <li><span class="t num">0:00</span><span>{t.bench.waiting}</span></li>}
          </ul>
        </div>
      </section>
    </div>
  );
}

function Events() {
  const store = useGame();
  const s = store.state;
  if (!s.events.active.length) {
    return <div class="events"><p class="no-events">{t.bench.noEvents}</p></div>;
  }
  return (
    <div class="events" aria-live="polite">
      {s.events.active.map((e) => {
        const def = EVENT_BY_ID[e.id];
        if (!def) return null;
        const total = e.remaining + e.age;
        return (
          <div class="event" key={e.id}>
            <span class="event-name"><Icon name="alert" /> {def.name}</span>
            <button class="btn btn-danger btn-small" onClick={() => store.actions.fix(e.id)}>{def.fix}</button>
            <span class="event-desc">{def.desc} {t.bench.clears(fmtDuration(e.remaining / s.settings.speed))}</span>
            <span class="bar" aria-hidden="true"><span class="bar-fill" style={{ width: `${(e.remaining / total) * 100}%` }} /></span>
            <span class="event-prev">{t.bench.prevent(def.prevention)}</span>
          </div>
        );
      })}
    </div>
  );
}

/** The probe scene (final mission), drawn every frame like the board. */
function ProbeView() {
  const store = useGame();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const r = createProbeRenderer(canvas);
    const off = fitCanvas(canvas);
    const stop = store.loop.onFrame((dt) => { if (canvas.offsetParent !== null) r.draw(store.state, dt); });
    r.draw(store.state, 0);
    return () => { stop(); off(); r.destroy(); };
  }, [store]);
  return <canvas ref={ref} class="board-canvas" width={W} height={H} role="img" aria-label={t.mission.hud} />;
}

/** Largest integer scale of the 320×180 canvas that fits its frame. Returns the cleanup. */
function fitCanvas(canvas: HTMLCanvasElement): () => void {
  const frame = canvas.parentElement!;
  const fit = () => {
    const dpr = window.devicePixelRatio || 1;
    const avail = Math.max(160, frame.clientWidth - 16);
    const k = Math.max(1, Math.floor((avail * dpr) / 320));
    canvas.style.width = `${(320 * k) / dpr}px`;
    canvas.style.height = `${(180 * k) / dpr}px`;
  };
  fit();
  const ro = new ResizeObserver(fit);
  ro.observe(frame);
  return () => ro.disconnect();
}

/** Storm status over the probe scene: phase, Mission Integrity, science share, flux and light delay. */
function StormHud() {
  const s = useGame().state;
  const m = s.mission!;
  const T = t.mission;
  const c = conditionsOf(m);
  const wave = m.phase === 'storm' || m.phase === 'safe' ? WAVES[Math.max(0, m.wave)] : null;
  const label = m.phase === 'cruise' ? T.stormIn(fmtDuration(Math.max(0, CRUISE_S - m.t))) : wave ? T.waves[wave.id] : T.phase[m.phase];
  const integ = m.integrity / INTEGRITY_MAX;
  return (
    <div class="storm-hud" role="status" aria-label={T.hud}>
      <div class="storm-hud-wave"><b>{label}</b>{wave && m.phase === 'storm' && <span class="num muted"> {clock(wave.end - m.stormT)}</span>}</div>
      {m.phase !== 'done' && (
        <div class="storm-hud-row">
          <span>{T.integrity}</span>
          <span class="bar storm-hud-bar" aria-hidden="true"><span class={`bar-fill ${integ < 0.3 ? 'is-bad' : integ < 0.6 ? 'is-warn' : 'is-ok'}`} style={{ width: `${integ * 100}%` }} /></span>
          <span class="num">{Math.round(m.integrity)}</span>
        </div>
      )}
      <div class="storm-hud-row num">
        <span>{T.scienceShare} {fmtPct(m.phase === 'done' ? m.ratio : scienceRatio(m))}</span>
        {m.phase !== 'done' && <span>· {T.delay} {fmtDuration(c.delay)}</span>}
        {m.phase === 'storm' && <span>· {T.flux} {fmtPct(c.flux)}</span>}
      </div>
      {m.phase === 'storm' && c.blackout && <div class="storm-hud-alert">{T.blackout}</div>}
      {m.phase === 'storm' && !c.blackout && c.downlink < 1 && <div class="storm-hud-warn">{T.downlink(fmtPct(c.downlink))}</div>}
    </div>
  );
}

function SafeMode() {
  const store = useGame();
  const s = store.state;
  const m = s.mission!;
  const T = t.mission;
  return (
    <div class="safe-overlay" role="alertdialog" aria-labelledby="safe-title">
      <span id="safe-title" class="safe-title"><Icon name="warn" /> {T.safeTitle} <span class="num">({m.safeModes})</span></span>
      <p class="safe-text">{T.safeText}</p>
      <p class="safe-text">{T.safeEasier(fmtPct(1 - retryEasing(m)))}</p>
      <p class="safe-text muted">{T.safePatch}</p>
      <span class="num">{T.resumeIn(fmtDuration(Math.max(0, SAFE_S - m.t)))}</span>
      <div class="safe-actions">
        <button class="btn btn-primary btn-small" onClick={() => store.actions.resumeFromSafe()}>{T.resumeNow}</button>
        <button class="btn btn-small" disabled={!canBuildSpare(s)} onClick={() => store.actions.buildSpare()}>{T.spare(n(s, spareCost(s)))}</button>
      </div>
    </div>
  );
}

/** Faults on board the probe: each can be repaired by a command from Earth, which arrives after the light delay. */
function FlightEvents() {
  const store = useGame();
  const s = store.state;
  const m = s.mission!;
  const T = t.mission;
  const stats = flightEval(s).stats;
  return (
    <section class="panel flight-events" aria-live="polite">
      <div class="panel-head"><h2 class="panel-title"><Icon name="probe" size={13} /> {T.hud}</h2></div>
      <div class="panel-body events">
        {m.events.length === 0 && <p class="no-events">{T.noEvents}</p>}
        {m.events.map((e) => {
          const def = FLIGHT_EVENT_BY_ID[e.id];
          if (!def) return null;
          const pending = m.uplink.find((u) => u.kind === 'fix' && u.id === e.id);
          const auto = autoFixAfter(stats, e.id);
          const total = e.remaining + e.age;
          const status = pending ? T.inFlight(fmtDuration(Math.max(0, pending.eta - m.clock)))
            : Number.isFinite(auto) ? T.autoIn(fmtDuration(Math.max(0, auto - e.age)))
            : def.burns ? T.burnsIn(fmtDuration(e.remaining))
            : T.clearsIn(fmtDuration(e.remaining));
          return (
            <div class={`event ${def.burns ? 'is-burning' : ''}`} key={e.id}>
              <span class="event-name"><Icon name="alert" /> {def.name}</span>
              <button class="btn btn-danger btn-small" disabled={m.phase !== 'storm' || commandPending(m, e.id)} onClick={() => store.actions.sendFix(e.id)}>
                {T.send}: {def.fix}
              </button>
              <span class="event-desc">{def.desc} <b class={pending ? 'up' : ''}>{status}</b></span>
              <span class="bar" aria-hidden="true"><span class="bar-fill" style={{ width: `${(e.remaining / total) * 100}%` }} /></span>
              <span class="event-prev">{t.bench.prevent(def.prevention)}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** The pixel-art board: 320×180 internal pixels at the largest integer scale that fits. Hovering a component
 *  (or tapping it on a touch screen) outlines it and shows a card: what it is, what it does, how it is doing. */
export function BoardView() {
  const store = useGame();
  const ref = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<BoardRenderer | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const r = createBoardRenderer(canvas);
    renderer.current = r;
    const frame = canvas.parentElement!;
    const fit = () => {
      const dpr = window.devicePixelRatio || 1;
      const avail = Math.max(160, frame.clientWidth - 16);
      const k = Math.max(1, Math.floor((avail * dpr) / 320));
      canvas.style.width = `${(320 * k) / dpr}px`;
      canvas.style.height = `${(180 * k) / dpr}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(frame);
    // A hidden board (another tab on narrow screens, a collapsed peek) skips drawing. Its renderer then sees
    // the new configuration on the first visible frame, so the parts installed meanwhile pop in right then.
    const off = store.loop.onFrame((dt) => { if (canvas.offsetParent !== null) r.draw(store.state, dt); });
    r.draw(store.state, 0);
    return () => { off(); ro.disconnect(); r.destroy(); renderer.current = null; };
  }, [store]);

  const show = (id: string | null) => {
    renderer.current?.setHover(id);
    setHover(id);
  };
  const partAt = (e: PointerEvent): string | null => {
    const c = ref.current!, rect = c.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((e.clientX - rect.left) * W) / rect.width, y = ((e.clientY - rect.top) * H) / rect.height;
    return renderer.current?.hit(x, y)?.id ?? null;
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const id = partAt(e);
    if (id !== hover) show(id);
  };
  const onLeave = (e: PointerEvent) => { if (e.pointerType !== 'touch') show(null); };
  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    const id = partAt(e);
    show(id === hover ? null : id);
  };

  const s = store.state;
  const layout = renderer.current?.layout() ?? null;
  const part = hover && layout && !s.settings.paused ? layout.byId.get(hover) ?? null : null;
  const info = part && layout ? partInfo(s, layout, part) : null;
  return (
    <>
      <canvas ref={ref} class={`board-canvas ${info ? 'is-hovering' : ''}`} width={W} height={H} role="img" aria-label={t.bench.boardAria}
        onPointerMove={onMove} onPointerLeave={onLeave} onPointerDown={onDown} />
      {info && part && layout && <PartCard info={info} canvas={ref.current} box={hoverBox(layout, part)} />}
    </>
  );
}

/** The hover card, placed above the component (below it when there is no room) and kept inside the frame. */
function PartCard({ info, canvas, box }: { info: PartInfo; canvas: HTMLCanvasElement | null; box: Rect }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current, frame = canvas?.parentElement;
    if (!el || !canvas || !frame) return;
    const k = canvas.clientWidth / W;
    const left = canvas.offsetLeft + (box.x + box.w / 2) * k;
    const top = canvas.offsetTop + (box.y - 1) * k;
    const bottom = canvas.offsetTop + (box.y + box.h + 1) * k;
    const w = el.offsetWidth, h = el.offsetHeight, gap = 6;
    const x = Math.max(4, Math.min(frame.clientWidth - w - 4, left - w / 2));
    const y = top - h - gap >= 4 ? top - h - gap : Math.min(frame.clientHeight - h - 4, bottom + gap);
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
  });
  return (
    <div ref={ref} class="part-card" role="tooltip">
      <div class="part-card-title">{info.title}</div>
      <div class="part-card-src">{info.source}</div>
      <p class="part-card-role">{info.role}</p>
      {info.rows.length > 0 && (
        <dl class="part-card-rows">
          {info.rows.map((r) => (
            <div key={r.label} class={r.tone ? `tone-${r.tone}` : ''}>
              <dt>{r.dot && <i class={`dot tone-${r.dot}`} />}{r.label}</dt>
              <dd class={r.dot ? '' : 'num'}>{r.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {info.note && <p class="part-card-note">{info.note}</p>}
      {info.bottleneck && <p class="part-card-alert"><Icon name="bad" size={13} /> {info.bottleneck}</p>}
    </div>
  );
}
