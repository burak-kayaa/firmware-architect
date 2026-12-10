// Mission Control on the bench (final mission): the offer over the probe scene, the preparations, the bar with the
// instructions and controls while a game runs, and the stars at the end. The games draw on the probe canvas itself.

import { useEffect, useRef } from 'preact/hooks';
import { COOL_PER_STAR, MAX_STARS, MINIS, MINI_BY_ID, PREPS, starTotal, type MiniId } from '../core/content/minigames.ts';
import { miniContext, miniNow, miniPlayable, prepPicks } from '../core/game/control.ts';
import type { MiniKey } from '../core/minigames/base.ts';
import { Ascent } from '../core/minigames/ascent.ts';
import { useGame } from '../app/store.ts';
import { miniKey } from '../app/actions.ts';
import { INTEGRITY_MAX } from '../core/content/mission.ts';
import { fmtDuration } from '../core/format.ts';
import type { GameState } from '../core/game/state.ts';
import { Icon } from './icons.tsx';
import { t } from '../i18n/index.ts';

export function Stars({ k, of = 3 }: { k: number; of?: number }) {
  return (
    <span class="stars" role="img" aria-label={`${k}/${of}`}>
      {Array.from({ length: of }, (_, i) => <span key={i} class={i < k ? 'is-on' : ''}><Icon name="star" size={14} /></span>)}
    </span>
  );
}

/** What the probe's equipment and the preparations change in this game. */
function notes(s: GameState, id: MiniId): string[] {
  const C = t.mission.control;
  const ctx = miniContext(s);
  const out: string[] = [];
  const up: Partial<Record<MiniId, boolean>> = { bits: ctx.scrub, rails: ctx.latchup, attitude: ctx.optical, sequence: ctx.fdir, prep: ctx.fdir };
  if (up[id] && C.upgraded[id]) out.push(C.upgraded[id]);
  const prep = PREPS.find((p) => p.helps === id && ctx.prep.includes(p.id));
  if (prep) out.push(`${C.preps[prep.id].name}: ${C.preps[prep.id].effect}`);
  return out;
}

/** Over the probe scene: the offer, the preparations or the result. */
export function MiniOverlay() {
  const store = useGame();
  const s = store.state;
  const session = store.mini;
  const C = t.mission.control;
  if (session?.result !== null && session?.result !== undefined) {
    const k = session.result;
    return (
      <div class="mini-card is-result" role="status">
        <span class="mini-title">{C.names[session.id]}</span>
        <Stars k={k} />
        <span class="mini-text">{C.results[k]}{session.repaired > 0 ? ` ${C.repaired(session.repaired)}` : ''}{session.id === 'attitude' && k > 0 ? ` ${C.cooled(k * COOL_PER_STAR)}` : ''}</span>
        {k < 2 && session.id !== 'prep' && <span class="mini-note">{C.lesson.tip(C.lessons[session.id].tip)}</span>}
        <button class="btn btn-small" onClick={() => store.actions.closeMini()}>{C.close}</button>
      </div>
    );
  }
  if (session?.id === 'prep') return <Preps />;
  if (session) return null;
  const def = miniPlayable(s);
  const now = miniNow(s);
  if (!def || !now || s.mission!.stars[def.id] !== undefined || store.ui.miniSkipped === miniKey(s, def.id)) return null;
  return (
    <div class="mini-card" role="region" aria-label={C.offer}>
      <span class="mini-kicker"><Icon name="probe" size={12} /> {C.offer}</span>
      <span class="mini-title">{C.names[def.id]}</span>
      <p class="mini-text">{C.story[def.id]}</p>
      <div class="mini-actions">
        <button class="btn btn-primary" onClick={() => store.actions.startMini(def.id)}><Icon name="play" size={12} /> {C.play}</button>
        {def.id !== 'prep' && store.actions.lessonSeen(def.id) && <button class="btn btn-quiet" onClick={() => store.actions.startMini(def.id, true)}>{C.lesson.title}</button>}
        <button class="btn btn-quiet" onClick={() => store.actions.skipMini()}>{C.skip}</button>
      </div>
      <span class="mini-note">{C.optional(fmtDuration(now.left))}</span>
    </div>
  );
}

