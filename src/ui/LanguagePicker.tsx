// Language switch used on the start screen and in Settings.

import { useGame } from '../app/store.ts';
import { DICTS, LANGS, lang } from '../i18n/index.ts';

/** Language picker: each language is written in itself. */
export function LanguagePicker({ label }: { label: string }) {
  const store = useGame();
  return (
    <div class="speed lang-picker" role="group" aria-label={label}>
      {LANGS.map((l) => (
        <button key={l} lang={l} aria-pressed={lang === l} onClick={() => store.actions.setLanguage(l)}>{DICTS[l].langName}</button>
      ))}
    </div>
  );
}
