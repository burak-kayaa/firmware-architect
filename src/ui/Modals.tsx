// Dialogs: settings, achievements, encyclopedia, eras & generations, confirmations, save transfer.

import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  ERA_NAMES, entryUnlocked, perkCost, preview, prestigeAvailable, snapshotOf,
} from '../core/game/engine.ts';
import { ACHIEVEMENTS, BOARD_COLORS } from '../core/content/achievements.ts';
import { ENCYCLOPEDIA, ENTRY_BY_ID, type EntryTopic } from '../core/content/encyclopedia.ts';
import { PERKS, PRESTIGE_CREDIT_UNIT, PRESTIGE_EXPONENT, PRESTIGE_MIN_ERA, prestigePointsFor } from '../core/content/prestige.ts';
import { UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { SPEEDS } from '../core/game/state.ts';
import { fmtDuration, fmtPct } from '../core/format.ts';
import { useGame } from '../app/store.ts';
import { MASK_COLORS } from '../render/palette.ts';
import { Icon } from './icons.tsx';
import { clock, n, rate } from './helpers.ts';

export function Modals() {
  const store = useGame();
  const m = store.ui.modal;
  if (!m) return null;
  switch (m.kind) {
    case 'settings': return <Settings />;
    case 'achievements': return <Achievements />;
    case 'encyclopedia': return <Encyclopedia entry={m.entry} />;
    case 'generation': return <Generation />;
    case 'confirm-install': return <ConfirmInstall id={m.id} />;
    case 'confirm-prestige': return <ConfirmPrestige />;
    case 'confirm-reset': return <ConfirmReset />;
    case 'transfer': return <Transfer />;
  }
}

/** Accessible dialog shell: focus moves in, Escape and the scrim close it, focus returns on close. */
export function Dialog({ title, wide = false, onClose, children, foot }: {
  title: string; wide?: boolean; onClose: () => void; children: ComponentChildren; foot?: ComponentChildren;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Layout effect: focus moves in before the next keystroke can land outside the dialog.
  useLayoutEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const el = ref.current!;
    const first = el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>('button, [href], input, select, textarea');
    first?.focus();
    // Escape closes from anywhere: only one dialog is open at a time.
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); } };
    document.addEventListener('keydown', onEsc);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const items = [...el.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex="0"]')];
      if (!items.length) return;
      const a = items[0], z = items[items.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    el.addEventListener('keydown', onKey);
    return () => { el.removeEventListener('keydown', onKey); document.removeEventListener('keydown', onEsc); prev?.focus?.(); };
  }, []);
  return (
    <div class="scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} class={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div class="modal-head">
          <h2 class="modal-title">{title}</h2>
          <button class="icon-btn" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
        </div>
        <div class="modal-body">{children}</div>
        {foot && <div class="modal-foot">{foot}</div>}
      </div>
    </div>
  );
}

const close = (store: ReturnType<typeof useGame>) => () => store.setUi({ modal: null });

// ---------------------------------------------------------------- settings
function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button class="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