function Preps() {
  const store = useGame();
  const C = t.mission.control;
  const picks = store.mini!.picks;
  const max = prepPicks(store.state);
  return (
    <div class="mini-card is-wide" role="group" aria-label={C.names.prep}>
      <span class="mini-title">{C.names.prep}</span>
      <p class="mini-text">{C.how.prep(max)}</p>
      {notes(store.state, 'prep').map((x) => <p key={x} class="mini-note">{x}</p>)}
      <div class="mini-preps">
        {PREPS.map((p) => {
          const on = picks.includes(p.id);
          return (
            <button key={p.id} class="mini-prep" aria-pressed={on} disabled={!on && picks.length >= max} onClick={() => store.actions.togglePrep(p.id)}>
              <b>{C.preps[p.id].name}</b>
              <span>{C.names[p.helps]}: {C.preps[p.id].effect}</span>
            </button>
          );
        })}
      </div>
      <div class="mini-actions">
        <button class="btn btn-primary" disabled={picks.length === 0} onClick={() => store.actions.sendPreps()}>{C.send(picks.length, max)}</button>
        <button class="btn btn-quiet" onClick={() => store.actions.quitMini()}>{C.quit}</button>
      </div>
    </div>
  );
}

const KEYS: Record<string, MiniKey> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  Space: 'act', Enter: 'act', NumpadEnter: 'act', Backspace: 'back', Delete: 'back',
};
for (const k of ['1', '2', '3', '4', '5', '6'] as const) { KEYS[`Digit${k}`] = k; KEYS[`Numpad${k}`] = k; }

/** Under the canvas while a game runs: what to do, the time left and the controls. Also owns the keyboard. */
export function MiniBar() {
  const store = useGame();
  const s = store.state;
  const session = store.mini;
  const C = t.mission.control;
  const playing = session !== null && session.game !== null && !session.lesson && session.result === null;
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!playing) return;
    const on = (down: boolean) => (e: KeyboardEvent) => {
      const k = KEYS[e.code];
      const cur = store.mini;
      if (!k || !cur?.game || cur.result !== null || store.ui.modal || store.state.settings.paused || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select')) return;
      if (k === 'act' && target?.closest('button, a')) return;       // a focused button still works
      e.preventDefault();
      e.stopImmediatePropagation();                                  // not a manual operation on the ground
      if (cur.ready > 0 || (down && e.repeat)) return;
      cur.game.key(k, down);
    };
    const kd = on(true), ku = on(false);
    const blur = () => { const g = store.mini?.game; if (g) { g.release(); g.key('left', false); g.key('right', false); } };
    window.addEventListener('keydown', kd, true);
    window.addEventListener('keyup', ku, true);
    window.addEventListener('blur', blur);
    (document.activeElement as HTMLElement | null)?.blur?.();
    barRef.current?.scrollIntoView({ block: 'nearest' });
    return () => {
      window.removeEventListener('keydown', kd, true);
      window.removeEventListener('keyup', ku, true);
      window.removeEventListener('blur', blur);
    };
  }, [store, playing, session?.id]);

  if (session?.lesson && session.result === null) return <LessonBar />;
  if (!playing) {
    const def = session ? null : miniPlayable(s);
    const again = def && (s.mission!.stars[def.id] !== undefined || store.ui.miniSkipped === miniKey(s, def.id));
    if (!def || !again) return null;
    return (
      <div class="mini-bar is-again">
        <span class="mini-kicker"><Icon name="probe" size={12} /> {C.title}</span>
        {def.id !== 'prep' && store.actions.lessonSeen(def.id) && <button class="btn btn-quiet btn-small" onClick={() => store.actions.startMini(def.id, true)}>{C.lesson.title}</button>}
        <button class="btn btn-small" onClick={() => store.actions.startMini(def.id)}>
          <Icon name="play" size={11} /> {s.mission!.stars[def.id] !== undefined ? C.again(C.names[def.id]) : C.playNow(C.names[def.id])}
        </button>
      </div>
    );
  }
  const g = session.game!;
  const id = session.id as Exclude<MiniId, 'prep'>;
  const how = id === 'ascent' ? (g instanceof Ascent && (g.part === 'stars' || g.part === 'starGap') ? C.how.ascentStars : C.how.ascent) : C.how[id];
  const hold = (key: 'left' | 'right') => ({
    onPointerDown: (e: PointerEvent) => { e.preventDefault(); if (session.ready <= 0) g.key(key, true); },
    onPointerUp: () => g.key(key, false), onPointerLeave: () => g.key(key, false), onPointerCancel: () => g.key(key, false),
    onContextMenu: (e: Event) => e.preventDefault(),
  });
  return (
    <div class="mini-bar" ref={barRef} role="region" aria-label={C.names[id]}>
      <span class="bar mini-time" aria-hidden="true"><span class="bar-fill" style={{ width: `${(1 - g.progress()) * 100}%` }} /></span>
      <div class="mini-bar-row">
        <b class="mini-bar-name">{C.names[id]}</b>
        <span class="mini-how">{how}</span>
        <button class="btn btn-quiet btn-small" onClick={() => store.actions.quitMini()}>{C.quit}</button>
      </div>
      {id === 'attitude' && (
        <div class="mini-pads">
          <button class="btn mini-pad" aria-label={C.left} {...hold('left')}>◀</button>
          <button class="btn mini-pad" aria-label={C.right} {...hold('right')}>▶</button>
        </div>
      )}
      {g instanceof Ascent && g.part !== 'stars' && g.part !== 'starGap' && (
        <div class="mini-pads"><button class="btn btn-primary mini-pad" onPointerDown={(e) => { e.preventDefault(); if (session.ready <= 0) g.key('act', true); }} onClick={(e) => { if (e.detail === 0 && session.ready <= 0) g.key('act', true); }}>{C.separate}</button></div>
      )}
      {notes(s, id).map((x) => <p key={x} class="mini-note">{x}</p>)}
      {s.mission!.phase === 'storm' && <MiniHealth />}
    </div>
  );
}

