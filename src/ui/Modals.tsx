// Dialogs: settings, achievements, encyclopedia, eras & generations, confirmations, save transfer.

import { Fragment, type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  entryUnlocked, perkCost, preview, prestigeAvailable, snapshotOf,
} from '../core/game/engine.ts';
import { ACHIEVEMENTS, BOARD_COLORS } from '../core/content/achievements.ts';
import { ENCYCLOPEDIA, ENTRY_BY_ID, type EntryTopic } from '../core/content/encyclopedia.ts';
import { spareCost } from '../core/game/mission.ts';
import { PERKS, PRESTIGE_CREDIT_UNIT, PRESTIGE_EXPONENT, PRESTIGE_MIN_ERA, prestigePointsFor } from '../core/content/prestige.ts';
import { UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { SPEEDS } from '../core/game/state.ts';
import { fmtDuration, fmtPct } from '../core/format.ts';
import { useGame } from '../app/store.ts';
import { MASK_COLORS } from '../render/palette.ts';
import { RESOURCE_NAMES } from '../core/game/diagnostics.ts';
import { Icon } from './icons.tsx';
import { clock, n, rate } from './helpers.ts';
import { t } from '../i18n/index.ts';
import { LanguagePicker } from './LanguagePicker.tsx';
import { DevPanel } from './DevPanel.tsx';
import { Share } from './Share.tsx';
import { NameField } from './NameField.tsx';
import { cleanName } from '../core/game/name.ts';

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
    case 'confirm-launch': return <ConfirmLaunch />;
    case 'confirm-spare': return <ConfirmSpare />;
    case 'mission-offer': return <MissionOffer />;
    case 'dev': return <DevPanel />;
    case 'name': return <NameProject />;
    case 'share': return <Share card={m.card} />;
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
          <button class="icon-btn" onClick={onClose} aria-label={t.modal.close}><Icon name="close" /></button>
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
  const [saved, setSaved] = useState<'saved' | 'failed' | null>(null);
  const S = t.settings;
  return (
    <Dialog title={S.title} onClose={close(store)}>
      {!store.ui.storageOk && (
        <p class="notice"><Icon name="alert" /> {S.noStorage}</p>
      )}
      <h3 class="section-title">{S.game}</h3>
      <NameField value={s.name ?? ''} onChange={(x) => a.nameProject(x)} help={t.project.help} />
      <div class="field">
        <span class="field-label">{S.language}</span>
        <LanguagePicker label={S.language} />
        <span class="field-help">{S.languageHelp}</span>
      </div>
      <div class="field">
        <span class="field-label">{S.speed}</span>
        <div class="speed" role="group" aria-label={S.speed}>
          {SPEEDS.map((k) => <button key={k} aria-pressed={st.speed === k} onClick={() => a.setSpeed(k)}>×{k}</button>)}
        </div>
        <span class="field-help">{S.speedHelp}</span>
      </div>
      <div class="field">
        <span class="field-label">{S.confirmLoss}</span>
        <Switch on={st.confirmLoss} label={S.confirmLoss} onChange={(v) => a.settings({ confirmLoss: v })} />
        <span class="field-help">{S.confirmLossHelp}</span>
      </div>
      <div class="field">
        <span class="field-label">{S.peek}</span>
        <Switch on={store.ui.peekPinned} label={S.peek} onChange={(v) => a.setPeekPinned(v)} />
        <span class="field-help">{S.peekHelp}</span>
      </div>
      <div class="field">
        <span class="field-label">{S.notation}</span>
        <div class="speed" role="group" aria-label={S.notation}>
          <button aria-pressed={st.notation === 'suffix'} onClick={() => a.settings({ notation: 'suffix' })}>1.23M</button>
          <button aria-pressed={st.notation === 'scientific'} onClick={() => a.settings({ notation: 'scientific' })}>1.23e6</button>
        </div>
      </div>
      <h3 class="section-title">{S.soundMotion}</h3>
      <div class="field">
        <span class="field-label">{S.sfx}</span>
        <Switch on={st.sfx} label={S.sfx} onChange={(v) => a.settings({ sfx: v })} />
      </div>
      <div class="field">
        <span class="field-label">{S.music}</span>
        <Switch on={st.music} label={S.music} onChange={(v) => { store.audio.unlock(); a.settings({ music: v }); }} />
        <span class="field-help">{S.musicHelp}</span>
      </div>
      <div class="field">
        <label class="field-label" for="volume">{S.volume}</label>
        <span class="num">{t.percent(String(Math.round(st.volume * 100)))}</span>
        <input id="volume" class="slider" type="range" min="0" max="100" step="5" value={Math.round(st.volume * 100)} style="grid-column:1/-1"
          onInput={(e) => a.settings({ volume: Number((e.target as HTMLInputElement).value) / 100 })} />
      </div>
      <div class="field">
        <label class="field-label" for="music-volume">{S.musicVolume}</label>
        <span class="num">{t.percent(String(Math.round(st.musicVolume * 100)))}</span>
        <input id="music-volume" class="slider" type="range" min="0" max="100" step="5" value={Math.round(st.musicVolume * 100)} style="grid-column:1/-1"
          disabled={!st.music} onInput={(e) => a.settings({ musicVolume: Number((e.target as HTMLInputElement).value) / 100 })} />
      </div>
      <div class="field">
        <span class="field-label">{S.reduce}</span>
        <Switch on={st.reducedMotion} label={S.reduce} onChange={(v) => a.settings({ reducedMotion: v })} />
        <span class="field-help">{S.reduceHelp}</span>
      </div>
      <h3 class="section-title">{S.save}</h3>
      <div class="field">
        <span class="field-label">{S.autoSaved}</span>
        <button class="btn btn-small" onClick={() => setSaved(a.save() ? 'saved' : 'failed')}>{S.saveNow}</button>
        <span class="field-help">{saved === 'saved' ? S.saved : saved === 'failed' ? S.saveFailed : S.saveHelp}</span>
      </div>
      <div class="field">
        <span class="field-label">{S.move}</span>
        <button class="btn btn-small" onClick={() => store.setUi({ modal: { kind: 'transfer' } })}>{S.transfer}</button>
      </div>
      <div class="field">
        <span class="field-label">{S.startOver}</span>
        <button class="btn btn-danger btn-small" onClick={() => store.setUi({ modal: { kind: 'confirm-reset' } })}>{S.reset}</button>
        <span class="field-help">{S.resetHelp}</span>
      </div>
      <h3 class="section-title">{S.keyboard}</h3>
      <p style="font-size:13px">{S.keyboardText}</p>
    </Dialog>
  );
}

