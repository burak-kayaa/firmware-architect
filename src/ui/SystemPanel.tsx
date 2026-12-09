// Left column: the diagnosis-first system panel (G.2): constraint ladder, resources, CPU time, diagnostics.
// While the player hovers an upgrade, every row also shows the predicted value (what-if, G.4.3).

import { preview, snapshotOf, statsOf } from '../core/game/engine.ts';
import { diagnose, ladder, namesOf, resourceRows, RESOURCE_NAMES, type ResourceRow } from '../core/game/diagnostics.ts';
import type { Snapshot } from '../core/sim/model.ts';
import { fmtPct, fmtTemp } from '../core/format.ts';
import { UPGRADE_BY_ID } from '../core/content/upgrades.ts';
import { useGame } from '../app/store.ts';
import { Icon, RESOURCE_ICON, STATUS_ICON } from './icons.tsx';
import { n, payback, rate } from './helpers.ts';
import { t } from '../i18n/index.ts';

export function SystemPanel() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const stats = statsOf(s);
  const hover = store.ui.hover ? preview(s, store.ui.hover) : null;
  const after = hover ? hover.after : null;
  const showLadder = snap.binding !== null || s.stats.bottlenecksSolved > 0 || s.stats.purchases >= 6;

  return (
    <div class="column col-system">
      {hover && (
        <section class="panel" aria-live="polite">
          <div class="panel-head"><h2 class="panel-title">{t.sys.ifInstall(UPGRADE_BY_ID[hover.def.id].name)}</h2></div>
          <div class="panel-body">
            <WhatIf before={snap} after={hover.after} state={s} />
          </div>
        </section>
      )}
      {showLadder && (
        <section class="panel">
          <div class="panel-head"><h2 class="panel-title">{t.sys.ladder}</h2><span class="muted num" style="font-size:12px">{t.units.ops}</span></div>
          <div class="panel-body"><Ladder snap={snap} after={after} /></div>
        </section>
      )}
      <section class="panel">
        <div class="panel-head"><h2 class="panel-title">{t.sys.resources}</h2></div>
        <div class="panel-body"><Resources rows={resourceRows(s, snap, stats)} afterRows={after ? resourceRows(s, after, hover ? statsAfter(s, hover.def.id) : stats) : null} snap={snap} after={after} /></div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2 class="panel-title">{t.sys.cpuTime}</h2><span class="muted num" style="font-size:12px">{snap.fEffMHz.toFixed(snap.fEffMHz < 100 ? 1 : 0)} MHz</span></div>
        <div class="panel-body"><CpuTime snap={snap} /></div>
      </section>
      <Diagnostics />
    </div>
  );
}

function statsAfter(s: ReturnType<typeof useGame>['state'], id: string) {
  return statsOf({ ...s, levels: { ...s.levels, [id]: (s.levels[id] ?? 0) + 1 } });
}

function Ladder({ snap, after }: { snap: Snapshot; after: Snapshot | null }) {
  const store = useGame();
  const s = store.state;
  const steps = ladder(snap);
  if (steps.length === 1) {
    return (
      <p class="calm">
        <b>{t.sys.demandLimited}</b> {t.sys.demandLimitedText}
      </p>
    );
  }
  const max = snap.demand;
  return (
    <>
      <div class="ladder" role="table" aria-label={t.sys.ladder}>
        {steps.map((st, i) => {
          const total = Math.max(0, Math.min(1, st.ops / max));
          const prev = i > 0 ? Math.max(0, Math.min(1, steps[i - 1].ops / max)) : total;
          const cls = st.key === 'demand' ? 'ladder-row-demand' : st.binding ? 'ladder-binding' : '';
          const ghost = after && st.key !== 'demand' ? Math.min(1, after.caps[st.key] / max) : null;
          return (
            <div role="row" style="display:contents" key={st.key}>
              <span role="cell" class={`ladder-name ${st.binding ? 'is-binding' : ''}`}>
                {st.binding && <Icon name="bad" class="st-icon st-bad" size={14} title={t.sys.binding} />}
                {st.name}
              </span>
              <span role="cell" class={`ladder-bar ${cls}`}>
                <span class={`keep ${st.binding && !s.settings.reducedMotion ? 'pulse' : ''}`} style={{ width: `${total * 100}%` }} />
                {i > 0 && <span class="lost" style={{ left: `${total * 100}%`, width: `${Math.max(0, prev - total) * 100}%` }} />}
                {ghost !== null && <span class="bar-ghost" style={{ left: `calc(${ghost * 100}% - 1px)` }} />}
              </span>
              <span role="cell" class="ladder-val num">
                {n(s, st.ops)}
                {st.lost > 0 && <span class="loss">−{rate(s, st.lost)}</span>}
              </span>
            </div>
          );
        })}
      </div>
      <div class="ladder-result">
        {t.sys.throughput} <strong class="num">{n(s, snap.throughput)}</strong> {t.sys.earns} <strong class="num">{rate(s, snap.income)}</strong> {t.sys.ofPotential(fmtPct(snap.efficiency))}
      </div>
    </>
  );
}

