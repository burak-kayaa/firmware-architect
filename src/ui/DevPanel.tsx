// Hidden developer mode panel (unlocked by seven quick taps on the logo): ready-made stages and resources.

import { useGame } from '../app/store.ts';
import { DEV_STAGES } from '../core/content/dev-stages.ts';
import type { DevStage } from '../core/game/dev.ts';
import { WAVES } from '../core/content/mission.ts';
import { inFlight } from '../core/game/mission.ts';
import { fmtDuration } from '../core/format.ts';
import { t } from '../i18n/index.ts';
import { Dialog } from './Modals.tsx';

const M = 60, H = 3600;
/** Short round durations for button labels: 10 min, 1 h, 8 h. */
const short = (sec: number) => (sec >= H ? `${sec / H} ${t.units.h}` : `${sec / M} ${t.units.m}`);
const ERAS = [...new Set(DEV_STAGES.filter((s) => s.kind !== 'complete').map((s) => s.era))];

/** Pass the phases of the flight: in the panel and, while the developer mode is on, under the probe scene. */
function PassButtons({ disabled = false }: { disabled?: boolean }) {
  const a = useGame().actions;
  const D = t.dev;
  // not left focused: Space belongs to the next minigame
  const on = (fn: () => void) => (e: MouseEvent) => { (e.currentTarget as HTMLElement).blur(); fn(); };
  return (
    <>
      <button class="btn btn-small" disabled={disabled} onClick={on(() => a.devPass(false))}>{D.pass}</button>
      <button class="btn btn-small" disabled={disabled} onClick={on(() => a.devPass(true))}>{D.passStars}</button>
      <button class="btn btn-small" disabled={disabled} onClick={on(() => a.devFinish())}>{D.finishFlight}</button>
    </>
  );
}

export function DevFlightBar() {
  const store = useGame();
  if (!store.ui.devMode || !inFlight(store.state.mission)) return null;
  return <div class="dev-flight" role="group" aria-label={t.dev.title}><span class="dev-flight-tag">{t.dev.badge}</span><PassButtons /></div>;
}

export function DevPanel() {
  const store = useGame();
  const a = store.actions;
  const D = t.dev;
  const title = (s: DevStage) => D.stageTitle(fmtDuration(s.t), Object.values(s.levels).reduce((x, y) => x + y, 0), s.research.length);
  const jump = (s: DevStage, mission = false) => {
    const label = s.kind === 'complete' ? (mission ? D.withMission : D.finished) : `${t.top.era(s.era)} · ${D.kinds[s.kind]}`;
    a.devStage(s.id, mission, label);
  };
  const done = DEV_STAGES.find((s) => s.kind === 'complete');

  return (
    <Dialog title={D.title} wide onClose={() => store.setUi({ modal: null })}>
      <p>{D.intro}</p>

      <h3 class="section-title">{D.stages}</h3>
      <div class="dev-stages">
        {ERAS.map((era) => (
          <div class="dev-row" key={era}>
            <span class="dev-era"><span class="num">{t.top.era(era)}</span> <span class="dim">{t.eras[era]}</span></span>
            <div class="dev-btns">
              {(['start', 'mid', 'end'] as const).map((kind) => {
                const s = DEV_STAGES.find((x) => x.era === era && x.kind === kind);
                return s
                  ? <button key={kind} class="btn btn-small" title={title(s)} onClick={() => jump(s)}>{D.kinds[kind]}</button>
                  : <span key={kind} class="dev-gap" />;
              })}
            </div>
          </div>
        ))}
        {done && (
          <div class="dev-row">
            <span class="dev-era">{D.finished}</span>
            <div class="dev-btns">
              <button class="btn btn-small" title={title(done)} onClick={() => jump(done)}>{D.kinds.complete}</button>
              <button class="btn btn-small" title={title(done)} onClick={() => jump(done, true)}>{D.withMission}</button>
            </div>
          </div>
        )}
      </div>
      <p class="field-help">{D.stagesHelp}</p>

      <h3 class="section-title">{D.flight}</h3>
      <div class="dev-btns">
        <button class="btn btn-small" onClick={() => a.devFlight(false)}>{D.flightBare}</button>
        <button class="btn btn-small" onClick={() => a.devFlight(true)}>{D.flightFull}</button>
      </div>
      <div class="dev-btns dev-phases">
        {[-1, ...WAVES.keys()].map((w) => (
          <button key={w} class="btn btn-small" disabled={!inFlight(store.state.mission)} onClick={() => a.devPhase(w)}>
            {w < 0 ? t.mission.phase.cruise : t.mission.waves[WAVES[w].id]}
          </button>
        ))}
      </div>
      <div class="dev-btns dev-phases"><PassButtons disabled={!inFlight(store.state.mission)} /></div>
      <p class="field-help">{D.flightHelp}</p>

      <h3 class="section-title">{D.resources}</h3>
      <div class="dev-btns">
        <button class="btn btn-small" onClick={() => a.devIncome(10 * M)}>{D.income(short(10 * M))}</button>
        <button class="btn btn-small" onClick={() => a.devIncome(H)}>{D.income(short(H))}</button>
        <button class="btn btn-small" onClick={() => a.devIncome(8 * H)}>{D.income(short(8 * H))}</button>
        <button class="btn btn-small" onClick={() => a.devTimes10()}>{D.times10}</button>
        <button class="btn btn-small" onClick={() => a.devPoints(10)}>{D.points(10)}</button>
        <button class="btn btn-small" onClick={() => a.devPoints(100)}>{D.points(100)}</button>
      </div>

      <h3 class="section-title">{D.research}</h3>
      <div class="dev-btns">
        <button class="btn btn-small" onClick={() => a.devResearch(false)}>{D.finishActive}</button>
        <button class="btn btn-small" onClick={() => a.devResearch(true)}>{D.finishAll}</button>
      </div>

      <h3 class="section-title">{D.time}</h3>
      <div class="dev-btns">
        <button class="btn btn-small" onClick={() => a.devWarp(10 * M)}>{D.warp(short(10 * M))}</button>
        <button class="btn btn-small" onClick={() => a.devWarp(H)}>{D.warp(short(H))}</button>
        <button class="btn btn-small" onClick={() => a.devWarp(8 * H)}>{D.warp(short(8 * H))}</button>
      </div>
      <p class="field-help">{D.timeHelp}</p>

      <h3 class="section-title">{D.own}</h3>
      <div class="field">
        <span class="field-label">{store.ui.devKept ? D.ownKept : D.ownNone}</span>
        {store.ui.devKept && <button class="btn btn-primary btn-small" onClick={() => a.devRestore()}>{D.restore}</button>}
      </div>
      <div class="field">
        <span class="field-label">{D.disableHelp}</span>
        <button class="btn btn-danger btn-small" onClick={() => a.devDisable()}>{D.disable}</button>
      </div>
    </Dialog>
  );
}
