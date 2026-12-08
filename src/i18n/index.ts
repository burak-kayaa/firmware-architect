// Interface language. `t` is a live binding: modules read `t.something` at render time, so switching the
// language re-renders everything in the new language. Content (upgrade names, encyclopedia...) is patched
// in place by applyContentLanguage (content.ts), which the app calls together with setLang.

import { en, type Dict } from './en.ts';
import { tr } from './tr.ts';

export type Lang = 'en' | 'tr';
export const LANGS: Lang[] = ['en', 'tr'];
export const DICTS: Record<Lang, Dict> = { en, tr };

export let t: Dict = en;
export let lang: Lang = 'en';

export function setLang(l: Lang): void {
  lang = l;
  t = DICTS[l];
}

export function isLang(x: unknown): x is Lang {
  return x === 'en' || x === 'tr';
}

/** First visit: Turkish when the browser prefers it, English otherwise. */
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    const code = l.toLowerCase().split('-')[0];
    if (isLang(code)) return code;
  }
  return 'en';
}

export type { Dict };
