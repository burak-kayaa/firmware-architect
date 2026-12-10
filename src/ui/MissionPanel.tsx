// Store column, Mission tab (final mission): the offer, the flight configuration and mission upgrades before
// launch, firmware patches and the probe's status in flight, and the result at the end.

import { Fragment } from 'preact';
import {
  canBuildSpare, configBounds, conditionsOf, flightAttitude, flightCalm, flightEval, flightLevels, flightPeak, goalRateOf,
  launchError, missionBuyError, missionOffered, missionUpgradeCost, scienceRatio, spareCost,
} from '../core/game/mission.ts';
import {
  AP_BONUS, CONFIGURABLE, CRUISE_S, EXPOSURE_LEVELS, HERITAGE_STORM_STEP, INTEGRITY_MAX, MISSION_ENTRY, MISSION_UPGRADES, STRIKES,
  WAVES,
} from '../core/content/mission.ts';
import { UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { ENTRY_BY_ID } from '../core/content/encyclopedia.ts';
import { fmtDuration, fmtMHz, fmtOps, fmtPct, fmtPower, fmtTemp } from '../core/format.ts';
import { missionBuyErrorText } from '../app/actions.ts';
import { useGame } from '../app/store.ts';
import type { GameState } from '../core/game/state.ts';
import type { UpgradeDef } from '../core/sim/model.ts';
import { CATEGORY_COLOR, CATEGORY_ICON, Icon } from './icons.tsx';
import { clock, fmtStopped, n } from './helpers.ts';
import { t } from '../i18n/index.ts';
import { ControlStars } from './Minigame.tsx';
import { starAp, starTotal, S_PLUS_STARS } from '../core/content/minigames.ts';

const ops = (s: GameState, v: number) => fmtOps(v, s.settings.notation);

export function MissionPanel() {
  const s = useGame().state;
  const m = s.mission;
  if (!m) return missionOffered(s) ? <Offer /> : null;
  if (m.phase === 'prep') return <Prep />;
  if (m.phase === 'done') return <Done />;
  return <Flight />;
}

// ---------------------------------------------------------------- offer
function Offer() {
  const store = useGame();
  const T = t.mission;
  return (
    <div class="panel-body mission">
      <h3 class="ms-title"><Icon name="probe" /> {T.offerTitle}</h3>
      <p class="ms-lede">{T.offerText}</p>
      <ol class="ms-points">{T.offerPoints.map((p) => <li key={p}>{p}</li>)}</ol>
      <p class="muted ms-note">{T.offerNote}</p>
      <button class="btn btn-primary" onClick={() => store.actions.acceptMission()}><Icon name="probe" /> {T.accept}</button>
    </div>
  );
}

// ---------------------------------------------------------------- preparation
function Prep() {
  const store = useGame();
  const s = store.state;
  const T = t.mission;
  const err = launchError(s);
  const calm = flightCalm(s).snap;
  const goal = goalRateOf(s);
  return (
    <div class="panel-body mission">
      <p class="ms-phase"><span class="ms-badge">{T.phase.prep}</span> {T.title}</p>
      <ProbeSummary />
      <h3 class="ms-h">{T.config}</h3>
      <p class="ms-help">{T.configHelp}</p>
      <ConfigRows />
      <h3 class="ms-h">{T.upgrades}</h3>
      <p class="ms-help">{T.upgradesHelp}</p>
      <div class="cards">
        {MISSION_UPGRADES.map((d) => <MissionCard key={d.id} def={d} />)}
      </div>
      <div class="ms-launch">
        {err === 'goal' && <p class="blocker"><Icon name="lock" /> <span>{T.launchGoal(ops(s, calm.successful), ops(s, goal))}</span></p>}
        <button class={`btn ${err === null ? 'btn-primary' : ''} ms-launch-btn`} disabled={err !== null} onClick={() => store.actions.launch()}>
          <Icon name="probe" /> {T.launch}
        </button>
      </div>
    </div>
  );
}

function ConfigRows() {
  const store = useGame();
  const s = store.state;
  const rows = CONFIGURABLE.map((id) => ({ id, def: UPGRADE_BY_ID[id], b: configBounds(s, id) })).filter((r) => r.def && r.b.max > 0);
  const nodes = flightCalm(s).snap.nodes;
  const T = t.mission;
  return (
    <div class="ms-config">
      {rows.map(({ id, def, b }) => (
        <div class="ms-config-row" key={id}>
          <Icon name={CATEGORY_ICON[def.category]} class="muted" />
          <span class="ms-config-name">{def.name}{id === 'node_expansion' && <span class="muted"> · {T.nodes(nodes)}</span>}</span>
          <span class="stepper" role="group" aria-label={def.name}>
            <button class="btn btn-small" disabled={b.level <= b.min} title={b.level <= b.min && b.min > 0 ? T.lockedMin : undefined}
              aria-label={`${def.name} −1`} onClick={() => store.actions.setFlightConfig(id, b.level - 1)}>−</button>
            <span class="num">{T.flies(b.level, b.max)}</span>
            <button class="btn btn-small" disabled={b.level >= b.max} aria-label={`${def.name} +1`} onClick={() => store.actions.setFlightConfig(id, b.level + 1)}>+</button>
          </span>
        </div>
      ))}
    </div>
  );
}

/** The probe as configured: what it returns, its power and clock, and how it will fare in the storm. */
function ProbeSummary() {
  const s = useGame().state;
  const T = t.mission;
  const calm = flightCalm(s).snap;
  const peak = flightPeak(s);
  const att = flightAttitude(s).snap;
  const goal = goalRateOf(s);
  const share = goal > 0 ? calm.successful / goal : 1;
  const margin = calm.supplymW - calm.powermW;
  const level = EXPOSURE_LEVELS.filter((x) => peak.exposure >= x).length;
  const heritage = s.prestige.perks.flight_heritage ?? 0;
  const tone = (good: boolean) => (good ? 'up' : 'down');
  return (
    <div class="ms-summary">
      <div class="ms-goal">
        <div class="ms-goal-head"><span>{T.science}</span><span class={`num ${tone(share >= 1)}`}>{ops(s, calm.successful)}</span></div>
        <div class="bar ms-goal-bar" aria-hidden="true"><span class={`bar-fill ${share >= 1 ? 'is-ok' : 'is-bad'}`} style={{ width: `${Math.min(100, share * 50)}%` }} /><i class="ms-goal-mark" /></div>
        <div class="ms-goal-foot muted"><span>{T.goal}: <span class="num">{ops(s, goal)}</span></span><span class="num">{fmtPct(share)}</span></div>
        <p class="ms-help">{T.goalHelp}</p>
      </div>
      <dl class="ms-rows">
        <dt>{T.power}</dt><dd class="num">{fmtPower(calm.powermW)} / {fmtPower(calm.supplymW)}</dd>
        <dt>{T.rtgMargin}</dt><dd class={`num ${tone(margin >= 0)}`}>{margin >= 0 ? '+' : '−'}{fmtPower(Math.abs(margin))}</dd>
        <dt>{T.clock}</dt><dd class={`num ${calm.fEffMHz < calm.fNomMHz * 0.999 ? 'down' : ''}`}>{fmtMHz(calm.fEffMHz)} / {fmtMHz(calm.fNomMHz)}</dd>
        <dt>{T.peakFault}</dt><dd class={`num ${level >= 3 ? 'down' : level <= 1 ? 'up' : ''}`}>{fmtPct(peak.snap.faultRate, 1)}</dd>
        <dt>{T.exposure}</dt><dd class={level >= 3 ? 'down' : level <= 1 ? 'up' : ''}>{T.exposureLevel[level]}</dd>
        <dt>{T.attitudeTemp}</dt>
        <dd class={att.limitReason === 'thermal' ? 'down' : ''}>
          {att.limitReason === 'thermal' ? T.attitudeHot(fmtTemp(att.tempC), fmtPct(att.fEffMHz / att.fNomMHz)) : T.attitudeOk(fmtTemp(att.tempC))}
        </dd>
      </dl>
      {att.limitReason === 'thermal' && <p class="ms-help ms-hot"><Icon name="alert" size={12} /> {T.attitudeHotHelp}</p>}
      {heritage > 0 && <p class="ms-help">{T.stormStrength(fmtPct(1 + HERITAGE_STORM_STEP * heritage))}</p>}
    </div>
  );
}

function MissionCard({ def, compact = false }: { def: UpgradeDef; compact?: boolean }) {
  const store = useGame();
  const s = store.state;
  const m = s.mission!;
  const T = t.mission;
  const level = m.levels[def.id] ?? 0;
  const err = missionBuyError(s, def.id);
  const pending = m.uplink.find((u) => u.kind === 'ota' && u.id === def.id);
  const maxed = err === 'maxed';
  const locked = err === 'research' || err === 'requirements';
  const cost = missionUpgradeCost(s, def);
  const levelText = def.levelNames ? def.levelNames[Math.min(level, def.maxLevel - 1)] : def.maxLevel > 1 ? t.store.level(Math.min(level + 1, def.maxLevel), def.maxLevel) : '';
  const entry = ENTRY_BY_ID[MISSION_ENTRY[def.id]];
  const effects = !locked && !maxed && !compact ? effectLines(s, def) : [];
  return (
    <article class={`card ${locked ? 'is-locked' : ''} ${maxed ? 'is-installed' : ''}`} style={{ '--cat': CATEGORY_COLOR[def.category] }} aria-label={def.name}>
      <div class="card-head">
        <Icon name={CATEGORY_ICON[def.category]} class="muted" />
        <span class="card-name">{def.name}{def.firmware && <span class="ms-fw"> {T.fw}</span>}</span>
        <span class="card-level">{levelText}</span>
      </div>
      {!compact && <p class="card-desc">{def.desc}</p>}
      {effects.length > 0 && (
        <dl class="effects">{effects.map(([k, v, cls]) => <Fragment key={k}><dt>{k}</dt><dd class={`num ${cls}`}>{v}</dd></Fragment>)}</dl>
      )}
      {def.tradeoff && !locked && !maxed && !compact && <p class="tradeoff"><Icon name="alert" /> <span>{def.tradeoff}</span></p>}
      {locked && err && <p class="blocker"><Icon name="lock" /> <span>{missionBuyErrorText(s, def.id, err)}</span></p>}
      <div class="card-foot">
        {maxed ? <span class="installed-tag"><Icon name="ok" /> {T.owned}</span>
          : pending ? <span class="cost-meta ms-pending">{T.patchPending(fmtDuration(Math.max(0, pending.eta - m.clock)))}</span>
          : <span class="cost-meta" />}
        {entry && <button class="btn btn-quiet btn-small" onClick={() => store.setUi({ modal: { kind: 'encyclopedia', entry: entry.id } })} title={t.store.about(entry.title)}>{T.learn}</button>}
        {!maxed && !pending && (
          <button class={`btn ${err === null ? 'btn-primary' : ''}`} disabled={err !== null} onClick={() => store.actions.missionUpgrade(def.id)}
            aria-label={t.store.installFor(def.name, n(s, cost))}>
            <span class="num">{n(s, cost)}</span>
          </button>
        )}
      </div>
    </article>
  );
}

/** What the next level changes on the probe: science in calm space, the fault rate at the storm peak, power. */
function effectLines(s: GameState, def: UpgradeDef): [string, string, string][] {
  const L = flightLevels(s);
  const next = { ...L, [def.id]: (L[def.id] ?? 0) + 1 };
  const a0 = flightCalm(s, L).snap, a1 = flightCalm(s, next).snap;
  const p0 = flightPeak(s, L).snap, p1 = flightPeak(s, next).snap;
  const T = t.mission;
  const out: [string, string, string][] = [];
  const rel = (x: number, y: number) => Math.abs(y - x) > 1e-6 * Math.max(1e-12, Math.abs(x));
  if (rel(a0.successful, a1.successful)) out.push([T.science, `${ops(s, a0.successful)} → ${ops(s, a1.successful)}`, a1.successful > a0.successful ? 'up' : 'down']);
  if (rel(p0.faultRate, p1.faultRate)) out.push([T.peakFault, `${fmtPct(p0.faultRate, 1)} → ${fmtPct(p1.faultRate, 1)}`, p1.faultRate < p0.faultRate ? 'up' : 'down']);
  const h0 = flightAttitude(s, L).snap, h1 = flightAttitude(s, next).snap;
  if (Math.abs(h1.fEffMHz - h0.fEffMHz) > 0.01 * Math.max(1, h0.fEffMHz) && (h0.limitReason === 'thermal' || h1.limitReason === 'thermal')) {
    out.push([T.attitudeClock, `${fmtMHz(h0.fEffMHz)} → ${fmtMHz(h1.fEffMHz)}`, h1.fEffMHz > h0.fEffMHz ? 'up' : 'down']);
  }
  if (rel(a0.supplymW - a0.powermW, a1.supplymW - a1.powermW)) {
    const m0 = a0.supplymW - a0.powermW, m1 = a1.supplymW - a1.powermW;
    const f = (x: number) => `${x >= 0 ? '+' : '−'}${fmtPower(Math.abs(x))}`;
    out.push([T.rtgMargin, `${f(m0)} → ${f(m1)}`, m1 > m0 ? 'up' : 'down']);
  }
  return out;
}

// ---------------------------------------------------------------- flight
function Flight() {
  const store = useGame();
  const s = store.state;
  const m = s.mission!;
  const T = t.mission;
  const c = conditionsOf(m);
  const wave = m.phase === 'cruise' ? null : WAVES[Math.max(0, m.wave)];
  const patches = MISSION_UPGRADES.filter((d) => d.firmware);
  const ssr = (flightEval(s).stats['mission.ssr'] ?? 0) >= 1;
  return (
    <div class="panel-body mission">
      <p class="ms-phase"><span class={`ms-badge ms-badge-${m.phase}`}>{T.phase[m.phase]}</span> {T.title}</p>
      {m.phase === 'cruise' && <p class="ms-lede">{T.cruiseText(fmtDuration(Math.max(0, CRUISE_S - m.t)))}</p>}
      {m.phase === 'cruise' ? <HowItWorks /> : <details class="ms-how-fold"><summary>{T.howTitle}</summary><HowItWorks bare /></details>}
      {wave && (
        <div class="ms-wave">
          <b>{T.waves[wave.id]}</b>
          <p class="ms-help">{T.waveText[wave.id]}</p>
        </div>
      )}
      <dl class="ms-rows">
        <dt>{T.integrity}</dt>
        <dd><span class="bar ms-integrity" aria-hidden="true"><span class={`bar-fill ${m.integrity < 30 ? 'is-bad' : m.integrity < 60 ? 'is-warn' : 'is-ok'}`} style={{ width: `${(m.integrity / INTEGRITY_MAX) * 100}%` }} /></span> <span class="num">{Math.round(m.integrity)}</span></dd>
        <dt>{T.scienceShare}</dt><dd class="num">{fmtPct(scienceRatio(m))}</dd>
        <dt>{T.delay}</dt><dd class="num">{fmtDuration(c.delay)}</dd>
        {m.phase !== 'cruise' && <><dt>{T.flux}</dt><dd class="num">{fmtPct(c.flux)}</dd></>}
        {ssr && <><dt>{T.stored}</dt><dd class="num">{n(s, m.stored)}</dd></>}
      </dl>
      {m.phase === 'safe' && <p class="ms-help">{T.safePatch}</p>}
      <ControlStars />
      <WaveList />
      <Layers />
      <h3 class="ms-h">{T.patches}</h3>
      <p class="ms-help">{T.patchesHelp(fmtDuration(c.delay))}</p>
      <div class="cards">{patches.map((d) => <MissionCard key={d.id} def={d} compact />)}</div>
      <p class="ms-help"><Icon name="lock" size={12} /> {T.frozen} {T.speedLocked}</p>
      <div class="ms-spare">
        <p class="ms-help">{T.spareText}</p>
        <button class="btn" disabled={!canBuildSpare(s)} onClick={() => store.actions.buildSpare()}>{T.spare(n(s, spareCost(s)))}</button>
      </div>
    </div>
  );
}

/** What the storm does and what the player does about it. */
function HowItWorks({ bare = false }: { bare?: boolean }) {
  const T = t.mission;
  const list = <ol class="ms-points">{T.howPoints.map((p) => <li key={p}>{p}</li>)}</ol>;
  if (bare) return list;
  return (
    <div class="ms-how">
      <h3 class="ms-h">{T.howTitle}</h3>
      {list}
    </div>
  );
}

/** The storm phases, what each one tests, and the strikes that come whatever the probe is made of. */
function WaveList() {
  const m = useGame().state.mission!;
  const T = t.mission;
  return (
    <>
      <h3 class="ms-h">{T.timeline}</h3>
      <ol class="ms-waves">
        {WAVES.map((w, i) => {
          const state = m.phase === 'cruise' ? 'todo' : i < m.wave ? 'done' : i === m.wave ? 'now' : 'todo';
          const strikes = STRIKES.filter((x) => x.wave === w.id);
          return (
            <li key={w.id} class={`ms-wave-row is-${state}`}>
              <span class="ms-wave-head">
                {state === 'done' ? <Icon name="ok" size={12} /> : <span class="ms-wave-dot" />}
                <b>{T.waves[w.id]}</b>
                <span class="num muted">{clock(w.start)}–{clock(w.end)}</span>
              </span>
              <span class="ms-help">{T.waveTests[w.id]}</span>
              {strikes.map((x) => (
                <span key={x.at} class={`ms-strike ${m.phase !== 'cruise' && m.stormT >= x.at ? 'is-past' : ''}`}>
                  <Icon name="alert" size={11} /> {T.strikeMark}: {T.strikes[x.wave]} <span class="num">({clock(x.at)})</span>
                </span>
              ))}
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** Where the storm's particle hits ended: each protection layer, the logic, and how the faults were cleared. */
function Layers() {
  const s = useGame().state;
  const m = s.mission!;
  const T = t.mission;
  const h = m.hits;
  if (h.total < 1) return null;
  const reach = Math.max(0, h.total - h.shield - h.hard - h.ecc);
  const parts: [string, number][] = [['shield', h.shield], ['hard', h.hard], ['ecc', h.ecc], ['reach', reach]];
  // any hit that got through counts as one, so the rows agree with a stopped share below 100 %
  const count = (v: number, up = false) => n(s, up ? Math.ceil(v - 1e-9) : Math.floor(v));
  return (
    <div class="ms-layers">
      <h3 class="ms-h">{T.layersTitle}</h3>
      <div class="ms-layer-bar" aria-hidden="true">
        {parts.map(([k, v]) => <span key={k} class={`layer-${k}`} style={{ flexGrow: v }} />)}
      </div>
      <dl class="ms-rows">
        <dt>{T.hits}</dt><dd class="num">{count(h.total)}</dd>
        <dd class="num up ms-row-wide">{T.stopped(fmtStopped((h.total - reach) / h.total))}</dd>
        {parts.map(([k, v]) => <Fragment key={k}><dt><i class={`ms-key layer-${k}`} />{T.layers[k]}</dt><dd class={`num ${k === 'reach' && v > 1e-9 ? 'down' : ''}`}>{count(v, k === 'reach')}</dd></Fragment>)}
        <dt>{T.layers.auto}</dt><dd class="num">{m.autoFixed}</dd>
        <dt>{T.layers.cmd}</dt><dd class="num">{m.cmdFixed}</dd>
      </dl>
      <p class="ms-help">{T.layersHelp}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the end
function Done() {
  const store = useGame();
  const s = store.state;
  const m = s.mission!;
  const T = t.mission;
  const grade = m.grade ?? 'C';
  const heritage = s.prestige.perks.flight_heritage ?? 0;
  return (
    <div class="panel-body mission">
      <p class="ms-phase"><span class="ms-badge ms-badge-done">{T.phase.done}</span> {T.title}</p>
      <div class={`ms-grade grade-${grade[0]}`}>
        <span class="ms-grade-letter">{grade}</span>
        <span><b>{T.gradeText[grade]}</b><br /><span class="muted">{T.ratio(fmtPct(m.ratio))}</span></span>
      </div>
      <p>{T.doneText}</p>
      {grade === 'S' && starTotal(m.stars) < S_PLUS_STARS && <p class="ms-help">{T.control.sPlusHint(S_PLUS_STARS)}</p>}
      <ControlStars rewards />
      <Layers />
      <h3 class="ms-h">{T.rewards}</h3>
      <ul class="ms-rewards">
        <li><Icon name="star" size={13} /> {T.heritage(heritage)}</li>
        <li><Icon name="layers" size={13} /> {T.ap(AP_BONUS[grade])}</li>
        {starAp(m.stars) > 0 && <li><Icon name="star" size={13} /> {T.control.starAp(starAp(m.stars), starTotal(m.stars))}</li>}
      </ul>
      <div class="ms-done-actions">
        <button class="btn btn-primary" onClick={() => store.actions.showEnding(true)}>{T.viewEnding}</button>
        <button class="btn" onClick={() => store.setUi({ modal: { kind: 'share', card: 'mission' } })}><Icon name="share" size={12} /> {t.share.result}</button>
        <button class="btn" onClick={() => store.setUi({ modal: { kind: 'generation' } })}>{T.endNext}</button>
      </div>
    </div>
  );
}
