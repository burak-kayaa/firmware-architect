// Right column: upgrades (with what-if), research and automation.

import { Fragment } from 'preact';
import { RESOURCES, maxLevelOf, type Category, type Resource, type UpgradeDef } from '../core/sim/model.ts';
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
import { t } from '../i18n/index.ts';
import { BoardPeek } from './BoardPeek.tsx';
import { MissionPanel } from './MissionPanel.tsx';
import { missionOffered } from '../core/game/mission.ts';
import { researchUnlocks } from '../i18n/log.ts';

export function StorePanel() {
  const store = useGame();
  const s = store.state;
  const tab = store.ui.storeTab;
  const researchOpen = RESEARCH.some((r) => researchVisible(s, r));
  const autoOpen = isDiscovered(s, 'automation');
  const missionOpen = s.mission !== null || missionOffered(s);
  const flightAlert = (s.mission?.events.length ?? 0) > 0 || s.mission?.phase === 'safe' || (s.mission !== null && s.mission.phase === 'done' && !s.mission.endingSeen);
  const availableResearch = researchOpen ? RESEARCH.filter((r) => researchAvailable(s, r) && canStartResearch(s, r.id) === null).length : 0;
  return (
    <div class="column col-store">
      <BoardPeek />
      <section class="panel">
        <div class="tabs" role="tablist">
          <button class="tab" role="tab" aria-selected={tab === 'upgrades'} onClick={() => store.setUi({ storeTab: 'upgrades' })}>{t.store.upgrades}</button>
          {researchOpen && (
            <button class="tab" role="tab" aria-selected={tab === 'research'} onClick={() => store.setUi({ storeTab: 'research' })}>
              {t.store.research} {availableResearch > 0 && <span class="count hot num">{availableResearch}</span>}
            </button>
          )}
          {autoOpen && <button class="tab" role="tab" aria-selected={tab === 'automation'} onClick={() => store.setUi({ storeTab: 'automation' })}>{t.store.automation}</button>}
          {missionOpen && (
            <button class="tab tab-mission" role="tab" aria-selected={tab === 'mission'} onClick={() => store.setUi({ storeTab: 'mission' })}>
              <Icon name="probe" size={12} /> {t.mission.tab} {(s.mission === null || flightAlert) && <span class="count hot num">!</span>}
            </button>
          )}
        </div>
        {tab === 'upgrades' || (!researchOpen && tab === 'research') || (!autoOpen && tab === 'automation') || (!missionOpen && tab === 'mission') ? <Upgrades />
          : tab === 'research' ? <Research /> : tab === 'mission' ? <MissionPanel /> : <Automation />}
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
  const inKind = (d: UpgradeDef) => (kind === 'production' ? d.kind === 'production' : d.kind !== 'production');
  const prodCount = all.filter((c) => c.def.kind === 'production').length;
  const infraCount = all.length - prodCount;
  // Every visible upgrade in catalogue order: buyable ones as candidates, fully installed ones stay in place.
  const candById = new Map(all.map((c) => [c.def.id, c]));
  const rows: Row[] = CATALOGUE.filter((d) => upgradeVisible(s, d))
    .map((d) => ({ def: d, c: candById.get(d.id) ?? null }))
    .filter((r) => r.c !== null || (s.levels[r.def.id] ?? 0) > 0);
  const cats = [...new Set(rows.filter((r) => r.def.kind !== 'production').map((r) => r.def.category))];
  const cat = store.ui.category;
  const open = (c: Candidate | null) => c !== null && (c.error === null || c.error === 'funds');
  // Everything buyable (now or once the credits are there) that lifts the binding resource's capacity.
  const fixers = all.filter((c) => open(c) && fixesBottleneck(snap, c));
  const fixIds = new Set([...fixers].sort((a, b) => a.cost / a.delta - b.cost / b.delta).slice(0, 3).map((c) => c.def.id));
  const infraFixIds = new Set(fixers.filter((c) => c.def.kind !== 'production').map((c) => c.def.id));
  // The filter stays offered while it is selected, so it never vanishes from under the pointer.
  const showFixFilter = infraFixIds.size > 0 || cat === 'fixes';
  const openIn = (category: string | null) => rows.filter((r) => r.def.kind !== 'production' && open(r.c) && (category === null || r.def.category === category)).length;
  // Catalogue order, never re-sorted: a card keeps its place when it is bought or becomes affordable.
  // The best bottleneck fixers are marked in place with a badge; the bottleneck filter narrows to all of them.
  const list = rows
    .filter((r) => inKind(r.def))
    .filter((r) => kind === 'production' || cat === 'all'
      || (cat === 'fixes' ? infraFixIds.has(r.def.id) : r.def.category === cat));
  const buyable = list.some((r) => r.c !== null);
  const binding = snap.binding;

  return (
    <>
      <div class="seg" role="group" aria-label={t.store.typeAria}>
        <button aria-pressed={kind === 'production'} onClick={() => store.setUi({ storeKind: 'production' })}>{t.store.production} <span class="muted num">{prodCount}</span></button>
        <button aria-pressed={kind === 'infrastructure'} onClick={() => store.setUi({ storeKind: 'infrastructure' })}>
          {t.store.infrastructure} <span class="muted num">{infraCount}</span>
          {kind === 'production' && infraFixIds.size > 0 && (
            <span class="seg-fix" title={t.store.fixFilterHint(infraFixIds.size)}><Icon name="warn" size={11} /> <span class="num">{infraFixIds.size}</span></span>
          )}
        </button>
      </div>
      {kind === 'infrastructure' && showFixFilter && (
        <div class="fixbar">
          <button class="chip chip-fix" aria-pressed={cat === 'fixes'}
            title={binding ? t.store.fixFilterTitle(RESOURCE_NAMES[binding]) : undefined}
            onClick={() => store.setUi({ category: cat === 'fixes' ? 'all' : 'fixes' })}>
            <Icon name="warn" size={12} />
            <span>{binding ? t.store.fixFilter(RESOURCE_NAMES[binding]) : t.store.fixFilterNone}</span>
            <span class="chip-n num">{t.store.fixFilterCount(infraFixIds.size)}</span>
          </button>
        </div>
      )}
      {kind === 'infrastructure' && cats.length > 1 && (
        <div class="chips" role="group" aria-label={t.store.categoryAria}>
          <button class="chip" aria-pressed={cat === 'all'} onClick={() => store.setUi({ category: 'all' })}>
            <span class="chip-name">{t.store.all}</span> <span class="chip-n num">{openIn(null)}</span>
          </button>
          {cats.map((c) => {
            const count = openIn(c);
            const name = t.categories[c as Category];
            return (
              <button key={c} class={`chip ${count === 0 ? 'is-empty' : ''}`} style={{ '--cat': CATEGORY_COLOR[c] }}
                aria-pressed={cat === c} title={name} onClick={() => store.setUi({ category: c })}>
                <Icon name={CATEGORY_ICON[c]} size={12} />
                <span class="chip-name">{name}</span>
                {count > 0 && <span class="chip-n num">{count}</span>}
              </button>
            );
          })}
        </div>
      )}
      <div class="cards">
        {list.map(({ def, c }) => c
          ? <UpgradeCard key={def.id} c={c} fix={fixIds.has(def.id) ? snap.binding : null} recommended={rec === def.id} />
          : <InstalledCard key={def.id} def={def} />)}
        {/* after the cards, so its appearing or going away never moves them */}
        {kind === 'production' && !buyable && <p class="empty">{t.store.emptyProduction}</p>}
        {kind !== 'production' && list.length === 0 && (
          <p class="empty">{cat !== 'fixes' ? t.store.emptyInfra : binding ? t.store.emptyFixes : t.store.emptyNoBottleneck}</p>
        )}
      </div>
    </>
  );
}

interface Row { def: UpgradeDef; c: Candidate | null }

/** A fully installed upgrade: it keeps its place in the list and shows the level it reached. */
function InstalledCard({ def }: { def: UpgradeDef }) {
  const store = useGame();
  const s = store.state;
  const level = s.levels[def.id] ?? 0;
  const max = maxLevelOf(def, statsOf(s));
  const levelText = def.levelNames ? def.levelNames[level - 1] : max > 1 ? t.store.level(level, max) : '';
  const entry = entryForUpgrade(def.id);
  return (
    <article class="card is-installed" style={{ '--cat': CATEGORY_COLOR[def.category] }} aria-label={def.name}>
      <div class="card-head">
        <Icon name={CATEGORY_ICON[def.category]} class="muted" />
        <span class="card-name">{def.name}</span>
        <span class="card-level">{levelText}</span>
      </div>
      <p class="card-desc">{def.desc}</p>
      <div class="card-foot">
        <span class="installed-tag"><Icon name="ok" /> {t.store.installedTag}</span>
        {entry && <button class="btn btn-quiet btn-small" style="margin-left:auto" onClick={() => store.setUi({ modal: { kind: 'encyclopedia', entry: entry.id } })} title={t.store.about(entry.title)}>{t.store.learn}</button>}
      </div>
    </article>
  );
}

function UpgradeCard({ c, fix = null, recommended = false }: { c: Candidate; fix?: Resource | null; recommended?: boolean }) {
  const store = useGame();
  const s = store.state;
  const def = c.def;
  const snap = c.before;
  const locked = c.error === 'research' || c.error === 'requirements' || c.error === 'hidden';
  const gated = c.error?.startsWith('blocked') ?? false;
  const loss = c.delta < -1e-9 * Math.max(1, snap.income);
  const next = c.level + 1;
  const max = maxLevelOf(def, statsOf(s));
  const levelText = def.levelNames ? def.levelNames[c.level] : max > 1 ? t.store.level(next, max) : '';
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
          {recommended && <span class="badge badge-rec"><Icon name="star" size={14} /> {t.store.recommended}</span>}
          {fix && <span class="badge badge-fix">{t.store.fixesLane(RESOURCE_NAMES[fix])}</span>}
          {loss && <span class="badge badge-loss">{t.store.lowers}</span>}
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
        <span class="cost-meta">
          {c.delta > 0 ? t.store.paysBack(payback(s, c.cost, c.delta)) : c.delta < 0 ? t.store.incomeDown : t.store.noChange}
          {wait ? t.store.readyIn(wait) : ''}
        </span>
        {entry && <button class="btn btn-quiet btn-small" onClick={() => store.setUi({ modal: { kind: 'encyclopedia', entry: entry.id } })} title={t.store.about(entry.title)}>{t.store.learn}</button>}
        <button
          class={`btn ${c.error === null ? 'btn-primary' : ''}`}
          disabled={c.error !== null}
          onClick={() => store.actions.install(def.id)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.stopPropagation(); }}
          aria-label={t.store.installFor(def.name, n(s, c.cost))}
        >
          <span class="num">{n(s, c.cost)}</span>
        </button>
      </div>
    </article>
  );
}

