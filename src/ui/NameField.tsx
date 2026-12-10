// The name of the system: a text field, and a button that thinks of one.

import { useState } from 'preact/hooks';
import { NAME_MAX } from '../core/game/name.ts';
import { t } from '../i18n/index.ts';
import { Icon } from './icons.tsx';

export function NameField({ value, onChange, disabled = false, autofocus = false, help }: {
  value: string; onChange: (name: string) => void; disabled?: boolean; autofocus?: boolean; help?: string;
}) {
  const [text, setText] = useState(value);      // as typed; the game keeps it tidied up
  const set = (x: string) => { setText(x); onChange(x); };
  const suggest = () => {
    const ideas = t.project.ideas.filter((x) => x !== text);
    set(ideas[Math.floor(Math.random() * ideas.length)]);
  };
  return (
    <div class="name-field">
      <label>
        <span>{t.project.label}</span>
        <input type="text" value={text} maxLength={NAME_MAX} disabled={disabled} placeholder={t.project.placeholder} autocomplete="off"
          data-autofocus={autofocus || undefined} onInput={(e) => set((e.target as HTMLInputElement).value)} />
      </label>
      <button type="button" class="btn" disabled={disabled} onClick={suggest}><Icon name="dice" size={12} /> {t.project.suggest}</button>
      {help && <p>{help}</p>}
    </div>
  );
}