// ---------------------------------------------------------------- achievements
function Achievements() {
  const store = useGame();
  const s = store.state;
  const got = Object.keys(s.achievements).length;
  return (
    <Dialog title={t.ach.title} wide onClose={close(store)}>
      <p>{t.ach.intro(got, ACHIEVEMENTS.length)}</p>
      <h3 class="section-title">{t.ach.mask}</h3>
      <div class="colors" role="group" aria-label={t.ach.maskAria}>
        {BOARD_COLORS.map((c) => {
          const open = got >= c.need;
          return (
            <button key={c.id} class="swatch" aria-pressed={s.settings.boardColor === c.id} disabled={!open}
              style={{ background: MASK_COLORS[c.id]?.mask ?? '#145a3e', boxShadow: `inset 0 -6px 0 ${MASK_COLORS[c.id]?.trace ?? '#1f7a55'}` }}
              title={open ? c.name : t.ach.unlocksAt(c.name, c.need)}
              aria-label={open ? c.name : t.ach.lockedAria(c.name)}
              onClick={() => store.actions.settings({ boardColor: c.id })}>
              {!open && <span class="swatch-lock"><Icon name="lock" size={14} /><span class="num">{c.need}</span></span>}
            </button>
          );
        })}
      </div>
      <h3 class="section-title">{t.ach.list}</h3>
      <div class="ach-grid">
        {ACHIEVEMENTS.map((a) => {
          const at = s.achievements[a.id];
          return (
            <div key={a.id} class={`ach ${at === undefined ? 'is-off' : ''}`}>
              <div class="ach-name">
                <Icon name={at === undefined ? 'lock' : 'trophy'} class={at === undefined ? 'muted' : ''} />
                {a.name}
              </div>
              <div class="ach-desc">{a.desc}</div>
              {at !== undefined && <div class="ach-desc muted num">{t.ach.at(clock(at))}</div>}
            </div>
          );
        })}
      </div>
    </Dialog>
  );
}