/** Up to four lines: income, bottleneck change, and the capacities that move the most. */
function effectLines(s: GameState, c: Candidate): [string, string, string][] {
  const out: [string, string, string][] = [];
  const b = c.before, a = c.after;
  const fx = t.store.fx;
  if (Math.abs(a.income - b.income) > 1e-9 * Math.max(1, b.income)) {
    out.push([fx.income, `${rate(s, b.income)} → ${rate(s, a.income)} (${fmtDeltaPct(b.income, a.income)})`, a.income > b.income ? 'up' : 'down']);
  }
  if (a.binding !== b.binding) {
    out.push([fx.bottleneck, `${b.binding ? RESOURCE_NAMES[b.binding] : fx.none} → ${a.binding ? RESOURCE_NAMES[a.binding] : fx.none}`, a.binding === null ? 'up' : '']);
  }
  if (a.demand !== b.demand) out.push([fx.demand, `${n(s, b.demand)} → ${n(s, a.demand)} ${t.units.ops}`, '']);
  if (a.valuePerOp !== b.valuePerOp) out.push([fx.value, `${n(s, b.valuePerOp)} → ${n(s, a.valuePerOp)}`, a.valuePerOp > b.valuePerOp ? 'up' : 'down']);
  const moved = RESOURCES
    .filter((r) => Number.isFinite(b.caps[r]) && Number.isFinite(a.caps[r]) && Math.abs(a.caps[r] / b.caps[r] - 1) > 0.01)
    .sort((x, y) => Math.abs(Math.log(a.caps[y] / b.caps[y])) - Math.abs(Math.log(a.caps[x] / b.caps[x])))
    .slice(0, 2);
  for (const r of moved as Resource[]) {
    const ratio = a.caps[r] / b.caps[r];
    out.push([fx.capacity(RESOURCE_NAMES[r]), `×${ratio >= 10 ? ratio.toFixed(0) : ratio.toFixed(2)}`, ratio > 1 ? 'up' : 'down']);
  }
  if (a.reliability !== b.reliability && Math.abs(a.reliability - b.reliability) > 0.0005) {
    out.push([fx.reliability, `${fmtPct(b.reliability, 1)} → ${fmtPct(a.reliability, 1)}`, a.reliability > b.reliability ? 'up' : 'down']);
  }
  if (a.offlineEff !== b.offlineEff) out.push([fx.offline, `${fmtPct(b.offlineEff)} → ${fmtPct(a.offlineEff)}`, 'up']);
  return out.slice(0, 5);
}

