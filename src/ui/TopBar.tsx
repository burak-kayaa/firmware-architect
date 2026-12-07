import { useRef } from 'preact/hooks';
import { ERA_NAMES, prestigeAvailable, snapshotOf } from '../core/game/engine.ts';
import { SPEEDS } from '../core/game/state.ts';
import { fmtPct } from '../core/format.ts';
import { useGame } from '../app/store.ts';
import { BrandMark, Icon } from './icons.tsx';
import { n, rate } from './helpers.ts';

export function TopBar() {
  const store = useGame();
  const s = store.state;
  const snap = snapshotOf(s);
  const prevIncome = useRef(snap.income);
  const flash = useRef<{ cls: string; key: number }>({ cls: '', key: 0 });
  if (Math.abs(snap.income - prevIncome.current) > 1e-9 * Math.max(1, prevIncome.current)) {
    flash.current = { cls: snap.income > prevIncome.current ? 'income-up' : 'income-down', key: flash.current.key + 1 };
    prevIncome.current = snap.income;
  }
  const showPotential = snap.binding !== null || s.stats.bottlenecksSolved > 0 || s.stats.purchases >= 8;
  const newAchievements = Object.keys(s.achievements).length;
  const canGenerate = snap.era >= 4 || s.prestige.generation > 1;
  const open = (modal: NonNullable<typeof store.ui.modal>) => store.setUi({ modal });

  return (
    <header class="topbar">
      <div class="brand"><BrandMark /><span>Firmware Architect</span></div>
      <div class="credits">
        <span class="credits-value num" aria-live="off">{n(s, s.credits)}</span>
        <span class="credits-label">credits</span>
      </div>
      <div class="stat">
        <span key={flash.current.key} class={`stat-value num ${flash.current.cls}`}>+{rate(s, snap.income)}</span>
        <span class="stat-label">income</span>
      </div>
      {showPotential && (
        <div class="stat stat-hide-sm" title="What the system would earn if nothing limited it">
          <span class="stat-value num dim">{rate(s, snap.potential)}</span>
          <span class="stat-label">potential, {fmtPct(snap.efficiency)} efficient</span>
        </div>
      )}
      <button class="era-chip" onClick={() => open({ kind: 'generation' })} title="Eras and next generation">
        <span class="era-num">Era {snap.era}{s.prestige.generation > 1 ? `, generation ${s.prestige.generation}` : ''}</span>
        <span class="era-name">{ERA_NAMES[snap.era]}</span>
      </button>
      <div class="stat stat-hide-md">
        <span class="stat-value num dim">{n(s, s.allTimeOps)}</span>
        <span class="stat-label">operations processed</span>
      </div>
      <div class="topbar-spacer" />
      <div class="speed" role="group" aria-label="Game speed">
        {SPEEDS.map((k) => (
          <button key={k} aria-pressed={s.settings.speed === k} onClick={() => store.actions.setSpeed(k)} title={`Game speed ×${k}`}>×{k}</button>
        ))}
      </div>
      <button class="icon-btn" onClick={() => open({ kind: 'achievements' })} title={`Achievements (${newAchievements})`} aria-label="Achievements">
        <Icon name="trophy" />
      </button>
      <button class="icon-btn" onClick={() => open({ kind: 'encyclopedia' })} title="Encyclopedia" aria-label="Encyclopedia">
        <Icon name="book" />
      </button>
      {canGenerate && (
        <button class="icon-btn" onClick={() => open({ kind: 'generation' })} title="Next generation" aria-label="Next generation">
          <Icon name="layers" />
          {prestigeAvailable(s) && <span class="dot" />}
        </button>
      )}
      <button class="icon-btn" onClick={() => open({ kind: 'settings' })} title="Settings" aria-label="Settings">
        <Icon name="gear" />
      </button>
    </header>
  );
}
