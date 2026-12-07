// Right column: upgrades (with what-if), research and automation.

import { Fragment } from 'preact';
import { RESOURCES, maxLevelOf, type Category, type Resource } from '../core/sim/model.ts';
import {
  canStartResearch, isDiscovered, researchAvailable, researchDone, researchSlots, researchSpeed, researchVisible,
  snapshotOf, statsOf, storeCandidates, upgradeVisible, type Candidate,
} from '../core/game/engine.ts';
import { fixesBottleneck, recommendation, RESOURCE_NAMES } from '../core/game/diagnostics.ts';
import { CATALOGUE, UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { RESEARCH, RESEARCH_BY_ID, type ResearchDef } from '../core/content/research.ts';
import { entryForUpgrade } from '../core/content/encyclopedia.ts';
import { fmtDeltaPct, fmtDuration, fmtPct } from '../core/format.ts';
import { purchaseErrorText } from '../app/actions.ts';
import { useGame } from '../app/store.ts';
import type { GameState } from '../core/game/state.ts';
import { CATEGORY_COLOR, CATEGORY_ICON, Icon } from './icons.tsx';
import { n, payback, rate, readyIn } from './helpers.ts';

const CATEGORY_LABEL: Record<Category, string> = {
  workload: 'Workload', processing: 'Processing', firmware: 'Firmware', memory: 'Memory', communication: 'Communication',
  energy: 'Energy', cooling: 'Cooling', reliability: 'Reliability', acceleration: 'Acceleration', automation: 'Automation',
};

export function StorePanel() {
  const store = useGame();
  const s = store.state;
  const tab = store.ui.storeTab;
  const researchOpen = RESEARCH.some((r) => researchVisible(s, r));
  const autoOpen = isDiscovered(s, 'automation');
  const availableResearch = researchOpen ? RESEARCH.filter((r) => researchAvailable(s, r) && canStartResearch(s, r.id) === null).length : 0;
  return (
    <div class="column col-store">
      <section class="panel">
        <div class="tabs" role="tablist">
          <button class="tab" role="tab" aria-selected={tab === 'upgrades'} onClick={() => store.setUi({ storeTab: 'upgrades' })}>Upgrades</button>
          {researchOpen && (
            <button class="tab" role="tab" aria-selected={tab === 'research'} onClick={() => store.setUi({ storeTab: 'research' })}>
              Research {availableResearch > 0 && <span class="count hot num">{availableResearch}</span>}
            </button>
          )}
          {autoOpen && <button class="tab" role="tab" aria-selected={tab === 'automation'} onClick={() => store.setUi({ storeTab: 'automation' })}>Automation</button>}
        </div>
        {tab === 'upgrades' || (!researchOpen && tab === 'research') || (!autoOpen && tab === 'automation') ? <Upgrades />
          : tab === 'research' ? <Research /> : <Automation />}
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- upgrades
function Upgrades() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const all = storeCandidates(s);
  const rec = recommendation(s, all);
  const kind = store.ui.storeKind;
  const inKind = (c: Candidate) => (kind === 'production' ? c.def.kind === 'production' : c.def.kind !== 'production');
  const prodCount = all.filter((c) => c.def.kind === 'production').length;
  const infraCount = all.length - prodCount;
  const cats = [...new Set(all.filter((c) => c.def.kind !== 'production').map((c) => c.def.category))];
  const cat = store.ui.category;
  const fixes = all.filter((c) => fixesBottleneck(snap, c) && (c.error === null || c.error === 'funds'))
    .sort((a, b) => a.cost / a.delta - b.cost / b.delta).slice(0, 3);
  const fixIds = new Set(fixes.map((c) => c.def.id));
  const list = all
    .filter(inKind)
    .filter((c) => kind === 'production' || cat === 'all' || c.def.category === cat)
    .filter((c) => !fixIds.has(c.def.id))
    .sort((a, b) => rank(a) - rank(b) || a.cost - b.cost);
  const installed = CATALOGUE.filter((d) => (s.levels[d.id] ?? 0) > 0 && (s.levels[d.id] ?? 0) >= maxLevelOf(d, statsOf(s)) && upgradeVisible(s, d));

  return (
    <>
      {fixes.length > 0 && snap.binding && (
        <div class="lane">
          <p class="lane-title"><Icon name="ok" /> Fixes the {RESOURCE_NAMES[snap.binding]} bottleneck</p>
          <div class="cards">{fixes.map((c) => <UpgradeCard key={c.def.id} c={c} fix recommended={rec === c.def.id} />)}</div>
        </div>
      )}
      <div class="seg" role="group" aria-label="Upgrade type">
        <button aria-pressed={kind === 'production'} onClick={() => store.setUi({ storeKind: 'production' })}>Production <span class="muted num">{prodCount}</span></button>
        <button aria-pressed={kind === 'infrastructure'} onClick={() => store.setUi({ storeKind: 'infrastructure' })}>Infrastructure <span class="muted num">{infraCount}</span></button>
      </div>
      {kind === 'infrastructure' && cats.length > 1 && (
        <div class="chips" role="group" aria-label="Category">
          <button class="chip" aria-pressed={cat === 'all'} onClick={() => store.setUi({ category: 'all' })}>All</button>
          {cats.map((c) => (
            <button key={c} class="chip" aria-pressed={cat === c} onClick={() => store.setUi({ category: c })}>{CATEGORY_LABEL[c]}</button>
          ))}
        </div>
      )}
      <div class="cards">
        {list.map((c) => <UpgradeCard key={c.def.id} c={c} recommended={rec === c.def.id} />)}
        {list.length === 0 && (
          <p class="empty">
            {kind === 'production'
              ? 'Every workload upgrade is installed for now. Infrastructure and research open more.'
              : 'Nothing here right now. New hardware appears as your system grows.'}
          </p>
        )}
      </div>
      {installed.length > 0 && (
        <details class="installed">
          <summary>Fully installed ({installed.length})</summary>
          <ul>{installed.map((d) => <li key={d.id}>{d.name}{d.levelNames ? `: ${d.levelNames[(s.levels[d.id] ?? 1) - 1]}` : ''}</li>)}</ul>
        </details>
      )}
    </>
  );
}

/** Store order: affordable first, then waiting for funds, then gated, then locked. */
function rank(c: Candidate): number {
  if (c.error === null) return 0;
  if (c.error === 'funds') return 1;
  if (c.error.startsWith('blocked')) return 2;
  return 3;
}

function UpgradeCard({ c, fix = false, recommended = false }: { c: Candidate; fix?: boolean; recommended?: boolean }) {
  const store = useGame();
  const s = store.state;
  const def = c.def;
  const snap = c.before;
  const locked = c.error === 'research' || c.error === 'requirements' || c.error === 'hidden';
  const gated = c.error?.startsWith('blocked') ?? false;
  const loss = c.delta < -1e-9 * Math.max(1, snap.income);
  const next = c.level + 1;
  const max = maxLevelOf(def, statsOf(s));
  const levelText = def.levelNames ? def.levelNames[c.level] : max > 1 ? `Level ${next} of ${max}` : '';
  const effects = effectLines(s, c);
  const wait = c.error === 'funds' ? readyIn(s, c.cost, snap.income) : null;
  const entry = entryForUpgrade(def.id);
  const hoverOn = () => { if (!locked) store.setUi({ hover: def.id }); };
  const hoverOff = () => { if (store.ui.hover === def.id) store.setUi({ hover: null }); };

  return (
    <article
      class={`card ${locked ? 'is-locked' : ''} ${store.ui.hover === def.id ? 'is-hover' : ''}`}
      style={{ '--cat': CATEGORY_COLOR[def.category] }}
      onMouseEnter={hoverOn} onMouseLeave={hoverOff} onFocusIn={hoverOn} onFocusOut={hoverOff}
      aria-label={def.name}
    >
      <div class="card-head">
        <Icon name={CATEGORY_ICON[def.category]} class="muted" />
        <span class="card-name">{def.name}</span>
        <span class="card-level">{levelText}</span>
      </div>
      <p class="card-desc">{def.desc}</p>
      {(fix || recommended || loss || gated) && (
        <div class="badges">
          {recommended && <span class="badge badge-rec"><Icon name="star" size={14} /> Recommended</span>}
          {fix && <span class="badge badge-fix">Fixes bottleneck</span>}
          {loss && <span class="badge badge-loss">Lowers income</span>}
        </div>
      )}
      {!locked && effects.length > 0 && (
        <dl class="effects">
          {effects.map(([k, v, cls]) => <Fragment key={k}><dt>{k}</dt><dd class={`num ${cls}`}>{v}</dd></Fragment>)}
        </dl>
      )}
      {def.tradeoff && !locked && <p class="tradeoff"><Icon name="alert" /> <span>{def.tradeoff}</span></p>}
      {(locked || gated) && c.error && <p class="blocker"><Icon name={locked ? 'lock' : 'alert'} /> <span>{purchaseErrorText(s, def.id, c.error)}</span></p>}
      <div class="card-foot">
        <span>
          <span class={`cost num ${c.error === 'funds' ? 'short' : ''}`}>{n(s, c.cost)}</span>
          <span class="cost-meta">
            <br />
            {c.delta > 0 ? `pays back in ${payback(s, c.cost, c.delta)}` : c.delta < 0 ? 'income goes down' : 'no income change now'}
            {wait ? `, ready in ${wait}` : ''}
          </span>
        </span>
        {entry && <button class="btn btn-quiet btn-small" onClick={() => store.setUi({ modal: { kind: 'encyclopedia', entry: entry.id } })} title={`About ${entry.title}`}>Learn</button>}
        <button
          class={`btn ${c.error === null ? 'btn-primary' : ''}`}
          disabled={c.error !== null}
          onClick={() => store.actions.install(def.id)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.stopPropagation(); }}
        >
          Install
        </button>
      </div>
    </article>
  );
}

/** Up to four lines: income, bottleneck change, and the capacities that move the most. */
function effectLines(s: GameState, c: Candidate): [string, string, string][] {
  const out: [string, string, string][] = [];
  const b = c.before, a = c.after;
  if (Math.abs(a.income - b.income) > 1e-9 * Math.max(1, b.income)) {
    out.push(['Income', `${rate(s, b.income)} → ${rate(s, a.income)} (${fmtDeltaPct(b.income, a.income)})`, a.income > b.income ? 'up' : 'down']);
  }
  if (a.binding !== b.binding) {
    out.push(['Bottleneck', `${b.binding ? RESOURCE_NAMES[b.binding] : 'None'} → ${a.binding ? RESOURCE_NAMES[a.binding] : 'None'}`, a.binding === null ? 'up' : '']);
  }
  if (a.demand !== b.demand) out.push(['Demand', `${n(s, b.demand)} → ${n(s, a.demand)} ops/s`, '']);
  if (a.valuePerOp !== b.valuePerOp) out.push(['Value per op', `${n(s, b.valuePerOp)} → ${n(s, a.valuePerOp)}`, a.valuePerOp > b.valuePerOp ? 'up' : 'down']);
  const moved = RESOURCES
    .filter((r) => Number.isFinite(b.caps[r]) && Number.isFinite(a.caps[r]) && Math.abs(a.caps[r] / b.caps[r] - 1) > 0.01)
    .sort((x, y) => Math.abs(Math.log(a.caps[y] / b.caps[y])) - Math.abs(Math.log(a.caps[x] / b.caps[x])))
    .slice(0, 2);
  for (const r of moved as Resource[]) {
    const ratio = a.caps[r] / b.caps[r];
    out.push([`${RESOURCE_NAMES[r]} capacity`, `×${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(2)}`, ratio > 1 ? 'up' : 'down']);
  }
  if (a.reliability !== b.reliability && Math.abs(a.reliability - b.reliability) > 0.0005) {
    out.push(['Reliability', `${fmtPct(b.reliability, 1)} → ${fmtPct(a.reliability, 1)}`, a.reliability > b.reliability ? 'up' : 'down']);
  }
  if (a.offlineEff !== b.offlineEff) out.push(['Offline efficiency', `${fmtPct(b.offlineEff)} → ${fmtPct(a.offlineEff)}`, 'up']);
  return out.slice(0, 5);
}

// ---------------------------------------------------------------- research
function Research() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const speed = researchSpeed(s) * s.settings.speed;
  const slots = researchSlots(s);
  const visible = RESEARCH.filter((r) => researchVisible(s, r) && !researchDone(s, r.id) && !s.research.active.some((a) => a.id === r.id));
  const available = visible.filter((r) => researchAvailable(s, r)).sort((a, b) => a.cost - b.cost);
  const locked = visible.filter((r) => !researchAvailable(s, r));
  const done = s.research.done.map((id) => RESEARCH_BY_ID[id]).filter(Boolean);
  return (
    <>
      <div class="rs-head">
        <span>Slots <b class="num">{s.research.active.length}/{slots}</b></span>
        <span>Speed <b class="num">×{researchSpeed(s).toFixed(2).replace(/\.?0+$/, '')}</b></span>
        <span>Completed <b class="num">{done.length}/{RESEARCH.length}</b></span>
      </div>
      <div class="cards">
        {s.research.active.map((a) => {
          const r = RESEARCH_BY_ID[a.id];
          if (!r) return null;
          return (
            <article class="card rs-card" key={a.id}>
              <div class="card-head"><Icon name="flask" class="muted" /><span class="card-name">{r.name}</span><span class="rs-branch">{r.branch}</span></div>
              <p class="card-desc">{r.desc}</p>
              <span class="bar progress"><span class="bar-fill" style={{ width: `${(a.progress / r.duration) * 100}%` }} /></span>
              <p class="cost-meta" style="margin-top:6px">{fmtDuration((r.duration - a.progress) / speed)} left</p>
            </article>
          );
        })}
        {available.map((r) => <ResearchCard key={r.id} r={r} income={snap.income} speed={speed} />)}
        {locked.map((r) => <ResearchCard key={r.id} r={r} income={snap.income} speed={speed} locked />)}
        {visible.length === 0 && s.research.active.length === 0 && <p class="empty">Every research project of this era is complete. The next era brings new ones.</p>}
      </div>
      {done.length > 0 && (
        <details class="installed">
          <summary>Completed ({done.length})</summary>
          <ul>{done.map((r) => <li key={r.id}>{r.name}</li>)}</ul>
        </details>
      )}
    </>
  );
}