function rowValue(r: ResourceRow, snap: Snapshot): string {
  if (r.kind === 'temp') return fmtTemp(snap.tempC);
  if (r.kind === 'pct') return fmtPct(r.ratio, 1);
  return t.percent(r.ratio >= 10 ? Math.round(r.ratio * 100).toLocaleString('en-US') : String(Math.round(r.ratio * 100)));
}

function Resources({ rows, afterRows, snap, after }: { rows: ResourceRow[]; afterRows: ResourceRow[] | null; snap: Snapshot; after: Snapshot | null }) {
  return (
    <div class="res">
      {rows.map((r) => {
        const a = afterRows?.find((x) => x.key === r.key);
        const width = Math.min(1, r.kind === 'pct' ? r.ratio : r.ratio);
        const changed = a && after && rowValue(a, after) !== rowValue(r, snap);
        return (
          <div style="display:contents" key={r.key}>
            <Icon name={STATUS_ICON[r.status]} class={`st-icon st-${r.status}`} title={statusTitle(r.status)} />
            <span class="res-name" title={r.name}>
              <Icon name={RESOURCE_ICON[r.key]} size={14} class="muted" /> {r.name}
            </span>
            <span class={`bar st-${r.status}`} title={`${r.name}: ${rowValue(r, snap)}${r.kind === 'ratio' ? t.sys.ofCapacity : ''}`}>
              <span class="bar-fill" style={{ width: `${width * 100}%` }} />
              {r.ratio > 1 && r.kind === 'ratio' && <span class="bar-over" />}
              {a && <span class="bar-ghost" style={{ left: `calc(${Math.min(1, a.ratio) * 100}% - 1px)` }} />}
            </span>
            <span class="res-val num">
              {changed ? <>{rowValue(r, snap)} <span class="after">→ {rowValue(a!, after!)}</span></> : rowValue(r, snap)}
            </span>
            {r.note && <span class="res-note">{r.note}</span>}
          </div>
        );
      })}
    </div>
  );
}

const statusTitle = (st: string) => t.sys.status[st] ?? st;

function CpuTime({ snap }: { snap: Snapshot }) {
  const ct = snap.cpuTime;
  const work = ct.compute + ct.isr + ct.copy + ct.waitSensor + ct.waitTx;
  const headroom = Math.max(0, 1 - snap.uSched);
  const L = t.sys.cpu;
  const parts = [
    { cls: 'seg-compute', label: L.compute, v: ct.compute },
    { cls: 'seg-isr', label: L.isr, v: ct.isr },
    { cls: 'seg-copy', label: L.copy, v: ct.copy },
    { cls: 'seg-wait', label: L.wait, v: ct.waitSensor + ct.waitTx },
  ].filter((p) => p.v / work > 0.004);
  const scale = 1 - headroom;
  return (
    <>
      <div class="cpu-bar" role="img" aria-label={parts.map((p) => `${p.label} ${t.percent(String(Math.round((p.v / work) * 100)))}`).join(', ')}>
        {parts.map((p) => <span key={p.cls} class={p.cls} style={{ width: `${(p.v / work) * scale * 100}%` }} />)}
        {headroom > 0.004 && <span class="seg-sched" style={{ width: `${headroom * 100}%` }} title={L.schedTitle} />}
      </div>
      <div class="legend">
        {parts.map((p) => <span key={p.cls}><i class={p.cls} />{p.label} {t.percent(String(Math.round((p.v / work) * 100)))}</span>)}
        {headroom > 0.004 && <span><i class="seg-sched" />{L.sched} {t.percent(String(Math.round(headroom * 100)))}</span>}
        {snap.nodes * snap.cores > 1 && <span>{L.par} {t.percent(String(Math.round(snap.parEff * 100)))}</span>}
      </div>
    </>
  );
}