// ---------------------------------------------------------------- encyclopedia
const TOPICS: EntryTopic[] = ['basics', 'processing', 'firmware', 'memory', 'communication', 'energy', 'reliability', 'acceleration', 'game'];

function Encyclopedia({ entry }: { entry?: string }) {
  const store = useGame();
  const s = store.state;
  const open = ENCYCLOPEDIA.filter((e) => entryUnlocked(s, e));
  const current = (entry && ENTRY_BY_ID[entry] && entryUnlocked(s, ENTRY_BY_ID[entry]) ? ENTRY_BY_ID[entry] : null) ?? open[0];
  const topics = TOPICS.filter((tp) => ENCYCLOPEDIA.some((e) => e.topic === tp));
  const select = (id: string) => store.setUi({ modal: { kind: 'encyclopedia', entry: id } });
  return (
    <Dialog title={t.ency.title} wide onClose={close(store)}>
      <p>{t.ency.intro(open.length, ENCYCLOPEDIA.length)}</p>
      <div class="ency">
        <nav class="ency-list" aria-label={t.ency.entries}>
          {topics.map((tp) => (
            <Fragment key={tp}>
              <div class="ency-topic">{t.topics[tp]}</div>
              {ENCYCLOPEDIA.filter((e) => e.topic === tp).map((e) => {
                const ok = entryUnlocked(s, e);
                return (
                  <button key={e.id} class="ency-item" disabled={!ok} aria-current={current?.id === e.id} onClick={() => select(e.id)}>
                    {ok ? e.title : t.ency.hidden}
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
            <div class="ency-game"><b>{t.ency.inGame}</b>{current.inGame}</div>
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
  const G = t.gen;
  return (
    <Dialog title={G.title} wide onClose={close(store)}>
      <div class="timeline">
        {[1, 2, 3, 4, 5, 6].map((e) => {
          const at = s.stats.eraReachedAt[String(e)];
          return (
            <div key={e} class={`tl ${at !== undefined ? 'is-reached' : ''} ${snap.era === e ? 'is-current' : ''}`}>
              <b>{t.top.era(e)}</b>{t.eras[e]}
              <div class="num">{at !== undefined ? (e === 1 ? G.start : clock(at)) : '—'}</div>
            </div>
          );
        })}
      </div>
      {s.completedAt !== null && (
        <p class="notice"><Icon name="star" /> {G.complete(fmtDuration(s.completedAt))}</p>
      )}
      <h3 class="section-title">{G.next}</h3>
      <p>{G.intro(PRESTIGE_MIN_ERA)}</p>
      <dl class="report">
        <dt>{G.generation}</dt><dd class="num">{s.prestige.generation}</dd>
        <dt>{G.earned}</dt><dd class="num">{n(s, s.totalCredits)}</dd>
        <dt>{G.apNow}</dt><dd class="num big">+{ap}</dd>
        <dt>{G.nextAp}</dt><dd class="num">{G.creditsSuffix(n(s, nextAt))}</dd>
      </dl>
      <button class="btn btn-primary" disabled={!available} onClick={() => store.setUi({ modal: { kind: 'confirm-prestige' } })}>
        {G.startGen(s.prestige.generation + 1)}
      </button>
      {!available && <p class="error-text" style="color:var(--text-2)">{snap.era < PRESTIGE_MIN_ERA ? G.reachEra(PRESTIGE_MIN_ERA) : G.earnMore}</p>}
      <h3 class="section-title">{G.perks(s.prestige.points)}</h3>
      <div class="perks">
        {PERKS.filter((p) => !p.granted || (s.prestige.perks[p.id] ?? 0) > 0).map((p) => {
          const lvl = s.prestige.perks[p.id] ?? 0;
          const cost = perkCost(s, p.id);
          const maxed = !Number.isFinite(cost);
          return (
            <div key={p.id} class="perk">
              <span><b>{p.name}</b> <span class="muted num">{lvl}/{p.maxLevel}</span></span>
              {p.granted
                ? <span class="muted perk-granted">{lvl >= p.maxLevel ? G.maxed : G.granted}</span>
                : <button class="btn btn-small" disabled={maxed || s.prestige.points < cost} onClick={() => store.actions.perk(p.id)}>
                  {maxed ? G.maxed : G.buy(cost)}
                </button>}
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
    <Dialog title={t.gen.confirmTitle(s.prestige.generation + 1)} onClose={() => store.setUi({ modal: { kind: 'generation' } })}
      foot={<>
        <button class="btn" data-autofocus onClick={() => store.setUi({ modal: { kind: 'generation' } })}>{t.modal.cancel}</button>
        <button class="btn btn-primary" onClick={() => store.actions.prestigeNow()}>{t.gen.startGen(s.prestige.generation + 1)}</button>
      </>}>
      <p><b>{t.gen.gain(ap)}</b> {t.gen.gainRest}</p>
      <p>{t.gen.keep}</p>
    </Dialog>
  );
}

// ---------------------------------------------------------------- the system's name
/** Asked once in games that began before systems had names (app/feedback.ts); closing it is an answer too. */
function NameProject() {
  const store = useGame();
  const [name, setName] = useState('');
  const skip = () => store.actions.answerName('');
  return (
    <Dialog title={t.project.title} onClose={skip}
      foot={<>
        <button class="btn" onClick={skip}>{t.project.skip}</button>
        <button class="btn btn-primary" disabled={!cleanName(name)} onClick={() => store.actions.answerName(name)}>{t.project.confirm}</button>
      </>}>
      <form onSubmit={(e) => { e.preventDefault(); if (cleanName(name)) store.actions.answerName(name); }}>
        <p>{t.project.ask}</p>
        <NameField value={name} onChange={setName} autofocus help={t.project.help} />
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- confirmations
function ConfirmLaunch() {
  const store = useGame();
  const T = t.mission;
  return (
    <Dialog title={T.launchTitle} onClose={close(store)}
      foot={<>
        <button class="btn" data-autofocus onClick={close(store)}>{t.modal.cancel}</button>
        <button class="btn btn-primary" onClick={() => store.actions.launch(true)}>{T.launch}</button>
      </>}>
      <p>{T.launchText}</p>
      {store.state.name && <p>{T.launchName(store.state.name)}</p>}
      <p class="muted" style="font-size:13px">{T.speedLocked}</p>
    </Dialog>
  );
}

/** The final mission offer, put in front of the player once the system is finished (app/feedback.ts). */
function MissionOffer() {
  const store = useGame();
  const T = t.mission;
  const accept = () => {
    store.setUi({ modal: null, mobileTab: 'store' });
    store.actions.acceptMission();
  };
  const later = () => store.setUi({ modal: null, storeTab: 'mission' });
  return (
    <Dialog title={T.title} onClose={later}
      foot={<>
        <button class="btn" onClick={later}>{T.later}</button>
        <button class="btn btn-primary" data-autofocus onClick={accept}><Icon name="probe" /> {T.accept}</button>
      </>}>
      <div class="mission-offer">
        <h3 class="ms-title"><Icon name="probe" /> {T.offerTitle}</h3>
        <p class="ms-lede">{T.offerText}</p>
        <ol class="ms-points">{T.offerPoints.map((p) => <li key={p}>{p}</li>)}</ol>
        <p class="muted ms-note">{T.offerNote} {T.offerLater}</p>
      </div>
    </Dialog>
  );
}

function ConfirmSpare() {
  const store = useGame();
  const s = store.state;
  const T = t.mission;
  return (
    <Dialog title={T.spareTitle} onClose={close(store)}
      foot={<>
        <button class="btn" data-autofocus onClick={close(store)}>{t.modal.cancel}</button>
        <button class="btn btn-primary" onClick={() => store.actions.buildSpare(true)}>{T.spare(n(s, spareCost(s)))}</button>
      </>}>
      <p>{T.spareText}</p>
    </Dialog>
  );
}

function ConfirmInstall({ id }: { id: string }) {
  const store = useGame();
  const s = store.state;
  const p = preview(s, id);
  if (!p) return null;
  const def = UPGRADE_BY_ID[id];
  return (
    <Dialog title={t.confirm.installTitle(def.name)} onClose={close(store)}
      foot={<>
        <button class="btn" data-autofocus onClick={close(store)}>{t.modal.cancel}</button>
        <button class="btn btn-primary" onClick={() => store.actions.install(id, true)}>{t.confirm.installAnyway}</button>
      </>}>
      <p>{t.confirm.drops(rate(s, p.before.income), rate(s, p.after.income), fmtPct(Math.abs(p.delta) / Math.max(1e-12, p.before.income), 1))}</p>
      {def.tradeoff && <p>{def.tradeoff}</p>}
      {p.after.binding && p.after.binding !== p.before.binding && <p>{t.confirm.moves(RESOURCE_NAMES[p.after.binding])}</p>}
      <p class="muted" style="font-size:13px">{t.confirm.turnOff}</p>
    </Dialog>
  );
}

function ConfirmReset() {
  const store = useGame();
  const [armed, setArmed] = useState(false);
  return (
    <Dialog title={t.confirm.resetTitle} onClose={close(store)}
      foot={<>
        <button class="btn" data-autofocus onClick={close(store)}>{t.modal.cancel}</button>
        <button class="btn" onClick={() => store.setUi({ modal: { kind: 'transfer' } })}>{t.confirm.copyFirst}</button>
        <button class="btn btn-danger" onClick={() => (armed ? store.actions.reset() : setArmed(true))}>{armed ? t.confirm.deleteAll : t.settings.reset}</button>
      </>}>
      <p>{t.confirm.resetText}</p>
      {armed && <p class="error-text">{t.confirm.armed}</p>}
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
  const T = t.transfer;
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
    <Dialog title={T.title} onClose={close(store)}>
      <h3 class="section-title" style="margin-top:0">{T.code}</h3>
      <p>{T.codeHelp}</p>
      <textarea class="textarea" readOnly value={code} onFocus={(e) => (e.target as HTMLTextAreaElement).select()} aria-label={T.codeAria} />
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn" onClick={copy}>{copied ? T.copied : T.copy}</button>
        <button class="btn" onClick={download}>{T.download}</button>
      </div>
      <h3 class="section-title">{T.import}</h3>
      <p>{T.importHelp}</p>
      <textarea class="textarea" value={input} placeholder={T.placeholder} aria-label={T.importAria}
        onInput={(e) => { setInput((e.target as HTMLTextAreaElement).value); setError(null); }} />
      {error && <p class="error-text" role="alert">{error}</p>}
      <div style="display:flex;gap:8px;margin-top:8px;align-items:center;flex-wrap:wrap">
        <button class="btn btn-primary" disabled={!input.trim()} onClick={() => setError(store.actions.importCode(input))}>{T.importBtn}</button>
        <label class="btn">{T.fromFile}<input type="file" accept=".txt,text/plain,application/json" onChange={fromFile} class="sr-only" /></label>
      </div>
    </Dialog>
  );
}