function ResearchCard({ r, income, speed, locked = false }: { r: ResearchDef; income: number; speed: number; locked?: boolean }) {
  const store = useGame();
  const s = store.state;
  const err = locked ? 'unavailable' : canStartResearch(s, r.id);
  const unlocks = CATALOGUE.filter((d) => d.research === r.id).map((d) => d.name);
  const missing = [
    ...(r.requires ?? []).filter((id) => !researchDone(s, id)).map((id) => RESEARCH_BY_ID[id]?.name ?? id),
    ...(r.requiresUpgrades ?? []).filter((q) => (s.levels[q.id] ?? 0) < (q.level ?? 1)).map((q) => `${UPGRADE_BY_ID[q.id]?.name ?? q.id}${(q.level ?? 1) > 1 ? ` L${q.level}` : ''}`),
  ];
  const wait = readyIn(s, r.cost, income);
  return (
    <article class={`card rs-card ${locked ? 'is-locked' : ''}`}>
      <div class="card-head"><Icon name={locked ? 'lock' : 'flask'} class="muted" /><span class="card-name">{r.name}</span><span class="rs-branch">{r.branch}</span></div>
      <p class="card-desc">{r.desc}</p>
      {unlocks.length > 0 && <p class="unlocks">Unlocks <b>{unlocks.join(', ')}</b></p>}
      {locked && missing.length > 0 && <p class="blocker"><Icon name="lock" /> <span>Requires {missing.join(' and ')}.</span></p>}
      <div class="card-foot">
        <span>
          <span class={`cost num ${err === 'funds' ? 'short' : ''}`}>{n(s, r.cost)}</span>
          <span class="cost-meta"><br />takes {fmtDuration(r.duration / speed)}{err === 'funds' && wait ? `, ready in ${wait}` : ''}{err === 'slots' ? ', all slots busy' : ''}</span>
        </span>
        <button class={`btn ${err === null ? 'btn-primary' : ''}`} disabled={err !== null} onClick={() => store.actions.research(r.id)}>Start research</button>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------- automation
function Automation() {
  const store = useGame();
  const s = store.state;
  const st = statsOf(s);
  const rows: { key: 'autoProd' | 'autoInfra' | 'autoResearch' | null; owned: boolean; name: string; desc: string; upgrade: string }[] = [
    { key: null, owned: st['auto.advisor'] >= 1, name: 'Bottleneck Analyzer', desc: 'Marks the upgrade with the fastest payback as Recommended and adds payback times to the diagnostics.', upgrade: 'bottleneck_analyzer' },
    { key: 'autoProd', owned: st['auto.buyProd'] >= 1, name: 'Workload auto-buyer', desc: 'Installs workload upgrades that raise income, best payback first.', upgrade: 'auto_buyer_prod' },
    { key: 'autoInfra', owned: st['auto.buyInfra'] >= 1, name: 'Infrastructure auto-buyer', desc: 'Installs infrastructure that raises the capacity of the current bottleneck.', upgrade: 'auto_buyer_infra' },
    { key: 'autoResearch', owned: st['auto.research'] >= 1, name: 'Research queue', desc: 'Starts the cheapest available research whenever a slot is free.', upgrade: 'research_queue' },
    { key: null, owned: st['auto.faultRecovery'] >= 1, name: 'Automatic fault recovery', desc: 'Fixes system events five seconds after they appear.', upgrade: 'auto_fault_recovery' },
  ];
  return (
    <div class="panel-body" style="padding-top:8px">
      {rows.map((r) => (
        <div class="auto-row" key={r.name}>
          <span class="auto-name">{r.name}</span>
          {r.key ? (
            <button
              class="switch" role="switch" aria-checked={r.owned && s.settings[r.key]} disabled={!r.owned} aria-label={r.name}
              onClick={() => store.actions.settings({ [r.key!]: !s.settings[r.key!] })}
            />
          ) : <span class={r.owned ? 'up' : 'muted'} style="font-size:12px">{r.owned ? 'Active' : 'Not installed'}</span>}
          <span class="auto-desc">{r.desc}{!r.owned ? ` Install ${UPGRADE_BY_ID[r.upgrade].name} to use it.` : ''}</span>
        </div>
      ))}
      <div class="auto-row">
        <label class="auto-name" for="spend">Spending limit</label>
        <span class="num">{Math.round(s.settings.autoSpend * 100)}%</span>
        <input id="spend" class="slider" type="range" min="0" max="100" step="5" value={Math.round(s.settings.autoSpend * 100)}
          onInput={(e) => store.actions.settings({ autoSpend: Number((e.target as HTMLInputElement).value) / 100 })} style="grid-column:1/-1" />
        <span class="auto-desc">Automation spends at most this share of your current credits on a single purchase or research project.</span>
      </div>
    </div>
  );
}