// ---------------------------------------------------------------- research
function Research() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const speed = researchSpeed(s) * s.settings.speed;
  const slots = researchSlots(s);
  // Definition order, never re-sorted: a project keeps its place when it unlocks, starts, becomes affordable
  // or completes (completed projects stay in place, marked as such).
  const activeOf = (id: string) => s.research.active.find((a) => a.id === id);
  const list = RESEARCH.filter((r) => activeOf(r.id) || researchDone(s, r.id) || researchVisible(s, r));
  const done = s.research.done.filter((id) => RESEARCH_BY_ID[id]);
  // Grouped by era. An era whose projects are all done folds into its header, so the open
  // projects of later eras stay near the top; the player can open it again to look back.
  const eras = [...new Set(list.map((r) => r.era))].sort((a, b) => a - b)
    .map((era) => ({ era, items: list.filter((r) => r.era === era) }));
  return (
    <>
      <div class="rs-head">
        <span>{t.store.slots} <b class="num">{s.research.active.length}/{slots}</b></span>
        <span>{t.store.speed} <b class="num">×{researchSpeed(s).toFixed(2).replace(/\.?0+$/, '')}</b></span>
        <span>{t.store.completed} <b class="num">{done.length}/{RESEARCH.length}</b></span>
      </div>
      <div class="cards">
        {eras.map(({ era, items }) => {
          const finished = items.filter((r) => researchDone(s, r.id)).length;
          const open = store.ui.researchEras[era] ?? finished < items.length;
          return (
            <Fragment key={era}>
              <button class="rs-era" aria-expanded={open}
                onClick={() => store.setUi({ researchEras: { ...store.ui.researchEras, [era]: !open } })}>
                <Icon name="play" size={10} class="rs-era-chev" />
                <span class="rs-era-name"><b>{t.top.era(era)}</b> {t.eras[era]}</span>
                <span class={`rs-era-count num ${finished === items.length ? 'up' : ''}`}>{finished}/{items.length}</span>
                <span class="rs-era-bar" aria-hidden="true"><span style={{ width: `${(finished / items.length) * 100}%` }} /></span>
              </button>
              {open && items.map((r) => {
                const a = activeOf(r.id);
                if (!a && researchDone(s, r.id)) return <DoneResearchCard key={r.id} r={r} />;
                if (!a) return <ResearchCard key={r.id} r={r} income={snap.income} speed={speed} locked={!researchAvailable(s, r)} />;
                const pct = Math.min(100, (a.progress / r.duration) * 100);
                return (
                  <article class="card rs-card" key={r.id}>
                    <div class="card-head"><Icon name="flask" class="muted" /><span class="card-name">{r.name}</span><span class="rs-branch">{t.branches[r.branch]}</span></div>
                    <p class="card-desc">{r.desc}</p>
                    <div
                      class="bar progress" role="progressbar" aria-label={r.name}
                      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(pct)}
                    >
                      <span class="bar-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <p class="rs-progress-meta cost-meta">
                      <span>{t.store.left(fmtDuration((r.duration - a.progress) / speed))}</span>
                      <span class="num">{fmtPct(pct / 100)}</span>
                    </p>
                  </article>
                );
              })}
            </Fragment>
          );
        })}
        {list.length === 0 && <p class="empty">{t.store.researchEmpty}</p>}
      </div>
    </>
  );
}

