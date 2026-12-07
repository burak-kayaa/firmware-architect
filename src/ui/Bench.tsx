// Centre column: the bench. The board (canvas), the manual operation button, system events and the log.

import { useEffect, useRef } from 'preact/hooks';
import { clickValue, snapshotOf, statsOf } from '../core/game/engine.ts';
import { EVENT_BY_ID } from '../core/content/events.ts';
import { fmtDuration } from '../core/format.ts';
import { useGame } from '../app/store.ts';
import { createBoardRenderer } from '../render/board.ts';
import { Icon } from './icons.tsx';
import { clock, n, platformLine } from './helpers.ts';

export function Bench() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const p = platformLine(s, snap, statsOf(s));
  return (
    <div class="column col-bench bench">
      <div class="board-frame">
        <BoardView />
        <p class="platform"><strong>{p.chip}</strong>: {p.detail}</p>
      </div>
      <div class="bench-row">
        <button class="manual" onClick={() => store.actions.manualOp()} title="Process one sample by hand (Space)">
          <span class="manual-label">Process a sample</span>
          <span class="manual-value num">+{n(s, clickValue(s))} credits</span>
        </button>
        <Events />
      </div>
      <section class="panel">
        <div class="panel-head"><h2 class="panel-title">System log</h2></div>
        <div class="panel-body">
          <ul class="log">
            {s.log.slice(-8).reverse().map((l) => (
              <li key={l.n}><span class="t num">{clock(l.t)}</span><span class={`k-${l.kind}`}>{l.text}</span></li>
            ))}
            {s.log.length === 0 && <li><span class="t num">0:00</span><span>Waiting for power.</span></li>}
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
    return <div class="events"><p class="no-events">No system events. Problems appear only when the design makes them plausible.</p></div>;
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
            <span class="event-desc">{def.desc} Clears by itself in {fmtDuration(e.remaining / s.settings.speed)}.</span>
            <span class="bar" aria-hidden="true"><span class="bar-fill" style={{ width: `${(e.remaining / total) * 100}%` }} /></span>
            <span class="event-prev">Prevent it: {def.prevention}</span>
          </div>
        );
      })}
    </div>
  );
}

/** The pixel-art board: 320×180 internal pixels at the largest integer scale that fits. */
export function BoardView() {
  const store = useGame();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const renderer = createBoardRenderer(canvas);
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
    const off = store.loop.onFrame((dt) => renderer.draw(store.state, dt));
    renderer.draw(store.state, 0);
    return () => { off(); ro.disconnect(); renderer.destroy(); };
  }, [store]);
  return <canvas ref={ref} class="board-canvas" width={320} height={180} role="img" aria-label="The embedded system on the bench" />;
}