function WhatIf({ before, after, state }: { before: Snapshot; after: Snapshot; state: ReturnType<typeof useGame>['state'] }) {
  const W = t.sys.whatIf;
  const rows: [string, string, string, boolean | null][] = [
    [W.throughput, `${n(state, before.throughput)}/${t.units.s}`, `${n(state, after.throughput)}/${t.units.s}`, after.throughput > before.throughput ? true : after.throughput < before.throughput ? false : null],
    [W.income, rate(state, before.income), rate(state, after.income), after.income > before.income * (1 + 1e-9) ? true : after.income < before.income * (1 - 1e-9) ? false : null],
    [W.bottleneck, before.binding ? RESOURCE_NAMES[before.binding] : W.none, after.binding ? RESOURCE_NAMES[after.binding] : W.none, after.binding === null && before.binding !== null ? true : null],
  ];
  if (Math.abs(after.tempC - before.tempC) > 0.5) rows.push([W.temp, fmtTemp(before.tempC), fmtTemp(after.tempC), after.tempC < before.tempC]);
  if (Math.abs(after.fEffMHz - before.fEffMHz) > 0.05) rows.push([W.clock, `${before.fEffMHz.toFixed(1)} MHz`, `${after.fEffMHz.toFixed(1)} MHz`, after.fEffMHz > before.fEffMHz]);
  return (
    <table class="options">
      <thead><tr><th /><th class="r">{W.now}</th><th class="r">{W.after}</th></tr></thead>
      <tbody>
        {rows.map(([k, a, b, good]) => (
          <tr key={k}><td>{k}</td><td class="r num">{a}</td><td class={`r num ${good === true ? 'up' : good === false ? 'down' : ''}`}>{b}</td></tr>
        ))}
      </tbody>
    </table>
  );
}

function Diagnostics() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const d = diagnose(s, snap);
  if (!d) return null;
  const analyzer = statsOf(s)['auto.advisor'] >= 1;
  const open = store.ui.diagnoseOpen;
  return (
    <section class="panel" id="diagnostics">
      <div class="panel-head">
        <h2 class="panel-title">{t.sys.diagnostics}</h2>
        <div class="panel-actions">
          {snap.binding !== null && d.resource === snap.binding && (
            <button class="btn btn-quiet btn-small" onClick={() => store.setUi({ storeTab: 'upgrades', storeKind: 'infrastructure', category: 'fixes', mobileTab: 'store' })}>{t.sys.showFixes}</button>
          )}
          <button class="btn btn-quiet btn-small" aria-expanded={open} onClick={() => store.setUi({ diagnoseOpen: !open })}>{open ? t.sys.hide : t.sys.showOptions}</button>
        </div>
      </div>
      <div class="panel-body">
        <div class="diag-title"><Icon name="bad" class="st-icon st-bad" /> {d.title}</div>
        <div class="diag-loss">{t.sys.losing} <span class="num">{rate(s, d.totalLoss)}</span>{t.sys.ofPotentialIncome(fmtPct(d.totalShare))}</div>
        <p class="diag-text">{d.summary} {d.whyNote}</p>
        {d.stacked.length > 0 && (
          <p class="diag-text">
            {t.sys.stacked(namesOf(d.stacked), d.stacked.length > 1, t.sys.resLower(RESOURCE_NAMES[d.resource]), rate(s, d.lossIncome),
              RESOURCE_NAMES[d.stacked[d.stacked.length - 1]], n(s, snap.caps[d.stacked[d.stacked.length - 1]]))}
          </p>
        )}
        {open && (
          <>
            {d.options.length > 0 ? (
              <table class="options">
                <thead><tr><th>{t.sys.options}</th><th class="r">{t.sys.cost}</th><th class="r">{t.sys.income}</th>{analyzer && <th class="r">{t.sys.payback}</th>}</tr></thead>
                <tbody>
                  {d.options.map((o) => (
                    <tr key={o.candidate.def.id} class="opt" onClick={() => store.setUi({ storeTab: 'upgrades', storeKind: o.candidate.def.kind === 'production' ? 'production' : 'infrastructure', category: 'all', mobileTab: 'store' })}>
                      <td>{o.fixes && <span class="fixes" title={t.sys.removes}>✓ </span>}{o.candidate.def.name}</td>
                      <td class="r num">{n(s, o.candidate.cost)}</td>
                      <td class="r num up">+{rate(s, o.candidate.delta)}</td>
                      {analyzer && <td class="r num">{payback(s, o.candidate.cost, o.candidate.delta)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p class="diag-text">{t.sys.noOptions}</p>
            )}
            {!analyzer && <p class="diag-text muted">{t.sys.analyzerHint}</p>}
          </>
        )}
        {d.watchNext && <div class="watch">{t.sys.watchNext(RESOURCE_NAMES[d.watchNext.resource], Math.round(d.watchNext.ratio * 100))}</div>}
      </div>
    </section>
  );
}