/** A completed project: a compact row that keeps its place in its era and shows what it unlocked. */
function DoneResearchCard({ r }: { r: ResearchDef }) {
  const unlocks = researchUnlocks(r.id);
  return (
    <article class="rs-done" aria-label={`${r.name}: ${t.store.doneTag}`} title={r.desc}>
      <Icon name="ok" class="up" />
      <span class="rs-done-name">{r.name}</span>
      <span class="rs-branch">{t.branches[r.branch]}</span>
      {unlocks.length > 0 && <span class="rs-done-unlocks">{t.store.unlocked} {unlocks.join(', ')}</span>}
    </article>
  );
}

function ResearchCard({ r, income, speed, locked = false }: { r: ResearchDef; income: number; speed: number; locked?: boolean }) {
  const store = useGame();
  const s = store.state;
  const err = locked ? 'unavailable' : canStartResearch(s, r.id);
  const unlocks = researchUnlocks(r.id);
  const missing = [
    ...(r.requires ?? []).filter((id) => !researchDone(s, id)).map((id) => RESEARCH_BY_ID[id]?.name ?? id),
    ...(r.requiresUpgrades ?? []).filter((q) => (s.levels[q.id] ?? 0) < (q.level ?? 1)).map((q) => `${UPGRADE_BY_ID[q.id]?.name ?? q.id}${(q.level ?? 1) > 1 ? ` L${q.level}` : ''}`),
  ];
  const wait = readyIn(s, r.cost, income);
  return (
    <article class={`card rs-card ${locked ? 'is-locked' : ''}`}>
      <div class="card-head"><Icon name={locked ? 'lock' : 'flask'} class="muted" /><span class="card-name">{r.name}</span><span class="rs-branch">{t.branches[r.branch]}</span></div>
      <p class="card-desc">{r.desc}</p>
      {unlocks.length > 0 && <p class="unlocks">{t.store.unlocks} <b>{unlocks.join(', ')}</b></p>}
      {locked && missing.length > 0 && <p class="blocker"><Icon name="lock" /> <span>{t.store.requires(missing)}</span></p>}
      <div class="card-foot">
        <span class="cost-meta">{t.store.takes(fmtDuration(r.duration / speed))}{err === 'funds' && wait ? t.store.readyIn(wait) : ''}{err === 'slots' ? t.store.slotsBusy : ''}</span>
        <button
          class={`btn ${err === null ? 'btn-primary' : ''}`}
          disabled={err !== null}
          onClick={() => store.actions.research(r.id)}
          aria-label={t.store.startResearchFor(r.name, n(s, r.cost))}
        >
          <span class="num">{n(s, r.cost)}</span>
        </button>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------- automation
function Automation() {
  const store = useGame();
  const s = store.state;
  const st = statsOf(s);
  const R = t.store.autoRows;
  const row = (id: string) => ({ name: R[id][0], desc: R[id][1] });
  const rows: { key: 'autoProd' | 'autoInfra' | 'autoResearch' | null; owned: boolean; name: string; desc: string; upgrade: string }[] = [
    { key: null, owned: st['auto.advisor'] >= 1, ...row('advisor'), upgrade: 'bottleneck_analyzer' },
    { key: 'autoProd', owned: st['auto.buyProd'] >= 1, ...row('prod'), upgrade: 'auto_buyer_prod' },
    { key: 'autoInfra', owned: st['auto.buyInfra'] >= 1, ...row('infra'), upgrade: 'auto_buyer_infra' },
    { key: 'autoResearch', owned: st['auto.research'] >= 1, ...row('research'), upgrade: 'research_queue' },
    { key: null, owned: st['auto.faultRecovery'] >= 1, ...row('faults'), upgrade: 'auto_fault_recovery' },
  ];
  return (
    <div class="panel-body" style="padding-top:8px">
      {rows.map((r) => (
        <div class="auto-row" key={r.upgrade}>
          <span class="auto-name">{r.name}</span>
          {r.key ? (
            <button
              class="switch" role="switch" aria-checked={r.owned && s.settings[r.key]} disabled={!r.owned} aria-label={r.name}
              onClick={() => store.actions.settings({ [r.key!]: !s.settings[r.key!] })}
            />
          ) : <span class={r.owned ? 'up' : 'muted'} style="font-size:12px">{r.owned ? t.store.active : t.store.notInstalled}</span>}
          <span class="auto-desc">{r.desc}{!r.owned ? t.store.installToUse(UPGRADE_BY_ID[r.upgrade].name) : ''}</span>
        </div>
      ))}
      <div class="auto-row">
        <label class="auto-name" for="spend">{t.store.spendLimit}</label>
        <span class="num">{t.percent(String(Math.round(s.settings.autoSpend * 100)))}</span>
        <input id="spend" class="slider" type="range" min="0" max="100" step="5" value={Math.round(s.settings.autoSpend * 100)}
          onInput={(e) => store.actions.settings({ autoSpend: Number((e.target as HTMLInputElement).value) / 100 })} style="grid-column:1/-1" />
        <span class="auto-desc">{t.store.spendHelp}</span>
      </div>
    </div>
  );
}