function Settings() {
  const store = useGame();
  const s = store.state;
  const st = s.settings;
  const a = store.actions;
  const [saved, setSaved] = useState<string | null>(null);
  return (
    <Dialog title="Settings" onClose={close(store)}>
      {!store.ui.storageOk && (
        <p class="notice"><Icon name="alert" /> This browser blocks local storage, so progress is lost when the page closes. Copy your save code to keep it.</p>
      )}
      <h3 class="section-title">Game</h3>
      <div class="field">
        <span class="field-label">Game speed</span>
        <div class="speed" role="group" aria-label="Game speed">
          {SPEEDS.map((k) => <button key={k} aria-pressed={st.speed === k} onClick={() => a.setSpeed(k)}>×{k}</button>)}
        </div>
        <span class="field-help">Everything runs faster, including research and offline progress. Change it at any time.</span>
      </div>
      <div class="field">
        <span class="field-label">Ask before purchases that lower income</span>
        <Switch on={st.confirmLoss} label="Ask before purchases that lower income" onChange={(v) => a.settings({ confirmLoss: v })} />
        <span class="field-help">Some upgrades trade income for something else, like a higher sampling rate that the CPU cannot keep up with yet.</span>
      </div>
      <div class="field">
        <span class="field-label">Number format</span>
        <div class="speed" role="group" aria-label="Number format">
          <button aria-pressed={st.notation === 'suffix'} onClick={() => a.settings({ notation: 'suffix' })}>1.23M</button>
          <button aria-pressed={st.notation === 'scientific'} onClick={() => a.settings({ notation: 'scientific' })}>1.23e6</button>
        </div>
      </div>
      <h3 class="section-title">Sound and motion</h3>
      <div class="field">
        <span class="field-label">Sound effects</span>
        <Switch on={st.sfx} label="Sound effects" onChange={(v) => a.settings({ sfx: v })} />
      </div>
      <div class="field">
        <span class="field-label">Music</span>
        <Switch on={st.music} label="Music" onChange={(v) => { store.audio.unlock(); a.settings({ music: v }); }} />
        <span class="field-help">A quiet generated loop that changes key with each era.</span>
      </div>
      <div class="field">
        <label class="field-label" for="volume">Volume</label>
        <span class="num">{Math.round(st.volume * 100)}%</span>
        <input id="volume" class="slider" type="range" min="0" max="100" step="5" value={Math.round(st.volume * 100)} style="grid-column:1/-1"
          onInput={(e) => a.settings({ volume: Number((e.target as HTMLInputElement).value) / 100 })} />
      </div>
      <div class="field">
        <span class="field-label">Reduce motion</span>
        <Switch on={st.reducedMotion} label="Reduce motion" onChange={(v) => a.settings({ reducedMotion: v })} />
        <span class="field-help">Stops pulsing and flashing and slows the data packets on the board. Your system setting is respected too.</span>
      </div>
      <h3 class="section-title">Save</h3>
      <div class="field">
        <span class="field-label">Saved automatically every 10 seconds</span>
        <button class="btn btn-small" onClick={() => setSaved(a.save() ? 'Saved.' : 'Could not save: storage is unavailable.')}>Save now</button>
        <span class="field-help">{saved ?? 'Progress is stored in this browser only.'}</span>
      </div>
      <div class="field">
        <span class="field-label">Move your save to another browser</span>
        <button class="btn btn-small" onClick={() => store.setUi({ modal: { kind: 'transfer' } })}>Export or import</button>
      </div>
      <div class="field">
        <span class="field-label">Start over</span>
        <button class="btn btn-danger btn-small" onClick={() => store.setUi({ modal: { kind: 'confirm-reset' } })}>Reset game</button>
        <span class="field-help">Deletes all progress in this browser, including generations and achievements.</span>
      </div>
      <h3 class="section-title">Keyboard</h3>
      <p style="font-size:13px">Space processes a sample. Escape closes a dialog. Tab moves through every control.</p>
    </Dialog>
  );
}

