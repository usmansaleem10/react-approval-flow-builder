import { type KeyboardEvent, useId, useState } from 'react';

import { useConfig } from '../../state/context.js';
import { cn } from './cn.js';
import { CloseIcon } from './icons.js';

export interface TagInputProps {
  readonly id: string;
  readonly value: readonly string[];
  readonly onChange: (next: string[]) => void;
  readonly suggestions?: readonly string[];
  readonly placeholder?: string;
  readonly invalid?: boolean;
  readonly describedBy?: string | undefined;
}

/**
 * A list of short values entered as chips. Enter or comma adds, Backspace on an
 * empty input removes the last chip, and every chip has a labelled remove button.
 */
export function TagInput({ id, value, onChange, suggestions = [], placeholder, invalid, describedBy }: TagInputProps) {
  const { labels } = useConfig();
  const [draft, setDraft] = useState('');
  const listId = useId();

  const add = (raw: string) => {
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p && !value.includes(p));
    if (parts.length > 0) onChange([...value, ...new Set(parts)]);
    setDraft('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      add(draft);
    } else if (event.key === 'Backspace' && draft === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div
      className={cn(
        'raf:flex raf:min-h-8 raf:flex-wrap raf:items-center raf:gap-1 raf:rounded-md raf:border raf:bg-card raf:p-1 raf:shadow-card raf:transition-colors raf:focus-within:ring-2',
        invalid
          ? 'raf:border-danger raf:focus-within:ring-danger/25'
          : 'raf:border-input raf:focus-within:border-ring raf:focus-within:ring-ring/30',
      )}
    >
      <ul className="raf:contents" aria-label={placeholder}>
        {value.map((tag) => (
          <li
            key={tag}
            className="raf:inline-flex raf:items-center raf:gap-0.5 raf:rounded raf:bg-muted raf:py-0.5 raf:ps-1.5 raf:pe-0.5 raf:text-xs raf:font-medium"
          >
            <span className="raf:max-w-40 raf:truncate">{tag}</span>
            <button
              type="button"
              aria-label={labels.removeTag(tag)}
              onClick={() => onChange(value.filter((t) => t !== tag))}
              className="raf:inline-flex raf:size-4 raf:items-center raf:justify-center raf:rounded-sm raf:text-muted-foreground raf:hover:bg-accent raf:hover:text-foreground raf:coarse:size-6"
            >
              <CloseIcon size={10} />
            </button>
          </li>
        ))}
      </ul>
      <input
        id={id}
        value={draft}
        list={suggestions.length > 0 ? listId : undefined}
        placeholder={value.length === 0 ? placeholder : labels.addTag}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        onChange={(e) => {
          const next = e.target.value;
          if (next.endsWith(',')) add(next);
          else setDraft(next);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => add(draft)}
        className="raf:h-6 raf:min-w-24 raf:flex-1 raf:bg-transparent raf:px-1 raf:text-sm raf:outline-none raf:coarse:h-9"
      />
      {suggestions.length > 0 ? (
        <datalist id={listId}>
          {suggestions
            .filter((s) => !value.includes(s))
            .map((s) => (
              <option key={s} value={s} />
            ))}
        </datalist>
      ) : null}
    </div>
  );
}
