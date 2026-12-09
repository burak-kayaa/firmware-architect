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

export function Bench() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const p = platformLine(s, snap, statsOf(s));
  return (
    <div class="column col-bench bench">
      <div class="board-frame">
        <BoardView />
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
