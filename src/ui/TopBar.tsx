import { useRef } from 'preact/hooks';
import { prestigeAvailable, snapshotOf } from '../core/game/engine.ts';
import { t } from '../i18n/index.ts';
import { SPEEDS } from '../core/game/state.ts';
import { fmtPct } from '../core/format.ts';
import { useGame } from '../app/store.ts';
import { BrandMark, Icon } from './icons.tsx';
import { speedLocked } from '../core/game/mission.ts';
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
  const paused = s.settings.paused;
  const locked = speedLocked(s);
  const open = (modal: NonNullable<typeof store.ui.modal>) => store.setUi({ modal });

  return (
    <header class="topbar">
      <div class="brand" onClick={() => store.actions.devTap()}>
        <BrandMark />{s.name ? <span class="brand-name" title={s.name}><small>Firmware Architect</small>{s.name}</span> : <span>Firmware Architect</span>}
        {store.ui.devMode && <button class="dev-tag" title={t.dev.open} aria-label={t.dev.open}>{t.dev.badge}</button>}
      </div>
      <div class="credits">
        <span class="credits-value num" aria-live="off">{n(s, s.credits)}</span>
        <span class="credits-label">{t.top.credits}</span>
      </div>
      <div class="stat">
        <span key={flash.current.key} class={`stat-value num ${flash.current.cls} ${paused ? 'dim' : ''}`}>+{rate(s, snap.income)}</span>
        <span class="stat-label">{t.top.income}</span>
      </div>
      {showPotential && (
        <div class="stat stat-hide-sm" title={t.top.potentialTitle}>
          <span class="stat-value num dim">{rate(s, snap.potential)}</span>
          <span class="stat-label">{t.top.potential(fmtPct(snap.efficiency))}</span>
        </div>
      )}
      <button class="era-chip" onClick={() => open({ kind: 'generation' })} title={t.top.eraTitle}>
        <span class="era-num">{t.top.era(snap.era)}{s.prestige.generation > 1 ? t.top.generation(s.prestige.generation) : ''}</span>
        <span class="era-name">{t.eras[snap.era]}</span>
      </button>
      <div class="stat stat-hide-md">
        <span class="stat-value num dim">{n(s, s.allTimeOps)}</span>
        <span class="stat-label">{t.top.ops}</span>
      </div>
      <div class="topbar-spacer" />
      <div class={`speed ${paused ? 'is-paused' : ''} ${locked ? 'is-locked' : ''}`} role="group" aria-label={t.top.speed} title={locked ? t.mission.speedLocked : undefined}>
        <button class="pause-btn" aria-pressed={paused} onClick={() => store.actions.togglePause()} title={paused ? t.top.resume : t.top.pause} aria-label={paused ? t.top.resume : t.top.pause}>
          <Icon name={paused ? 'play' : 'pause'} />
        </button>
        {SPEEDS.map((k) => (
          <button key={k} aria-pressed={!paused && (locked ? k === 1 : s.settings.speed === k)} class={(paused || locked) && s.settings.speed === k && !(locked && k === 1) ? 'is-held' : ''} onClick={() => store.actions.setSpeed(k)} title={t.top.speedTitle(k)}>×{k}</button>
        ))}
      </div>
      <button class="icon-btn" onClick={() => open({ kind: 'share' })} title={t.share.open} aria-label={t.share.open}>
        <Icon name="share" />
      </button>
      <button class="icon-btn" onClick={() => open({ kind: 'achievements' })} title={t.top.achievementsTitle(newAchievements)} aria-label={t.top.achievements}>
        <Icon name="trophy" />
      </button>
      <button class="icon-btn" onClick={() => open({ kind: 'encyclopedia' })} title={t.top.encyclopedia} aria-label={t.top.encyclopedia}>
        <Icon name="book" />
      </button>
      {canGenerate && (
        <button class="icon-btn" onClick={() => open({ kind: 'generation' })} title={t.top.nextGen} aria-label={t.top.nextGen}>
          <Icon name="layers" />
          {prestigeAvailable(s) && <span class="dot" />}
        </button>
      )}
      <button class="icon-btn" onClick={() => open({ kind: 'settings' })} title={t.top.settings} aria-label={t.top.settings}>
        <Icon name="gear" />
      </button>
    </header>
  );
}
