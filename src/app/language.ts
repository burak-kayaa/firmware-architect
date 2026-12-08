// Interface language: a device preference stored next to the save (not inside it), so importing a save
// from another browser never changes the language. First visit follows the browser's preferred languages.

import type { KV } from '../core/game/save.ts';
import { detectLang, isLang, setLang, type Lang } from '../i18n/index.ts';
import { applyContentLanguage } from '../i18n/content.ts';

const KEY = 'firmware-architect/lang';

export function initialLanguage(kv: KV): Lang {
  try {
    const stored = kv.getItem(KEY);
    if (isLang(stored)) return stored;
  } catch { /* storage blocked: fall through */ }
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  return detectLang(nav ? (nav.languages?.length ? nav.languages : [nav.language ?? 'en']) : []);
}

export function applyLanguage(l: Lang): void {
  setLang(l);
  applyContentLanguage(l);
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

export function saveLanguage(kv: KV, l: Lang): void {
  try { kv.setItem(KEY, l); } catch { /* ignore: the choice lasts for this session */ }
}
