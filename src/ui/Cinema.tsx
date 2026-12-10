// The launch sequence over the whole screen (final mission). The picture grows out of the bench, plays, and settles
// back into the bench; the game stands still meanwhile (app/loop.ts). Not shown when motion is reduced.

import { useEffect, useRef, useState } from 'preact/hooks';
import { miniPlayable } from '../core/game/control.ts';
import { CAPTIONS, DEPLOY_S, SOUNDS, UP_S, createLaunchRenderer } from '../render/launch.ts';
import { H, W } from '../render/layout.ts';
import { useGame } from '../app/store.ts';
import { Icon } from './icons.tsx';
import { t as tx } from '../i18n/index.ts';

const MOVE_MS = 700;            // growing out of the bench and back (styles.css: .cinema-canvas)
const CHOICE_S = 12;            // without an answer the flight goes on by itself

/** Where the picture rests: it fills a wide screen, and fits a tall one. */
function stage(): { x: number; y: number; w: number; h: number } {
  const vw = window.innerWidth, vh = window.innerHeight;
  const k = vw / vh >= 1.2 ? Math.max(vw / W, vh / H) : Math.min(vw / W, vh / H);
  const w = W * k, h = H * k;
  return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
}

/** The transform that puts the picture on the bench canvas (null: no bench in sight). */
function onBench(): string | null {
  const r = document.querySelector('.board-frame .board-canvas')?.getBoundingClientRect();
  if (!r || r.width < 1 || r.bottom < 0 || r.top > window.innerHeight) return null;
  const s = stage();
  return `translate(${r.left - s.x}px, ${r.top - s.y}px) scale(${r.width / s.w}, ${r.height / s.h})`;
}

export function Cinema() {
  const store = useGame();
  const cinema = store.ui.cinema!;
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  const [on, setOn] = useState(false);
  const [caption, setCaption] = useState(-1);
  const [choice, setChoice] = useState(false);

  useEffect(() => {
    const c = canvas.current!;
    const r = createLaunchRenderer(c);
    let last = '';
    let played = 0;
    const paint = (dt: number) => {
      const cur = store.ui.cinema;
      if (!cur) return;
      if (cur.part !== last) {
        last = cur.part;
        played = 0;
        clock.current = cur.out ? DEPLOY_S : 0;        // skipped: straight to the last picture
        setChoice(false);
      }
      clock.current += Math.min(0.1, Math.max(0, dt));
      const time = clock.current;
      r.draw(store.state, cur.part, time, dt);
      if (cur.out) return;
      const sounds = SOUNDS[cur.part];
      for (; played < sounds.length && sounds[played].at <= time; played++) store.audio.play(sounds[played].sfx);
      let i = -1;
      CAPTIONS[cur.part].forEach((x, k) => { if (time >= x.at) i = k; });
      setCaption(i);
      if (cur.part === 'deploy') { if (time >= DEPLOY_S) store.actions.cinemaOut(); return; }
      if (time < UP_S) return;
      const mayFly = miniPlayable(store.state)?.id === 'ascent';
      if (!mayFly || time > UP_S + CHOICE_S) store.actions.cinemaWatch();
      else setChoice(true);
    };
    const stop = store.loop.onFrame(paint);
    paint(0);
    root.current?.focus({ preventScroll: true });
    // launched from the bottom of a long page: bring the bench back, the picture settles there
    if ((document.querySelector('.board-frame')?.getBoundingClientRect().top ?? 0) < 0) window.scrollTo(0, 0);
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
    return () => { stop(); cancelAnimationFrame(raf); r.destroy(); };
  }, [store]);

  useEffect(() => {
    if (!cinema.out) return;
    setOn(false);
    store.audio.hush();
    const id = window.setTimeout(() => store.actions.cinemaEnd(), MOVE_MS);
    return () => window.clearTimeout(id);
  }, [store, cinema.out]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (store.ui.cinema?.out) return;
      if (e.key === 'Escape') { e.preventDefault(); store.actions.cinemaSkip(); }
      else if (e.code === 'Space' && !(e.target as HTMLElement | null)?.closest('button')) e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [store]);

  const s = stage();
  const away = on ? null : onBench();
  const C = tx.mission.cinema;
  const line = caption >= 0 ? CAPTIONS[cinema.part][caption]?.id : undefined;
  return (
    <div class={`cinema ${on ? 'is-on' : ''}`} ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={C.title}>
      <canvas ref={canvas} class="cinema-canvas" width={W} height={H} aria-hidden="true"
        style={{ left: `${s.x}px`, top: `${s.y}px`, width: `${s.w}px`, height: `${s.h}px`, transform: on ? 'none' : away ?? 'none', opacity: on || away ? 1 : 0 }} />
      {!cinema.out && (
        <div class="cinema-foot">
          {store.state.name && !choice && <p class="cinema-name">{store.state.name}</p>}
          <p class="cinema-caption" aria-live="polite">{line && !choice && <span key={line}>{C.captions[line]}</span>}</p>
          {choice ? (
            <div class="mini-card cinema-card">
              <span class="mini-kicker"><Icon name="probe" size={12} /> {tx.mission.control.offer}</span>
              <span class="mini-title">{C.choice}</span>
              <p class="mini-text">{tx.mission.control.story.ascent}</p>
              <div class="mini-actions">
                <button class="btn btn-primary" ref={(b) => { if (b && !b.dataset.focused) { b.dataset.focused = '1'; b.focus(); } }} onClick={() => store.actions.cinemaFly()}><Icon name="play" size={12} /> {tx.mission.control.play}</button>
                <button class="btn btn-quiet" onClick={() => store.actions.cinemaWatch()}>{C.watch}</button>
              </div>
            </div>
          ) : <button class="btn btn-quiet btn-small" onClick={() => store.actions.cinemaSkip()}>{tx.mission.endSkip}</button>}
        </div>
      )}
    </div>
  );
}