// ---------------------------------------------------------------- achievements
function Achievements() {
  const store = useGame();
  const s = store.state;
  const got = Object.keys(s.achievements).length;
  return (
    <Dialog title="Achievements" wide onClose={close(store)}>
      <p>{got} of {ACHIEVEMENTS.length} unlocked. Achievements change nothing in the economy; they unlock solder mask colours for the board.</p>
      <h3 class="section-title">Solder mask</h3>
      <div class="colors" role="group" aria-label="Board colour">
        {BOARD_COLORS.map((c) => {
          const open = got >= c.need;
          return (
            <button key={c.id} class="swatch" aria-pressed={s.settings.boardColor === c.id} disabled={!open}
              style={{ background: MASK_COLORS[c.id]?.mask ?? '#145a3e', boxShadow: `inset 0 -6px 0 ${MASK_COLORS[c.id]?.trace ?? '#1f7a55'}` }}
              title={open ? c.name : `${c.name}: unlocks at ${c.need} achievements`}
              aria-label={open ? c.name : `${c.name}, locked`}
              onClick={() => store.actions.settings({ boardColor: c.id })}>
              {!open && <span class="swatch-lock"><Icon name="lock" size={14} /><span class="num">{c.need}</span></span>}
            </button>
          );
        })}
      </div>
      <h3 class="section-title">Unlocked and remaining</h3>
      <div class="ach-grid">
        {ACHIEVEMENTS.map((a) => {
          const t = s.achievements[a.id];
          return (
            <div key={a.id} class={`ach ${t === undefined ? 'is-off' : ''}`}>
              <div class="ach-name">
                <Icon name={t === undefined ? 'lock' : 'trophy'} class={t === undefined ? 'muted' : ''} />
                {a.name}
              </div>
              <div class="ach-desc">{a.desc}</div>
              {t !== undefined && <div class="ach-desc muted num">at {clock(t)}</div>}
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- encyclopedia
const TOPIC_NAMES: Record<EntryTopic, string> = {
  basics: 'Basics', processing: 'Processing', firmware: 'Firmware', memory: 'Memory', communication: 'Communication',
  energy: 'Energy and heat', reliability: 'Reliability', acceleration: 'Acceleration', game: 'How the game works',
};

function Encyclopedia({ entry }: { entry?: string }) {
  const store = useGame();
  const s = store.state;
  const open = ENCYCLOPEDIA.filter((e) => entryUnlocked(s, e));
  const current = (entry && ENTRY_BY_ID[entry] && entryUnlocked(s, ENTRY_BY_ID[entry]) ? ENTRY_BY_ID[entry] : null) ?? open[0];
  const topics = (Object.keys(TOPIC_NAMES) as EntryTopic[]).filter((t) => ENCYCLOPEDIA.some((e) => e.topic === t));
  const select = (id: string) => store.setUi({ modal: { kind: 'encyclopedia', entry: id } });
  return (
    <Dialog title="Embedded systems encyclopedia" wide onClose={close(store)}>
      <p>{open.length} of {ENCYCLOPEDIA.length} entries open. New entries open as you meet each technology.</p>
      <div class="ency">
        <nav class="ency-list" aria-label="Entries">
          {topics.map((t) => (
            <Fragment key={t}>
              <div class="ency-topic">{TOPIC_NAMES[t]}</div>
              {ENCYCLOPEDIA.filter((e) => e.topic === t).map((e) => {
                const ok = entryUnlocked(s, e);
                return (
                  <button key={e.id} class="ency-item" disabled={!ok} aria-current={current?.id === e.id} onClick={() => select(e.id)}>
                    {ok ? e.title : 'Not discovered yet'}
                  </button>
                );
              })}
            </Fragment>
          ))}
        </nav>
        {current && (
          <article class="ency-entry">
            <h3>{current.title}</h3>
            <p class="ency-short">{current.short}</p>
            <p class="ency-body">{current.body}</p>
            <div class="ency-game"><b>In the game</b>{current.inGame}</div>
          </article>
        )}
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- eras & generations
function Generation() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const ap = prestigePointsFor(s.totalCredits);
  const nextAt = (ap + 1) ** (1 / PRESTIGE_EXPONENT) * PRESTIGE_CREDIT_UNIT;
  const available = prestigeAvailable(s);
  return (
    <Dialog title="Eras and generations" wide onClose={close(store)}>
      <div class="timeline">
        {[1, 2, 3, 4, 5, 6].map((e) => {
          const at = s.stats.eraReachedAt[String(e)];
          return (
            <div key={e} class={`tl ${at !== undefined ? 'is-reached' : ''} ${snap.era === e ? 'is-current' : ''}`}>
              <b>Era {e}</b>{ERA_NAMES[e]}
              <div class="num">{at !== undefined ? (e === 1 ? 'start' : clock(at)) : '—'}</div>
            </div>
          );
        })}
      </div>
      {s.completedAt !== null && (
        <p class="notice"><Icon name="star" /> System complete after {fmtDuration(s.completedAt)} of system time. The next generation builds it again on better silicon.</p>
      )}
      <h3 class="section-title">Next silicon generation</h3>
      <p>
        Rebuild the system on a new chip generation. The board starts empty again, but your engineering know-how carries over as
        Architecture Points (AP) that buy permanent perks. Available from Era {PRESTIGE_MIN_ERA}.
      </p>
      <dl class="report">
        <dt>Generation</dt><dd class="num">{s.prestige.generation}</dd>
        <dt>Credits earned this generation</dt><dd class="num">{n(s, s.totalCredits)}</dd>
        <dt>AP for starting over now</dt><dd class="num big">+{ap}</dd>
        <dt>Next AP at</dt><dd class="num">{n(s, nextAt)} credits</dd>
      </dl>
      <button class="btn btn-primary" disabled={!available} onClick={() => store.setUi({ modal: { kind: 'confirm-prestige' } })}>
        Start generation {s.prestige.generation + 1}
      </button>
      {!available && <p class="error-text" style="color:var(--text-2)">{snap.era < PRESTIGE_MIN_ERA ? `Reach Era ${PRESTIGE_MIN_ERA} first.` : 'Earn more credits for the first AP.'}</p>}
      <h3 class="section-title">Perks: {s.prestige.points} AP to spend</h3>
      <div class="perks">
        {PERKS.map((p) => {
          const lvl = s.prestige.perks[p.id] ?? 0;
          const cost = perkCost(s, p.id);
          const maxed = !Number.isFinite(cost);
          return (
            <div key={p.id} class="perk">
              <span><b>{p.name}</b> <span class="muted num">{lvl}/{p.maxLevel}</span></span>
              <button class="btn btn-small" disabled={maxed || s.prestige.points < cost} onClick={() => store.actions.perk(p.id)}>
                {maxed ? 'Maxed' : `Buy for ${cost} AP`}
              </button>
              <span class="perk-desc">{p.desc}</span>
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}

function ConfirmPrestige() {
  const store = useGame();
  const s = store.state;
  const ap = prestigePointsFor(s.totalCredits);
  return (
    <Dialog title={`Start generation ${s.prestige.generation + 1}?`} onClose={() => store.setUi({ modal: { kind: 'generation' } })}
      foot={<>
        <button class="btn" data-autofocus onClick={() => store.setUi({ modal: { kind: 'generation' } })}>Cancel</button>
        <button class="btn btn-primary" onClick={() => store.actions.prestigeNow()}>Start generation {s.prestige.generation + 1}</button>
      </>}>
      <p>You gain <b class="num">{ap} AP</b>. Credits, upgrades, research and events reset; the board starts empty.</p>
      <p>You keep your perks, achievements, settings and lifetime statistics.</p>
    </Dialog>
  );
}

// ---------------------------------------------------------------- confirmations
function ConfirmInstall({ id }: { id: string }) {
  const store = useGame();
  const s = store.state;
  const p = preview(s, id);
  if (!p) return null;
  const def = UPGRADE_BY_ID[id];
  return (
    <Dialog title={`Install ${def.name}?`} onClose={close(store)}
      foot={<>
        <button class="btn" data-autofocus onClick={close(store)}>Cancel</button>
        <button class="btn btn-primary" onClick={() => store.actions.install(id, true)}>Install anyway</button>
      </>}>
      <p>
        Income drops from <b class="num">{rate(s, p.before.income)}</b> to <b class="num">{rate(s, p.after.income)}</b>
        {' '}({fmtPct(Math.abs(p.delta) / Math.max(1e-12, p.before.income), 1)} less).
      </p>
      {def.tradeoff && <p>{def.tradeoff}</p>}
      {p.after.binding && p.after.binding !== p.before.binding && <p>The bottleneck moves to {p.after.binding === 'comms' ? 'the bus' : p.after.binding === 'cpu' ? 'the CPU' : p.after.binding}.</p>}
      <p class="muted" style="font-size:13px">You can turn this question off in Settings.</p>
    </Dialog>
  );
}

function ConfirmReset() {
  const store = useGame();
  const [armed, setArmed] = useState(false);
  return (
    <Dialog title="Reset the game?" onClose={close(store)}
      foot={<>
        <button class="btn" data-autofocus onClick={close(store)}>Cancel</button>
        <button class="btn" onClick={() => store.setUi({ modal: { kind: 'transfer' } })}>Copy save code first</button>
        <button class="btn btn-danger" onClick={() => (armed ? store.actions.reset() : setArmed(true))}>{armed ? 'Delete everything' : 'Reset game'}</button>
      </>}>
      <p>This deletes the save in this browser: every generation, perk, achievement and the backup copy. Settings stay.</p>
      {armed && <p class="error-text">Press Delete everything to confirm. This cannot be undone.</p>}
    </Dialog>
  );
}

// ---------------------------------------------------------------- save transfer
function Transfer() {
  const store = useGame();
  const [code] = useState(() => store.actions.exportCode());
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setCopied(false); }
  };
  const download = () => {
    const blob = new Blob([code], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `firmware-architect-${new Date().toISOString().slice(0, 10)}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const fromFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) setInput(await f.text());
  };
  return (
    <Dialog title="Export or import a save" onClose={close(store)}>
      <h3 class="section-title" style="margin-top:0">Your save code</h3>
      <p>Copy this code or download it as a file. Paste it into another browser to continue there.</p>
      <textarea class="textarea" readOnly value={code} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} aria-label="Save code" />
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn" onClick={copy}>{copied ? 'Copied' : 'Copy code'}</button>
        <button class="btn" onClick={download}>Download file</button>
      </div>
      <h3 class="section-title">Import</h3>
      <p>Importing replaces the current game. The current game is kept as a backup copy first.</p>
      <textarea class="textarea" value={input} placeholder="Paste a save code that starts with FA1:" aria-label="Save code to import"
        onInput={(e) => { setInput((e.target as HTMLTextAreaElement).value); setError(null); }} />
      {error && <p class="error-text" role="alert">{error}</p>}
      <div style="display:flex;gap:8px;margin-top:8px;align-items:center;flex-wrap:wrap">
        <button class="btn btn-primary" disabled={!input.trim()} onClick={() => setError(store.actions.importCode(input))}>Import save</button>
        <label class="btn">Load from file<input type="file" accept=".txt,text/plain,application/json" onChange={fromFile} class="sr-only" /></label>
      </div>
    </Dialog>
  );
}
