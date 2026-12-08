// Narrow screens show one column at a time, so buying from the Store tab hid the board and the part that
// was just installed. The peek keeps the board in view there: a slim sticky bar above the store that drops
// the board down for a few seconds after every install (the new part pops in), or keeps it open when pinned.

import { useEffect, useState } from 'preact/hooks';
import { snapshotOf, statsOf } from '../core/game/engine.ts';
import { useGame } from '../app/store.ts';
import { t } from '../i18n/index.ts';
import { upgradeLevelName } from '../i18n/log.ts';
import { BoardView } from './Bench.tsx';
import { Icon } from './icons.tsx';
import { platformLine } from './helpers.ts';

export const PEEK_MS = 4500;
export const NARROW_QUERY = '(max-width: 1000px)';

export function useMedia(query: string): boolean {
  const get = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  const [match, setMatch] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

export function BoardPeek() {
  const store = useGame();
  const narrow = useMedia(NARROW_QUERY);
  if (!narrow || store.ui.mobileTab !== 'store') return null;
  const s = store.state;
  const ui = store.ui;
  const last = ui.lastInstall;
  const fresh = last !== null && performance.now() - last.at < PEEK_MS;
  const pinned = ui.peekPinned;
  const open = pinned || fresh;
  const chip = platformLine(s, snapshotOf(s), statsOf(s)).chip;
  const dismiss = () => { if (!pinned) store.setUi({ lastInstall: null }); };

  return (
    <div class={`peek ${open ? 'is-open' : ''} ${pinned ? 'is-pinned' : 'is-overlay'} ${fresh ? 'is-fresh' : ''}`}>
      <div class="peek-bar">
        <Icon name="processing" class="muted" />
        <span class="peek-title">
          {fresh ? <span class="peek-new" key={last!.at}>{t.peek.installed(upgradeLevelName(last!.id, last!.lvl))}</span> : <span class="peek-chip">{chip}</span>}
        </span>
        <button class="btn btn-quiet btn-small peek-pin" aria-pressed={pinned} onClick={() => store.actions.setPeekPinned(!pinned)}
          title={pinned ? t.peek.pinned : t.peek.auto}>
          <Icon name="pin" size={14} /> {pinned ? t.peek.hide : t.peek.show}
        </button>
        <button class="icon-btn peek-open" onClick={() => store.setUi({ mobileTab: 'board', lastInstall: null })} title={t.peek.open} aria-label={t.peek.open}>
          <Icon name="open" size={14} />
        </button>
      </div>
      <div class="peek-body" onClick={dismiss} aria-hidden={!open}>
        <div class="board-frame peek-frame"><BoardView /></div>
      </div>
    </div>
  );
}
