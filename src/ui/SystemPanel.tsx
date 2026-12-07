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
          <div class="panel-head"><h2 class="panel-title">If you install {UPGRADE_BY_ID[hover.def.id].name}</h2></div>
          <div class="panel-body">
            <WhatIf before={snap} after={hover.after} state={s} />
          </div>
        </section>
      )}
      {showLadder && (
        <section class="panel">
          <div class="panel-head"><h2 class="panel-title">Constraint ladder</h2><span class="muted num" style="font-size:12px">ops/s</span></div>
          <div class="panel-body"><Ladder snap={snap} after={after} /></div>
        </section>
      )}
      <section class="panel">
        <div class="panel-head"><h2 class="panel-title">Resources</h2></div>
        <div class="panel-body"><Resources rows={resourceRows(s, snap, stats)} afterRows={after ? resourceRows(s, after, hover ? statsAfter(s, hover.def.id) : stats) : null} snap={snap} after={after} /></div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2 class="panel-title">CPU time per operation</h2><span class="muted num" style="font-size:12px">{snap.fEffMHz.toFixed(snap.fEffMHz < 100 ? 1 : 0)} MHz</span></div>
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
        <b>Demand-limited.</b> Every sample is processed. Add workload (sensors, sampling rate, processing) to earn more.
      </p>
    );
  }
  const max = snap.demand;
  return (
    <>
      <div class="ladder" role="table" aria-label="Constraint ladder">
        {steps.map((st, i) => {
          const total = Math.max(0, Math.min(1, st.ops / max));
          const prev = i > 0 ? Math.max(0, Math.min(1, steps[i - 1].ops / max)) : total;
          const cls = st.key === 'demand' ? 'ladder-row-demand' : st.binding ? 'ladder-binding' : '';
          const ghost = after && st.key !== 'demand' ? Math.min(1, after.caps[st.key] / max) : null;
          return (
            <div role="row" style="display:contents" key={st.key}>
              <span role="cell" class={`ladder-name ${st.binding ? 'is-binding' : ''}`}>
                {st.binding && <Icon name="bad" class="st-icon st-bad" size={14} title="Binding bottleneck" />}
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
        Throughput <strong class="num">{n(s, snap.throughput)}</strong> ops/s earns <strong class="num">{rate(s, snap.income)}</strong> ({fmtPct(snap.efficiency)} of potential)
      </div>
    </>
  );
}

function rowValue(r: ResourceRow, snap: Snapshot): string {
  if (r.kind === 'temp') return fmtTemp(snap.tempC);
  if (r.kind === 'pct') return fmtPct(r.ratio, 1);
  return r.ratio >= 10 ? `${Math.round(r.ratio * 100).toLocaleString('en-US')}%` : `${Math.round(r.ratio * 100)}%`;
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
            <span class={`bar st-${r.status}`} title={`${r.name}: ${rowValue(r, snap)}${r.kind === 'ratio' ? ' of capacity (demand ratio)' : ''}`}>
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

const statusTitle = (st: string) => (st === 'bad' ? 'Bottleneck' : st === 'next' ? 'Next bottleneck' : st === 'warn' ? 'Near limit' : 'OK');

function CpuTime({ snap }: { snap: Snapshot }) {
  const t = snap.cpuTime;
  const work = t.compute + t.isr + t.copy + t.waitSensor + t.waitTx;
  const headroom = Math.max(0, 1 - snap.uSched);
  const parts = [
    { cls: 'seg-compute', label: 'compute', v: t.compute },
    { cls: 'seg-isr', label: 'interrupts', v: t.isr },
    { cls: 'seg-copy', label: 'copying', v: t.copy },
    { cls: 'seg-wait', label: 'waiting for I/O', v: t.waitSensor + t.waitTx },
  ].filter((p) => p.v / work > 0.004);
  const scale = 1 - headroom;
  return (
    <>
      <div class="cpu-bar" role="img" aria-label={parts.map((p) => `${p.label} ${Math.round((p.v / work) * 100)}%`).join(', ')}>
        {parts.map((p) => <span key={p.cls} class={p.cls} style={{ width: `${(p.v / work) * scale * 100}%` }} />)}
        {headroom > 0.004 && <span class="seg-sched" style={{ width: `${headroom * 100}%` }} title="Lost to task switching and scheduling" />}
      </div>
      <div class="legend">
        {parts.map((p) => <span key={p.cls}><i class={p.cls} />{p.label} {Math.round((p.v / work) * 100)}%</span>)}
        {headroom > 0.004 && <span><i class="seg-sched" />scheduling {Math.round(headroom * 100)}%</span>}
        {snap.nodes * snap.cores > 1 && <span>parallel efficiency {Math.round(snap.parEff * 100)}%</span>}
      </div>
    </>
  );
}

function WhatIf({ before, after, state }: { before: Snapshot; after: Snapshot; state: ReturnType<typeof useGame>['state'] }) {
  const rows: [string, string, string, boolean | null][] = [
    ['Throughput', `${n(state, before.throughput)}/s`, `${n(state, after.throughput)}/s`, after.throughput > before.throughput ? true : after.throughput < before.throughput ? false : null],
    ['Income', rate(state, before.income), rate(state, after.income), after.income > before.income * (1 + 1e-9) ? true : after.income < before.income * (1 - 1e-9) ? false : null],
    ['Bottleneck', before.binding ? RESOURCE_NAMES[before.binding] : 'None', after.binding ? RESOURCE_NAMES[after.binding] : 'None', after.binding === null && before.binding !== null ? true : null],
  ];
  if (Math.abs(after.tempC - before.tempC) > 0.5) rows.push(['Temperature', fmtTemp(before.tempC), fmtTemp(after.tempC), after.tempC < before.tempC]);
  if (Math.abs(after.fEffMHz - before.fEffMHz) > 0.05) rows.push(['Clock', `${before.fEffMHz.toFixed(1)} MHz`, `${after.fEffMHz.toFixed(1)} MHz`, after.fEffMHz > before.fEffMHz]);
  return (
    <table class="options">
      <thead><tr><th /><th class="r">Now</th><th class="r">After</th></tr></thead>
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
        <h2 class="panel-title">Diagnostics</h2>
        <button class="btn btn-quiet btn-small" aria-expanded={open} onClick={() => store.setUi({ diagnoseOpen: !open })}>{open ? 'Hide' : 'Show options'}</button>
      </div>
      <div class="panel-body">
        <div class="diag-title"><Icon name="bad" class="st-icon st-bad" /> {d.title}</div>
        <div class="diag-loss">Losing <span class="num">{rate(s, d.totalLoss)}</span>, {fmtPct(d.totalShare)} of potential income</div>
        <p class="diag-text">{d.summary} {d.whyNote}</p>
        {d.stacked.length > 0 && (
          <p class="diag-text">
            {namesOf(d.stacked)} {d.stacked.length > 1 ? 'are' : 'is'} over capacity as well. Fixing the {RESOURCE_NAMES[d.resource] === 'CPU' || RESOURCE_NAMES[d.resource] === 'RAM' ? RESOURCE_NAMES[d.resource] : RESOURCE_NAMES[d.resource].toLowerCase()} alone
            recovers <span class="num">{rate(s, d.lossIncome)}</span>; after that, {RESOURCE_NAMES[d.stacked[d.stacked.length - 1]]} limits the system at <span class="num">{n(s, snap.caps[d.stacked[d.stacked.length - 1]])}</span> ops/s.
          </p>
        )}
        {open && (
          <>
            {d.options.length > 0 ? (
              <table class="options">
                <thead><tr><th>Options</th><th class="r">Cost</th><th class="r">Income</th>{analyzer && <th class="r">Payback</th>}</tr></thead>
                <tbody>
                  {d.options.map((o) => (
                    <tr key={o.candidate.def.id} class="opt" onClick={() => store.setUi({ storeTab: 'upgrades', storeKind: o.candidate.def.kind === 'production' ? 'production' : 'infrastructure', category: 'all', mobileTab: 'store' })}>
                      <td>{o.fixes && <span class="fixes" title="Removes this bottleneck">✓ </span>}{o.candidate.def.name}</td>
                      <td class="r num">{n(s, o.candidate.cost)}</td>
                      <td class="r num up">+{rate(s, o.candidate.delta)}</td>
                      {analyzer && <td class="r num">{payback(s, o.candidate.cost, o.candidate.delta)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p class="diag-text">Nothing in the store raises this capacity yet. Research or the next era will.</p>
            )}
            {!analyzer && <p class="diag-text muted">The Bottleneck Analyzer adds payback times and marks the best upgrade.</p>}
          </>
        )}
        {d.watchNext && <div class="watch">Watch next: {RESOURCE_NAMES[d.watchNext.resource]} at {Math.round(d.watchNext.ratio * 100)}% of capacity</div>}
      </div>
    </section>
  );
}