/** Under the demonstration on the canvas: the goal and the three steps it walks through. The game waits. */
function LessonBar() {
  const store = useGame();
  const { id, lesson } = store.mini!;
  const C = t.mission.control;
  const L = C.lessons[id];
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (store.ui.modal || store.ui.cinema || store.state.settings.paused || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.target as HTMLElement | null)?.closest('button, a, input, textarea, select')) return;
      if (e.code === 'Space' || e.key === 'Enter') store.actions.beginMini();
      else if (e.key === 'Escape') store.actions.quitMini();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', key, true);
    (document.activeElement as HTMLElement | null)?.blur?.();
    // the demonstration above belongs on screen too
    const frame = ref.current?.closest('.board-frame');
    if ((frame?.getBoundingClientRect().top ?? 0) < 0) window.scrollTo(0, 0);
    return () => window.removeEventListener('keydown', key, true);
  }, [store]);
  return (
    <div class="mini-bar mini-lesson" ref={ref} role="region" aria-label={C.lesson.title}>
      <div class="mini-bar-row">
        <b class="mini-bar-name">{C.names[id]}</b>
        <span class="mini-goal">{L.goal}</span>
        <span class="mini-kicker">{C.lesson.demo}</span>
      </div>
      <ol class="lesson-steps">
        {L.steps.map((x, i) => <li key={i} class={lesson!.step === i ? 'is-on' : ''} aria-current={lesson!.step === i ? 'step' : undefined}>{x}</li>)}
      </ol>
      <p class="lesson-tip">{C.lesson.tip(L.tip)}</p>
      {notes(store.state, id).map((x) => <p key={x} class="mini-note">{x}</p>)}
      <div class="mini-actions">
        <button class="btn btn-primary" onClick={() => store.actions.beginMini()}><Icon name="play" size={12} /> {C.lesson.start}</button>
        <button class="btn btn-quiet" onClick={() => store.actions.quitMini()}>{C.lesson.back}</button>
        <span class="mini-note">{C.lesson.waits}</span>
      </div>
    </div>
  );
}

/** The storm goes on during a game: its one vital number stays visible. */
function MiniHealth() {
  const m = useGame().state.mission!;
  const pct = (m.integrity / INTEGRITY_MAX) * 100;
  return (
    <div class="mini-health">
      <span>{t.mission.integrity}</span>
      <span class="bar" aria-hidden="true"><span class={`bar-fill ${pct < 35 ? 'is-bad' : pct < 65 ? 'is-warn' : 'is-ok'}`} style={{ width: `${pct}%` }} /></span>
      <span class="num">{Math.round(m.integrity)}</span>
    </div>
  );
}

/** The stars of this flight, game by game (Mission tab). */
export function ControlStars({ rewards = false }: { rewards?: boolean }) {
  const m = useGame().state.mission!;
  const C = t.mission.control;
  const total = starTotal(m.stars);
  return (
    <div class="ms-control">
      <h3 class="ms-h">{C.title} <span class="num">{total}/{MAX_STARS}</span></h3>
      <ul class="ms-stars">
        {MINIS.map((d) => (
          <li key={d.id} class={m.stars[d.id] === undefined ? 'is-todo' : ''}><span>{C.names[MINI_BY_ID[d.id].id]}</span><Stars k={m.stars[d.id] ?? 0} /></li>
        ))}
      </ul>
      {!rewards && <p class="ms-help">{C.help}</p>}
    </div>
  );
}
